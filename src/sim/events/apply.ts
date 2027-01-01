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
import { borderRivals, coldNeighbors, coldOnes, enemiesOf, EVENTS, needyFriends, pipelineBuyers, rapprochementPartners, refugeeSources, warringOthers } from './catalog';
import { moodOf } from '../fortune/mood';
import { hasResource } from '../identity';
import { applyEffects } from './effects';
import { fitOf } from './fit';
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
  else if (kind === 'allyPlea') pool = needyFriends(state, countryId);
  else if (kind === 'frontRaid' || kind === 'corridor') pool = enemiesOf(state, countryId);
  else if (kind === 'cyberAttack') {
    // Saldırının izi en kötü ilişkideki ülkeye çıkar (eşitlikte alfabetik).
    const others = Object.keys(state.countries).filter((n) => n !== countryId).sort();
    if (others.length === 0) return { otherId: null, rng };
    const worst = others.reduce((a, b) => (getRelation(state, countryId, b) < getRelation(state, countryId, a) ? b : a));
    return { otherId: worst, rng };
  }
  if (pool.length === 0) return { otherId: null, rng };
  // Oyuncuya sorulacaksa karşı taraf da o günün hâline uymalı
  if (isHuman(state, countryId) && EVENTS[kind].options.length) { const fit = pool.filter((x) => fitOf(state, countryId, kind, x).weight > 0); if (fit.length) pool = fit; }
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
  const stab = (d: number) => {
    c.stability = clamp(c.stability + d, ...LIMITS.stability);
    notes.push(tx`istikrar ${d > 0 ? '+' : ''}${d}`);
  };
  const relate = (other: string | null, d: number) => {
    if (!other) return;
    next = adjustRelation(next, countryId, other, d);
    notes.push(tx`${next.countries[other]?.name ?? other} ile ilişki ${d > 0 ? '+' : ''}${d}`);
  };

  switch (kind) {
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
    case 'refugees':
      c.unemployment = clamp(c.unemployment + 2, ...LIMITS.unemployment);
      notes.push(tx('işsizlik +2'));
      stab(-5);
      if (option === 1) {
        relate(otherId, 15);
        stab(-5);
      } else relate(otherId, -15);
      break;
  }
  c.gdp = Math.max(c.gdp, 1);
  next = { ...next, countries: { ...next.countries, [countryId]: c }, recentEvents: [...next.recentEvents, { kind, countryId, day: state.day }] };
  if (kind === 'coup') next = applyCasualtiesToGroups(next, countryId, '', zeroForces()); // ordu grupları yeni mevcuda sığar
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
