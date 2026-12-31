// Ekonomi, teknoloji ve diplomasiyi savaşa bağlayan halkalar: yaptırım parçayı keser, parça silahın hazırlığını düşürür,
// hazırlık cepheyi ve iradeyi zayıflatır; dostların yardımı bu zinciri geri çevirir. Şans yoktur, her halka ekranda yazar.
import { tx } from '../../i18n';
import { spendCapital, canAffordCapital } from '../diplomacy/geopolitics';
import { adjustRelation, getRelation, hasTreaty, isSanctioning } from '../diplomacy/relations';
import { logForPlayer } from '../log';
import { outputOf } from '../output';
import { isHuman } from '../seats';
import { shortageOf } from '../trade/effects';
import { zaman } from '../clock';
import type { Country, GameState, War } from '../types';
import { branchCondition } from './models';
import { materialShortage } from './materials';
import { PART_IDS, partLevel } from './parts';
import { isAtWar } from './war';

type Side = 'a' | 'd';
const MONEY = 9e7;
const PART_WEIGHT = { chips: 0.45, minerals: 0.2, industry: 0.35 } as const;
const EMBARGO = 0.06, EMBARGO_MAX = 0.6; // her yaptırımcı parça kapılarının bu kadarını kapatır
const OWN_PARTS = 0.7; // dört parçayı da en üst düzeyde yapan ülke ambargonun bu kadarından korunur
const PART_LOSS = 0.9; // parça hiç gelmezse hazırlıktan giden pay; alt sınır upkeep içinde
const AID_PARTS = 0.25; // her dostun yardımı parça eksiğinin bu kadarını kapatır
export const AID_DAYS = 72; // bir yardım üç sezon günü sürer
export const AID_WILL = 0.6; // her yardımın iradeye günlük katkısı
export const AID_COST = 6 * MONEY;
const AID_MAX = 3; // bir tarafa aynı anda en çok bu kadar ülke yardım eder
const AID_RELATION = 35, AID_GAP = 20, FOE_COLD = -20;
const AID_THANKS = 8, AID_ANGER = -10;
const WAR_BRANCHES = ['armor', 'air', 'navy', 'drones'] as const;

const sideOf = (w: War, id: string): Side => (w.attacker === id ? 'a' : 'd');
const foeOf = (w: War, id: string): string => (w.attacker === id ? w.defender : w.attacker);

/** Bu savaşta o tarafa bugün yardım edenler. */
export const helpers = (state: GameState, w: War, side: Side): string[] => Object.entries(w.aid?.[side] ?? {}).filter(([id, until]) => until > state.day && state.countries[id]).map(([id]) => id);
const aided = (state: GameState, id: string): number => Object.values(state.wars).reduce((n, w) => (w.attacker === id || w.defender === id ? Math.max(n, helpers(state, w, sideOf(w, id)).length) : n), 0);

/** Kendi parçasını yapma payı, 0–1. */
const selfMade = (c: Country): number => PART_IDS.reduce((n, p) => n + (partLevel(c, p) - 1) / 3, 0) / PART_IDS.length;
export const sanctioners = (state: GameState, id: string): string[] => Object.values(state.sanctions).filter((x) => x.target === id && state.countries[x.by]).map((x) => x.by);
function embargo(state: GameState, id: string): number {
  const n = sanctioners(state, id).length, c = state.countries[id];
  return n ? Math.min(EMBARGO_MAX, EMBARGO * n) * (1 - OWN_PARTS * Math.max(0, Math.min(1, selfMade(c)))) : 0;
}

/** İleri silahın ihtiyacından karşılanamayan pay, 0–1: ambargo ile çip, maden ve sanayi ürünü kesintisi. Kendi üretimi, stok ve dost yardımı kapatır. */
export function partsGap(state: GameState, id: string): number {
  const raw = (Object.keys(PART_WEIGHT) as (keyof typeof PART_WEIGHT)[]).reduce((n, m) => n + PART_WEIGHT[m] * materialShortage(state, id, m), embargo(state, id));
  return raw <= 0 ? 0 : Math.min(1, raw) * Math.max(0, 1 - AID_PARTS * aided(state, id));
}
export const partsLoss = (state: GameState, id: string): number => PART_LOSS * partsGap(state, id);

/** Ordunun ileri silahlarının ortalama hazırlığı; ileri silahı olmayan ülkede 1. */
export function armsReady(state: GameState, c: Country): number {
  if (!c.readiness) return 1;
  const n = WAR_BRANCHES.map((b) => Math.min(1, branchCondition(c, b, state.customModels)));
  return n.reduce((a, b) => a + b, 0) / n.length;
}

/** Bu ülke savaşan `id` ülkesine neden yardım etmez; edebilirse `null`. Satır oyuncunun düğmesinde de yazar. */
export function aidBlock(state: GameState, by: string, id: string): string | null {
  const me = state.countries[by], c = state.countries[id];
  if (!me || !c || by === id) return tx('Bilinmeyen ülke');
  const wars = Object.values(state.wars).filter((w) => w.attacker === id || w.defender === id);
  if (!wars.length) return tx('Savaşta değil');
  if (isAtWar(state, by, id)) return tx('Savaştasınız');
  if (isSanctioning(state, by, id) || isSanctioning(state, id, by)) return tx('Aranızda yaptırım var');
  const w = aidWar(state, by, id);
  if (!w) return tx('Rakibiyle ittifakın var');
  const until = w.aid?.[sideOf(w, id)]?.[by] ?? 0;
  if (until > state.day) return tx`Yardımın sürüyor: ${zaman(until - state.day)}`;
  if (helpers(state, w, sideOf(w, id)).length >= AID_MAX) return tx`Aynı anda en çok ${AID_MAX} ülke yardım eder`;
  if (me.treasury < AID_COST) return tx('Hazine yetersiz');
  const cap = canAffordCapital(state, by, 'lend');
  return cap.ok ? null : tx`Yetersiz diplomatik sermaye (${cap.have}/${cap.cost})`;
}
/** Yardımın gideceği savaş: en çok toprak yitirdiği cephe; yardım edenin müttefiki olan rakip sayılmaz. */
const aidWar = (state: GameState, by: string, id: string): War | undefined =>
  Object.values(state.wars).filter((w) => (w.attacker === id || w.defender === id) && foeOf(w, id) !== by && !hasTreaty(state, by, foeOf(w, id), 'alliance'))
    .sort((x, y) => (x.attacker === id ? x.control : -x.control) - (y.attacker === id ? y.control : -y.control))[0];

export function sendWarAid(state: GameState, by: string, id: string): GameState {
  if (aidBlock(state, by, id)) return state;
  const w = aidWar(state, by, id)!, side = sideOf(w, id), foe = foeOf(w, id), key = Object.keys(state.wars).find((k) => state.wars[k] === w)!;
  const me = state.countries[by], c = state.countries[id];
  let next: GameState = {
    ...state,
    countries: { ...state.countries, [by]: { ...me, treasury: me.treasury - AID_COST }, [id]: { ...c, treasury: c.treasury + AID_COST } },
    wars: { ...state.wars, [key]: { ...w, aid: { ...w.aid, [side]: { ...w.aid?.[side], [by]: state.day + AID_DAYS } } } },
  };
  next = adjustRelation(adjustRelation(spendCapital(next, by, 'lend'), by, id, AID_THANKS), by, foe, AID_ANGER);
  return logForPlayer(next, [by, id, foe], tx`${me.name}, ${state.countries[foe]?.name ?? foe} ile savaşan ${c.name} ülkesine para ve yedek parça gönderdi`);
}

/** Yapay ülke kime yardım eder: müttefikine ve dostuna, ya da soğuk olduğu ülkeyle savaşana. Rakibiyle daha yakınsa etmez. */
export function wouldAid(state: GameState, by: string, id: string, foe: string): boolean {
  const near = getRelation(state, by, id), far = getRelation(state, by, foe);
  if (hasTreaty(state, by, id, 'alliance')) return far < near + AID_GAP;
  return far <= near - AID_GAP && (near >= AID_RELATION || (near > 0 && far <= FOE_COLD));
}

/** Her sezon günü dünya savaşanlara yardımı tartar; kasası yeten en büyük ekonomiler gönderir. */
export function stepAid(state: GameState): GameState {
  if (state.day % 24 !== 0) return state;
  let next = state;
  const givers = Object.values(state.countries).filter((c) => !isHuman(state, c.id) && c.treasury > 5 * AID_COST).sort((a, b) => b.gdp - a.gdp || (a.id < b.id ? -1 : 1)).slice(0, 40);
  for (const k of Object.keys(state.wars)) for (const side of ['d', 'a'] as const) {
    const w = state.wars[k];
    if (w.allyOf) continue;
    const id = side === 'a' ? w.attacker : w.defender, foe = side === 'a' ? w.defender : w.attacker;
    // Rahatça ilerleyen ülkenin yardıma ihtiyacı yoktur
    if ((side === 'a' ? w.control : -w.control) > 10) continue;
    let n = helpers(next, next.wars[k], side).length;
    for (const g of givers) {
      if (n >= AID_MAX) break;
      if (g.id === id || g.id === foe || Object.values(next.wars).some((x) => !x.allyOf && (x.attacker === g.id || x.defender === g.id))) continue;
      if (!wouldAid(next, g.id, id, foe)) continue;
      const after = sendWarAid(next, g.id, id);
      if (after !== next) { next = after; n++; }
    }
  }
  return next;
}

export interface Link { ad: string; n: string; kotu: boolean }
/** Zincirin bugünkü halkaları, neden sırasıyla. */
export function chain(state: GameState, id: string, w: War): Link[] {
  const c = state.countries[id];
  if (!c) return [];
  const by = sanctioners(state, id).length, gap = partsGap(state, id), ready = armsReady(state, c), fuel = shortageOf(state, id, 'energy');
  const pc = (x: number) => `%${Math.round(100 * x)}`;
  return [
    { ad: tx('Yaptırım uygulayan ülke'), n: `${by}`, kotu: by > 0 },
    { ad: tx('Eksik silah parçası'), n: pc(gap), kotu: gap >= 0.05 },
    { ad: tx('Silahların hazırlığı'), n: pc(ready), kotu: ready < 0.95 },
    { ad: tx('Enerji açığı'), n: pc(fuel), kotu: fuel >= 0.05 },
    { ad: tx('Ekonomik üretim'), n: pc(outputOf(c)), kotu: outputOf(c) < 0.9 },
    { ad: tx('Yardım eden ülke'), n: helpers(state, w, sideOf(w, id)).map((x) => state.countries[x].name).join(', ') || tx('yok'), kotu: false },
  ];
}
