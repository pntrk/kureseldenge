import { zaman } from '../clock';
import { adjustRelation, getRelation, hasTreaty } from '../diplomacy/relations';
import { dares } from '../nuclear/shield';
import { strength } from '../military/forces';
import { attackOdds } from '../military/odds';
import { applyCasualtiesToGroups, zeroForces } from '../military/groups';
import { syncInventory } from '../military/models';
import { manpowerTotal } from '../military/units';
import { declareWar, isDigesting, PLAYER_GRACE_DAYS, warsOf } from '../military/war';
import { appendLog } from '../log';
import { pick } from '../rng';
import { clamp, LIMITS, UNIT_TYPES, type Country, type EventKind, type GameState, type Reason } from '../types';
import { borderRivals, coldNeighbors, coldOnes, enemiesOf, EVENTS, pipelineBuyers, rapprochementPartners, refugeeSources, warmOnes, warringOthers } from './catalog';
import { moodOf } from '../fortune/mood';
import { hasResource } from '../identity';
import { applyEffects } from './effects';
import { isHuman } from '../seats';
import { logConcerned } from '../events/effects';
import { num, tx } from '../../i18n';

const ESCALATION_RELATION = -70; // sınır olayından sonra ilişki bunun altındaysa
const ESCALATION_STRENGTH = 1.8; // yapay zekâ en az bu kadar güçlüyse, yardıma gelecekler karşısında da zayıf kalmıyorsa savaş çıkar

const pct = (n: number) => tx`%${num(Math.round(n * 1000) / 10)}`;

/** Olayın karşı tarafını seçer (sınır olayı: komşu; mülteci: kaynak komşu). */
export function eventOther(state: GameState, kind: EventKind, countryId: string, rng: number): { otherId: string | null; rng: number } {
  let pool: string[] = [];
  if (kind === 'border') pool = borderRivals(state, countryId);
  else if (kind === 'refugees') pool = refugeeSources(state, countryId);
  else if (kind === 'rapprochement' || kind === 'diplomaticSummit') pool = rapprochementPartners(state, countryId);
  else if (kind === 'pipelineDeal') pool = pipelineBuyers(state, countryId);
  else if (kind === 'spyRing' || kind === 'defector') pool = coldOnes(state, countryId);
  else if (kind === 'borderShow') pool = coldNeighbors(state, countryId);
  else if (kind === 'mediation') pool = warringOthers(state, countryId);
  else if (kind === 'allyPlea') pool = warmOnes(state, countryId);
  else if (kind === 'frontRaid' || kind === 'corridor') pool = enemiesOf(state, countryId);
  else if (kind === 'cyberAttack') {
    // Saldırının izi en kötü ilişkideki ülkeye çıkar (eşitlikte alfabetik).
    const others = Object.keys(state.countries).filter((n) => n !== countryId).sort();
    if (others.length === 0) return { otherId: null, rng };
    const worst = others.reduce((a, b) => (getRelation(state, countryId, b) < getRelation(state, countryId, a) ? b : a));
    return { otherId: worst, rng };
  }
  if (pool.length === 0) return { otherId: null, rng };
  const r = pick(rng, [...pool].sort());
  return { otherId: r.item, rng: r.rng };
}

/** Katalogdaki anlık ve süreli etkileri uygular; oyuncuyu ya da komşusunu ilgilendiriyorsa günlüğe yazar. */
export function applyEvent(state: GameState, kind: EventKind, countryId: string, otherId: string | null, option: number): GameState {
  const base = state.countries[countryId];
  if (!base) return state;
  // Yeni olaylar veriyle tanımlıdır: seçeneğin ya da olayın etki listesi genel uygulayıcıdan geçer.
  const def = EVENTS[kind];
  const dataEffects = def.options.length > 0 ? def.options[option]?.effects : def.effects;
  if (dataEffects) return applyEffects(state, kind, countryId, otherId, dataEffects);
  let c: Country = { ...base };
  let next = state;
  const notes: string[] = [];
  let growth = 0;
  let stabilityPerDay = 0;
  let days = 0;
  const stab = (d: number) => {
    c.stability = clamp(c.stability + d, ...LIMITS.stability);
    notes.push(tx`istikrar ${d > 0 ? '+' : ''}${d}`);
  };
  const pay = (amount: number) => {
    const paid = Math.min(c.treasury, amount);
    c.treasury -= paid;
    c.debt += amount - paid;
  };
  const relate = (other: string | null, d: number) => {
    if (!other) return;
    next = adjustRelation(next, countryId, other, d);
    notes.push(tx`${next.countries[other]?.name ?? other} ile ilişki ${d > 0 ? '+' : ''}${d}`);
  };
  const neighbors = (state.neighbors[countryId] ?? []).filter((n) => state.countries[n]);

  switch (kind) {
    case 'earthquake':
      c.gdp *= 0.98;
      notes.push(tx('GSYİH −%2'));
      stab(-5);
      growth = -0.03;
      days = 180;
      if (option === 0) {
        c.debt += c.gdp * 0.005;
        stab(3);
      } else if (option === 1) {
        pay(c.gdp * 0.01);
        growth /= 2;
      }
      break;
    case 'crisis':
      days = 365;
      if (option === 1) {
        stab(-8);
        growth = -0.02;
      } else {
        c.debt += c.gdp * 0.03;
        growth = -0.01;
      }
      break;
    case 'boom':
      growth = 0.03;
      days = 365;
      break;
    case 'govCrisis':
      stab(-15);
      if (option === 1) {
        stab(10);
        for (const n of neighbors) relate(n, -10);
      } else {
        stab(5);
        growth = -0.01;
        days = 90;
      }
      break;
    case 'coup':
      c.stability = 25;
      // Asker sayısı birlik kollarından türetilir: kesinti kollara ve envantere işlenmezse ertesi gün geri gelir
      for (const u of UNIT_TYPES) c.forces = { ...c.forces, [u]: c.forces[u] * 0.8 };
      c = syncInventory({ ...c, troops: manpowerTotal(c.forces) }, state.customModels);
      notes.push(tx`istikrar ${25}`, tx('ordu −%20'));
      break;
    case 'border':
      relate(otherId, option === 1 ? -15 : -60);
      stab(option === 1 ? -3 : 5);
      break;
    case 'discovery':
      growth = 0.02;
      days = 730;
      for (const n of neighbors) relate(n, -10);
      break;
    case 'refugees':
      c.unemployment = clamp(c.unemployment + 2, ...LIMITS.unemployment);
      notes.push(tx('işsizlik +2'));
      stab(-5);
      if (option === 1) {
        relate(otherId, 15);
        stab(-5);
      } else relate(otherId, -15);
      break;
    case 'pandemic':
      days = 120;
      growth = option === 1 ? -0.05 : -0.02;
      stabilityPerDay = option === 1 ? 0 : -0.1;
      break;
    case 'rapprochement':
      relate(otherId, 30);
      break;
    case 'tech':
      growth = 0.015;
      days = 1095;
      break;
  }
  c.gdp = Math.max(c.gdp, 1);
  next = { ...next, countries: { ...next.countries, [countryId]: c }, recentEvents: [...next.recentEvents, { kind, countryId, day: state.day }] };
  if (kind === 'coup') next = applyCasualtiesToGroups(next, countryId, '', zeroForces()); // ordu grupları yeni mevcuda sığar
  if (days > 0 && (growth !== 0 || stabilityPerDay !== 0)) {
    next = { ...next, activeEvents: [...next.activeEvents, { kind, countryId, start: state.day, end: state.day + days, growth, stability: stabilityPerDay }] };
    if (growth !== 0) notes.push(tx`ekonomi ${growth > 0 ? '+' : '−'}${pct(Math.abs((growth * days) / 365))}, ${zaman(days)} içinde`);
  }
  next = logConcerned(next, state, countryId, otherId, `${EVENTS[kind].label} (${base.name}): ${notes.join(', ')}`);
  // Sınır olayı tırmanabilir: düşmanca ilişki + yeterli üstünlük → yapay zekâ savaş ilan eder.
  // Yalnızca sert karşılıkta (seçenek 0); savaştaki, paktlı ya da gücü sıfır taraflar arasında tırmanmaz.
  if (kind === 'border' && option === 0 && otherId && next.countries[otherId] && getRelation(next, countryId, otherId) < ESCALATION_RELATION && !hasTreaty(next, countryId, otherId, 'nonAggression')) {
    // İki taraftan güçlü olan ilan eder (oyuncu adına asla; oyuncunun ilk yılı korunur).
    const [strong, weak] =
      strength(next.countries[countryId], next.customModels) >= strength(next.countries[otherId], next.customModels)
        ? [countryId, otherId]
        : [otherId, countryId];
    const strongPower = strength(next.countries[strong], next.customModels);
    const protectedPlayer = isHuman(state, weak) && state.day < PLAYER_GRACE_DAYS;
    if (
      !isHuman(state, strong) &&
      !protectedPlayer &&
      strongPower > 0 &&
      warsOf(next, strong).length === 0 &&
      !isDigesting(next, strong) &&
      strongPower >= ESCALATION_STRENGTH * dares(next, strong, weak) * strength(next.countries[weak], next.customModels) &&
      attackOdds(next, strong, weak) >= 1
    ) {
      next = declareWar(next, strong, weak);
    }
  }
  return next;
}

const MARK_DAYS = 30;

export function expireEvents(state: GameState): GameState {
  const staleActive = state.activeEvents.some((e) => e.end <= state.day);
  const staleRecent = state.recentEvents.some((e) => state.day - e.day >= MARK_DAYS);
  if (!staleActive && !staleRecent) return state;
  return {
    ...state,
    activeEvents: staleActive ? state.activeEvents.filter((e) => e.end > state.day) : state.activeEvents,
    recentEvents: staleRecent ? state.recentEvents.filter((e) => state.day - e.day < MARK_DAYS) : state.recentEvents,
  };
}

export function eventGrowth(state: GameState, id: string): Reason[] {
  const evs = state.activeEvents;
  const fallout = state.nuclear?.fallout;
  let out: Reason[] | null = fallout !== undefined && fallout > state.day ? [{ label: tx('Nükleer felaket'), amount: -0.03 }] : null;
  const mood = moodOf(state);
  if (mood) {
    const amount = mood.growth + (mood.resource ? (hasResource(state.countries[id], mood.resource.id) ? mood.resource.have : mood.resource.lack) : 0);
    if (amount !== 0) (out ??= []).push({ label: tx`Dünyanın hali: ${mood.label}`, amount });
  }
  for (let i = 0; i < evs.length; i++) {
    const e = evs[i];
    if (e.countryId === id && e.growth !== 0) {
      if (!out) out = [];
      out.push({ label: tx`Olay: ${EVENTS[e.kind].label}`, amount: e.growth });
    }
  }
  return out ?? [];
}

export function eventStability(state: GameState, id: string): Reason[] {
  const evs = state.activeEvents;
  if (evs.length === 0) return [];
  let out: Reason[] | null = null;
  for (let i = 0; i < evs.length; i++) {
    const e = evs[i];
    if (e.countryId === id && e.stability !== 0) {
      if (!out) out = [];
      out.push({ label: tx`Olay: ${EVENTS[e.kind].label}`, amount: e.stability });
    }
  }
  return out ?? [];
}
