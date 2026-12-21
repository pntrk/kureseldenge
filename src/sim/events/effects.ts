import { adjustRelation } from '../diplomacy/relations';
import { hasResource } from '../identity';
import { appendLog } from '../log';
import { nextRandom } from '../rng';
import { clamp, LIMITS, type Country, type EventKind, type GameState, type ScheduledEvent } from '../types';
import { EVENTS } from './catalog';
import { describeEffects, type EventEffect } from './effectText';

export type { EventEffect } from './effectText';

const CHAIN_AFTER_ELECTION_DAYS = 30;

/** Oyuncuyu ilgilendiren olay mı: oyuncunun kendisi, karşı taraf ya da bir komşusu. */
export function concernsPlayer(state: GameState, countryId: string, otherId: string | null): boolean {
  const player = state.playerId;
  return player !== null && (countryId === player || otherId === player || (state.neighbors[player] ?? []).includes(countryId));
}

/** Veriyle tanımlanan etkileri sırayla uygular; günlüğe ve harita işaretine yazar. */
export function applyEffects(state: GameState, kind: EventKind, countryId: string, otherId: string | null, effects: readonly EventEffect[]): GameState {
  const base = state.countries[countryId];
  if (!base) return state;
  const c: Country = { ...base, spending: { ...base.spending } };
  let next = state;
  let energyShock = state.energyShock;
  const activeEvents = [...state.activeEvents];
  const scheduled: ScheduledEvent[] = [];
  const relate = (other: string, amount: number) => {
    if (other !== countryId && next.countries[other]) next = adjustRelation(next, countryId, other, amount);
  };

  for (const e of effects) {
    switch (e.type) {
      case 'gdp':
        c.gdp = Math.max(1, c.gdp * (1 + e.pct));
        break;
      case 'stability':
        c.stability = clamp(c.stability + e.amount, ...LIMITS.stability);
        break;
      case 'support':
        c.support = clamp(c.support + e.amount, ...LIMITS.support);
        break;
      case 'unemployment':
        c.unemployment = clamp(c.unemployment + e.amount, ...LIMITS.unemployment);
        break;
      case 'taxCut':
        c.taxRate = clamp(c.taxRate - e.points / 100, ...LIMITS.taxRate);
        break;
      case 'treasury': {
        const amount = c.gdp * e.gdpShare;
        const paid = Math.min(c.treasury, amount);
        c.treasury -= paid;
        c.debt += amount - paid;
        break;
      }
      case 'debt':
        c.debt += c.gdp * e.gdpShare;
        break;
      case 'growth':
        activeEvents.push({ kind, countryId, start: state.day, end: state.day + e.days, growth: e.rate, stability: 0 });
        break;
      case 'energyShock':
        energyShock += e.amount;
        break;
      case 'relation':
        if (e.target === 'other') {
          if (otherId) relate(otherId, e.amount);
        } else if (e.target === 'oilExporters') {
          for (const o of Object.values(state.countries)) if (hasResource(o, 'oil')) relate(o.id, e.amount);
        } else if (base.regime === 'democracy') {
          for (const o of Object.values(state.countries)) if (o.regime === 'democracy') relate(o.id, e.amount);
        }
        break;
      case 'chain': {
        const day = e.delay === 'afterElection' ? (c.nextElection === null ? null : c.nextElection + CHAIN_AFTER_ELECTION_DAYS) : state.day + e.delay;
        if (day !== null) scheduled.push({ kind: e.kind, countryId, otherId, day, chance: e.chance ?? 1 });
        break;
      }
    }
  }

  next = {
    ...next,
    countries: { ...next.countries, [countryId]: c },
    energyShock,
    activeEvents,
    scheduledEvents: [...next.scheduledEvents, ...scheduled],
    recentEvents: [...next.recentEvents, { kind, countryId, day: state.day }],
  };
  if (concernsPlayer(state, countryId, otherId)) {
    const summary = describeEffects(effects);
    const otherName = otherId && state.countries[otherId] ? ` — ${state.countries[otherId].name}` : '';
    next = appendLog(next, [{ day: state.day, countryId, text: `${EVENTS[kind].label} (${base.name}${otherName})${summary ? `: ${summary}` : ''}` }]);
  }
  return next;
}

/** Günü gelen zincir olaylarını uygular (seçeneksiz); ülkesi yoksa ya da şansı tutmazsa düşer. */
export function processScheduled(state: GameState): GameState {
  if (!state.scheduledEvents.some((e) => e.day <= state.day)) return state;
  const due = state.scheduledEvents.filter((e) => e.day <= state.day);
  let next: GameState = { ...state, scheduledEvents: state.scheduledEvents.filter((e) => e.day > state.day) };
  let rng = state.rng;
  for (const e of due) {
    if (!next.countries[e.countryId]) continue;
    if (e.chance < 1) {
      const r = nextRandom(rng);
      rng = r.rng;
      if (r.value >= e.chance) continue;
    }
    next = applyEffects(next, e.kind, e.countryId, e.otherId, EVENTS[e.kind].effects ?? []);
  }
  return { ...next, rng };
}
