import { MODELS } from '../data/models';
import { canBuildModel } from '../sim/military/models';
import type { Country, ModelBranch, ModelDef } from '../sim/types';

export interface ModelEntry {
  def: ModelDef;
  ok: boolean;
  reason?: string;
}

const MAX_LOCKED = 6;

/** Bir kolun katalog modelleri: önce üretilebilenler, sonra kilitliler (en çok 6); her grup nesle göre azalan. */
export function modelEntries(c: Country, branch: ModelBranch): ModelEntry[] {
  const all = Object.values(MODELS)
    .filter((m) => m.branch === branch)
    .map((def) => ({ def, ...canBuildModel(c, def.id) }))
    .sort((a, b) => b.def.generation - a.def.generation) // kararlı sıralama: eşit nesilde katalog sırası;
  return [...all.filter((e) => e.ok), ...all.filter((e) => !e.ok).slice(0, MAX_LOCKED)];
}
