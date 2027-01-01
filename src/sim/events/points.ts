import { isEnergyExporter } from '../identity';
import type { EventKind, GameState } from '../types';
import { EVENTS } from './catalog';
import { SEASON_STEPS } from '../clock';
import { growthFlow } from './active';
import { gambleTest } from './chance';
import type { EventEffect } from './effectText';

/** Karar puanı kuralı: her cevap TABAN puan verir; kaynağı daha kötü olan seçenek, aradaki farkın puanını da verir. Böylece her kart "kaynak mı, puan mı" sorusudur. Bedel ödemeyen ve bir şey kazandırmayan seçenek (bekle, karışma) yalnız TABAN alır. */
const TABAN = 5, EN_COK = 40, ORAN = 0.7;
const HAZINE = 9e7;

/** Bir etkinin kaynak karşılığı (1 = bir hazine puanı). */
function worth(state: GameState, id: string, other: string | null, e: EventEffect): number {
  const c = state.countries[id];
  const share = (n: number) => (c.gdp * n) / HAZINE;
  switch (e.type) {
    case 'treasury': return -share(e.gdpShare);
    case 'income': return share(e.gdpShare);
    case 'debt': return -share(e.gdpShare) / 2;
    case 'stability': return e.amount * 1.5;
    case 'support': return e.amount;
    case 'unemployment': return e.amount * -3;
    case 'growth': return (growthFlow(c.gdp, e.rate) * Math.min(SEASON_STEPS, e.days)) / HAZINE + ((e.rate * e.days) / 365) * 300;
    case 'calm': return e.amount * e.days * 1.5;
    case 'debtCut': return (c.debt * e.pct) / HAZINE / 2;
    case 'gdp': return e.pct * 800;
    case 'relation': return e.amount * 0.4;
    case 'capital': return e.amount * 1.2;
    case 'energyShock': return e.amount * (isEnergyExporter(c) ? 20 : -20);
    case 'taxCut': return e.points * -3;
    case 'truce': return e.days / 12;
    case 'front': return e.amount * 3;
    case 'mediate': return 5;
    case 'gamble': return total(state, id, other, gambleTest(state, id, other, e).won ? e.win : e.lose);
    case 'chain': return total(state, id, other, EVENTS[e.kind].effects ?? []);
  }
}
const total = (state: GameState, id: string, other: string | null, L: readonly EventEffect[]): number => L.reduce((n, e) => n + worth(state, id, other, e), 0);

const PAYS = new Set<EventEffect['type']>(['treasury', 'debt', 'capital', 'taxCut']);
/** Edilgen seçenek: ödeme de kazanç da yok. */
const passive = (state: GameState, id: string, other: string | null, L: readonly EventEffect[]): boolean => L.every((e) => e.type !== 'gamble' && !PAYS.has(e.type) && worth(state, id, other, e) <= 0);

/** Etkileri veriyle değil kodla uygulanan eski olayların seçenek değerleri. */
const ESKI: Partial<Record<EventKind, number[]>> = { border: [-17, -10], refugees: [-20, -15] };

/** Seçeneklerin puanı. `war`: sınır olayında sert karşılık savaş çıkarıyor mu. */
export function optionPoints(state: GameState, kind: EventKind, id: string, other: string | null, war = false): number[] {
  const V = EVENTS[kind].options.map((o, i) => (o.effects ? total(state, id, other, o.effects) : (ESKI[kind]?.[i] ?? 0) - (war && kind === 'border' && i === 0 ? 40 : 0)));
  const best = Math.max(...V);
  return V.map((v, i) => { const L = EVENTS[kind].options[i].effects; return L && passive(state, id, other, L) ? TABAN : Math.min(EN_COK, TABAN + Math.round(((best - v) * ORAN) / 5) * 5); });
}
