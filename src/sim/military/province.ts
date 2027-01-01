import { zaman } from '../clock';
import { adjustRelation, getRelation, hasTreaty } from '../diplomacy/relations';
import { isHuman } from '../seats';
import { copyTable } from '../table';
import { clamp, type Country, type GameState, type PolicyVote, type Province } from '../types';
import { tx } from '../../i18n';
import { itemCost } from './armyBudget';
import { applyCasualtiesToGroups, zeroForces } from './groups';
import { manpowerTotal } from './units';
import { councilOf, holders, jointOf, moveShare, POLICIES, setJoint, JOINT, partOf, stepBids, tidyJoint } from './joint';

/**
 * Bağlı yönetim: barışta alınan toprak ve uydu devlet, sahibine karışmaz; kendi ekonomisi, halkı ve direnişi olan bir alt yönetimdir.
 * Sahibi vergiyi, askerliği, garnizonu ve özerkliği seçer. Toprağını kaybeden ülke direnişi beş yoldan büyütür. Direniş dolunca
 * isyan bir gün önceden görünür. Şans yoktur: sonucu garnizonun gerekene oranı belirler.
 */
export type TaxLevel = 'low' | 'mid' | 'high';
export type DraftLevel = 'none' | 'open' | 'forced';
export type GuardLevel = 0 | 50 | 100 | 150; // gerekenin yüzdesi; fazlası baskına karşı paydır
export type ResistKind = 'arms' | 'rally' | 'raid' | 'world';

const DAY = 24, YEAR = 365, UNIT = 9e7; // bir kaynak
/** Gün başına etkiler; bir adım bunun 24'te biridir. */
export const PROVINCE = {
  tax: { low: { rate: 0.09, resist: -2, consent: 70 }, mid: { rate: 0.17, resist: 1, consent: 50 }, high: { rate: 0.28, resist: 5, consent: 20 } },
  draft: { none: { share: 0, resist: 0, consent: 0 }, open: { share: 0.00015, resist: 1, consent: -5 }, forced: { share: 0.00045, resist: 5, consent: -25 } },
  vassalTax: { low: 0.03, mid: 0.05, high: 0.08 },
  unrest: 4, // eski sahibi ayakta olan toprağın kendi öfkesi
  calm: 5, // tam rızanın yatıştırdığı
  guard: 5, // tam garnizonun yatıştırdığı
  autonomy: { resist: -5, consent: 20, income: 0.4, jump: 25, guard: 0.5 },
  consentStep: 3,
  start: { resist: 50, consent: 20, vassalResist: 25, vassalConsent: 40 },
  garrison: 0.00165,
  vassalGarrison: 0.35, // uydunun kendi yönetimi ayakta: daha az asker ister
  maxGuard: 0.4, // sahibinin piyadesinden en çok
  notice: DAY,
  after: { held: 55, freed: 60 },
  minBack: 5,
  price: 0.06, // toprağın ekonomisinin payı
  offerDays: 72,
  sellAt: 40,
} as const;
export const RESIST: Record<ResistKind, { money: number; diplomacy: number; infantry: number; wait: number; n: number; days: number; resist?: number }> = {
  arms: { money: 4, diplomacy: 0, infantry: 0, wait: 48, n: 12, days: 0 },
  rally: { money: 0, diplomacy: 10, infantry: 0, wait: 48, n: 15, days: 48, resist: 8 },
  raid: { money: 0, diplomacy: 0, infantry: 0.02, wait: 48, n: 20, days: 0 },
  world: { money: 0, diplomacy: 15, infantry: 0, wait: 120, n: 0.02, days: 96 },
};

export const provinceKey = (from: string, to: string): string => `${from}>${to}`;
export const provincesOf = (state: GameState, owner: string): Province[] => Object.values(state.provinces ?? {}).filter((p) => p.to === owner);
export const lostBy = (state: GameState, from: string): Province[] => Object.values(state.provinces ?? {}).filter((p) => p.from === from);
const put = (state: GameState, p: Province): GameState => ({ ...state, provinces: { ...state.provinces, [provinceKey(p.from, p.to)]: p } });

export const newProvince = (from: string, to: string, day: number, vassal = false): Province => ({
  from, to, vassal, share: 0, gdp: 0, population: 0, since: day, garrison: 0, guard: 50, tax: 'mid', draft: 'none', autonomy: false, revolt: 0,
  resist: vassal ? PROVINCE.start.vassalResist : PROVINCE.start.resist, consent: vassal ? PROVINCE.start.vassalConsent : PROVINCE.start.consent, used: {},
});

const people = (state: GameState, p: Province): number => (p.vassal ? (state.countries[p.from]?.population ?? 0) * PROVINCE.vassalGarrison : p.population);
/** İsyanı bastırmaya ve direnişi tutmaya yeten asker. */
export const guardNeed = (state: GameState, p: Province): number => Math.max(1, Math.round(people(state, p) * PROVINCE.garrison * (0.4 + (0.8 * p.resist) / 100) * (p.autonomy ? PROVINCE.autonomy.guard : 1)));
export const guardCover = (state: GameState, p: Province): number => clamp(p.garrison / guardNeed(state, p), 0, 1);

/** Bir saatlik vergi, garnizon gideri düşülmeden. */
export function provinceTax(state: GameState, p: Province): number {
  if (p.vassal) return 0; // uydunun payı haraç adımında akar
  const willing = 0.4 + (0.6 * p.consent) / 100;
  return ((p.gdp * PROVINCE.tax[p.tax].rate) / YEAR) * willing * (p.autonomy ? PROVINCE.autonomy.income : 1) * ((p.rally ?? 0) > state.day ? 0.5 : 1);
}
export const guardPay = (state: GameState, p: Province): number => (state.countries[p.to] && p.garrison > 0 ? (p.garrison * itemCost(state, p.to, 'infantry')) / YEAR : 0);
/** Bir günde orduya katılan asker. */
export const draftOf = (state: GameState, p: Province): number => {
  const people_ = p.vassal ? (state.countries[p.from]?.population ?? 0) * 0.3 : p.population;
  return Math.round(people_ * PROVINCE.draft[p.draft].share * (p.autonomy ? PROVINCE.autonomy.income : 1));
};
export const vassalRate = (state: GameState, c: Country): number => {
  const p = c.overlordId ? state.provinces?.[provinceKey(c.id, c.overlordId)] : undefined;
  return p ? PROVINCE.vassalTax[p.tax] * (p.autonomy ? PROVINCE.autonomy.income : 1) : PROVINCE.vassalTax.mid;
};

/** Direnişin bir günde ne kadar değişeceği, nedenleriyle. */
export function resistReasons(state: GameState, p: Province): { label: string; amount: number }[] {
  const L = [
    { label: tx('Eski sahibine bağlılık'), amount: state.countries[p.from] ? PROVINCE.unrest : 1 },
    { label: tx('Vergi'), amount: PROVINCE.tax[p.tax].resist },
    { label: tx('Askerlik'), amount: PROVINCE.draft[p.draft].resist },
    { label: tx('Garnizon'), amount: -PROVINCE.guard * guardCover(state, p) },
    { label: tx('Halkın rızası'), amount: (-PROVINCE.calm * p.consent) / 100 },
    { label: tx('Özerklik'), amount: p.autonomy ? PROVINCE.autonomy.resist : 0 },
  ];
  return L.filter((r) => Math.abs(r.amount) >= 0.05);
}
export const resistDaily = (state: GameState, p: Province): number => resistReasons(state, p).reduce((n, r) => n + r.amount, 0);
export const consentGoal = (p: Province): number => clamp(PROVINCE.tax[p.tax].consent + PROVINCE.draft[p.draft].consent + (p.autonomy ? PROVINCE.autonomy.consent : 0), 0, 100);
/** İsyan bugün çözülse eski sahibine dönecek pay; garnizon yetiyorsa 0. */
export function revoltShare(state: GameState, p: Province): number {
  const cover = guardCover(state, p);
  if (cover >= 1) return 0;
  if (p.vassal) return 100;
  const back = Math.max(PROVINCE.minBack, Math.ceil(p.share * Math.max(0.3, 1 - cover)));
  return p.share - back < PROVINCE.minBack ? p.share : back;
}

/** Garnizonu istenen düzeye getirir: asker sahibinin piyadesinden gelir, fazlası geri döner. */
function manGuard(state: GameState, p: Province): { state: GameState; p: Province } {
  const c = state.countries[p.to];
  if (!c) return { state, p };
  const others = provincesOf(state, p.to).reduce((n, x) => n + (x === p || provinceKey(x.from, x.to) === provinceKey(p.from, p.to) ? 0 : x.garrison), 0);
  const room = Math.max(0, (c.forces.infantry + p.garrison + others) * PROVINCE.maxGuard - others);
  const want = Math.floor(Math.min((guardNeed(state, p) * p.guard) / 100, room));
  const move = Math.min(want - p.garrison, Math.floor(c.forces.infantry));
  if (move === 0) return { state, p };
  const next = { ...p, garrison: p.garrison + move };
  return { state: put(addInfantry(state, p.to, -move), next), p: next };
}
function addInfantry(state: GameState, id: string, n: number): GameState {
  const c = state.countries[id];
  if (!c || n === 0) return state;
  const forces = { ...c.forces, infantry: Math.max(0, c.forces.infantry + n) };
  const next = { ...state, countries: { ...state.countries, [id]: { ...c, forces, troops: manpowerTotal(forces) } } };
  return n < 0 && isHuman(state, id) ? applyCasualtiesToGroups(next, id, '', zeroForces()) : next;
}

/** Sahibinin kararı. Özerklik verilince direniş bir kez düşer, geri alınca aynısı geri gelir. */
export function governProvince(state: GameState, owner: string, key: string, change: { tax?: TaxLevel; draft?: DraftLevel; guard?: GuardLevel; autonomy?: boolean }): GameState {
  const p = state.provinces?.[key];
  if (!p || p.to !== owner) return state;
  if ((Object.keys(change) as (keyof typeof change)[]).every((k) => change[k] === p[k] && (k !== 'guard' || p.garrison >= (guardNeed(state, p) * p.guard) / 100))) return state; // aynı düzey yeniden seçilince eksilen garnizon tamamlanır
  let next: Province = { ...p, ...change };
  if (next.autonomy !== p.autonomy) next = { ...next, resist: clamp(p.resist + (next.autonomy ? -1 : 1) * PROVINCE.autonomy.jump, 0, 100) };
  if (next.revolt && next.resist < 100) next = { ...next, revolt: 0 };
  return manGuard(put(state, next), next).state;
}

/** Ortak yönetilen uyduda bir pay sahibinin oyu: yazılır, en çok payın istediği hemen uygulanır. */
export function voteJoint(state: GameState, vassal: string, id: string, change: PolicyVote): GameState {
  const j = jointOf(state, vassal), key = j ? provinceKey(vassal, j.lead) : '', p = state.provinces?.[key];
  if (!j || !p || !(id in j.shares)) return state;
  const now = { tax: p.tax, draft: p.draft, autonomy: p.autonomy }, fresh = POLICIES.some((k) => k in change && j.votes?.[id]?.[k] !== change[k]);
  const votes = { [j.lead]: now, ...j.votes };
  const next = fresh ? setJoint(state, vassal, { ...j, votes: { ...votes, [id]: { ...votes[id], ...change } } }) : state;
  return governProvince(next, j.lead, key, councilOf(next, vassal, now).result);
}

export function resistBlock(state: GameState, from: string, key: string, kind: ResistKind): string | null {
  const p = state.provinces?.[key], c = state.countries[from], r = RESIST[kind];
  if (!p || p.from !== from || !c || !state.countries[p.to]) return tx('Böyle bir toprak yok');
  if ((kind === 'arms' || kind === 'raid') && hasTreaty(state, from, p.to, 'nonAggression')) return tx('Saldırmazlık anlaşmanız var');
  if (hasTreaty(state, from, p.to, 'alliance')) return tx('Müttefikine karşı yapılamaz');
  const wait = (p.used[kind] ?? -1e4) + r.wait - state.day;
  if (wait > 0) return tx`${zaman(wait)} sonra`;
  if (kind === 'raid' && p.garrison < 1) return tx('Orada garnizon yok');
  if (c.treasury < r.money * UNIT) return tx`${r.money} hazine gerek`;
  if (c.diplomaticCapital < r.diplomacy) return tx`${r.diplomacy} diplomasi gerek`;
  if (r.infantry && c.forces.infantry * r.infantry < 100) return tx('Yeterli piyade yok');
  return null;
}
/** Kaybedene daha yakın duran ülkelerin payı: BM çağrısının gücü. */
export function worldBacking(state: GameState, p: Province): number {
  let near = 0, all = 0;
  for (const id in state.countries) {
    if (id === p.from || id === p.to) continue;
    const a = getRelation(state, id, p.from), b = getRelation(state, id, p.to);
    if (a === b) continue;
    all++;
    if (a > b) near++;
  }
  return all ? near / all : 0;
}
export const worldLoss = (state: GameState, p: Province, backing = p.backing ?? 0): number => ((state.countries[p.to]?.gdp ?? 0) * RESIST.world.n * backing) / YEAR;

export function resistAct(state: GameState, from: string, key: string, kind: ResistKind): GameState {
  if (resistBlock(state, from, key, kind) !== null) return state;
  const p = state.provinces![key], r = RESIST[kind], c = state.countries[from];
  let next: GameState = { ...state, countries: { ...state.countries, [from]: { ...c, treasury: c.treasury - r.money * UNIT, diplomaticCapital: c.diplomaticCapital - r.diplomacy } } };
  if (r.infantry) next = addInfantry(next, from, -Math.floor(c.forces.infantry * r.infantry));
  let q: Province = { ...p, used: { ...p.used, [kind]: state.day } };
  if (kind === 'arms') q = { ...q, resist: clamp(p.resist + r.n, 0, 100) };
  if (kind === 'rally') q = { ...q, resist: clamp(p.resist + r.resist!, 0, 100), consent: clamp(p.consent - r.n, 0, 100), rally: state.day + r.days };
  if (kind === 'raid') q = { ...q, garrison: Math.floor(p.garrison * (1 - r.n / 100)) };
  if (kind === 'world') q = { ...q, pressed: state.day + r.days, backing: worldBacking(state, p) };
  return adjustRelation(put(next, startRevolt(next, q)), from, p.to, -4);
}
const startRevolt = (state: GameState, p: Province): Province => (p.resist >= 100 && !p.revolt && state.countries[p.from] ? { ...p, revolt: state.day + PROVINCE.notice } : p);

// ---- Geri satın alma: para teklif verilirken ayrılır, süre dolarsa ya da reddedilirse geri döner.
export const landPrice = (state: GameState, p: Province): number => (p.vassal ? (state.countries[p.from]?.gdp ?? 0) * 0.35 : p.gdp) * PROVINCE.price;
export function offerBlock(state: GameState, from: string, key: string): string | null {
  const p = state.provinces?.[key];
  if (!p || p.from !== from || !state.countries[from] || !state.countries[p.to]) return tx('Böyle bir toprak yok');
  if (p.offer) return tx`Yanıt bekleniyor, ${zaman(p.offer.until - state.day)} kaldı`;
  if (state.wars[[p.from, p.to].sort().join('|')]) return tx('Savaşta olmaz');
  const price = landPrice(state, p);
  return state.countries[from].treasury < price ? tx`${Math.ceil(price / UNIT)} hazine gerek` : null;
}
export function offerFor(state: GameState, from: string, key: string): GameState {
  if (offerBlock(state, from, key) !== null) return state;
  const p = state.provinces![key], price = landPrice(state, p), c = state.countries[from];
  return put({ ...state, countries: { ...state.countries, [from]: { ...c, treasury: c.treasury - price } } }, { ...p, offer: { price, until: state.day + PROVINCE.offerDays } });
}
/** Yapay zekâ sahip satar mı: direniş bu düzeye gelince elde tutmak değmez. */
export const wouldSell = (p: Province): boolean => p.resist >= PROVINCE.sellAt;
export function answerOffer(state: GameState, owner: string, key: string, yes: boolean): GameState {
  const p = state.provinces?.[key];
  if (!p?.offer || p.to !== owner) return state;
  const { offer, ...rest } = p;
  let paid = state;
  for (const [id, n] of yes ? (p.vassal ? holders(state, p.from) : [[p.to, 100] as [string, number]]) : [[p.from, 100] as [string, number]]) { // ortak yönetilen ülkenin bedeli paylara bölünür
    const c = paid.countries[id];
    if (c) paid = { ...paid, countries: { ...paid.countries, [id]: { ...c, treasury: c.treasury + (offer.price * n) / 100 } } };
  }
  const next = put(paid, rest);
  return yes ? release(next, rest, p.share, 'sold') : next;
}
/** Toprağın iadesi harita kaydında tamamlanır (motor `landBack` listesini işler); uydu hemen bağımsız olur. */
function release(state: GameState, p: Province, share: number, how: 'freed' | 'sold'): GameState {
  if (p.vassal) return { ...state, countries: { ...state.countries, [p.from]: { ...state.countries[p.from], overlordId: null } } };
  return { ...state, landBack: [...(state.landBack ?? []), { from: p.from, to: p.to, share, how }] };
}

/** Kaydı silinen yönetimin askeri sahibine, ayrılan parası teklif edene döner. */
export function closeProvince(state: GameState, key: string): GameState {
  const p = state.provinces?.[key];
  if (!p) return state;
  const { [key]: _, ...provinces } = state.provinces!;
  let next = addInfantry({ ...state, provinces }, p.to, p.garrison);
  if (p.offer && next.countries[p.from]) next = { ...next, countries: { ...next.countries, [p.from]: { ...next.countries[p.from], treasury: next.countries[p.from].treasury + p.offer.price } } };
  return next;
}

/** Yapay zekâ sahip günde bir yönetimini gözden geçirir. */
function aiGovern(state: GameState, p: Province): GameState {
  const daily = resistDaily(state, p);
  const tight = p.resist > 80 && daily > -1;
  const policy: PolicyVote = { tax: tight ? 'low' : p.resist < 25 ? 'mid' : p.tax, draft: 'none', ...((p.revolt || p.resist > 95) && !p.autonomy && guardCover(state, p) < 1 ? { autonomy: true } : {}) }, key = provinceKey(p.from, p.to);
  if (p.vassal && jointOf(state, p.from)) return voteJoint(governProvince(state, p.to, key, { guard: 100 }), p.from, p.to, policy);
  return governProvince(state, p.to, key, { guard: 100, ...policy });
}
/** Yapay zekâ ortağın oyu: direniş yüksekse haracı düşürür, sakinken parası az olan yükseltir, savaştaki gönüllü asker ister. */
function aiVote(state: GameState, p: Province, id: string): PolicyVote {
  const c = state.countries[id], war = Object.values(state.wars).some((w) => w.attacker === id || w.defender === id);
  return { tax: p.resist >= 60 ? 'low' : p.resist < 40 && c.treasury < 15 * UNIT ? 'high' : 'mid', draft: war && p.resist < 40 ? 'open' : 'none', ...(p.revolt && guardCover(state, p) < 1 ? { autonomy: true } : {}) };
}
/** Yapay zekâ kaybeden bir buçuk günde bir, gücünün yettiği en etkili yolu seçer. */
function aiResist(state: GameState, p: Province): GameState {
  const key = provinceKey(p.from, p.to), c = state.countries[p.from];
  if (getRelation(state, p.from, p.to) > 25) return state;
  if (wouldSell(p) && c.treasury > landPrice(state, p) * 2.5 && offerBlock(state, p.from, key) === null) return offerFor(state, p.from, key);
  if (p.revolt) return resistAct(state, p.from, key, 'raid'); // isyanın son saatlerinde garnizonu eksiltir
  const order: ResistKind[] = p.resist > 65 ? ['arms', 'rally', 'world'] : ['arms', 'rally', 'world'];
  for (const k of order) {
    if (c.treasury < RESIST[k].money * UNIT * 1.5 || resistBlock(state, p.from, key, k) !== null || (k === 'world' && worldBacking(state, p) < 0.4)) continue;
    return resistAct(state, p.from, key, k);
  }
  return state;
}

/** Bağlı yönetimlerin bir saati. */
export function stepProvinces(state: GameState): GameState {
  if (!state.provinces) return state;
  let next = stepBids(tidyJoint(state));
  for (const key of Object.keys(state.provinces).sort()) {
    let p = next.provinces![key];
    const owner = next.countries[p.to];
    if (!owner || (p.vassal && next.countries[p.from]?.overlordId !== p.to)) continue; // kaydı motor kapatır
    // Gelir ve asker
    const countries = copyTable(next.countries);
    // Ortak yönetimde garnizon gideri ve askerlik paylara bölünür; ödeyemeyenin gideri yöneticiye kalır
    const wage = guardPay(next, p), crew = p.vassal && jointOf(next, p.from) ? holders(next, p.from).filter(([id]) => id !== p.to && countries[id]) : [], short: string[] = [];
    let mine = wage, kept = 100;
    for (const [id, n] of crew) { const c = countries[id], due = (wage * n) / 100, paid = Math.min(Math.max(0, c.treasury), due); countries[id] = { ...c, treasury: c.treasury - paid }; mine -= paid; kept -= n; if (paid < due) short.push(id); }
    const gain = (provinceTax(next, p) - mine - ((p.pressed ?? 0) > next.day ? worldLoss(next, p) : 0));
    const men = draftOf(next, p) / DAY;
    const taken = p.vassal ? Math.min(men, countries[p.from].forces.infantry * 0.002) : men;
    for (const [id, n] of crew) { const c = countries[id], g = { ...c.forces, infantry: c.forces.infantry + (taken * n) / 100 }; countries[id] = { ...c, forces: g, troops: manpowerTotal(g) }; }
    const f = { ...owner.forces, infantry: owner.forces.infantry + (taken * kept) / 100 };
    countries[p.to] = { ...owner, treasury: Math.max(0, owner.treasury + gain), forces: f, troops: manpowerTotal(f) };
    if (p.vassal && taken > 0) {
      const v = countries[p.from], vf = { ...v.forces, infantry: v.forces.infantry - taken };
      countries[p.from] = { ...v, forces: vf, troops: manpowerTotal(vf) };
    }
    const goal = consentGoal(p), step = PROVINCE.consentStep / DAY;
    const consent = goal > p.consent ? Math.min(goal, p.consent + step) : Math.max(goal, p.consent - step);
    const resist = clamp(p.resist + resistDaily(next, p) / DAY, 0, next.countries[p.from] ? 100 : 95);
    p = startRevolt(next, { ...p, consent, resist });
    next = put({ ...next, countries }, p);
    for (const id of short) next = moveShare(next, p.from, id, JOINT.unpaid / DAY);
    if (p.guard > 0 || p.garrison > 0) if ((next.day + key.charCodeAt(0)) % DAY === 0) ({ state: next, p } = manGuard(next, p));
    // İsyanın günü
    if (p.revolt && next.day >= p.revolt) {
      const back = revoltShare(next, p);
      const q: Province = { ...p, revolt: 0, resist: back ? PROVINCE.after.freed : PROVINCE.after.held, last: { day: next.day, held: back === 0, share: back } };
      next = put(next, q);
      if (back) next = release(next, q, back, 'freed');
      continue;
    }
    if (p.offer) {
      if (!isHuman(next, p.to) && wouldSell(p)) { next = answerOffer(next, p.to, key, true); continue; }
      if (next.day >= p.offer.until) next = answerOffer(next, p.to, key, false);
    }
    if (!next.personalities) continue;
    const turn = next.day + key.charCodeAt(0) + key.charCodeAt(4) * 7;
    if (!isHuman(next, p.to) && turn % DAY === 0) next = aiGovern(next, next.provinces![key]);
    if (p.vassal && turn % DAY === 0 && jointOf(next, p.from)) {
      for (const [id] of holders(next, p.from)) if (id !== p.to && next.countries[id] && !isHuman(next, id)) next = voteJoint(next, p.from, id, aiVote(next, next.provinces![key], id));
      next = voteJoint(next, p.from, p.to, {}); // paylar değiştiyse sonuç da değişir
    }
    if (next.countries[p.from] && !isHuman(next, p.from) && (p.revolt ? p.revolt - next.day <= 8 : turn % 36 === 12)) next = aiResist(next, next.provinces![key]);
  }
  return next;
}

/** Ülkenin bağlı yönetimlerden bir saatlik kazancı ve kaybı; hazine tahminiyle aynı hesap. */
export function provinceFlow(state: GameState, id: string): { gain: number; loss: number } {
  let gain = 0, loss = 0;
  for (const p of provincesOf(state, id)) {
    gain += provinceTax(state, p);
    loss += (guardPay(state, p) * (p.vassal ? partOf(state, p.from, id) : 100)) / 100 + ((p.pressed ?? 0) > state.day ? worldLoss(state, p) : 0);
  }
  for (const v in state.joint ?? {}) { const j = state.joint![v], p = state.provinces?.[provinceKey(v, j.lead)]; if (p && j.lead !== id && id in j.shares) loss += (guardPay(state, p) * j.shares[id]) / 100; }
  return { gain, loss };
}
