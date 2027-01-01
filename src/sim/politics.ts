import { financeSupport, financeSupportReasons } from './finance/books';
import { eventSupport } from './events/active';
import { foodSupportDrag } from './trade/effects';
import { buildDiplomacyIndex, type DiplomacyIndex } from './diplomacy/effects';
import { diplomaticSupportDrag } from './diplomacy/geopolitics';
import { ELECTION_WIN, electionShare, holdsElections, POSTPONE_DAYS, settleElections, termOf } from './elections/engine';
import { electionPeriod } from './identity';
import { appendLog } from './log';
import { buildStrategicIndex, overextensionOf, type StrategicIndex } from './military/strategy';
import { warsOf } from './military/war';
import { clamp, LIMITS, type Country, type ElectionResult, type GameState, type LogEntry, type Reason } from './types';
import { humans } from './seats';
import { livelihoodSupport } from './output';
import { tx } from '../i18n';

export { ELECTION_WIN } from './elections/engine';
export const DEFAULT_POLICY = { taxRate: 0.25, health: 0.06, education: 0.05, infrastructure: 0.04, militaryKeep: 0.8 } as const;

export const SUPPORT_ADJUST = 0.01; // günlük, hedefe yaklaşma
const RALLY_DAYS = 90; // savaşın ilk günleri: bayrak etrafında toplanma
const RALLY_BONUS = 5;
const WAR_WEARINESS = -8;
const MAX_WAR_PENALTY = -20;
const STABILITY_WEIGHT = 0.02 * 0.25; // destek 50'den her puan sapma → günlük istikrar etkisi
const AUTHORITARIAN_LOW_SUPPORT_MULT = 2;
export const WIN_STABILITY = 5;
export const WIN_SUPPORT = 5;
export const LOSS_STABILITY = -8;
export const RESET_SUPPORT = 55;
const FATIGUE_PER_YEAR = -2.5; // seçilmiş hükümetler iktidarda kaldıkça yıpranır
const MAX_FATIGUE = -20;

/** Destek hedefinin ülkenin kendi hâlinden gelen payı: işsizlik, vergi, istikrar ve geçim. */
export const homeSupport = (c: Country): number => -1.5 * (c.unemployment - 6) - 60 * Math.max(0, c.taxRate - 0.3) + 0.3 * (c.stability - 50) + livelihoodSupport(c);

/** Destek hedefi: işsizlik, vergi yükü, istikrar, savaş durumu, savaş yorgunluğu, aşırı yayılma, dış politika baskısı ve iktidar yıpranmasından. */
export function supportTarget(state: GameState, id: string, idx?: StrategicIndex, dipIdx?: DiplomacyIndex): number {
  const c = state.countries[id];
  if (!c) return RESET_SUPPORT;
  let war = 0;
  const myWars = idx ? (idx.warsByCountry.get(id) ?? []) : warsOf(state, id);
  for (let i = 0; i < myWars.length; i++) war += state.day - myWars[i].since < RALLY_DAYS ? RALLY_BONUS : WAR_WEARINESS;
  war = clamp(war, MAX_WAR_PENALTY, RALLY_BONUS);
  const exhaustionPenalty = -0.26 * (c.warExhaustion ?? 0);
  const overextPenalty = -0.18 * overextensionOf(state, id, idx);
  const dipDrag = diplomaticSupportDrag(state, id, dipIdx);
  const fatigue = electionPeriod(c.regime) === null ? 0 : Math.max(MAX_FATIGUE, (FATIGUE_PER_YEAR * Math.max(0, state.day - c.govSince)) / 365);
  return 55 + homeSupport(c) + war + exhaustionPenalty + overextPenalty + dipDrag + foodSupportDrag(state, id) + eventSupport(state, id) + fatigue + financeSupport(state, id);
}

/** Destek hedefini 55'ten ayıran nedenler (ekran için); toplamları `supportTarget` ile aynıdır. */
export function supportReasons(state: GameState, id: string): Reason[] {
  const c = state.countries[id];
  if (!c) return [];
  const wars = warsOf(state, id).reduce((sum, w) => sum + (state.day - w.since < RALLY_DAYS ? RALLY_BONUS : WAR_WEARINESS), 0);
  const war = clamp(wars, MAX_WAR_PENALTY, RALLY_BONUS);
  const all: Reason[] = [
    { label: tx('İşsizlik'), amount: -1.5 * (c.unemployment - 6) },
    { label: tx('Vergi yükü'), amount: -60 * Math.max(0, c.taxRate - 0.3) },
    { label: tx('İstikrar'), amount: 0.3 * (c.stability - 50) },
    { label: war > 0 ? tx('Bayrak etrafında birlik') : tx('Uzayan savaş'), amount: war },
    { label: tx('Savaş yorgunluğu'), amount: -0.26 * (c.warExhaustion ?? 0) },
    { label: tx('Aşırı yayılma'), amount: -0.18 * overextensionOf(state, id) },
    { label: tx('Dış politika'), amount: diplomaticSupportDrag(state, id) },
    { label: tx('Geçim'), amount: livelihoodSupport(c) },
    { label: tx('Süren kararlar'), amount: eventSupport(state, id) },
    { label: tx('Gıda sıkıntısı'), amount: foodSupportDrag(state, id) },
    { label: tx('İktidar yıpranması'), amount: electionPeriod(c.regime) === null ? 0 : Math.max(MAX_FATIGUE, (FATIGUE_PER_YEAR * Math.max(0, state.day - c.govSince)) / 365) },
    ...financeSupportReasons(state, id),
  ];
  return all.filter((r) => r.amount !== 0);
}

/** Desteğin istikrara günlük etkisi; otoriter rejimde düşük destek iki kat acıtır. */
export function supportStability(c: Country): Reason[] {
  const gap = c.support - 50;
  const mult = c.regime === 'authoritarian' && gap < 0 ? AUTHORITARIAN_LOW_SUPPORT_MULT : 1;
  const amount = STABILITY_WEIGHT * gap * mult;
  return amount === 0 ? [] : [{ label: tx('Halk desteği'), amount }];
}

const towards = (value: number, target: number) => value + (target - value) / 2;

/** İktidar değişince politikalar varsayılana doğru yarı yarıya çekilir; yıpranma sıfırlanır. */
function changeGovernment(c: Country, day: number): Country {
  return {
    ...c,
    govSince: day,
    taxRate: clamp(towards(c.taxRate, DEFAULT_POLICY.taxRate), ...LIMITS.taxRate),
    spending: {
      health: clamp(towards(c.spending.health, DEFAULT_POLICY.health), ...LIMITS.spending),
      education: clamp(towards(c.spending.education, DEFAULT_POLICY.education), ...LIMITS.spending),
      infrastructure: clamp(towards(c.spending.infrastructure, DEFAULT_POLICY.infrastructure), ...LIMITS.spending),
      military: clamp(towards(c.spending.military, c.spending.military * DEFAULT_POLICY.militaryKeep), ...LIMITS.spending),
    },
    stability: clamp(c.stability + LOSS_STABILITY, ...LIMITS.stability),
    support: RESET_SUPPORT,
  };
}

/** Günlük siyaset adımı: destek hedefe yaklaşır, günü gelen (ya da geçmiş) seçimler yapılır. */
export function stepPolitics(state: GameState): GameState {
  const countries: Record<string, Country> = {};
  const logs: LogEntry[] = [];
  const results: ElectionResult[] = [];
  const watched = new Set(humans(state).flatMap((player) => [player, ...(state.neighbors[player] ?? [])]));
  const idx = buildStrategicIndex(state);
  const dipIdx = buildDiplomacyIndex(state);
  for (const [id, c0] of Object.entries(state.countries)) {
    let c: Country = { ...c0, support: clamp(c0.support + SUPPORT_ADJUST * (supportTarget(state, id, idx, dipIdx) - c0.support), ...LIMITS.support) };
    const period = electionPeriod(c.regime);
    if (period !== null && c.nextElection !== null && c.nextElection <= state.day && !holdsElections(state, id)) c.nextElection = state.day + POSTPONE_DAYS;
    else if (period !== null && c.nextElection !== null && c.nextElection <= state.day) {
      const needed = c.regime === 'democracy' ? ELECTION_WIN.democracy : ELECTION_WIN.hybrid;
      const vote = electionShare(state, id, c.support);
      const won = vote >= needed;
      const share = won ? Math.round(vote) : Math.min(Math.round(vote), needed - 1);
      results.push({ id, day: state.day, share: vote, needed, won });
      c = won
        ? { ...c, stability: clamp(c.stability + WIN_STABILITY, ...LIMITS.stability), support: clamp(c.support + WIN_SUPPORT, ...LIMITS.support) }
        : changeGovernment(c, state.day);
      c.nextElection = Math.max(c0.nextElection! + termOf(state, id), state.day + 1);
      if (watched.has(id)) {
        const text = won
          ? tx`Seçim (${c.name}): iktidar kazandı, halk desteği %${share}`
          : tx`Seçim (${c.name}): iktidar değişti (destek %${share}); vergi ve harcamalar yeni hükümetin çizgisine çekiliyor`;
        logs.push({ day: state.day, countryId: id, text });
      }
    }
    countries[id] = c;
  }
  const next = appendLog({ ...state, countries }, logs);
  return results.length > 0 ? settleElections(next, results) : next;
}
