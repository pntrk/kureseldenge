import { allModels, canBuildModel, modelPowerFactor, modelUnitCost, type CustomModels } from '../sim/military/models';
import type { Country, ModelBranch, ModelDef } from '../sim/types';
import { formatMoney } from './format';

export interface ModelEntry {
  def: ModelDef;
  ok: boolean;
  reason?: string;
}

const MAX_LOCKED = 6;

/** Bir kolun katalog modelleri: önce üretilebilenler, sonra kilitliler (en çok 6); her grup nesle göre azalan. */
export function modelEntries(c: Country, branch: ModelBranch, custom?: CustomModels): ModelEntry[] {
  const all = allModels(custom)
    .filter((m) => m.branch === branch)
    .map((def) => ({ def, ...canBuildModel(c, def.id, custom) }))
    .sort((a, b) => b.def.generation - a.def.generation || modelPowerFactor(b.def) - modelPowerFactor(a.def));
  return [...all.filter((e) => e.ok), ...all.filter((e) => !e.ok).slice(0, MAX_LOCKED)];
}

const powerFormat = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });

/** Üretici ülke(ler): ortak yapımlarda "/" ile birleşik, genel modellerde "Genel". */
export function modelProducer(def: ModelDef): string {
  return def.generic || def.origins.length === 0 ? 'Genel' : def.origins.join('/');
}

/** Güç çarpanı etiketi, ör. "Güç ×1,35". */
export function modelPowerLabel(def: ModelDef): string {
  return `Güç ×${powerFormat.format(modelPowerFactor(def))}`;
}

/** Karargâh model seçeneği: ad · nesil · üretici · güç · fiyat (kilitliyse gerekçe). */
export function modelOptionLabel(c: Country, e: ModelEntry, custom?: CustomModels): string {
  const head = `${e.def.name} · ${e.def.generation}. nesil · ${modelProducer(e.def)} · ${modelPowerLabel(e.def)}`;
  return e.ok ? `${head} · ${formatMoney(modelUnitCost(c, e.def.id, custom))}` : `${head} (${e.reason})`;
}
