import { buildBlocs } from './diplomacy/actions';
import { driftRelations } from './diplomacy/effects';
import { getRelation, guaranteeKey, sanctionKey, treatyKey } from './diplomacy/relations';
import { initialPlayerGroups, syncDeploymentsFromGroups } from './military/groups';
import { frontKey } from './military/forces';
import { syncInventory } from './military/inventory';
import { manpowerTotal, UNITS } from './military/units';
import { settleReadiness } from './military/upkeep';
import { warKey } from './military/war';
import { restrictKey, treatyCooldownKey } from './ai';
import { hash } from '../data/history';
import { stabilityOffset } from './economy';
import { clamp, LIMITS, type Forces, type GameState, type StartWorld, type War } from './types';
import { humans, isHuman } from './seats';

const PACT_AGE = -365; // oyundan önce imzalanmış antlaşma ve garantiler
const SETTLED_DAYS = 100_000; // ilişkilerin eklentileriyle dengeye oturması için yeterli süzülme
const COLD_RELATION = -30; // bu ilişkinin altındakiler eski hasımdır
const COLD_WAR = [180, 3 * 365] as const; // en erken gün ve üstüne yayılan süre
const FIRST_TREATY = [20, 540] as const; // yapay zekânın ilk yeni antlaşması; var olanlar zaten kurulu
const HOT_SHARE = 35; // bu sezon erken ısınan eski hasımların yüzdesi
const HOT_FRONT = [30, 330] as const;
const COLD_SANCTION = [60, 4 * 365] as const;
const FRONT_SHARE = 0.6; // savaşla başlayan ülkenin cephedeki asker payı

/** Kurulu dünyaya gerçek ilişkileri, antlaşmaları, yaptırımları ve süren savaşları işler. İlişkiler bunların dengesinde başlar. */
export function applyWorld(state: GameState, world: StartWorld, seed: number): GameState {
  const countries = { ...state.countries };
  for (const [id, stability] of Object.entries(world.stability)) if (countries[id]) countries[id] = { ...countries[id], stability, baseStability: clamp(stability - stabilityOffset(countries[id]), ...LIMITS.stability) };
  for (const [id, support] of Object.entries(world.support)) if (countries[id]) countries[id] = { ...countries[id], support };
  for (const [id, day] of Object.entries(world.elections)) if (countries[id]?.nextElection) countries[id] = { ...countries[id], nextElection: day };
  for (const [id, threat] of Object.entries(world.threats)) if (countries[id]) countries[id] = { ...countries[id], threat };
  for (const [id, troops] of Object.entries(world.mobilized)) {
    const c = countries[id];
    if (!c) continue;
    const others = manpowerTotal({ ...c.forces, infantry: 0 });
    const forces: Forces = { ...c.forces, infantry: Math.max(c.forces.infantry, (troops - others) / UNITS.infantry.manpowerPerUnit) }; // seferberlik piyade getirir, araç getirmez
    countries[id] = syncInventory({ ...c, forces, troops: manpowerTotal(forces) });
  }
  const traits = Object.fromEntries(Object.entries(world.personalities).filter(([id]) => !isHuman(state, id)));
  const treaties = Object.fromEntries(world.treaties.map(([type, a, b]) => [treatyKey(type, a, b), { type, a, b, since: PACT_AGE }]));
  const sanctions = Object.fromEntries(world.sanctions.map(([by, target]) => [sanctionKey(by, target), { by, target, since: 0 }]));
  const guarantees = Object.fromEntries(world.guarantees.map(([guarantor, target]) => [guaranteeKey(guarantor, target), { guarantor, target, since: PACT_AGE }]));
  const wars: Record<string, War> = {};
  const deployments: Record<string, number> = {};
  let armyGroups = humans(state).reduce((groups, id) => (world.mobilized[id] ? [...groups.filter((g) => g.ownerId !== id), ...initialPlayerGroups(countries[id])] : groups), state.armyGroups);
  for (const w of world.wars) {
    wars[warKey(w.attacker, w.defender)] = { attacker: w.attacker, defender: w.defender, since: w.since, control: w.control, trenches: w.trenches, kind: 'land', attackerStance: 'balanced', defenderStance: 'defense', attackerCasualties: 0, defenderCasualties: 0 };
    for (const [me, enemy] of [[w.attacker, w.defender], [w.defender, w.attacker]]) {
      deployments[frontKey(me, enemy)] = countries[me].troops * FRONT_SHARE;
      armyGroups = armyGroups.map((g) => (g.ownerId === me && g.role === 'mixed' ? { ...g, assignedTo: enemy } : g));
    }
  }
  const next: GameState = {
    ...state,
    countries,
    history: world.relations,
    treaties,
    sanctions,
    guarantees,
    wars,
    deployments,
    armyGroups,
    blocs: { ...state.blocs, ...buildBlocs(countries, world.blocs) },
    ...(state.personalities ? { personalities: { ...state.personalities, ...traits } } : {}),
  };
  const calm = driftRelations(next, SETTLED_DAYS);
  const settled = settleReadiness({ ...calm, ...coldFronts(calm, seed) });
  return humans(state).reduce(syncDeploymentsFromGroups, settled);
}

/**
 * Birbirine yıllardır düşman ülkeler ilk ay birbirine girmez: her çiftin savaş, yaptırım ve ihracat kısıtı için ayrı bir
 * soğukluğu vardır ve tohuma göre başka bir gün biter. Oyuncuya karşı savaşta bunun yerine ilk yılın koruma süresi geçer.
 * Yeni antlaşmalar da ilk haftaya yığılmaz.
 */
function coldFronts(state: GameState, seed: number): Pick<GameState, 'truces' | 'cooldowns'> {
  const truces: Record<string, number> = {};
  const cooldowns = { ...state.cooldowns };
  const until = (key: string, [min, span]: readonly [number, number]) => min + (hash(`${key}:${seed}`) % span);
  for (const id in state.countries) if (!isHuman(state, id)) cooldowns[treatyCooldownKey(id)] = until(`a${id}`, FIRST_TREATY);
  for (const key in { ...state.relations, ...state.history }) {
    const [a, b] = key.split('|');
    if (getRelation(state, a, b) > COLD_RELATION) continue;
    if (!isHuman(state, a) && !isHuman(state, b) && !(key in state.wars)) truces[key] = until(key, hash(`sicak:${key}:${seed}`) % 100 < HOT_SHARE ? HOT_FRONT : COLD_WAR);
    for (const [by, target] of [[a, b], [b, a]]) {
      if (isHuman(state, by)) continue;
      cooldowns[sanctionKey(by, target)] = until(`y${by}${target}`, COLD_SANCTION);
      cooldowns[restrictKey(by, target)] = until(`k${by}${target}`, COLD_SANCTION);
    }
  }
  return { truces, cooldowns };
}
