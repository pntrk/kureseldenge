// Savaş iradesi: her iki tarafın savaşı sürdürme kararlılığı, 0–100. Cephenin yerinden ayrıdır: iradesi kırılmayan ülke
// ordusu gerilese de toprak, tazminat ya da silah vermez. Şans yoktur; günlük değişimin her nedeni ekranda yazar.
import { tx } from '../../i18n';
import { TEMPO } from '../clock';
import { hasTreaty } from '../diplomacy/relations';
import { economicStrain } from '../output';
import { shortageOf } from '../trade/effects';
import { AID_WILL, armsReady, helpers } from './links';
import { clamp, type Country, type GameState, type Reason, type War } from '../types';

export type WillSide = 'a' | 'd';
const START = { a: 90, d: 100 } as const; // vatanını savunan daha kararlı başlar
/** Şartın kabul edilmesi için rakibin iradesi en çok bu olmalı. */
export const WILL_GATE = { whitePeace: 100, reparations: 45, demilitarize: 30, vassal: 8, annex: -1 } as const;
export const WILL_TIRED = 30; // bunun altındaki ülke barışı kendisi arar
export const OCCUPY_COST = 8 * 9e7; // bütün ülkeyi elde tutmanın günlük bedeli; işgal edilen paya göre
const HOME_SPIRIT = 30; // iradesi tükenen ülkede de halk kendi toprağında direnir
const LAND_FROM = 60, LAND_FULL = 15;

export const willSide = (w: War, id: string): WillSide => (w.attacker === id ? 'a' : 'd');
export const willOf = (w: War, side: WillSide): number => w.will?.[side] ?? START[side];
/** Cephede yitirilen toprağın ne kadarını barışta bırakır: 60 iradede hiç, 15 iradede hepsini. */
export const yields = (will: number): number => clamp((LAND_FROM - will) / (LAND_FROM - LAND_FULL), 0, 1);
/** Rakip toprağında ilerleme derinlikle ve halkın direnciyle yavaşlar. */
export const resistance = (w: War): number => 1 / (1 + (6 * Math.abs(w.control) * Math.max(HOME_SPIRIT, willOf(w, w.control >= 0 ? 'd' : 'a'))) / 1e4);

/** Bir sezon gününde iradeyi değiştirenler; eksi olan kırar. */
const muttefikler = new WeakMap<object, Record<string, string[]>>(); // antlaşmalar değişmedikçe aynı dizin
function alliesOf(state: GameState, id: string): string[] {
  let m = muttefikler.get(state.treaties);
  if (!m) { m = {}; for (const t of Object.values(state.treaties)) if (t.type === 'alliance') { (m[t.a] ??= []).push(t.b); (m[t.b] ??= []).push(t.a); } muttefikler.set(state.treaties, m); }
  return m[id] ?? [];
}
export function willReasons(state: GameState, w: War, side: WillSide): Reason[] {
  const id = side === 'a' ? w.attacker : w.defender, foe = side === 'a' ? w.defender : w.attacker, c: Country | undefined = state.countries[id], b = w.lastBreakdown;
  if (!c) return [];
  const adv = side === 'a' ? w.control : -w.control, loss = b ? ((side === 'a' ? b.attackerLoss : b.defenderLoss) * 24) / Math.max(1, c.troops) : 0;
  const helped = alliesOf(state, id).filter((f) => f !== foe && state.countries[f] && !hasTreaty(state, f, foe, 'alliance')).length;
  const squeeze = c.squeeze?.v ?? 0;
  const out: Reason[] = [
    { label: tx('Süren savaş'), amount: side === 'a' ? -1.4 : -0.8 },
    { label: tx('Asker kaybı'), amount: -Math.min(2, 60 * loss) },
    { label: tx('İşgal altındaki toprak'), amount: adv < 0 ? (3 * adv) / 100 : 0 },
    { label: tx('Vatan savunması'), amount: adv < 0 ? 1 : 0 },
    { label: tx('Elde tutulan topraktaki direniş'), amount: adv > 0 ? (-2 * adv) / 100 : 0 },
    { label: tx('Ekonomik çöküş'), amount: -0.2 * economicStrain(c) },
    { label: tx('Kuşatma ve yaptırım'), amount: -squeeze / 40 },
    { label: tx('Müttefik desteği'), amount: Math.min(1.5, 0.5 * helped) },
    { label: tx('Dostların yardımı'), amount: AID_WILL * helpers(state, w, side).length },
    { label: tx('Silahlar parçasız kalıyor'), amount: -5 * (1 - armsReady(state, c)) },
    { label: tx('Enerji ve gıda açığı'), amount: -3 * (shortageOf(state, id, 'energy') + shortageOf(state, id, 'food')) },
    { label: w.round && (side === 'a' ? w.round.win : -w.round.win) > 0 ? tx('Günün emrini yendi') : tx('Günün emrini yitirdi'), amount: w.round ? (side === 'a' ? w.round.win : -w.round.win) : 0 },
  ];
  return out.map((r) => ({ ...r, amount: r.amount * TEMPO })).filter((r) => Math.abs(r.amount) >= 0.05);
}
export const willDaily = (state: GameState, w: War, side: WillSide): number => willReasons(state, w, side).reduce((n, r) => n + r.amount, 0);

/** Her adımda iki tarafın iradesi değişir; ilerleyen taraf tuttuğu toprağın bedelini öder. */
export function stepWill(state: GameState): GameState {
  const keys = Object.keys(state.wars);
  if (!keys.length) return state;
  const wars = { ...state.wars };
  let countries = state.countries;
  for (const k of keys) {
    const w = wars[k];
    if (!state.countries[w.attacker] || !state.countries[w.defender]) continue;
    const go = (side: WillSide) => clamp(willOf(w, side) + willDaily(state, w, side) / 24, 0, 100);
    wars[k] = { ...w, will: { a: go('a'), d: go('d') } };
    const holder = w.control >= 0 ? w.attacker : w.defender, bill = (OCCUPY_COST * Math.abs(w.control)) / 100 / 24;
    if (bill > 0) { const c = countries[holder]; countries = { ...countries, [holder]: { ...c, treasury: Math.max(0, c.treasury - bill) } }; }
  }
  return { ...state, wars, countries };
}
