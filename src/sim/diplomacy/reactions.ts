// Bir savaş ilanına dünyanın tepkisi. Kural herkese aynıdır ve şans içermez: oyuncu savaştan önce bu listeyi görür,
// yapay zekâ saldırmadan önce aynı hesaba bakar, savaş ilan edilince de aynı liste uygulanır.
import { STRAITS } from '../../data/trade';
import { tx } from '../../i18n';
import { logForPlayer } from '../log';
import { isNeighbor, MIN_NAVY_FOR_OVERSEAS, strength } from '../military/forces';
import { syncInventory } from '../military/inventory';
import { landingRoute, landRoute } from '../military/route';
import { coalitionAgainst, COALITION_JOINERS, truceUntil } from '../military/strategy';
import { manpowerTotal } from '../military/units';
import { isAtWar, warKey, warsOf } from '../military/war';
import { isHuman } from '../seats';
import { countryLogistics, ensureLogistics } from '../sru/logistics';
import { copyTable } from '../table';
import { GOOD_IDS } from '../trade/goods';
import { needFrom } from '../trade/network';
import { liftRestriction, relianceOn, restrictExport, restrictionBlock } from '../trade/restrictions';
import { canControl, closeBlock, closeStrait, openStrait, straitNeed } from '../trade/straits';
import type { Country, Forces, GameState, GoodId, StraitId, TreatyType, War, WarReaction, WarReactionLevel } from '../types';
import { BLOC_DEFENDERS, defenseBlocAlliesOf, withoutBlocMember } from './actions';
import { alliesIndex } from './effects';
import { adjustCredibility } from './geopolitics';
import { adjustRelation, getRelation, hasTreaty, isSanctioning, treatyKey } from './relations';
import { imposeSanction, liftSanction } from './treaties';

/** En ağırdan en hafife. */
export const REACTION_LEVELS: readonly WarReactionLevel[] = ['join', 'strait', 'arms', 'sanction', 'trade', 'condemn'];
export type ReactionTie = 'alliance' | 'guarantee' | 'bloc' | 'vassal' | 'coalition' | 'friend';
/** Sözü olduğu hâlde savaşa neden girmediği. */
export type ReactionHold = 'weak' | 'far' | 'pact' | 'truce' | 'busy' | 'tired' | 'fond' | 'full';
export interface Reaction {
  id: string;
  level: WarReactionLevel;
  tie: ReactionTie;
  hold?: ReactionHold;
  strait?: StraitId;
  late?: boolean; // cephe LATE_FRONT'u geçerse savaşa girer
}

export const MAX_JOINERS = 5; // saldırgan en çok bu kadar müttefikle aynı anda savaşır
const MAX_ARMS = 3;
export const LATE_FRONT = 50;
export const JOIN_RATIO = 0.5; // saldıranın gücüne oranı
const NEAR_JOIN_RATIO = 0.35; // saldıranın komşusuysa
const LATE_RATIO = 0.3;
export const FOND = 40; // saldıranla ilişkisi buna varan söz sahibi savaşa girmez
export const FRIEND = 35; // sözü olmayan ülke savunanla ilişkisi buna varınca tepki verir
const CLOSE_FRIEND = 48;
const ECON_STRONG = 0.45; // yaptırımı göze alan ekonominin saldıranınkine oranı
const RELIANT = 0.25; // ihtiyacının bu kadarını saldırandan alan ülke yaptırıma katlanamaz
const STRAIT_NEED = 0.02;
const MIN_CUT = 0.01;
const FEARED = 35; // tehdit algısı bunu aşan saldırgana dostlar bir basamak sert davranır
export const AFTERMATH_DAYS = 120; // ülke haritadan silinir ya da uydu olursa önlemler bu kadar daha sürer
const ARMS_SHARE = 0.05;
const ARMS_AMMO = 15;
export const CONDEMN_RELATION = -12;
const CONDEMN_CREDIBILITY = -1;
const TRADE_RELATION = -15;
const ECON_TREATIES: readonly TreatyType[] = ['trade', 'customsUnion', 'energyPact', 'investment', 'creditLine', 'researchPact'];
const STRAIT_IDS = Object.keys(STRAITS) as StraitId[];

const nameOf = (state: GameState, id: string) => state.countries[id]?.name ?? id;
const power = (state: GameState, id: string) => strength(state.countries[id], state.customModels);

/** Savunana sözü olanlar: müttefik, garantör, savunma bloğu üyesi, bağlı olduğu güç ve saldırgana karşı kurulmuş koalisyon. */
function bound(state: GameState, attacker: string, defender: string, intervention: boolean): Map<string, ReactionTie> {
  const out = new Map<string, ReactionTie>();
  const add = (id: string | null | undefined, tie: ReactionTie) => { if (id && id !== attacker && id !== defender && state.countries[id] && !out.has(id)) out.set(id, tie); };
  for (const ally of alliesIndex(state)[defender] ?? []) add(ally, 'alliance');
  for (const key in state.guarantees) if (state.guarantees[key].target === defender) add(state.guarantees[key].guarantor, 'guarantee');
  add(state.countries[defender]?.overlordId, 'vassal');
  if (intervention) return out;
  // Kendi savunma paktının üyesine saldıran paktın dışında kalır; kalan üyeler savunanı korur
  const blocs = withoutBlocMember(state.blocs, attacker, (b) => b.kind === 'defense' && b.members.includes(defender));
  for (const m of defenseBlocAlliesOf({ ...state, blocs }, defender, attacker).slice(0, BLOC_DEFENDERS)) add(m, 'bloc');
  for (const m of coalitionAgainst(state, attacker)?.members.slice(0, COALITION_JOINERS) ?? []) add(m, 'coalition');
  return out;
}

/** Saldıranın yanında duran ya da ona karşı zaten savaşan ülke tepki vermez. */
const aside = (state: GameState, id: string, attacker: string) =>
  hasTreaty(state, id, attacker, 'alliance') || isAtWar(state, id, attacker) || state.countries[id].overlordId === attacker || state.countries[attacker].overlordId === id;

function reaches(state: GameState, id: string, attacker: string): boolean {
  if (landRoute(state, id, attacker)) return true;
  const [me, him] = [state.countries[id], state.countries[attacker]];
  return (me.forces.navy ?? 0) >= MIN_NAVY_FOR_OVERSEAS && ((me.coastal && him.coastal) || landingRoute(state, id, attacker) !== null);
}

/** Sözü olan ülkeyi savaştan alıkoyan ilk neden; yoksa null. `pressed`: savunan çöküyor. */
function holdOf(state: GameState, id: string, attacker: string, pressed: boolean): ReactionHold | null {
  const c = state.countries[id];
  if (hasTreaty(state, id, attacker, 'nonAggression')) return 'pact';
  if (truceUntil(state, id, attacker) > state.day) return 'truce';
  if (getRelation(state, id, attacker) >= FOND) return 'fond';
  if (!reaches(state, id, attacker)) return 'far';
  if (warsOf(state, id).length >= (pressed ? 3 : 2)) return 'busy';
  if ((c.warExhaustion ?? 0) >= 50 || c.stability < 30) return 'tired';
  const need = pressed ? LATE_RATIO : isNeighbor(state, id, attacker) ? NEAR_JOIN_RATIO : JOIN_RATIO;
  return (c.demilitarizedUntil ?? 0) > state.day || power(state, id) < need * power(state, attacker) ? 'weak' : null;
}

/** Saldırana sattığı, onun en çok muhtaç olduğu kesilebilir mal. */
function cutGood(state: GameState, by: string, target: string): GoodId | null {
  let best: GoodId | null = null, most = MIN_CUT;
  for (const good of GOOD_IDS) {
    const need = needFrom(state, target, by, good);
    if (need > most && !restrictionBlock(state, by, target, good)) { most = need; best = good; }
  }
  return best;
}
const econTies = (state: GameState, a: string, b: string) => ECON_TREATIES.filter((t) => hasTreaty(state, a, b, t));
export const canCut = (state: GameState, by: string, target: string) => econTies(state, by, target).length > 0 || cutGood(state, by, target) !== null;

/** Saldırana kapatılabilecek, onun en çok muhtaç olduğu boğaz. */
export function straitAgainst(state: GameState, by: string, target: string): StraitId | undefined {
  return STRAIT_IDS.filter((s) => canControl(state, s, by) && !closeBlock(state, s, by, target))
    .map((s) => ({ s, need: straitNeed(state, target, s).need }))
    .filter((x) => x.need >= STRAIT_NEED)
    .sort((a, b) => b.need - a.need)[0]?.s;
}

/** Savaşa girmeyen ülkenin gücünün yettiği en ağır önlem. */
function measure(state: GameState, id: string, attacker: string, tie: ReactionTie, hold?: ReactionHold): Pick<Reaction, 'level' | 'strait'> {
  const c = state.countries[id], foe = state.countries[attacker];
  const mild = (): Pick<Reaction, 'level'> => ({ level: canCut(state, id, attacker) ? 'trade' : 'condemn' });
  if (hold === 'pact' || hold === 'truce' || hold === 'fond') return mild(); // sana verdiği söz ya da dostluğu sertleşmesini önler
  const strong = c.gdp >= ECON_STRONG * foe.gdp && relianceOn(state, id, attacker) < RELIANT;
  const friend = tie === 'friend';
  const keen = !friend || getRelation(state, id, attacker) < 0 || (foe.threat ?? 0) >= FEARED;
  if (keen) {
    const strait = straitAgainst(state, id, attacker);
    if (strait) return { level: 'strait', strait };
  }
  if (!friend && (hold === 'far' || hold === 'busy' || hold === 'full') && power(state, id) >= JOIN_RATIO * power(state, attacker)) return { level: 'arms' };
  if (strong && keen && !isSanctioning(state, id, attacker)) return { level: 'sanction' };
  return mild();
}

const RANK = (l: WarReactionLevel) => REACTION_LEVELS.indexOf(l);

/** Söz sahiplerinden savaşa girecekler; yapay zekânın her gün baktığı kısa hesap. */
export function joinersOf(state: GameState, attacker: string, defender: string, intervention = false, pressed = false): { joins: string[]; held: Map<string, { tie: ReactionTie; hold: ReactionHold }>; ties: Map<string, ReactionTie> } {
  const ties = bound(state, attacker, defender, intervention), held = new Map<string, { tie: ReactionTie; hold: ReactionHold }>(), able: string[] = [];
  if (!state.countries[attacker] || !state.countries[defender]) return { joins: [], held, ties };
  for (const [id, tie] of ties) {
    if (aside(state, id, attacker)) { ties.delete(id); continue; }
    const hold = holdOf(state, id, attacker, pressed);
    if (hold) held.set(id, { tie, hold }); else able.push(id);
  }
  const near = state.neighbors[attacker] ?? [];
  able.sort((x, y) => Number(near.includes(y)) - Number(near.includes(x)) || power(state, y) - power(state, x) || (x < y ? -1 : 1));
  for (const id of able.slice(MAX_JOINERS)) held.set(id, { tie: ties.get(id)!, hold: 'full' });
  return { joins: able.slice(0, MAX_JOINERS), held, ties };
}

/** `attacker`, `defender` ülkesine saldırırsa kim ne yapar? En ağır tepki önce gelir. */
export function warReactions(state: GameState, attacker: string, defender: string, intervention = false): Reaction[] {
  const { joins, held, ties } = joinersOf(state, attacker, defender, intervention);
  const out: Reaction[] = joins.map((id) => ({ id, level: 'join', tie: ties.get(id)! }));
  if (intervention) return out;
  for (const [id, { tie, hold }] of held) {
    const late = (hold === 'weak' || hold === 'busy') && joins.length < MAX_JOINERS && holdOf(state, id, attacker, true) === null;
    out.push({ id, tie, hold, ...measure(state, id, attacker, tie, hold), ...(late ? { late } : {}) });
  }
  // Başkasına saldırmakta olan ülkeyi, söz verenler dışında kimse savunmaz
  const guilty = Object.values(state.wars).some((w) => w.attacker === defender && !w.allyOf && w.defender !== attacker);
  if (!guilty) {
    const feared = (state.countries[attacker].threat ?? 0) >= FEARED;
    for (const id in state.countries) {
      if (id === attacker || id === defender || ties.has(id) || aside(state, id, attacker) || state.countries[id].overlordId) continue;
      const warmth = getRelation(state, id, defender);
      if (warmth < FRIEND || getRelation(state, id, attacker) >= warmth) continue;
      const pact = hasTreaty(state, id, attacker, 'nonAggression');
      out.push({ id, tie: 'friend', ...(warmth >= CLOSE_FRIEND || feared || econTies(state, id, defender).length > 0 ? measure(state, id, attacker, 'friend', pact ? 'pact' : undefined) : { level: 'condemn' as const }) });
    }
  }
  const order = (a: Reaction, b: Reaction) => RANK(a.level) - RANK(b.level) || power(state, b.id) - power(state, a.id) || (a.id < b.id ? -1 : 1);
  // Silahı en güçlü birkaç ülke gönderir, ötekiler yaptırımla yetinir
  for (const r of out.filter((x) => x.level === 'arms').sort(order).slice(MAX_ARMS)) r.level = isSanctioning(state, r.id, attacker) ? (canCut(state, r.id, attacker) ? 'trade' : 'condemn') : 'sanction';
  return out.sort(order);
}

const WORLD_ARMS = 3;
/** İşgal altındaki ülkeye silah gönderecek en güçlü tarafsızlar. */
export function worldAid(state: GameState, attacker: string, defender: string): string[] {
  return Object.keys(state.countries)
    .filter((id) => id !== attacker && id !== defender && !isHuman(state, id) && !state.countries[id].overlordId && !aside(state, id, attacker) && warsOf(state, id).length === 0 && !hasTreaty(state, id, attacker, 'nonAggression') && getRelation(state, id, attacker) < FOND && getRelation(state, id, defender) > -FRIEND)
    .sort((a, b) => power(state, b) - power(state, a) || (a < b ? -1 : 1))
    .slice(0, WORLD_ARMS);
}

const PRICE_CAP = 0.5;
/** Savaşa girmeyenlerin önlemleri saldıranın gereken üstünlüğünü kaç katına çıkarır: ona mal satanın yaptırımı ve kapanan boğaz ağır basar. */
export function reactionPrice(state: GameState, attacker: string, defender: string): number {
  let price = 0;
  for (const r of warReactions(state, attacker, defender)) {
    if (r.level === 'arms') price += 0.05;
    if (r.level === 'strait') price += straitNeed(state, attacker, r.strait!).need;
    if (r.level === 'arms' || r.level === 'sanction') price += relianceOn(state, attacker, r.id);
    else if (r.level === 'trade') price += relianceOn(state, attacker, r.id) / 2;
    if (r.late) price += 0.05;
  }
  return 1 + Math.min(PRICE_CAP, price);
}

/** Silah gönderenin ordusundan savunana geçen birlikler ve cephane. */
function sendArms(state: GameState, from: string, to: string): GameState {
  const a = state.countries[from], b = state.countries[to];
  const gift = { armor: Math.floor(a.forces.armor * ARMS_SHARE), air: Math.floor(a.forces.air * ARMS_SHARE), drones: Math.floor(a.forces.drones * ARMS_SHARE) };
  const move = (c: Country, sign: number): Country => {
    const forces: Forces = { ...c.forces, armor: c.forces.armor + sign * gift.armor, air: c.forces.air + sign * gift.air, drones: c.forces.drones + sign * gift.drones };
    return syncInventory({ ...c, forces, troops: manpowerTotal(forces) }, state.customModels);
  };
  const next = ensureLogistics({ ...state, countries: { ...state.countries, [from]: move(a, -1), [to]: move(b, 1) } });
  const log = countryLogistics(next, to);
  return { ...next, logistics: { ...next.logistics!, byCountry: { ...next.logistics!.byCountry, [to]: { ...log, ammoDays: log.ammoDays + ARMS_AMMO } } } };
}

/** Savaşa girmeyen ülkenin önlemini uygular; geri alınabilmesi için ne yaptığını döndürür. */
export function applyMeasure(state: GameState, r: Pick<Reaction, 'id' | 'level' | 'strait'>, attacker: string, defender: string): { state: GameState; done: WarReaction } {
  const { id, level } = r, done: WarReaction = { level };
  let next = state;
  if (level === 'condemn') {
    next = adjustCredibility(adjustRelation(next, id, attacker, CONDEMN_RELATION), attacker, CONDEMN_CREDIBILITY);
    return { state: logForPlayer(next, [id, attacker], (me) => (me === id ? tx`${nameOf(state, attacker)} saldırısını kınadın` : tx`${nameOf(state, id)} saldırını kınadı`)), done };
  }
  if (level === 'strait' && r.strait) {
    next = closeStrait(next, r.strait, id, attacker);
    if (next !== state) done.strait = r.strait;
    return { state: next, done };
  }
  if (level === 'arms') {
    next = sendArms(next, id, defender);
    next = logForPlayer(next, [id, attacker, defender], tx`${nameOf(state, id)}, ${nameOf(state, defender)} ülkesine silah ve cephane gönderdi`);
  }
  if (level === 'arms' || level === 'sanction') {
    if (!isSanctioning(next, id, attacker)) { next = imposeSanction(next, id, attacker); done.sanction = true; }
    return { state: next, done };
  }
  // Ticareti kesme: ekonomik anlaşmalar biter, en çok muhtaç olunan mal satılmaz
  const good = cutGood(next, id, attacker), dropped = econTies(next, id, attacker);
  if (dropped.length) {
    const treaties = copyTable(next.treaties);
    for (const t of dropped) delete treaties[treatyKey(t, id, attacker)];
    next = { ...next, treaties };
  }
  if (good) { const cut = restrictExport(next, id, attacker, good); if (cut !== next) { next = cut; done.good = good; } }
  if (!done.good) next = adjustRelation(next, id, attacker, TRADE_RELATION);
  return { state: logForPlayer(next, [id, attacker], (me) => (me === id ? tx`${nameOf(state, attacker)} ile ticareti kestin` : tx`${nameOf(state, id)} seninle ticareti kesti`)), done };
}

/** Tepkiyi, savaş bitince geri alınmak üzere kaydeder. */
export function recordReaction(state: GameState, attacker: string, defender: string, id: string, done: WarReaction): GameState {
  const key = warKey(attacker, defender), old = state.warReactions?.[key];
  return { ...state, warReactions: { ...state.warReactions, [key]: { attacker, defender, since: old?.since ?? state.day, by: { ...old?.by, [id]: done } } } };
}

/** Savaşa girmeyenlerin önlemlerini uygular (girenleri savaş ilanı işler). İnsan oyuncuya sorulur, onun yerine karar verilmez. */
export function applyReactions(state: GameState, list: readonly Reaction[], attacker: string, defender: string): GameState {
  let next = state;
  for (const r of list) {
    if (isHuman(state, r.id)) continue;
    if (r.level === 'join') { next = recordReaction(next, attacker, defender, r.id, { level: 'join' }); continue; }
    const { state: after, done } = applyMeasure(next, r, attacker, defender);
    next = recordReaction(after, attacker, defender, r.id, r.late ? { ...done, late: true } : done);
  }
  return next;
}

/** Önlemi kaldırır; aynı ülkenin saldırgana karşı süren başka bir savaş için aldığı önlem kalır. */
function undo(state: GameState, id: string, attacker: string, done: WarReaction): GameState {
  const others = Object.values(state.warReactions ?? {}).filter((r) => r.attacker === attacker && id in r.by).map((r) => r.by[id]);
  let next = state;
  if (done.strait && !others.some((o) => o.strait === done.strait)) next = openStrait(next, done.strait, id, attacker);
  if (done.sanction && !others.some((o) => o.sanction)) next = liftSanction(next, id, attacker);
  if (done.good && !others.some((o) => o.good === done.good)) next = liftRestriction(next, id, attacker, done.good);
  return next;
}

/**
 * Günlük adım: savaş barışla bitince önlemler hemen kalkar, savunan ilhak edildiyse ya da uydu olduysa AFTERMATH_DAYS daha
 * sürer. Cephe LATE_FRONT'u geçince çekimser müttefikler savaşa girer (`join`, savaş ilanının müttefik katma adımıdır).
 */
export function stepReactions(state: GameState, join: (s: GameState, attacker: string, defender: string, ally: string, tie: ReactionTie) => GameState): GameState {
  let next = state;
  for (const [key, rec] of Object.entries(state.warReactions ?? {})) {
    const { attacker, defender } = rec, war: War | undefined = next.wars[key];
    if (war && war.attacker === attacker) {
      if (war.control < LATE_FRONT) continue;
      for (const [id, done] of Object.entries(rec.by)) {
        if (!done.late || !next.countries[id]) continue;
        const { late: _late, ...rest } = done;
        const goes = !aside(next, id, attacker) && holdOf(next, id, attacker, true) === null;
        next = recordReaction(next, attacker, defender, id, goes ? { ...rest, level: 'join' } : rest);
        if (goes) next = join(next, attacker, defender, id, bound(next, attacker, defender, false).get(id) ?? 'alliance');
      }
      continue;
    }
    const conquered = !next.countries[defender] ? next.annexed[defender] === attacker : next.countries[defender].overlordId === attacker;
    const until = rec.until ?? (conquered && next.countries[attacker] ? next.day + AFTERMATH_DAYS : next.day);
    if (until > next.day) {
      if (rec.until === undefined) next = { ...next, warReactions: { ...next.warReactions, [key]: { ...rec, until } } };
      continue;
    }
    const { [key]: _over, ...rest } = next.warReactions!;
    next = { ...next, warReactions: rest };
    if (next.countries[attacker]) for (const [id, done] of Object.entries(rec.by)) if (next.countries[id] && !isAtWar(next, id, attacker)) next = undo(next, id, attacker, done);
  }
  return next;
}
