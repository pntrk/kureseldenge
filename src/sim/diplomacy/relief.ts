import { zaman } from '../clock';
import { hash01 } from '../personality';
import { isHuman } from '../seats';
import { recovering } from '../military/recovery';
import { outputOf, unpaidOf } from '../output';
import type { Country, GameState } from '../types';
import { adjustRelation, getRelation, hasTreaty, isSanctioning, pairKey, sanctionKey } from './relations';
import { liftSanction } from './treaties';
import { tx } from '../../i18n';

/**
 * Yaptırımın ömrü ve kaldırılması. Süreler saattir. Kimseye saldırmayan ülkenin üstündeki yaptırım kısalır; çökmüş ülkeninki
 * en kısadır ve ona yenisi konmaz. Kural oyuncuya da yapay zekâya da aynıdır.
 */
export const RELIEF = {
  term: 144,
  calm: 96,
  broken: 48,
  enmity: -30, // köklü düşmanlıkta süre iki katına kadar uzar (çökmüş ülke dışında)
  threat: 30, // tehdit algısı bunun altındaysa ülke sakin sayılır
  weakArmy: 0.5,
  weakOutput: 0.78,
  unpaid: 0.25,
  cooldown: 240, // kalkan yaptırım bu süre geri gelmez
  cost: 8, // kaldırılmasını istemenin diplomasi bedeli
  wait: 24, // aynı ülkeden iki istek arası
  ask: -12, // isteğin kabul eşiği
} as const;
export type Standing = 'attacking' | 'threat' | 'calm' | 'broken';

const attacks = (s: GameState, id: string): boolean => Object.values(s.wars).some((w) => w.attacker === id && !w.allyOf);
const weak = (c: Country): boolean => recovering(c) || c.troops < RELIEF.weakArmy * (c.armyBase ?? c.troops) || outputOf(c) < RELIEF.weakOutput || unpaidOf(c) > RELIEF.unpaid;
/** Dünyanın gözünde ülkenin hali: yaptırımın süresini bu belirler. */
export function standingOf(s: GameState, id: string): Standing {
  const c = s.countries[id];
  if (!c || attacks(s, id)) return 'attacking';
  if ((c.threat ?? 0) >= RELIEF.threat) return 'threat';
  return weak(c) ? 'broken' : 'calm';
}

/** Yaptırımın toplam süresi; hedef başka bir ülkeye saldırırken `Infinity`. */
export function sanctionTerm(s: GameState, by: string, target: string): number {
  const st = standingOf(s, target);
  if (st === 'attacking') return Infinity;
  if (st === 'broken') return RELIEF.broken;
  const old = (s.history[pairKey(by, target)] ?? 0) <= RELIEF.enmity ? 1 + hash01(0, sanctionKey(by, target)) : 1;
  return Math.round((st === 'calm' ? RELIEF.calm : RELIEF.term) * old);
}
/** Yapay zekâ ülkesinin yaptırımının kalkmasına kalan süre; oyuncununki kendiliğinden kalkmaz (`null`). */
export function sanctionLeft(s: GameState, by: string, target: string): number | null {
  const x = s.sanctions[sanctionKey(by, target)];
  return !x || isHuman(s, by) ? null : Math.max(0, x.since + sanctionTerm(s, by, target) - s.day);
}

const askKey = (from: string, to: string): string => `relief:${from}>${to}`;
export interface ReliefAnswer { ok: boolean; score: number; need: number; block: string; reasons: { label: string; amount: number }[] }
/** `from`, kendisine yaptırım uygulayan `by` ülkesinden kaldırmasını isterse ne olur. Şans yoktur. */
export function reliefAnswer(s: GameState, from: string, by: string): ReliefAnswer {
  const c = s.countries[from], x = s.sanctions[sanctionKey(by, from)], st = standingOf(s, from);
  const reasons = !c || !x ? [] : [
    { label: tx('İlişki'), amount: Math.round(getRelation(s, from, by)) },
    { label: tx('Geçen süre'), amount: Math.min(24, Math.round((s.day - x.since) / 4)) },
    { label: tx('Kimseye saldırmıyorsun'), amount: st === 'calm' || st === 'broken' ? 15 : 0 },
    { label: tx('Zor durumdasın'), amount: st === 'broken' ? 15 : 0 },
    { label: tx('Müttefik'), amount: hasTreaty(s, from, by, 'alliance') ? 20 : 0 },
    { label: tx('Sen de ona uyguluyorsun'), amount: isSanctioning(s, from, by) ? -10 : 0 },
  ].filter((r) => r.amount !== 0);
  const score = reasons.reduce((n, r) => n + r.amount, 0), wait = (s.cooldowns[askKey(from, by)] ?? -1) - s.day, have = Math.floor(c?.diplomaticCapital ?? 100);
  const block = !c || !x ? tx('Yaptırım yok') : isHuman(s, by) ? tx('oyuncu karar verir') : st === 'attacking' ? tx('Saldırı savaşın sürerken kaldırmaz') : wait > 0 ? tx`${zaman(wait)} sonra` : have < RELIEF.cost ? tx`${RELIEF.cost} diplomasi gerek` : '';
  return { ok: !block && score >= RELIEF.ask, score, need: RELIEF.ask, block, reasons };
}
/** İsteği iletir: bedel her durumda ödenir. Kabul edilirse iki tarafın yaptırımı birlikte kalkar. */
export function askRelief(s: GameState, from: string, by: string): GameState {
  const a = reliefAnswer(s, from, by);
  if (a.block) return s;
  const c = s.countries[from];
  const next: GameState = { ...s, countries: { ...s.countries, [from]: { ...c, diplomaticCapital: Math.max(0, (c.diplomaticCapital ?? 100) - RELIEF.cost) } }, cooldowns: { ...s.cooldowns, [askKey(from, by)]: s.day + RELIEF.wait } };
  return a.ok ? endSanction(endSanction(next, by, from), from, by) : adjustRelation(next, from, by, 2);
}
/** Kaldırır ve bir süre geri gelmesini önler. */
export function endSanction(s: GameState, by: string, target: string): GameState {
  if (!isSanctioning(s, by, target)) return s;
  const n = liftSanction(s, by, target);
  return { ...n, cooldowns: { ...n.cooldowns, [sanctionKey(by, target)]: s.day + RELIEF.cooldown } };
}
