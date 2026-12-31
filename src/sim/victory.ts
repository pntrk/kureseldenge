import { buildDiplomacyIndex } from './diplomacy/effects';
import { appendLog } from './log';
import type { GameState, VictoryPath, VictoryState } from './types';
import { num, tx } from '../i18n';

export type { VictoryPath, VictoryState } from './types';

/** Ekonomik ve barış yollarında koşulun kesintisiz sürmesi gereken gün sayısı. */
export const VICTORY_HOLD_DAYS = 365;
/** Hegemonya: oyun içinde ilhak edilen + oyuncuya bağlı (uydu) ülke sayısı. */
export const HEGEMONY_TARGET = 3;
/** Barış mimarı: yürürlükte anlaşması olan yeni ülke sayısı; oyuna hazır gelen ortaklar sayılmaz. */
export const PEACE_PARTNERS_TARGET = 10;
const ECONOMIC_MAX_GAIN = 0.05; // büyük ekonomilerde hedef en fazla +5 puan

export const VICTORY_NAMES: Record<VictoryPath, string> = {
  economic: tx('Ekonomik Yükseliş'),
  hegemony: tx('Hegemonya'),
  peace: tx('Barış Mimarı'),
};

export const VICTORY_RULES: Record<VictoryPath, string> = {
  economic: tx('Dünya ekonomisindeki payını hedefe çıkar ve bir yıl boyunca koru.'),
  hegemony: tx`Oyun içinde ilhak ettiğin ve sana bağlı (uydu) ülkelerin toplamı ${HEGEMONY_TARGET} olsun.`,
  peace: tx`Oyunda kazandığın en az ${PEACE_PARTNERS_TARGET} yeni ortakla anlaşman yürürlükteyken bir yıl boyunca hiçbir savaşa girme.`,
};

/** Hedef pay: küçük ekonomilerde başlangıcın 1,5 katı, büyüklerde en fazla +5 puan (kimse kendiliğinden kazanmasın). */
export function economicTarget(baseShare: number): number {
  return baseShare + Math.min(baseShare * 0.5, ECONOMIC_MAX_GAIN);
}

function worldShare(state: GameState, id: string): number {
  let world = 0;
  for (const cid in state.countries) world += state.countries[cid].gdp;
  const me = state.countries[id];
  return me && world > 0 ? me.gdp / world : 0;
}

function partnersOf(state: GameState, id: string): Set<string> {
  const partners = new Set<string>();
  for (const list of Object.values(buildDiplomacyIndex(state).partnersByType)) for (const other of list?.[id] ?? []) partners.add(other);
  return partners;
}

function newPartners(state: GameState, id: string, v: Pick<VictoryState, 'basePartners'>): number {
  const partners = partnersOf(state, id);
  for (const known of v.basePartners ?? []) partners.delete(known);
  return partners.size;
}

function atWar(state: GameState, id: string): boolean {
  for (const key in state.wars) {
    const w = state.wars[key];
    if (w.attacker === id || w.defender === id) return true;
  }
  return false;
}

/** Oyun içinde kazanılan ülkeler: başlangıç çizgisinde bağlı olmayan ilhaklar ve uydu olmayan uydular. */
function hegemonyCount(state: GameState, id: string, v: Pick<VictoryState, 'baseAnnexed' | 'baseVassals'>): number {
  const baseAnnexed = new Set(v.baseAnnexed);
  const baseVassals = new Set(v.baseVassals ?? []);
  let n = 0;
  for (const victim in state.annexed) if (state.annexed[victim] === id && !baseAnnexed.has(victim)) n++;
  for (const cid in state.countries) if (state.countries[cid].overlordId === id && !baseVassals.has(cid)) n++;
  return n;
}

/**
 * Oyuncunun başlangıç çizgisi: o anki dünya payı, kime ait olursa olsun o an bağlı tüm topraklar ve oyuncunun
 * uyduları. Bir ülkeyi ilhak edince onun bağlı toprakları da el değiştirir; bunlar ülke sayılmaz.
 */
export function initVictory(state: GameState): VictoryState {
  const id = state.playerId ?? '';
  const base = [...new Set(Object.values(state.treaties).flatMap((t) => (t.since >= 0 ? [] : t.a === id ? [t.b] : t.b === id ? [t.a] : [])))].sort();
  return {
    baseShare: worldShare(state, id),
    baseAnnexed: Object.keys(state.annexed).sort(),
    baseVassals: Object.keys(state.countries)
      .filter((cid) => state.countries[cid].overlordId === id)
      .sort(),
    ...(base.length > 0 ? { basePartners: base } : {}),
    streaks: { economic: 0, peace: 0 },
    achieved: null,
  };
}

/** Günlük zafer adımı: sayaçları ilerletir, bir yol tamamlanınca zaferi kaydeder. Rastgelelik kullanmaz. */
export function stepVictory(state: GameState): GameState {
  const id = state.playerId;
  if (!id || !state.countries[id]) return state;
  const v = state.victory ?? initVictory(state);
  if (v.achieved) return state.victory ? state : { ...state, victory: v };
  const economicMet = worldShare(state, id) >= economicTarget(v.baseShare);
  const peaceMet = newPartners(state, id, v) >= PEACE_PARTNERS_TARGET && !atWar(state, id);
  const streaks = { economic: economicMet ? v.streaks.economic + 1 : 0, peace: peaceMet ? v.streaks.peace + 1 : 0 };
  const path: VictoryPath | null =
    hegemonyCount(state, id, v) >= HEGEMONY_TARGET
      ? 'hegemony'
      : streaks.economic >= VICTORY_HOLD_DAYS
        ? 'economic'
        : streaks.peace >= VICTORY_HOLD_DAYS
          ? 'peace'
          : null;
  if (!path && state.victory && streaks.economic === v.streaks.economic && streaks.peace === v.streaks.peace) return state;
  const next: GameState = { ...state, victory: { ...v, streaks, achieved: path ? { path, day: state.day } : null } };
  return path ? appendLog(next, [{ day: state.day, countryId: id, text: tx`Zafer: ${VICTORY_NAMES[path]} tamamlandı` }]) : next;
}

export interface VictoryProgress {
  path: VictoryPath;
  name: string;
  rule: string;
  met: boolean; // koşul şu an sağlanıyor mu
  streak: number; // kesintisiz gün (hegemonyada 0)
  progress: number; // 0–1; koruma gerektiren yollarda koşula ulaşmak ilk yarı, korumak ikinci yarı
  detail: string;
}

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
const pct = (x: number) => tx`%${num((x * 100), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Hedefler penceresi ve danışman için üç yolun ilerlemesi (zafer alanı olmayan eski kayıtta da çalışır). */
export function victoryProgress(state: GameState): VictoryProgress[] {
  const id = state.playerId ?? '';
  const v = state.victory ?? initVictory(state);
  const won = (p: VictoryPath) => v.achieved?.path === p;
  const hold = (streak: number) => 0.5 + 0.5 * clamp01(streak / VICTORY_HOLD_DAYS);
  const share = worldShare(state, id);
  const target = economicTarget(v.baseShare);
  const economicMet = share >= target;
  const shareGain = target > v.baseShare ? clamp01((share - v.baseShare) / (target - v.baseShare)) : 0;
  const heg = hegemonyCount(state, id, v);
  const partners = newPartners(state, id, v);
  const war = atWar(state, id);
  const peaceMet = partners >= PEACE_PARTNERS_TARGET && !war;
  return [
    {
      path: 'economic',
      name: VICTORY_NAMES.economic,
      rule: VICTORY_RULES.economic,
      met: economicMet,
      streak: v.streaks.economic,
      progress: won('economic') ? 1 : economicMet ? hold(v.streaks.economic) : 0.5 * shareGain,
      detail: tx`Pay ${pct(share)} → hedef ${pct(target)} · Koruma ${Math.floor(v.streaks.economic / 24)}/${Math.round(VICTORY_HOLD_DAYS / 24)} gün`,
    },
    {
      path: 'hegemony',
      name: VICTORY_NAMES.hegemony,
      rule: VICTORY_RULES.hegemony,
      met: heg >= HEGEMONY_TARGET,
      streak: 0,
      progress: won('hegemony') ? 1 : clamp01(heg / HEGEMONY_TARGET),
      detail: tx`İlhak ve uydu ${heg}/${HEGEMONY_TARGET}`,
    },
    {
      path: 'peace',
      name: VICTORY_NAMES.peace,
      rule: VICTORY_RULES.peace,
      met: peaceMet,
      streak: v.streaks.peace,
      progress: won('peace') ? 1 : peaceMet ? hold(v.streaks.peace) : 0.5 * clamp01(partners / PEACE_PARTNERS_TARGET),
      detail: tx`Yeni ortak ${partners}/${PEACE_PARTNERS_TARGET}${war ? tx(' · Savaştasın') : ''} · Koruma ${Math.floor(v.streaks.peace / 24)}/${Math.round(VICTORY_HOLD_DAYS / 24)} gün`,
    },
  ];
}
