import { allModels, canBuildModel, modelPowerFactor } from '../sim/military/models';
import { canProduce, modelParts, productionCost, type PartStatus } from '../sim/military/parts';
import type { GameState, ModelBranch, ModelDef, PartId } from '../sim/types';
import { formatMoney } from './format';

export interface ModelEntry {
  def: ModelDef;
  ok: boolean;
  reason?: string;
  missing?: PartId; // üretim hakkı var, parçası yok
  parts: PartStatus[]; // yalnız üretim hakkı olan modelde dolu
}

const MAX_LOCKED = 6;

/** Bir kolun katalog modelleri: önce üretilebilenler, sonra parçası eksik olanlar, sonra kilitliler (en çok 6); her grup nesle göre azalan. */
export function modelEntries(state: GameState, id: string, branch: ModelBranch): ModelEntry[] {
  const { customModels: custom, countries } = state;
  const all = allModels(custom)
    .filter((m) => m.branch === branch)
    .map((def): ModelEntry => ({ def, ...canProduce(state, id, def.id), parts: canBuildModel(countries[id], def.id, custom).ok ? modelParts(state, id, def.id) : [] }))
    .sort((a, b) => b.def.generation - a.def.generation || modelPowerFactor(b.def) - modelPowerFactor(a.def));
  const locked = all.filter((e) => !e.ok);
  return [...all.filter((e) => e.ok), ...[...locked.filter((e) => e.missing), ...locked.filter((e) => !e.missing)].slice(0, MAX_LOCKED)];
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
export function modelOptionLabel(state: GameState, id: string, e: ModelEntry): string {
  const head = `${e.def.name} · ${e.def.generation}. nesil · ${modelProducer(e.def)} · ${modelPowerLabel(e.def)}`;
  return e.ok ? `${head} · ${formatMoney(productionCost(state, id, e.def.id))}` : `${head} (${e.reason})`;
}
