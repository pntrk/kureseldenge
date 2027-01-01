import { zaman } from '../clock';
import { logForPlayer } from '../log';
import { clamp, type ArmyBooks, type Country, type GameState, type ModelId, type Reason } from '../types';
import { applyCasualtiesToGroups, zeroForces } from './groups';
import { modelDef, modelUnitCost, type CustomModels } from './models';
import { CREW_SHARE, manpowerTotal, vehiclesOf } from './units';
import { eliteWage } from './elite';
import { warsOf } from './war';
import { RECOVERY, recovering } from './recovery';
import { copyTable } from '../table';
import { humans, isHuman } from '../seats';
import { num, tx } from '../../i18n';

/** Ordunun yıllık gideri: maaş ve bakım. Savunma bütçesinin payını aşan bölüm hazineden çıkar, artan bölüm üretim ödeneği olur. */
export const COVER = 0.65; // savunma bütçesinin maaş ve bakıma ayrılan payı; kalanı üs, Ar-Ge ve komutadır
export const FUND_CAP = 0.25; // ödeneğin üst sınırı, savunma bütçesinin payı
const CARE = 0.06; // aracın yıllık bakımı, fiyatının payı
const WAR_CARE = 1.6; // savaşta yakıt, cephane ve onarım
const STRETCH = 0.5; // sezon başındaki mevcudun her katı bütün gideri bu kadar pahalılaştırır: kışla, ikmal ve komuta da büyür
const LEAN_CARE = 0.6;
const MIN_RATE = 0.5;
export const LEAN_WAIT = 90; // tam bakıma dönen ülke bu süre dolmadan yeniden kısamaz
const PLAIN_RATE = 3; // ordusu olmayan ülkenin gider düzeyi
const MAX_RATE = 10; // küçük ordulu zengin ülkede tek birlik bütçeyi yutmasın
const NOISE = 1e-4; // yuvarlamadan doğan fark açık sayılmaz
const YEAR = 365;
const WORLD_STEP = 30; // öteki ülkelerin defteri ayda bir yenilenir

const INDUSTRY_GROWTH = 0.25; // üretimin GSYİH payı başına büyüme
const MAX_INDUSTRY = 0.004;
const INDUSTRY_JOBS = 60;
const MAX_JOBS = 1; // puan
const DRAFT_GROWTH = 0.4;

export const RETIRE_SHARE = 0.1;
const SCRAP = 0.05;
export type ArmyItem = 'infantry' | ModelId;

const budgetOf = (c: Country): number => c.gdp * c.spending.military;
/** Maaş ve bakımın hazineye ek yük olmadan karşılanan bölümü. */
export const coverOf = (c: Country): number => COVER * budgetOf(c) + (c.army?.base ?? 0) * c.gdp;
const wage = (c: Country): number => c.gdp / Math.max(c.population, 1);

/** Ordu büyüdükçe asker başına gider de artar. */
const stretch = (c: Country): number => 1 + STRETCH * Math.max(0, c.troops / Math.max(1, c.armyBase ?? c.troops) - 1);

function rawUpkeep(c: Country, custom?: CustomModels): number {
  let sum = 0;
  for (const model in c.inventory) sum += c.inventory[model] * modelUnitCost(c, model, custom);
  return sum * CARE;
}

function refreshed(c: Country, b: ArmyBooks, war: boolean, custom?: CustomModels): ArmyBooks {
  const k = b.rate * stretch(c) * (recovering(c) ? RECOVERY.upkeep : 1);
  return { ...b, pay: k * c.forces.infantry * wage(c) * eliteWage(c), upkeep: k * rawUpkeep(c, custom) * (war ? WAR_CARE : 1) * (b.lean ? LEAN_CARE : 1) };
}

/** Bugünkü orduyu bütçenin payına denk sayan defter. */
function opened(c: Country, war: boolean, custom?: CustomModels): ArmyBooks {
  const raw = refreshed(c, { rate: 1, share: c.troops / Math.max(c.population, 1), pay: 0, upkeep: 0, fund: 0, output: 0, lean: false, fullSince: -LEAN_WAIT, base: 0 }, war, custom);
  const cost = raw.pay + raw.upkeep;
  const rate = cost > 0 ? clamp((COVER * budgetOf(c)) / cost, MIN_RATE, MAX_RATE) : PLAIN_RATE;
  const base = Math.max(0, cost * rate - COVER * budgetOf(c)) / Math.max(c.gdp, 1);
  return { ...raw, rate, base, pay: raw.pay * rate, upkeep: raw.upkeep * rate };
}

/** Ordunun yıllık maaş ve bakımı; olmamış bir alımın sonucunu da ölçer. */
export function armyCost(c: Country, war: boolean, custom?: CustomModels): { pay: number; upkeep: number; cover: number } {
  const b = refreshed(c, booksOf(c), war, custom);
  return { pay: b.pay, upkeep: b.upkeep, cover: coverOf(c) };
}

export const booksOf = (c: Country): ArmyBooks => c.army ?? opened(c, false);

/** Bütçenin payını aşan yıllık gider; eksi değer artan paradır. */
export function armyGap(c: Country): number {
  const b = c.army;
  if (!b) return 0;
  const gap = b.pay + b.upkeep - coverOf(c);
  return Math.abs(gap) < NOISE * coverOf(c) ? 0 : gap;
}
/** Her gün hazineden çıkan paranın yıllığı. */
export const armyShortfall = (c: Country): number => Math.max(0, armyGap(c));

/** Kullanılmayan savunma parası ödeneğe mi gider, kasaya mı döner: ödenek doluysa ya da kasa zayıfsa kasaya döner. */
const POOR = 0.01;
const returns = (c: Country): boolean => c.treasury < POOR * c.gdp || (c.army?.fund ?? 0) >= 0.999 * FUND_CAP * budgetOf(c);
/** Hazineye yansıyan yıllık fark: açık varsa artı, kasaya dönen savunma parası eksi. */
export const armyNet = (c: Country): number => { const gap = armyGap(c); return gap >= 0 || returns(c) ? gap : 0; };

/** Bir askerin ya da aracın bugünkü yıllık gideri. */
export function itemCost(state: GameState, id: string, item: ArmyItem): number {
  const c = state.countries[id];
  const b = booksOf(c);
  const k = b.rate * stretch(c) * (recovering(c) ? RECOVERY.upkeep : 1);
  if (item === 'infantry') return k * wage(c) * eliteWage(c);
  return k * modelUnitCost(c, item, state.customModels) * CARE * (warsOf(state, id).length > 0 ? WAR_CARE : 1) * (b.lean ? LEAN_CARE : 1);
}

const sound = (b: ArmyBooks | undefined): boolean => Boolean(b) && b!.rate > 0 && [b!.rate, b!.share, b!.pay, b!.upkeep, b!.fund, b!.output, b!.fullSince, b!.base].every(Number.isFinite);

/** Dünya kurulunca ve eski kayıt yüklenince defteri olmayan ülkelerinki açılır; bozuk defter yeniden kurulur. */
export function settleArmy(state: GameState): GameState {
  const countries = copyTable(state.countries);
  for (const id in countries) if (!sound(countries[id].army)) countries[id] = { ...countries[id], army: opened(countries[id], warsOf(state, id).length > 0, state.customModels) };
  return { ...state, countries };
}

/** Süren yerli araç üretiminin yıllık değeri. */
function outputs(state: GameState, only: readonly string[] | null): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of state.recruitment) {
    const c = state.countries[r.countryId];
    if (!c || !r.modelId || r.waiting || r.source !== 'domestic' || (only !== null && !only.includes(r.countryId))) continue;
    out[r.countryId] = (out[r.countryId] ?? 0) + (r.count * modelUnitCost(c, r.modelId, state.customModels) * YEAR) / Math.max(1, r.arrives - (r.startedDay ?? r.arrives - YEAR));
  }
  return out;
}

function withBooks(state: GameState, c: Country, days: number, output: number): Country {
  const war = warsOf(state, c.id).length > 0;
  if (!c.army) return { ...c, army: { ...opened(c, war, state.customModels), output } };
  const army = { ...refreshed(c, c.army, war, state.customModels), output };
  const next = { ...c, army };
  const spare = -armyGap(next);
  const cap = FUND_CAP * budgetOf(c);
  if (spare > 0 && army.fund < cap && !returns(next)) army.fund = Math.min(cap, army.fund + (spare * days) / YEAR);
  return next;
}

/** Oyuncunun defteri her gün, ötekilerinki ayda bir yenilenir. */
export function stepArmyBudget(state: GameState): GameState {
  const world = state.day % WORLD_STEP === 0;
  const players = humans(state);
  if (!world && players.length === 0) return state;
  const made = outputs(state, world ? null : players);
  const countries = copyTable(state.countries);
  for (const id of world ? Object.keys(countries) : players) countries[id] = withBooks(state, countries[id], isHuman(state, id) ? 1 : WORLD_STEP, made[id] ?? 0);
  return { ...state, countries };
}

const NONE: Reason[] = [];
/** Ordunun yıllık büyümeye etkisi. */
export function armyGrowth(c: Country): Reason[] {
  const b = c.army;
  if (!b) return NONE;
  const industry = b.output > 0 ? Math.min(MAX_INDUSTRY, (INDUSTRY_GROWTH * b.output) / c.gdp) : 0;
  const drafted = c.troops / Math.max(c.population, 1) - b.share;
  if (industry === 0 && drafted <= NOISE) return NONE;
  const out: Reason[] = [];
  if (industry > 0) out.push({ label: tx('Savunma sanayii'), amount: industry });
  if (drafted > NOISE) out.push({ label: tx('Silah altındaki nüfus'), amount: -DRAFT_GROWTH * drafted });
  return out;
}

/** Savunma sanayiinin işsizlik hedefine eklediği puan. */
export const armyJobs = (c: Country): number => (c.army && c.army.output > 0 ? -Math.min(MAX_JOBS, (INDUSTRY_JOBS * c.army.output) / c.gdp) : 0);

const putCountry = (state: GameState, c: Country): GameState => ({ ...state, countries: { ...state.countries, [c.id]: c } });
/** Karardan hemen sonra gider yeniden hesaplanır; gün işlemez. */
const recount = (state: GameState, c: Country): GameState => putCountry(state, { ...c, army: refreshed(c, booksOf(c), warsOf(state, c.id).length > 0, state.customModels) });

/** Bakımı kısmanın engeli; tam bakıma dönmek her zaman serbesttir. */
export function leanBlock(state: GameState, id: string): string | null {
  const b = booksOf(state.countries[id]);
  const left = b.fullSince + LEAN_WAIT - state.day;
  return !b.lean && left > 0 ? tx`${zaman(left)} sonra` : null;
}

export function setLean(state: GameState, id: string, lean: boolean): GameState {
  const c = state.countries[id];
  if (!c || booksOf(c).lean === lean || (lean && leanBlock(state, id) !== null)) return state;
  return recount(state, { ...c, army: { ...booksOf(c), lean, ...(lean ? {} : { fullSince: state.day }) } });
}

/** İlhakla nüfus ve kişi başı gelir değişir; eldeki ordunun gideri aynı kalır. */
export function mergedBooks(winner: Country, population: number, gdp: number): ArmyBooks {
  const b = booksOf(winner);
  return { ...b, rate: b.rate * (wage(winner) / (gdp / Math.max(population, 1))), share: (b.share * winner.population) / Math.max(population, 1), base: (b.base * winner.gdp) / gdp };
}

const heldOf = (c: Country, item: ArmyItem): number => (item === 'infantry' ? c.forces.infantry : (c.inventory[item] ?? 0));
/** Araçların mürettebatı terhis edilemez. */
const spare = (c: Country, item: ArmyItem): number => (item === 'infantry' ? Math.max(0, c.forces.infantry - vehiclesOf(c.forces) / CREW_SHARE) : heldOf(c, item));
export const retireCount = (c: Country, item: ArmyItem, share = RETIRE_SHARE): number => Math.min(Math.floor(spare(c, item)), Math.ceil(heldOf(c, item) * share));
/** Emekli edilen araçların hurda geliri. */
export const scrapOf = (state: GameState, id: string, item: ArmyItem, n: number): number => (item === 'infantry' ? 0 : n * modelUnitCost(state.countries[id], item, state.customModels) * SCRAP);

export function retireBlock(state: GameState, id: string, item: ArmyItem): string | null {
  const c = state.countries[id];
  if (!c || heldOf(c, item) < 1) return tx('Elde yok');
  if (warsOf(state, id).length > 0) return tx('Savaşta olmaz');
  return spare(c, item) < 1 ? tx('Araçların mürettebatı terhis edilemez') : null;
}

/** Birliğin `share` kadarını (yazılmazsa onda birini) terhis eder ya da hurdaya ayırır. Yenilenmiş araçlar en sona kalır. */
export function retire(state: GameState, id: string, item: ArmyItem, share = RETIRE_SHARE): GameState {
  if (retireBlock(state, id, item) !== null) return state;
  const c = state.countries[id];
  const n = retireCount(c, item, share);
  const branch = item === 'infantry' ? 'infantry' : modelDef(item, state.customModels)?.branch;
  if (!branch) return state;
  const forces = { ...c.forces, [branch]: Math.max(0, c.forces[branch] - n) };
  let next: Country = { ...c, forces, troops: manpowerTotal(forces) };
  if (item !== 'infantry') {
    const left = c.inventory[item] - n;
    const modern = c.modernized?.[item];
    next = {
      ...next,
      inventory: { ...c.inventory, [item]: left },
      treasury: c.treasury + scrapOf(state, id, item, n),
      ...(modern !== undefined && modern > left ? { modernized: { ...c.modernized, [item]: left } } : {}),
    };
  }
  const name = item === 'infantry' ? tx('asker terhis edildi') : tx`${modelDef(item, state.customModels)!.name} hizmetten çıktı`;
  return logForPlayer(applyCasualtiesToGroups(recount(state, next), id, '', zeroForces()), [id], `${num(n)} ${name}`);
}
