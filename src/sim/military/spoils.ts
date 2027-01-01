import { hasTreaty, pairKey } from '../diplomacy/relations';
import type { GameState, War } from '../types';
import { strength } from './forces';
import { JOINT } from './joint';

/**
 * Paylaşım masası: birlikte yenilen ülkede kimin ne kadar katkısı olduğu. Hesap savaş kaydından çıkar ve herkes için aynıdır.
 * Katkı üç ölçünün payıdır: rakibe verdirilen kayıp, ilerlenen toprak, cephedeki güç.
 */
export const WEIGHT = { loss: 0.5, front: 0.3, power: 0.2 } as const;
export interface Contribution { id: string; loss: number; front: number; power: number; raw: number; share: number }

const sideOf = (w: War, id: string): 'a' | 'd' => (w.attacker === id ? 'a' : 'd');
/** Anlaşmayı kuran: müttefikini çağıran ülke. Anlaşma yoksa kendisi. */
export const baseOf = (state: GameState, winner: string, enemy: string): string => {
  const lead = state.wars[pairKey(winner, enemy)]?.pact?.lead;
  return lead && state.countries[lead] && pairKey(lead, enemy) in state.wars ? lead : winner;
};
/** `enemy`ye karşı aynı safta savaşanlar. */
export function coalitionOf(state: GameState, winner: string, enemy: string): string[] {
  if (!(pairKey(winner, enemy) in state.wars)) return [];
  const base = baseOf(state, winner, enemy), out = new Set([winner]);
  for (const k in state.wars) {
    const w = state.wars[k], x = w.attacker === enemy ? w.defender : w.defender === enemy ? w.attacker : '';
    if (!x || !state.countries[x] || state.countries[x].overlordId) continue;
    if (x === base || w.pact?.lead === base || hasTreaty(state, winner, x, 'alliance')) out.add(x);
  }
  return [...out].sort();
}
/** Payları tam sayıya indirir; toplam `total` eder, küsurat en büyük artandan dağılır. */
export function apportion(raw: readonly number[], total: number): number[] {
  const sum = raw.reduce((a, b) => a + b, 0);
  if (sum <= 0) return raw.map((_, i) => (i ? 0 : total));
  const exact = raw.map((x) => (x / sum) * total), out = exact.map(Math.floor);
  const order = exact.map((x, i) => [x - out[i], i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let i = 0, left = total - out.reduce((a, b) => a + b, 0); i < left; i++) out[order[i][1]]++;
  return out;
}

/** Katkılar ve paylar, büyükten küçüğe. Payı olmayan ortak da listede durur. */
export function contributions(state: GameState, winner: string, enemy: string): Contribution[] {
  const ids = coalitionOf(state, winner, enemy);
  const L = ids.map((id) => {
    const w = state.wars[pairKey(id, enemy)], me = sideOf(w, id), t = w.toll?.[me === 'a' ? 'd' : 'a'];
    return { id, w, loss: t ? t.fight + t.air + t.missile : 0, front: Math.max(0, me === 'a' ? w.control : -w.control), power: (me === 'a' ? w.lastBreakdown?.attackerPower : w.lastBreakdown?.defenderPower) ?? strength(state.countries[id], state.customModels) };
  });
  const sum = { loss: 0, front: 0, power: 0 };
  for (const x of L) { sum.loss += x.loss; sum.front += x.front; sum.power += x.power; }
  const K = ['loss', 'front', 'power'] as const, full = K.reduce((n, k) => n + (sum[k] > 0 ? WEIGHT[k] : 0), 0) || 1;
  const pct = (x: (typeof L)[number], k: (typeof K)[number]) => (sum[k] > 0 ? (x[k] / sum[k]) * 100 : 0);
  const raw = L.map((x) => K.reduce((n, k) => n + pct(x, k) * WEIGHT[k], 0) / full);
  // Parayı baştan alan ortağın payı yarım sayılır; katkısı çok az olan pay almaz; barışı imzalayan en az payı alır
  let part = L.map((x, i) => raw[i] * (x.w.pact?.ally === x.id && x.w.pact.pay === 'money' ? 0.5 : 1));
  const all = part.reduce((a, b) => a + b, 0) || 1;
  part = part.map((x, i) => { const n = (x / all) * 100; return n >= JOINT.min ? n : L[i].id === winner ? JOINT.min : 0; });
  // Toprağın yarısı sözü verilen ortak en az yarısını alır
  const vow = L.findIndex((x) => x.w.pact?.ally === x.id && x.w.pact.pay === 'land'), rest = part.reduce((n, x, i) => n + (i === vow ? 0 : x), 0);
  if (vow >= 0 && rest > 0) part[vow] = Math.max(part[vow], rest);
  const share = apportion(part, 100);
  return L.map((x, i) => ({ id: x.id, loss: Math.round(pct(x, 'loss')), front: Math.round(pct(x, 'front')), power: Math.round(pct(x, 'power')), raw: Math.round(raw[i]), share: share[i] })).sort((a, b) => b.share - a.share || b.raw - a.raw || (a.id < b.id ? -1 : 1));
}

/** Bölgelere ayrılırsa dağıtılacak toprak; bölünemiyorsa 0. */
export function zonePool(state: GameState, enemy: string): number {
  let lost = 0;
  for (const k in state.provinces ?? {}) { const p = state.provinces![k]; if (p.from === enemy && !p.vassal) lost += p.share; }
  const n = Math.min(JOINT.zone, Math.floor(JOINT.zoneCap - lost));
  return n >= JOINT.zoneMin ? n : 0;
}
/** Ortak yönetimi kim yürütür: payı en büyük olan, eşitlikte anlaşmayı kuran. */
export const managerOf = (L: readonly Contribution[], base: string): string => { const top = L[0].share, t = L.filter((x) => x.share === top); return t.find((x) => x.id === base)?.id ?? t[0].id; };
