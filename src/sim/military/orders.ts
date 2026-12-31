import { hash01 } from '../personality';
import type { Forces, FrontOrder, FrontStance, GameState, UnitType, War, WarRound } from '../types';
import { tx } from '../../i18n';
import { frontBranchForces } from './groups';
import { UNITS } from './units';

/**
 * Cephe emirleri. İki taraf her sezon günü birbirinden habersiz birer emir seçer; her emir ikisini yener, ikisine yenilir.
 * Savaşta zar yoktur: güç, ikmal, arazi, ordunun yapısı ve emirler sonucu belirler. Bilinmeyen tek şey rakibin emridir.
 */
export const ORDER_IDS: readonly FrontOrder[] = ['breach', 'flank', 'hold', 'counter', 'raid'];
export const ROUND_DAYS = 24; // bir sezon günü
export const ORDER_EDGE = 0.75; // emri yenen tarafın log2 güç üstünlüğü: yaklaşık 1,7 kat güce denk
export const LOST_ADVANCE = 0; // emri yenilen taraf o gün üstün olsa bile bu hızla ilerler
export const APT_EDGE = 0.25; // emre tam uyan ordunun log2 katkısı
export const REPEAT_EDGE = 0.12; // aynı emri üst üste vermenin her sefer büyüyen bedeli
export const REPEAT_MAX = 3;
export const RAID_LOSS = 5; // tutan baskının rakipten götürdüğü cephane ve yakıt (gün)
const MEMORY = 8;

interface OrderDef { label: string; beats: readonly [FrontOrder, FrontOrder]; stance: FrontStance; speed: number; casualty: number; needs: Partial<Record<UnitType, number>> }
export const ORDERS: Record<FrontOrder, OrderDef> = {
  breach: { label: tx('Yarma'), beats: ['flank', 'raid'], stance: 'assault', speed: 1.2, casualty: 1.25, needs: { armor: 0.7, air: 0.3 } },
  flank: { label: tx('Kuşatma'), beats: ['hold', 'raid'], stance: 'balanced', speed: 1.1, casualty: 1, needs: { armor: 0.5, drones: 0.5 } },
  hold: { label: tx('Savunma'), beats: ['breach', 'counter'], stance: 'defense', speed: 0.8, casualty: 0.75, needs: { infantry: 1 } },
  counter: { label: tx('Karşı taarruz'), beats: ['breach', 'flank'], stance: 'balanced', speed: 1, casualty: 1, needs: { infantry: 0.4, armor: 0.3, air: 0.3 } },
  raid: { label: tx('İkmal baskını'), beats: ['hold', 'counter'], stance: 'balanced', speed: 0.9, casualty: 0.9, needs: { air: 0.5, drones: 0.5 } },
};
/** 1: a kazanır, −1: b kazanır, 0: berabere. */
export const duel = (a: FrontOrder, b: FrontOrder): -1 | 0 | 1 => (ORDERS[a].beats.includes(b) ? 1 : ORDERS[b].beats.includes(a) ? -1 : 0);

/** Günün emrinin ilerlemeye etkisi: cephe, emri yenilen tarafın lehine kayıyorsa kesilir. `push` > 0: a ilerliyor. */
/** Dört kat güçlü taraf, emri yenilse de yarı hızla ilerler: ordusu çökmüş ülke yalnız doğru emirle cepheyi tutamaz. */
export const CRUSHING = 2, CRUSH_ADVANCE = 0.5; // log2 güç oranı
export const orderAdvance = (win: -1 | 0 | 1, push: number, ratio = 0): number => (win * push < 0 ? (Math.abs(ratio) >= CRUSHING ? CRUSH_ADVANCE : LOST_ADVANCE) : 1);

/**
 * Karşı hücum: gerideki taraf günün emrini yenerse cephe ona doğru geri döner. Üst üste yendikçe hızlanır; öndeki belirgin
 * üstünse azalır, dört kat üstünse olmaz; öndekinin bu sezon kurduğu depolar da keser. Sınırın ötesine geçirmez.
 */
export const RECOIL = { from: 10, base: 13, step: 7, max: 27, depot: 0.2 } as const;
/** Karşı hücumun günlük puanı (≥ 0). `depth`: kaybedilen toprak, `ratio`: gerideki tarafın log2 güç üstünlüğü. */
export function recoil(depth: number, run: number, ratio: number, depots: number): number {
  if (depth < RECOIL.from) return 0;
  return Math.min(RECOIL.max, RECOIL.base + RECOIL.step * (run - 1)) * Math.max(0, Math.min(1, 1 + ratio / CRUSHING)) * (1 - RECOIL.depot * Math.min(2, depots));
}
/** Bu taraf bir sonraki emri yenerse kaçıncı gün üst üste yenmiş olur. */
export const nextRun = (war: War | undefined, win: -1 | 0 | 1): number => (win && war?.round?.win === win ? (war.round.run ?? 1) + 1 : 1);

const TYPICAL: Record<UnitType, number> = { infantry: 0.33, armor: 0.29, air: 0.28, navy: 0, drones: 0.1 }; // olağan bir ordunun güç payları

/** Ordunun yapısı emre ne kadar uyuyor: −1…+1 (0 = olağan ordu). */
export function aptitude(order: FrontOrder, forces: Forces): number {
  const p = (u: UnitType) => (forces[u] ?? 0) * UNITS[u].powerPerUnit;
  const total = p('infantry') + p('armor') + p('air') + p('drones');
  if (total <= 0) return 0;
  let score = 0;
  for (const u in ORDERS[order].needs) score += ORDERS[order].needs[u as UnitType]! * (p(u as UnitType) / total / TYPICAL[u as UnitType]);
  return Math.max(-1, Math.min(1, score - 1));
}

const roundNo = (day: number) => Math.floor(day / ROUND_DAYS);
const sideOf = (war: War, id: string): 'a' | 'd' => (war.attacker === id ? 'a' : 'd');
const pastOf = (war: War, side: 'a' | 'd'): FrontOrder[] => (war.past ?? []).map((x) => x[side === 'a' ? 0 : 1]);
/** Bu emir şimdiye kadar kaç kez üst üste verildi. */
export function repeats(war: War, id: string, order: FrontOrder): number {
  const L = pastOf(war, sideOf(war, id));
  let n = 0;
  while (n < REPEAT_MAX && L[L.length - 1 - n] === order) n++;
  return n;
}
const frontForces = (state: GameState, war: War, id: string): Forces => {
  const enemy = war.attacker === id ? war.defender : war.attacker;
  const sent = state.deployments[`${id}>${enemy}`] ?? 0;
  return frontBranchForces(state, id, enemy, sent > 0 ? sent : (state.countries[id]?.troops ?? 0)).forces;
};
/** Emrin rakibin emrinden bağımsız log2 katkısı. */
export const orderFit = (state: GameState, war: War, id: string, order: FrontOrder): number =>
  APT_EDGE * aptitude(order, frontForces(state, war, id)) - REPEAT_EDGE * repeats(war, id, order);

export type OrderCue = 'armor' | 'air' | 'drones' | 'infantry' | 'ahead' | 'behind' | 'supply' | 'bold' | 'calm';
const HABIT = 0.6; // görünür nedenlerin emir seçimindeki ağırlığı
const READING = 0.35; // rakibin geçmiş emirlerine karşılık aramanın ağırlığı
/**
 * Bir ülkenin hangi emre yatkın olduğu ve nedenleri: ordusunun yapısı, cephedeki durumu, ikmali, karakteri. Hepsi herkesçe
 * görülür; rakibin emrini tahmin etmek isteyen oyuncu bunlara bakar.
 */
export function orderLeanings(state: GameState, war: War, id: string): { order: FrontOrder; lean: number; cues: OrderCue[] }[] {
  const f = frontForces(state, war, id), p = (u: UnitType) => (f[u] ?? 0) * UNITS[u].powerPerUnit;
  const total = Math.max(1, p('infantry') + p('armor') + p('air') + p('drones'));
  const rich = (['armor', 'air', 'drones', 'infantry'] as const).map((u) => ({ u, n: p(u) / total / TYPICAL[u] })).sort((a, b) => b.n - a.n)[0];
  const adv = war.attacker === id ? war.control : -war.control, log = state.logistics?.byCountry[id];
  const low = !!log && Math.min(log.ammoDays, log.fuelDays) < 40, huy = state.personalities?.[id];
  return ORDER_IDS.map((order) => {
    const cues: OrderCue[] = [];
    let lean = 0.7 * aptitude(order, f);
    const add = (cue: OrderCue, n: number) => { lean += n; cues.push(cue); };
    if (rich.n > 1.15 && (ORDERS[order].needs[rich.u] ?? 0) >= 0.5) cues.push(rich.u);
    if (adv > 15 && !low && (order === 'breach' || order === 'flank')) add('ahead', order === 'breach' ? 0.6 : 0.3);
    if (adv < -10 && (order === 'hold' || order === 'counter')) add('behind', order === 'counter' ? 0.6 : 0.3);
    if (low && order === 'hold') add('supply', 0.9);
    if (huy === 'expansionist' && order === 'breach') add('bold', 0.5);
    if ((huy === 'pacifist' || huy === 'mercantile') && (order === 'hold' || order === 'raid')) add('calm', order === (huy === 'pacifist' ? 'hold' : 'raid') ? 0.5 : 0.15);
    return { order, lean: lean - 0.7 * repeats(war, id, order), cues };
  });
}

/** Kurmayın seçimi: yatkınlıklarına ve rakibin geçmiş emirlerine göre. Rakibin bekleyen emrine bakmaz. */
function chooseOrder(state: GameState, key: string, war: War, id: string, round: number): FrontOrder {
  const enemy = war.attacker === id ? war.defender : war.attacker;
  const seen = pastOf(war, sideOf(war, enemy));
  const guess = ORDER_IDS.map((o) => 0.6 + seen.filter((x) => x === o).length);
  const sum = guess.reduce((a, b) => a + b, 0);
  const w = orderLeanings(state, war, id).map(({ order, lean }) => Math.exp((HABIT * lean + READING * ORDER_IDS.reduce((n, e, i) => n + (guess[i] / sum) * duel(order, e), 0)) / 0.18));
  let x = hash01(state.fortune?.seed ?? 1, `${key}:${war.since}:${round}:${id}`) * w.reduce((a, b) => a + b, 0);
  return ORDER_IDS[Math.max(0, w.findIndex((v) => (x -= v) < 0))];
}

/** Tarafın bir sonraki emri: verilmişse o, verilmemişse kurmayın bugünkü seçimi. */
export function plannedOrder(state: GameState, key: string, id: string): FrontOrder | null {
  const war = state.wars[key];
  if (!war || (war.attacker !== id && war.defender !== id)) return null;
  return war.next?.[sideOf(war, id)] ?? chooseOrder(state, key, war, id, war.round ? roundNo(war.round.day) + 1 : 0);
}

export function giveOrder(state: GameState, key: string, id: string, order: FrontOrder | null): GameState {
  const war = state.wars[key];
  if (!war || (war.attacker !== id && war.defender !== id)) return state;
  const next = { ...war.next, [sideOf(war, id)]: order ?? undefined };
  return { ...state, wars: { ...state.wars, [key]: { ...war, next } } };
}

/** Yeni sezon gününde iki emri açar ve o günün üstünlüğünü hesaplar; gün değişmediyse savaşı olduğu gibi döndürür. */
export function lockOrders(state: GameState, key: string, war: War): War {
  if (war.round && roundNo(war.round.day) === roundNo(state.day)) return war;
  const a = plannedOrder(state, key, war.attacker)!, d = plannedOrder(state, key, war.defender)!;
  const win = duel(a, d);
  const edge = ORDER_EDGE * win + orderFit(state, war, war.attacker, a) - orderFit(state, war, war.defender, d);
  const round: WarRound = { a, d, win, edge, day: state.day, run: win ? nextRun(war, win) : 0 };
  const { next: _next, spied: _spied, morale: _morale, twist: _twist, ...rest } = war as War & { morale?: number; twist?: unknown };
  return { ...rest, round, past: [...(war.past ?? []), [a, d] as [FrontOrder, FrontOrder]].slice(-MEMORY), attackerStance: ORDERS[a].stance, defenderStance: ORDERS[d].stance };
}

/** Tutan ikmal baskını rakibin cephane ve yakıt stokunu bir defalık düşürür. */
export function raidStock(state: GameState, war: War): GameState {
  const r = war.round;
  if (!r || !r.win || (r.win > 0 ? r.a : r.d) !== 'raid') return state;
  const id = r.win > 0 ? war.defender : war.attacker, log = state.logistics?.byCountry[id];
  if (!log) return state;
  return { ...state, logistics: { ...state.logistics!, byCountry: { ...state.logistics!.byCountry, [id]: { ...log, ammoDays: Math.max(0, log.ammoDays - RAID_LOSS), fuelDays: Math.max(0, log.fuelDays - RAID_LOSS) } } } };
}
