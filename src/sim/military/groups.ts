import { copyTable } from '../table';
import { logForPlayer } from '../log';
import { aggregateTechEffects } from '../tech/engine';
import {
  clamp,
  UNIT_TYPES,
  type ArmyGroup,
  type ArmyRole,
  type Country,
  type Forces,
  type FrontStance,
  type GameState,
  type UnitType,
} from '../types';
import { canDeployTo, deployedTotal, frontKey, quality } from './forces';
import { branchMult, type CustomModels } from './models';
import { DOCTRINES, manpowerTotal, UNITS } from './units';
import { isHuman } from '../seats';
import { WEAR_CAP } from './wearCap';
import { tx } from '../../i18n';

export interface ArmyRoleDef {
  id: ArmyRole;
  label: string;
  short: string;
  defaultStance: FrontStance;
  description: string;
  /** Şablon oluşturulurken mevcut serbest yedekten alınacak kol yüzdeleri. */
  templateShares: Forces;
  coastalOnly?: boolean;
}

export const ARMY_ROLES: Record<ArmyRole, ArmyRoleDef> = {
  assault: {
    id: 'assault',
    label: tx('Taarruz Kolordusu'),
    short: tx('Taarruz'),
    defaultStance: 'assault',
    description: tx('Zırhlı yarma ve yakın hava/SİHA destekli hücum birliği.'),
    templateShares: { infantry: 0.35, armor: 0.65, air: 0.35, navy: 0, drones: 0.45 },
  },
  defense: {
    id: 'defense',
    label: tx('Savunma Ordusu'),
    short: tx('Savunma'),
    defaultStance: 'defense',
    description: tx('Sınır hattı tutma, piyade ağırlıklı derin savunma ve hava savunma.'),
    templateShares: { infantry: 0.5, armor: 0.25, air: 0.2, navy: 0, drones: 0.5 },
  },
  airWing: {
    id: 'airWing',
    label: tx('Hava / SİHA Filosu'),
    short: tx('Hava Filosu'),
    defaultStance: 'assault',
    description: tx('Hava üstünlüğü, hassas taarruz ve düşman zırhlı imha gücü.'),
    templateShares: { infantry: 0.05, armor: 0, air: 0.75, navy: 0, drones: 0.75 },
  },
  fleet: {
    id: 'fleet',
    label: tx('Deniz Görev Gücü'),
    short: tx('Donanma'),
    defaultStance: 'balanced',
    description: tx('Deniz hakimiyeti, kıyı ateşi ve denizaşırı çıkarma harekâtı.'),
    templateShares: { infantry: 0.2, armor: 0.15, air: 0.25, navy: 0.85, drones: 0.25 },
    coastalOnly: true,
  },
  mixed: {
    id: 'mixed',
    label: tx('Müşterek Ordu'),
    short: tx('Müşterek'),
    defaultStance: 'balanced',
    description: tx('Tüm kollardan dengeli müşterek harekât birliği.'),
    templateShares: { infantry: 0.45, armor: 0.45, air: 0.4, navy: 0.3, drones: 0.4 },
  },
};

export const ARMY_ROLE_IDS: readonly ArmyRole[] = ['assault', 'defense', 'airWing', 'fleet', 'mixed'];

export function zeroForces(): Forces {
  return { infantry: 0, armor: 0, air: 0, navy: 0, drones: 0 };
}

export function sumForces(list: Forces[]): Forces {
  const out = zeroForces();
  for (const f of list) {
    for (const u of UNIT_TYPES) out[u] += Math.max(0, f[u] ?? 0);
  }
  return out;
}

export function groupsOf(state: GameState, ownerId: string): ArmyGroup[] {
  return (state.armyGroups ?? []).filter((g) => g.ownerId === ownerId);
}

export function groupsOnFront(state: GameState, ownerId: string, targetId: string): ArmyGroup[] {
  return (state.armyGroups ?? []).filter((g) => g.ownerId === ownerId && g.assignedTo === targetId);
}

export function allocatedForces(state: GameState, ownerId: string, excludeGroupId?: string): Forces {
  const out = zeroForces();
  for (const g of state.armyGroups ?? []) {
    if (g.ownerId !== ownerId || g.id === excludeGroupId) continue;
    for (const u of UNIT_TYPES) out[u] += Math.max(0, g.forces[u] ?? 0);
  }
  return out;
}

export function freeReserveForces(state: GameState, ownerId: string, excludeGroupId?: string): Forces {
  const c = state.countries[ownerId];
  if (!c) return zeroForces();
  const used = allocatedForces(state, ownerId, excludeGroupId);
  const out = zeroForces();
  for (const u of UNIT_TYPES) {
    out[u] = Math.max(0, Math.floor((c.forces[u] ?? 0) - used[u]));
  }
  return out;
}

export function groupManpower(group: Pick<ArmyGroup, 'forces'>): number {
  return manpowerTotal(group.forces);
}

export function forcesPower(c: Country, forces: Forces, custom?: CustomModels): number {
  const tech = aggregateTechEffects(c.techs);
  const doc = DOCTRINES[c.doctrine];
  let total = 0;
  for (const u of UNIT_TYPES) {
    const count = Math.max(0, forces[u] ?? 0);
    if (count <= 0) continue;
    const techMult =
      u === 'infantry'
        ? 1 + tech.infantryBonus
        : u === 'armor'
          ? 1 + tech.armorBonus
          : u === 'air'
            ? 1 + tech.airBonus
            : u === 'navy'
              ? 1 + tech.navyBonus
              : 1 + tech.dronesBonus;
    const docMult = 1 + (doc?.unitBonus[u] ?? 0);
    total += count * UNITS[u].powerPerUnit * techMult * docMult * branchMult(c, u, custom);
  }
  return total * quality(c);
}

export function groupPower(c: Country, group: Pick<ArmyGroup, 'forces' | 'wear'>, custom?: CustomModels): number {
  return forcesPower(c, group.forces, custom) * (1 - (group.wear ?? 0));
}

/** Cephedeki kuvvetin yorgunluğu: ordular oradaysa onların, yoksa bütün ordunun. */
export function frontWear(state: GameState, ownerId: string, targetId: string): number {
  const L = groupsOnFront(state, ownerId, targetId);
  const mp = L.reduce((n, g) => n + groupManpower(g), 0);
  if (mp > 0) return L.reduce((n, g) => n + groupManpower(g) * (g.wear ?? 0), 0) / mp;
  const c = state.countries[ownerId];
  if (!c?.wear) return 0;
  if (groupsOf(state, ownerId).length) return c.idle ?? 0;
  // Ortalama, dinlenen yedeği de içerir; cephedekiler ondan yorgundur
  return Math.min(WEAR_CAP, c.wear / clamp(deployedTotal(state, ownerId) / Math.max(1, c.troops), 0.5, 1));
}

/** Yedeğe katılan `mp` asker yorgunluğunu da getirir: orduyu dağıtmak dinlendirmez. */
function restIn(state: GameState, ownerId: string, mp: number, wear: number): GameState {
  const c = state.countries[ownerId], pool = manpowerTotal(freeReserveForces(state, ownerId));
  const idle = (pool * (c.idle ?? 0) + mp * wear) / Math.max(1, pool + mp);
  return idle === (c.idle ?? 0) ? state : { ...state, countries: { ...state.countries, [ownerId]: { ...c, idle } } };
}

/** Verilen rol şablonu için serbest yedekten önerilen birlik bileşimi oluşturur. */
export function buildTemplateForces(free: Forces, role: ArmyRole, coastal: boolean): Forces {
  const shares = ARMY_ROLES[role].templateShares;
  const out = zeroForces();
  for (const u of UNIT_TYPES) {
    if (u === 'navy' && !coastal) continue;
    const avail = Math.max(0, Math.floor(free[u] ?? 0));
    if (avail <= 0 || shares[u] <= 0) continue;
    out[u] = Math.max(1, Math.floor(avail * shares[u]));
    if (out[u] > avail) out[u] = avail;
  }
  return out;
}

/** Yeni oyun başlangıcında oyuncuya hazır komuta edilebilecek 1–2 başlangıç grubu üretir. */
export function initialPlayerGroups(c: Country): ArmyGroup[] {
  const groups: ArmyGroup[] = [];
  const landForces: Forces = {
    infantry: Math.floor(c.forces.infantry * 0.55),
    armor: Math.floor(c.forces.armor * 0.6),
    air: Math.floor(c.forces.air * 0.55),
    navy: 0,
    drones: Math.floor(c.forces.drones * 0.55),
  };
  if (manpowerTotal(landForces) > 0) {
    groups.push({
      id: `${c.id}-grp-1`,
      ownerId: c.id,
      name: tx('1. Müşterek Ordu'),
      role: 'mixed',
      forces: landForces,
      assignedTo: null,
      stance: 'balanced',
    });
  }
  if (c.coastal && c.forces.navy >= 2) {
    const fleetForces: Forces = {
      infantry: Math.floor(c.forces.infantry * 0.1),
      armor: 0,
      air: Math.floor(c.forces.air * 0.2),
      navy: Math.max(1, Math.floor(c.forces.navy * 0.75)),
      drones: Math.floor(c.forces.drones * 0.15),
    };
    groups.push({
      id: `${c.id}-grp-2`,
      ownerId: c.id,
      name: tx('1. Deniz Görev Gücü'),
      role: 'fleet',
      forces: fleetForces,
      assignedTo: null,
      stance: 'balanced',
    });
  }
  return groups;
}

/** Bir ülkenin atadığı ordu gruplarından state.deployments haritasını senkronize eder. */
export function syncDeploymentsFromGroups(state: GameState, ownerId: string): GameState {
  const owned = groupsOf(state, ownerId);
  if (owned.length === 0) {
    // Hiç grubu kalmadıysa (oyuncu tüm grupları dağıttıysa) eski grup konuşlandırmalarını temizle
    if (!isHuman(state, ownerId)) return state;
    const deployments = { ...state.deployments };
    for (const k of Object.keys(deployments)) {
      if (k.startsWith(`${ownerId}>`)) delete deployments[k];
    }
    return { ...state, deployments };
  }
  const byTarget = new Map<string, number>();
  for (const g of owned) {
    if (!g.assignedTo || !canDeployTo(state, ownerId, g.assignedTo)) continue;
    const mp = groupManpower(g);
    if (mp > 0) byTarget.set(g.assignedTo, (byTarget.get(g.assignedTo) ?? 0) + mp);
  }
  let kalan = byTarget.size, ayni = true; // değişen yoksa tablo kopyalanmaz
  for (const k in state.deployments) if (k.startsWith(`${ownerId}>`)) { if (byTarget.get(k.slice(ownerId.length + 1)) === state.deployments[k]) kalan--; else { ayni = false; break; } }
  if (ayni && !kalan) return state;
  const deployments = copyTable(state.deployments);
  for (const k in deployments) if (k.startsWith(`${ownerId}>`)) delete deployments[k];
  for (const [target, mp] of byTarget.entries()) {
    deployments[frontKey(ownerId, target)] = mp;
  }
  return { ...state, deployments };
}

function clampForcesToAvail(requested: Forces, avail: Forces, coastal: boolean): Forces {
  const out = zeroForces();
  for (const u of UNIT_TYPES) {
    if (u === 'navy' && !coastal) continue;
    out[u] = Math.floor(clamp(Number(requested[u]) || 0, 0, Math.max(0, avail[u] ?? 0)));
  }
  return out;
}

function nextGroupId(state: GameState, ownerId: string): string {
  const existing = new Set((state.armyGroups ?? []).map((g) => g.id));
  let i = (state.armyGroups ?? []).filter((g) => g.ownerId === ownerId).length + 1;
  while (existing.has(`${ownerId}-grp-${i}`)) i++;
  return `${ownerId}-grp-${i}`;
}

export function createArmyGroup(
  state: GameState,
  ownerId: string,
  opts: { name: string; role: ArmyRole; forces: Forces; assignedTo?: string | null; stance?: FrontStance },
): GameState {
  const c = state.countries[ownerId];
  if (!c) return state;
  const avail = freeReserveForces(state, ownerId);
  const forces = clampForcesToAvail(opts.forces, avail, c.coastal);
  if (manpowerTotal(forces) <= 0) return state;

  const assignedTo = opts.assignedTo && canDeployTo(state, ownerId, opts.assignedTo) ? opts.assignedTo : null;
  const cleanName = opts.name.trim().slice(0, 36) || `${groupsOf(state, ownerId).length + 1}. ${ARMY_ROLES[opts.role].label}`;
  const group: ArmyGroup = {
    id: nextGroupId(state, ownerId),
    ownerId,
    name: cleanName,
    role: opts.role,
    forces,
    assignedTo,
    stance: opts.stance ?? ARMY_ROLES[opts.role].defaultStance,
    ...(c.idle ? { wear: c.idle } : {}),
  };
  let next: GameState = { ...state, armyGroups: [...(state.armyGroups ?? []), group] };
  next = syncDeploymentsFromGroups(next, ownerId);
  return logForPlayer(next, [ownerId], tx`Yeni birlik kuruldu: ${group.name}`);
}

export function updateArmyGroup(
  state: GameState,
  ownerId: string,
  groupId: string,
  patch: { name?: string; role?: ArmyRole; forces?: Forces; assignedTo?: string | null; stance?: FrontStance },
): GameState {
  const c = state.countries[ownerId];
  const idx = (state.armyGroups ?? []).findIndex((g) => g.id === groupId && g.ownerId === ownerId);
  if (!c || idx === -1) return state;
  const current = state.armyGroups[idx];
  const avail = freeReserveForces(state, ownerId, groupId);
  const nextForces = patch.forces ? clampForcesToAvail(patch.forces, avail, c.coastal) : current.forces;
  const nextAssigned =
    patch.assignedTo === undefined
      ? current.assignedTo
      : patch.assignedTo && canDeployTo(state, ownerId, patch.assignedTo)
        ? patch.assignedTo
        : null;
  const updated: ArmyGroup = {
    ...current,
    name: patch.name !== undefined ? patch.name.trim().slice(0, 36) || current.name : current.name,
    role: patch.role ?? current.role,
    forces: nextForces,
    assignedTo: nextAssigned,
    stance: patch.stance ?? current.stance,
  };
  if (patch.forces) {
    // Yedekten gelen taze asker orduyu dinlendirir, yedeğe dönen yorgunluğunu götürür
    const before = groupManpower(current), after = groupManpower(updated), wear = current.wear ?? 0;
    if (after > before) updated.wear = (before * wear + (after - before) * (c.idle ?? 0)) / after;
    else if (after < before && wear) state = restIn(state, ownerId, before - after, wear);
    if (current.from !== undefined) {
      const k = groupPower(c, updated, state.customModels) / Math.max(1, groupPower(c, current, state.customModels));
      updated.from = current.from * k;
      updated.dawn = (current.dawn ?? current.from) * k;
    }
  }
  const armyGroups = [...state.armyGroups];
  armyGroups[idx] = updated;
  return syncDeploymentsFromGroups({ ...state, armyGroups }, ownerId);
}

export function assignArmyGroup(state: GameState, ownerId: string, groupId: string, targetId: string | null): GameState {
  return updateArmyGroup(state, ownerId, groupId, { assignedTo: targetId });
}

export function dissolveArmyGroup(state: GameState, ownerId: string, groupId: string): GameState {
  const target = (state.armyGroups ?? []).find((g) => g.id === groupId && g.ownerId === ownerId);
  if (!target) return state;
  if (target.wear) state = restIn(state, ownerId, groupManpower(target), target.wear);
  const armyGroups = state.armyGroups.filter((g) => g.id !== groupId);
  let next = syncDeploymentsFromGroups({ ...state, armyGroups }, ownerId);
  return logForPlayer(next, [ownerId], tx`${target.name} dağıtıldı ve birlikler merkez yedeğe döndü`);
}

/** Artık geçerli olmayan (barış veya ilhak sonrası) cephelerdeki grupları merkez yedeğe çeker. */
export function recallInvalidGroups(state: GameState): GameState {
  if (!state.armyGroups || state.armyGroups.length === 0) return state;
  let changed = false;
  const touchedOwners = new Set<string>();
  const armyGroups = state.armyGroups
    .filter((g) => {
      if (!state.countries[g.ownerId]) {
        changed = true;
        return false;
      }
      return true;
    })
    .map((g) => {
      if (g.assignedTo && !canDeployTo(state, g.ownerId, g.assignedTo)) {
        changed = true;
        touchedOwners.add(g.ownerId);
        return { ...g, assignedTo: null };
      }
      return g;
    });
  if (!changed) return state;
  let next: GameState = { ...state, armyGroups };
  for (const owner of touchedOwners) next = syncDeploymentsFromGroups(next, owner);
  return next;
}

/**
 * Savaş kayıplarını cephede savaşan ordu gruplarına uygular ve
 * toplam grup tahsisinin ulusal envanteri aşmamasını garanti eder.
 */
export function applyCasualtiesToGroups(
  state: GameState,
  ownerId: string,
  targetId: string,
  branchLosses: Forces,
): GameState {
  const owned = groupsOf(state, ownerId);
  if (owned.length === 0) return state;
  const frontGroups = owned.filter((g) => g.assignedTo === targetId);
  const frontTotals = sumForces(frontGroups.map((g) => g.forces));
  const c = state.countries[ownerId];
  if (!c) return state;

  let armyGroups = state.armyGroups.map((g) => {
    if (g.ownerId !== ownerId || g.assignedTo !== targetId) return g;
    const nextF = { ...g.forces };
    for (const u of UNIT_TYPES) {
      const loss = branchLosses[u] ?? 0;
      const tot = frontTotals[u] ?? 0;
      if (loss > 0 && tot > 0 && nextF[u] > 0) {
        nextF[u] = Math.max(0, nextF[u] - loss * (nextF[u] / tot));
      }
    }
    return { ...g, forces: nextF };
  });

  // Ulusal envanteri aşan herhangi bir kol varsa tüm grupları orantılı daralt
  const totalAfter = zeroForces();
  for (const g of armyGroups) {
    if (g.ownerId !== ownerId) continue;
    for (const u of UNIT_TYPES) totalAfter[u] += g.forces[u];
  }
  const needsClamp = UNIT_TYPES.some((u) => totalAfter[u] > (c.forces[u] ?? 0) + 0.001);
  if (needsClamp) {
    armyGroups = armyGroups.map((g) => {
      if (g.ownerId !== ownerId) return g;
      const nextF = { ...g.forces };
      for (const u of UNIT_TYPES) {
        if (totalAfter[u] > (c.forces[u] ?? 0) && totalAfter[u] > 0) {
          nextF[u] = nextF[u] * ((c.forces[u] ?? 0) / totalAfter[u]);
        }
      }
      return { ...g, forces: nextF };
    });
  }

  // Tamamen eriyen (0 birlikli) grupları temizle
  armyGroups = armyGroups.filter((g) => g.ownerId !== ownerId || manpowerTotal(g.forces) >= 1);
  return syncDeploymentsFromGroups({ ...state, armyGroups }, ownerId);
}

/**
 * Bir cephede savaşan ülkenin 5 kolluk gerçek kuvvet dağılımını döner.
 * Eğer cepheye atanmış ordu grupları varsa doğrudan o grupların toplamını kullanır;
 * yoksa ulusal ordunun cephe payı oranında kesitini üretir (AI ve geriye dönük uyum).
 */
export function frontBranchForces(state: GameState, ownerId: string, targetId: string, deployedManpower: number): { forces: Forces; fromGroups: boolean } {
  const c = state.countries[ownerId];
  if (!c) return { forces: zeroForces(), fromGroups: false };
  const assigned = groupsOnFront(state, ownerId, targetId);
  if (assigned.length > 0) {
    return { forces: sumForces(assigned.map((g) => g.forces)), fromGroups: true };
  }
  const share = clamp(deployedManpower / Math.max(c.troops, 1), 0, 1);
  const out = zeroForces();
  for (const u of UNIT_TYPES) out[u] = (c.forces[u] ?? 0) * share;
  return { forces: out, fromGroups: false };
}
