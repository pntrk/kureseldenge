import { getRelation } from '../sim/diplomacy/relations';
import { allModels, buildableModels, modelDef, modelPowerFactor, modelsOfOrigin } from '../sim/military/models';
import { bestProducible, modelParts, PART_IDS, PART_TECHS, partLevel, partsAt, supplierBlock, supplierChoices, type PartStatus } from '../sim/military/parts';
import { TECHS } from '../sim/tech/catalog';
import { canStartResearch } from '../sim/tech/engine';
import { listNames, sparesFrom } from './fleet';
import type { Country, GameState, ModelBranch, ModelId, PartId, Recruitment, TechId } from '../sim/types';

const BRANCHES: readonly ModelBranch[] = ['armor', 'air', 'navy', 'drones'];
const MAX_SUPPLIERS = 6;
const MAX_OPENS = 3;

/** Parçanın cümle içindeki hâlleri: yalın ve "Altay motoru". */
const WORDS: Record<PartId, [plain: string, of: string]> = { hull: ['gövde', 'gövdesi'], engine: ['motor', 'motoru'], electronics: ['elektronik', 'elektroniği'], munitions: ['mühimmat', 'mühimmatı'] };
export const partWord = (part: PartId): string => WORDS[part][0];

export interface PartRow {
  part: PartId;
  tone: 'own' | 'foreign' | 'missing';
  supplier: string | null;
  note: string;
  suppliers: { id: string; name: string; relation: number; chosen: boolean }[];
  tech: { id: TechId; label: string; ready: boolean; block: string } | null; // parçayı yerlileştirecek yolun bugünkü adımı
}

/** Hedef teknolojiye giden yolda bugün başlanabilecek ilk teknoloji. */
function nextStep(c: Country, goal: TechId): TechId {
  const def = TECHS[goal];
  const missing = [...(def.prereq ? [def.prereq] : []), ...(def.anyOf ?? [])].find((t) => !c.techs.includes(t));
  return missing ? nextStep(c, missing) : goal;
}

/** Parçayı yapabilen ama arası yetmeyen en yakın ülke. */
function nearestSeller(state: GameState, me: string, p: PartStatus): string | null {
  let best: string | null = null;
  for (const id in state.countries) {
    if (!supplierBlock(state, me, id, p.part, p.need)?.startsWith('ilişki')) continue;
    if (!best || getRelation(state, me, id) > getRelation(state, me, best)) best = id;
  }
  return best;
}

const goalFor = (part: PartId, need: number): TechId => (need >= 3 ? PART_TECHS[part][need as 3 | 4] : 'ind_modular');

/** Parçayı yerlileştirecek yolda bugün başlatılabilecek araştırma. */
export function partsStep(state: GameState, part: PartId, need: number): TechId | null {
  const me = state.countries[state.playerId ?? ''];
  if (!me) return null;
  const step = nextStep(me, goalFor(part, need));
  return canStartResearch(me, step) === null ? step : null;
}

function rowOf(state: GameState, me: Country, p: PartStatus): PartRow {
  if (p.own) return { part: p.part, tone: 'own', supplier: null, note: 'Yerli', suppliers: [], tech: null };
  const goal = goalFor(p.part, p.need);
  const step = nextStep(me, goal);
  const block = canStartResearch(me, step);
  const suppliers = supplierChoices(state, me.id, p.part, p.need);
  const shown = suppliers.slice(0, MAX_SUPPLIERS);
  const chosen = suppliers.find((s) => s.id === p.supplier);
  if (chosen && !shown.includes(chosen)) shown[MAX_SUPPLIERS - 1] = chosen;
  // Bekleyen siparişe önerilen satıcı henüz seçilmiş değildir
  const waits = state.recruitment.some((r) => r.countryId === me.id && r.waiting === p.part && r.parts?.[p.part] !== p.supplier);
  const near = p.supplier ? null : nearestSeller(state, me.id, p);
  const wanted = near ? supplierBlock(state, me.id, near, p.part, p.need)!.match(/\d+/)![0] : '';
  return {
    part: p.part,
    tone: p.supplier ? 'foreign' : 'missing',
    supplier: p.supplier,
    note: p.supplier ? (state.countries[p.supplier]?.name ?? p.supplier) : `Satan yok: ${TECHS[goal].short} araştır${near ? ` ya da ${state.countries[near].name} ile ilişkiyi ${wanted} yap` : ''}`,
    suppliers: shown.map((s) => ({ ...s, name: state.countries[s.id].name, chosen: !waits && s.id === p.supplier })),
    tech: { id: step, label: step === goal ? TECHS[step].short : `${TECHS[goal].short} yolu, ${TECHS[step].short}`, ready: block === null, block: block ?? '' },
  };
}

/** Modelin dört parçası, oyuncunun bugünkü durumuna göre. */
export function partRows(state: GameState, model: ModelId): PartRow[] {
  const me = state.countries[state.playerId ?? ''];
  return me ? modelParts(state, me.id, model).map((p) => rowOf(state, me, p)) : [];
}

/** Yeni programın modeline gerekecek parçalar: "Gövde yerli · Motor dışarıdan". */
export function programParts(state: GameState, generation: number): string {
  const me = state.playerId ?? '';
  const parts = partsAt(state, me, generation);
  const foreign = parts.filter((p) => !p.own);
  if (foreign.length === 0) return `${generation}. nesil parçaların dördü de yerli.`;
  const lost = foreign.filter((p) => !p.supplier);
  const names = (list: PartStatus[]) => list.map((p) => partWord(p.part)).join(', ');
  return `Dışarıdan gelecek: ${names(foreign)}${lost.length > 0 ? ` (bugün satan yok: ${names(lost)})` : ''}.`;
}

export const waitingLine = (r: Recruitment): string | null => (r.waiting ? `${partWord(r.waiting)} bekliyor` : null);

export interface StoppedLine {
  model: string;
  generation: number;
  part: PartId;
  seller: string;
}

/** Oyuncunun parçası gelmediği için duran hatları. */
export function stoppedLines(state: GameState): StoppedLine[] {
  const out: StoppedLine[] = [];
  for (const r of state.recruitment) {
    if (!r.waiting || r.countryId !== state.playerId || !r.modelId) continue;
    const def = modelDef(r.modelId, state.customModels);
    if (def && !out.some((x) => x.model === def.name && x.part === r.waiting)) out.push({ model: def.name, generation: def.generation, part: r.waiting, seller: r.parts?.[r.waiting] ?? '' });
  }
  return out;
}

/** Bu ülkeden gelen parçalar: süren siparişler ve bugün üretilebilecek en iyi modeller. */
function partsFrom(state: GameState, seller: string): Map<string, PartId[]> {
  const me = state.playerId ?? '';
  const out = new Map<string, PartId[]>();
  const add = (model: ModelId, part: PartId) => {
    const name = modelDef(model, state.customModels)?.name ?? model;
    const list = out.get(name) ?? [];
    if (!list.includes(part)) out.set(name, [...list, part]);
  };
  for (const r of state.recruitment) {
    if (r.countryId !== me || !r.modelId) continue;
    for (const part of PART_IDS) if (r.parts?.[part] === seller) add(r.modelId, part);
  }
  if (state.countries[me]) for (const b of BRANCHES) {
    const model = bestProducible(state, me, b);
    for (const p of modelParts(state, me, model)) if (p.supplier === seller) add(model, p.part);
  }
  return out;
}

const listed = (from: Map<string, PartId[]>): string => [...from].map(([name, parts]) => `${name} ${parts.map((p) => WORDS[p][1]).join(', ')}`).join(' · ');

/** Ülke kartındaki satır; parça gelmiyorsa `null`. */
export function partsFromText(state: GameState, seller: string): string | null {
  const from = seller === state.playerId ? new Map() : partsFrom(state, seller);
  const spares = sparesFrom(state, seller);
  const lines = [...(from.size > 0 ? [listed(from)] : []), ...(spares.length > 0 ? [`${listNames(spares)} yedek parçası`] : [])];
  return lines.length > 0 ? `Buradan: ${lines.join(' · ')}` : null;
}

/** Bu ülkeyle bağ koparsa duracak hatlar. */
export function stallNotes(state: GameState, seller: string): string[] {
  const names = new Set<string>();
  for (const r of state.recruitment) if (r.countryId === state.playerId && r.modelId && !r.waiting && Object.values(r.parts ?? {}).includes(seller)) names.add(modelDef(r.modelId, state.customModels)?.name ?? r.modelId);
  if (names.size > 0) return [`${[...names].join(', ')} hattın durur: parçası buradan`];
  const from = partsFrom(state, seller);
  return from.size > 0 ? [`${listed(from)} için başka satıcı gerekir`] : [];
}

/** Teknolojinin kendi silahlarında açtıkları: yeni modeller ve yerlileşen parçalar. */
export function techOpens(state: GameState, tech: TechId): string[] {
  const me = state.countries[state.playerId ?? ''];
  if (!me) return [];
  const out = allModels(state.customModels).filter((m) => m.requires === tech && m.origins.includes(me.id)).map((m) => m.name);
  for (const part of PART_IDS) {
    const level = PART_TECHS[part][3] === tech ? 3 : PART_TECHS[part][4] === tech ? 4 : 0;
    if (level === 0) continue;
    const own = modelsOfOrigin(me.id, state.customModels).filter((m) => !m.generic && m.generation <= level && m.generation > partLevel(me, part));
    const now = BRANCHES.flatMap((b) => buildableModels(me, b, state.customModels).slice(0, 1).map((m) => m.id)); // bugün üretilenler önce
    own.sort((a, b) => Number(now.includes(b.id)) - Number(now.includes(a.id)) || modelPowerFactor(b) - modelPowerFactor(a));
    out.push(...own.map((m) => `${m.name} ${WORDS[part][1]}`));
    if (part === 'electronics' || part === 'munitions') {
      const old = Object.keys(me.inventory).map((id) => modelDef(id, state.customModels)).filter((m) => m && !m.generic && m.generation === level - 1 && me.inventory[m.id] >= 1 && partLevel(me, part) < level);
      out.push(...old.map((m) => `${m!.name} modernizasyonu`));
    }
  }
  return out.slice(0, MAX_OPENS);
}
