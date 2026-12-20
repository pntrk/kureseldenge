import { clamp, type GameState, type Reason } from '../types';
import { pairKey, RELATION_LIMITS } from './relations';

const TRADE_GROWTH_PER_TREATY = 0.003;
const MAX_TRADE_GROWTH = 0.015;
const SANCTION_IMPACT = 0.02 * 10; // yaptırım uygulayanların dünya GSYİH payı başına büyüme kaybı
const MAX_SANCTION_LOSS = 0.03;
const SANCTION_COST_PER_SANCTION = 0.001;
const DRIFT_RATE = 0.01;
const DRIFT_EPSILON = 0.01;
const TARGETS = { trade: 20, nonAggression: 15, alliance: 30, sanction: -40, war: -50 } as const;

export interface DiplomacyIndex {
  tradeCount: Record<string, number>;
  sanctionedBy: Record<string, string[]>;
  sanctionsImposed: Record<string, number>;
}

export function buildDiplomacyIndex(state: GameState): DiplomacyIndex {
  const index: DiplomacyIndex = { tradeCount: {}, sanctionedBy: {}, sanctionsImposed: {} };
  for (const t of Object.values(state.treaties)) {
    if (t.type !== 'trade') continue;
    index.tradeCount[t.a] = (index.tradeCount[t.a] ?? 0) + 1;
    index.tradeCount[t.b] = (index.tradeCount[t.b] ?? 0) + 1;
  }
  for (const s of Object.values(state.sanctions)) {
    (index.sanctionedBy[s.target] ??= []).push(s.by);
    index.sanctionsImposed[s.by] = (index.sanctionsImposed[s.by] ?? 0) + 1;
  }
  return index;
}

/** Diplomasiden gelen yıllık büyüme oranı nedenleri (stepEconomy'ye verilir). */
export function diplomaticGrowth(state: GameState, countryId: string, worldGdp: number, index = buildDiplomacyIndex(state)): Reason[] {
  const reasons: Reason[] = [];
  const trades = index.tradeCount[countryId] ?? 0;
  if (trades > 0) reasons.push({ label: 'Ticaret anlaşmaları', amount: Math.min(MAX_TRADE_GROWTH, TRADE_GROWTH_PER_TREATY * trades) });

  const sanctioners = index.sanctionedBy[countryId] ?? [];
  if (sanctioners.length > 0 && worldGdp > 0) {
    const share = sanctioners.reduce((s, id) => s + (state.countries[id]?.gdp ?? 0), 0) / worldGdp;
    reasons.push({ label: 'Maruz kalınan yaptırımlar', amount: -Math.min(MAX_SANCTION_LOSS, SANCTION_IMPACT * share) });
  }

  const imposed = index.sanctionsImposed[countryId] ?? 0;
  if (imposed > 0) reasons.push({ label: 'Uygulanan yaptırımlar', amount: -SANCTION_COST_PER_SANCTION * imposed });
  return reasons;
}

/** İlişkileri anlaşma/yaptırım hedeflerine doğru her gün biraz kaydırır. */
export function driftRelations(state: GameState): GameState {
  const targets = new Map<string, number>();
  for (const t of Object.values(state.treaties)) {
    const key = pairKey(t.a, t.b);
    targets.set(key, (targets.get(key) ?? 0) + TARGETS[t.type]);
  }
  const sanctionedPairs = new Set(Object.values(state.sanctions).map((s) => pairKey(s.by, s.target)));
  for (const key of sanctionedPairs) targets.set(key, (targets.get(key) ?? 0) + TARGETS.sanction);
  for (const w of Object.values(state.wars)) {
    const key = pairKey(w.attacker, w.defender);
    targets.set(key, (targets.get(key) ?? 0) + TARGETS.war);
  }

  const relations: Record<string, number> = {};
  for (const key of new Set([...Object.keys(state.relations), ...targets.keys()])) {
    const base = state.history[key] ?? 0;
    const value = state.relations[key] ?? base;
    const extra = targets.get(key) ?? 0;
    const next = clamp(value + DRIFT_RATE * (base + extra - value), ...RELATION_LIMITS);
    if (extra === 0 && Math.abs(next - base) < DRIFT_EPSILON) continue; // tarihsel değere döndü: kayda gerek yok
    relations[key] = next;
  }
  return { ...state, relations };
}
