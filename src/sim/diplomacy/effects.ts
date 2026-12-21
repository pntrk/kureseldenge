import { hasResource, isEnergyExporter } from '../identity';
import { clamp, type GameState, type Reason } from '../types';
import { pairKey, RELATION_LIMITS } from './relations';

const TRADE_GROWTH_PER_WORLD_SHARE = 0.06; // ortakların dünya GSYİH payı × 0,06
const MAX_TRADE_GROWTH = 0.015;
export const MAX_TRADE_PARTNERS = 10;
const SANCTION_IMPACT = 0.02 * 10; // yaptırım uygulayanların dünya GSYİH payı başına büyüme kaybı
const MAX_SANCTION_LOSS = 0.03;
const SANCTION_COST_PER_SANCTION = 0.001;
const INDUSTRY_TRADE_MULT = 1.5; // sanayi ülkesi ticaretten daha çok kazanır
const ENERGY_SANCTION_MULT = 1.5; // enerji ithalatçısına enerji ihracatçısının yaptırımı daha çok acıtır
const DRIFT_RATE = 0.01;
const DRIFT_EPSILON = 0.01;
const TARGETS = { trade: 20, nonAggression: 15, alliance: 30, sanction: -40, war: -50 } as const;

export interface DiplomacyIndex {
  tradeCount: Record<string, number>;
  tradePartners: Record<string, string[]>;
  sanctionedBy: Record<string, string[]>;
  sanctionsImposed: Record<string, number>;
}

// Durum değişmez (immutable) olduğu için, aynı anlaşma/yaptırım nesneleri için indeks bir kez kurulur.
const indexCache = new WeakMap<object, WeakMap<object, DiplomacyIndex>>();

export function buildDiplomacyIndex(state: GameState): DiplomacyIndex {
  const byTreaties = indexCache.get(state.treaties) ?? new WeakMap<object, DiplomacyIndex>();
  indexCache.set(state.treaties, byTreaties);
  const cached = byTreaties.get(state.sanctions);
  if (cached) return cached;
  const index: DiplomacyIndex = { tradeCount: {}, tradePartners: {}, sanctionedBy: {}, sanctionsImposed: {} };
  for (const t of Object.values(state.treaties)) {
    if (t.type !== 'trade') continue;
    index.tradeCount[t.a] = (index.tradeCount[t.a] ?? 0) + 1;
    index.tradeCount[t.b] = (index.tradeCount[t.b] ?? 0) + 1;
    (index.tradePartners[t.a] ??= []).push(t.b);
    (index.tradePartners[t.b] ??= []).push(t.a);
  }
  for (const s of Object.values(state.sanctions)) {
    (index.sanctionedBy[s.target] ??= []).push(s.by);
    index.sanctionsImposed[s.by] = (index.sanctionsImposed[s.by] ?? 0) + 1;
  }
  byTreaties.set(state.sanctions, index);
  return index;
}

const allyCache = new WeakMap<object, Record<string, string[]>>();

/** Ülke → müttefikleri (anlaşmalar nesnesi değişmedikçe önbellekten). */
export function alliesIndex(state: GameState): Record<string, string[]> {
  const cached = allyCache.get(state.treaties);
  if (cached) return cached;
  const allies: Record<string, string[]> = {};
  for (const t of Object.values(state.treaties)) {
    if (t.type !== 'alliance') continue;
    (allies[t.a] ??= []).push(t.b);
    (allies[t.b] ??= []).push(t.a);
  }
  allyCache.set(state.treaties, allies);
  return allies;
}

/** Diplomasiden gelen yıllık büyüme oranı nedenleri (stepEconomy'ye verilir). */
export function diplomaticGrowth(state: GameState, countryId: string, worldGdp: number, index = buildDiplomacyIndex(state)): Reason[] {
  const reasons: Reason[] = [];
  const me = state.countries[countryId];
  const partners = index.tradePartners[countryId] ?? [];
  if (partners.length > 0 && worldGdp > 0) {
    // Büyük ekonomilerle ticaret daha değerlidir: bonus ortakların dünya GSYİH payına bağlı.
    const share = partners.reduce((s, id) => s + (state.countries[id]?.gdp ?? 0), 0) / worldGdp;
    const mult = me && hasResource(me, 'industry') ? INDUSTRY_TRADE_MULT : 1;
    reasons.push({ label: 'Ticaret anlaşmaları', amount: mult * Math.min(MAX_TRADE_GROWTH, TRADE_GROWTH_PER_WORLD_SHARE * share) });
  }

  const sanctioners = index.sanctionedBy[countryId] ?? [];
  if (sanctioners.length > 0 && worldGdp > 0) {
    const share = sanctioners.reduce((s, id) => s + (state.countries[id]?.gdp ?? 0), 0) / worldGdp;
    const energyBite = me && !isEnergyExporter(me) && sanctioners.some((id) => state.countries[id] && isEnergyExporter(state.countries[id]));
    const mult = energyBite ? ENERGY_SANCTION_MULT : 1;
    reasons.push({ label: 'Maruz kalınan yaptırımlar', amount: -mult * Math.min(MAX_SANCTION_LOSS, SANCTION_IMPACT * share) });
  }

  const imposed = index.sanctionsImposed[countryId] ?? 0;
  if (imposed > 0) reasons.push({ label: 'Uygulanan yaptırımlar', amount: -SANCTION_COST_PER_SANCTION * imposed });
  return reasons;
}

/** İlişkileri hedeflerine doğru kaydırır; `days` gün tek seferde (günlük %1'in bileşiği). */
export function driftRelations(state: GameState, days = 1): GameState {
  const rate = 1 - (1 - DRIFT_RATE) ** days;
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
    const next = clamp(value + rate * (base + extra - value), ...RELATION_LIMITS);
    if (extra === 0 && Math.abs(next - base) < DRIFT_EPSILON) continue; // tarihsel değere döndü: kayda gerek yok
    relations[key] = next;
  }
  return { ...state, relations };
}
