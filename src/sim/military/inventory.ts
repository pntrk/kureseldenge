// Envanter eşitleme. Veri ve türlerin yanında units.ts'den manpowerTotal'ı içe aktarır; units.ts de
// bu modülü içe aktardığı için döngü vardır, ancak zararsızdır: manpowerTotal yalnızca fonksiyon
// gövdelerinde, çağrı anında kullanılır (modül yüklenirken okunmaz).
import { GENERIC_MODEL, MODELS } from '../../data/models';
import { STARTING_MIX, SUPPLIERS, SUPPLIER_DEFAULT } from '../../data/startingMix';
import type { Country, ModelBranch, ModelDef, ModelId } from '../types';
import { manpowerTotal } from './units';

const BRANCHES: readonly ModelBranch[] = ['armor', 'air', 'navy', 'drones'];
const EPS = 1e-7;

type Inventory = Record<ModelId, number>;
type CustomModels = Record<ModelId, ModelDef>;

function lookupModel(id: ModelId, custom?: CustomModels): ModelDef | undefined {
  return custom?.[id] ?? MODELS[id];
}

function add(inv: Inventory, id: ModelId, n: number): void {
  if (n > 0) inv[id] = (inv[id] ?? 0) + n;
}

/** 2./3. nesil alım modelleri: tedarikçilerin ihraç edilebilir modelleri, yoksa bir alt nesil, en sonda genel model. */
function supplierModels(c: Pick<Country, 'id' | 'regime'>, branch: ModelBranch, gen: 2 | 3): ModelId[] {
  const suppliers = SUPPLIERS[c.id] ?? SUPPLIER_DEFAULT[c.regime] ?? SUPPLIER_DEFAULT.hybrid;
  for (let g = gen; g >= 2; g--) {
    const found = Object.values(MODELS).filter(
      (m) => m.branch === branch && !m.generic && m.generation === g && m.exportable && m.origins.some((o) => suppliers.includes(o)),
    );
    if (found.length > 0) return found.map((m) => m.id);
  }
  return [GENERIC_MODEL[branch]];
}

function nonProducerMix(c: Pick<Country, 'id' | 'gdp' | 'spending' | 'troops' | 'regime'>, branch: ModelBranch): [ModelId, number][] {
  const perSoldier = (c.gdp * c.spending.military) / Math.max(c.troops, 1);
  const [g1, g2, g3] = perSoldier < 40_000 ? [0.7, 0.3, 0] : perSoldier >= 150_000 ? [0.1, 0.4, 0.5] : [0.3, 0.5, 0.2];
  const mix: [ModelId, number][] = [[GENERIC_MODEL[branch], g1]];
  for (const [gen, share] of [[2, g2], [3, g3]] as const) {
    if (share <= 0) continue;
    const ids = supplierModels(c, branch, gen);
    for (const id of ids) mix.push([id, share / ids.length]);
  }
  return mix;
}

export function initialInventory(c: Pick<Country, 'id' | 'forces' | 'gdp' | 'spending' | 'troops' | 'regime'>): Inventory {
  const inv: Inventory = {};
  for (const branch of BRANCHES) {
    const total = c.forces[branch];
    if (!(total > 0)) continue;
    const table = STARTING_MIX[c.id]?.[branch];
    const mix = table && table.length > 0 ? table : nonProducerMix(c, branch);
    const norm = mix.reduce((s, [, w]) => s + w, 0) || 1;
    for (const [id, w] of mix) add(inv, id, (total * w) / norm);
  }
  return inv;
}

/** Her kolda envanteri forces[kol] toplamına oranlı ölçekler. Tutarlıysa aynı nesneyi döndürür. */
export function syncInventory(c: Country, custom?: CustomModels): Country {
  const src = c.inventory;
  if (!src) {
    const next: Inventory = {};
    for (let i = 0; i < BRANCHES.length; i++) {
      const b = BRANCHES[i];
      const t = Math.max(0, c.forces[b]);
      if (t > 0) next[GENERIC_MODEL[b]] = t;
    }
    return { ...c, inventory: next };
  }
  const byBranch: Record<ModelBranch, [ModelId, number][]> = { armor: [], air: [], navy: [], drones: [] };
  const sums: Record<ModelBranch, number> = { armor: 0, air: 0, navy: 0, drones: 0 };
  let changed = false;
  for (const id in src) {
    const def = lookupModel(id, custom);
    if (!def) {
      changed = true;
      continue;
    }
    const n = src[id];
    if (n > 0 && Number.isFinite(n)) {
      byBranch[def.branch].push([id, n]);
      sums[def.branch] += n;
    } else {
      changed = true;
    }
  }
  const next: Inventory = {};
  for (let i = 0; i < BRANCHES.length; i++) {
    const branch = BRANCHES[i];
    const target = Math.max(0, c.forces[branch]);
    const clean = byBranch[branch];
    const sum = sums[branch];
    if (target <= 0) {
      if (clean.length > 0) changed = true;
      continue;
    }
    if (sum <= 0) {
      next[GENERIC_MODEL[branch]] = target;
      changed = true;
      continue;
    }
    if (Math.abs(sum - target) > EPS * Math.max(1, target)) {
      const k = target / sum;
      for (let j = 0; j < clean.length; j++) next[clean[j][0]] = clean[j][1] * k;
      changed = true;
    } else {
      for (let j = 0; j < clean.length; j++) next[clean[j][0]] = clean[j][1];
    }
  }
  return changed ? { ...c, inventory: next } : c;
}

export function addToInventory(c: Country, id: ModelId, n: number, custom?: CustomModels): Country {
  const def = lookupModel(id, custom);
  if (!def || !(n > 0)) return c;
  const forces = { ...c.forces, [def.branch]: c.forces[def.branch] + n };
  const inventory = { ...c.inventory, [id]: (c.inventory?.[id] ?? 0) + n };
  return { ...c, forces, inventory, troops: manpowerTotal(forces) };
}
