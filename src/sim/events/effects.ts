import { adjustRelation, pairKey } from '../diplomacy/relations';
import { isAtWar, signPeace } from '../military/war';
import { gambleTest } from './chance';
import { hasResource } from '../identity';
import { appendLog } from '../log';
import { clamp, LIMITS, type Country, type EventKind, type GameState, type ScheduledEvent } from '../types';
import { EVENTS } from './catalog';
import { growthFlow, SUPPORT_DAYS } from './active';
import { describeEffects, type EventEffect } from './effectText';
import { humans, isHuman } from '../seats';

export type { EventEffect } from './effectText';

const CHAIN_AFTER_ELECTION_DAYS = 30;

/** Oyuncuyu ilgilendiren olay mı: oyuncunun kendisi, karşı taraf ya da bir komşusu. */
export function concernsPlayer(state: GameState, countryId: string, otherId: string | null): boolean {
  return concernedBy(state, state.playerId, countryId, otherId);
}

function concernedBy(state: GameState, player: string | null, countryId: string, otherId: string | null): boolean {
  return player !== null && (countryId === player || otherId === player || (state.neighbors[player] ?? []).includes(countryId));
}

const concernsAnyone = (state: GameState, countryId: string, otherId: string | null): boolean => humans(state).some((id) => concernedBy(state, id, countryId, otherId));

/** Olayı ilgilendirdiği oyunculara yazar; ilgi, olaydan önceki dünyaya (`before`) göredir. */
export function logConcerned(state: GameState, before: GameState, countryId: string, otherId: string | null, text: string): GameState {
  if (!before.seats) return concernsPlayer(before, countryId, otherId) ? appendLog(state, [{ day: before.day, countryId, text }]) : state;
  return appendLog(state, humans(before).filter((id) => concernedBy(before, id, countryId, otherId)).map((to) => ({ day: before.day, countryId, text, to })));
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
  let fortune = state.fortune;
  const relate = (other: string, amount: number) => {
    if (other !== countryId && next.countries[other]) next = adjustRelation(next, countryId, other, amount);
  };

  // Şartlı seçimlerin sonucu burada belli olur; gerisi olağan etkilerle aynı yoldan geçer
  const certain: EventEffect[] = [];
  for (const e of effects) {
    if (e.type !== 'gamble') { certain.push(e); continue; }
    const { won } = gambleTest(state, countryId, otherId, e);
    const outcome = won ? e.win : e.lose;
    certain.push(...outcome);
    if (fortune) fortune = { ...fortune, last: { countryId, kind, won, day: state.day, text: describeEffects(outcome, c.gdp) } };
  }

  for (const e of certain) {
    switch (e.type) {
      case 'gdp':
        c.gdp = Math.max(1, c.gdp * (1 + e.pct));
        break;
      case 'stability':
        c.stability = clamp(c.stability + e.amount, ...LIMITS.stability);
        break;
      case 'support':
        c.support = clamp(c.support + e.amount, ...LIMITS.support);
        activeEvents.push({ kind, countryId, start: state.day, end: state.day + SUPPORT_DAYS, growth: 0, stability: 0, support: e.amount });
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
        activeEvents.push({ kind, countryId, start: state.day, end: state.day + e.days, growth: e.rate, stability: 0, income: growthFlow(base.gdp, e.rate) });
        break;
      case 'calm':
        activeEvents.push({ kind, countryId, start: state.day, end: state.day + e.days, growth: 0, stability: e.amount });
        break;
      case 'debtCut':
        c.debt *= 1 - e.pct;
        break;
      case 'energyShock':
        energyShock += e.amount;
        break;
      case 'relation':
        if (e.target === 'other') {
          if (otherId) relate(otherId, e.amount);
        } else if (e.target === 'oilExporters') {
          for (const o of Object.values(state.countries)) if (hasResource(o, 'oil')) relate(o.id, e.amount);
        } else if (e.target === 'neighbors') {
          for (const o of state.neighbors[countryId] ?? []) relate(o, e.amount);
        } else if (base.regime === 'democracy') {
          for (const o of Object.values(state.countries)) if (o.regime === 'democracy') relate(o.id, e.amount);
        }
        break;
      case 'income':
        c.treasury += c.gdp * e.gdpShare;
        break;
      case 'capital':
        c.diplomaticCapital = clamp((c.diplomaticCapital ?? 0) + e.amount, 0, 100);
        break;
      case 'truce':
        if (otherId && next.countries[otherId] && !isAtWar(next, countryId, otherId)) {
          const key = pairKey(countryId, otherId);
          const cooldowns = { ...next.cooldowns };
          delete cooldowns[`warprep:${otherId}>${countryId}`]; // sınırdaki yığınak dağılır
          next = { ...next, cooldowns, truces: { ...next.truces, [key]: Math.max(next.truces?.[key] ?? 0, state.day + e.days) } };
        }
        break;
      case 'front': {
        const key = otherId ? pairKey(countryId, otherId) : '';
        const war = next.wars[key];
        const lim = Math.max(95, Math.abs(war?.control ?? 0)); // olay cepheyi tek başına bitirmez, ilerlemiş cepheyi de geri çekmez
        if (war && lim < 100) next = { ...next, wars: { ...next.wars, [key]: { ...war, control: clamp(war.control + (war.attacker === countryId ? e.amount : -e.amount), -lim, lim) } } };
        break;
      }
      case 'mediate': {
        const war = otherId ? Object.values(next.wars).find((w) => (w.attacker === otherId || w.defender === otherId) && !w.allyOf && !w.pact && !isHuman(next, w.attacker) && !isHuman(next, w.defender)) : undefined;
        if (war) next = signPeace(next, war.attacker, war.defender);
        break;
      }
      case 'gamble':
        break;
      case 'chain': {
        const day = e.delay === 'afterElection' ? (c.nextElection === null ? null : c.nextElection + CHAIN_AFTER_ELECTION_DAYS) : state.day + e.delay;
        if (day !== null) scheduled.push({ kind: e.kind, countryId, otherId, day, chance: 1 });
        break;
      }
    }
  }

  next = {
    ...next,
    ...(fortune ? { fortune } : {}),
    countries: { ...next.countries, [countryId]: c },
    energyShock,
    activeEvents,
    scheduledEvents: [...next.scheduledEvents, ...scheduled],
    recentEvents: [...next.recentEvents, { kind, countryId, day: state.day }],
  };
  if (concernsAnyone(state, countryId, otherId)) {
    const summary = describeEffects(certain, c.gdp);
    const otherName = otherId && state.countries[otherId] ? ` — ${state.countries[otherId].name}` : '';
    next = logConcerned(next, state, countryId, otherId, `${EVENTS[kind].label} (${base.name}${otherName})${summary ? `: ${summary}` : ''}`);
  }
  return next;
}

/** Günü gelen zincir olaylarını uygular (seçeneksiz); günü gelen kesin olur, yalnız ülkesi kalmamışsa düşer. */
export function processScheduled(state: GameState): GameState {
  if (!state.scheduledEvents.some((e) => e.day <= state.day)) return state;
  const due = state.scheduledEvents.filter((e) => e.day <= state.day);
  let next: GameState = { ...state, scheduledEvents: state.scheduledEvents.filter((e) => e.day > state.day) };
  for (const e of due) {
    if (!next.countries[e.countryId]) continue;
    next = applyEffects(next, e.kind, e.countryId, e.otherId, EVENTS[e.kind].effects ?? []);
  }
  return next;
}
