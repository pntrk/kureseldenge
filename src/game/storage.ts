import { restoreFinance } from '../sim/finance/step';
import { restoreAuto } from './autopilot';
import { restoreMoves } from './journal';
import { assignPersonalities } from '../sim/personality';
import { restoreAmbitions } from '../sim/ambition/engine';
import { restoreNuclear } from '../sim/nuclear/catalog';
import { restorePriorities, stepPriorities } from '../sim/priorities/engine';
import { restoreUn } from '../sim/un/council';
import { restoreElections } from '../sim/elections/player';
import { restoreYearbook } from '../sim/yearbook';
import { getStore } from '../platform/desktop';
import { strength } from '../sim/military/forces';
import { initialPlayerGroups, syncDeploymentsFromGroups } from '../sim/military/groups';
import { modelDef } from '../sim/military/models';
import { settleArmy } from '../sim/military/armyBudget';
import { ensureCountryFields } from '../sim/military/units';
import { GENERIC_MODEL } from '../data/models';
import type { ArmyGroup, Country, GameState, ModelDef, ModelId, Recruitment, War } from '../sim/types';
import { restoreTrade } from '../sim/trade/network';
import type { HistorySample } from './history';

export type SaveSlotId = 'autosave' | 'slot-1' | 'slot-2' | 'slot-3';

export const SAVE_SLOTS: readonly { id: SaveSlotId; label: string }[] = [
  { id: 'autosave', label: 'Otomatik Kayıt' },
  { id: 'slot-1', label: 'Kayıt Yuvası 1' },
  { id: 'slot-2', label: 'Kayıt Yuvası 2' },
  { id: 'slot-3', label: 'Kayıt Yuvası 3' },
];

export interface SaveSummary {
  playerId: string;
  playerName: string;
  day: number;
  gdp: number;
  stability: number;
  militaryStrength: number;
}

export interface SaveRecord {
  version: 5;
  slotId: SaveSlotId;
  savedAt: number;
  summary: SaveSummary;
  state: GameState;
  history: HistorySample[];
}

const KEY_PREFIX = 'kuresel-denge:save:';

function storageKey(slotId: SaveSlotId): string {
  return `${KEY_PREFIX}${slotId}`;
}

/** v1–v5 kayıtlarını güncel GameState yapısına güvenle dönüştürür. */
function migrateState(saved: GameState & { energyLeverage?: unknown }): GameState {
  const { energyLeverage, ...raw } = saved; // enerji şantajı artık ihracat kısıtlamasıdır
  const customModels: Record<ModelId, ModelDef> =
    raw.customModels && typeof raw.customModels === 'object' ? { ...raw.customModels } : {};
  const countries: Record<string, Country> = {};
  for (const [id, c] of Object.entries(raw.countries ?? {})) {
    countries[id] = ensureCountryFields(c, (raw.neighbors?.[id] ?? []).length, customModels);
  }
  const recruitment: Recruitment[] = (raw.recruitment ?? []).map((r) => {
    const unitType = r.unitType ?? 'infantry';
    // eksik ya da katalogda olmayan model kimliği kolun genel modeline bağlanır
    const modelId = unitType === 'infantry' ? undefined : r.modelId && modelDef(r.modelId, customModels) ? r.modelId : GENERIC_MODEL[unitType];
    return { ...r, unitType, source: r.source ?? 'domestic', ...(modelId ? { modelId } : {}) };
  });
  const wars: Record<string, War> = {};
  for (const [key, w] of Object.entries(raw.wars ?? {})) {
    wars[key] = {
      ...w,
      kind: w.kind ?? 'land',
      attackerStance: w.attackerStance ?? 'balanced',
      defenderStance: w.defenderStance ?? 'defense',
      attackerCasualties: typeof w.attackerCasualties === 'number' ? w.attackerCasualties : 0,
      defenderCasualties: typeof w.defenderCasualties === 'number' ? w.defenderCasualties : 0,
    };
  }
  let armyGroups: ArmyGroup[] = Array.isArray(raw.armyGroups) ? raw.armyGroups : [];
  if (armyGroups.length === 0 && raw.playerId && countries[raw.playerId]) {
    armyGroups = initialPlayerGroups(countries[raw.playerId]);
  }
  let migrated: GameState = {
    ...raw,
    neighbors: raw.neighbors ?? {},
    history: raw.history ?? {},
    annexed: raw.annexed ?? {},
    difficulty: raw.difficulty === 'standard' || raw.difficulty === 'realistic' || raw.difficulty === 'brutal' ? raw.difficulty : 'standard',
    pendingWarCall: raw.pendingWarCall ?? null,
    countries,
    recruitment,
    wars,
    armyGroups,
    energyPrice: typeof raw.energyPrice === 'number' && Number.isFinite(raw.energyPrice) ? raw.energyPrice : 1,
    energyShock: typeof raw.energyShock === 'number' && Number.isFinite(raw.energyShock) ? raw.energyShock : 0,
    scheduledEvents: Array.isArray(raw.scheduledEvents) ? raw.scheduledEvents : [],
    customModels,
    occupations: raw.occupations && typeof raw.occupations === 'object' ? { ...raw.occupations } : {},
    reparations: Array.isArray(raw.reparations) ? raw.reparations : [],
    truces: raw.truces && typeof raw.truces === 'object' ? { ...raw.truces } : {},
    coalitions: raw.coalitions && typeof raw.coalitions === 'object' ? { ...raw.coalitions } : {},
    guarantees: raw.guarantees && typeof raw.guarantees === 'object' ? { ...raw.guarantees } : {},
    envoys: Array.isArray(raw.envoys) ? raw.envoys : [],
    blocs: raw.blocs && typeof raw.blocs === 'object' ? { ...raw.blocs } : {},
    incomingProposals: Array.isArray(raw.incomingProposals) ? raw.incomingProposals : [],
    secondarySanctions: raw.secondarySanctions && typeof raw.secondarySanctions === 'object' ? { ...raw.secondarySanctions } : {},
    // Tutumsuz eski kayıtlara, kaydın rastgelelik durumundan kararlı tutumlar atanır (aynı kayıt hep aynı dünyayı verir).
    personalities:
      raw.personalities && typeof raw.personalities === 'object'
        ? { ...raw.personalities }
        : assignPersonalities(Object.keys(countries).filter((id) => id !== raw.playerId), typeof raw.rng === 'number' ? raw.rng : 1),
  };
  if (migrated.playerId && armyGroups.some((g) => g.ownerId === migrated.playerId && g.assignedTo)) {
    migrated = syncDeploymentsFromGroups(migrated, migrated.playerId);
  }
  migrated = settleArmy(migrated);
  const restored: GameState = { ...migrated, trade: restoreTrade(raw.trade, energyLeverage, migrated), ambitions: restoreAmbitions(raw.ambitions, migrated), nuclear: restoreNuclear(raw.nuclear, migrated), un: restoreUn(raw.un, migrated), priorities: restorePriorities(raw.priorities, migrated), yearbook: restoreYearbook(raw.yearbook, migrated), elections: restoreElections(raw.elections, migrated), finance: restoreFinance(raw.finance, migrated), moves: restoreMoves((raw as { moves?: unknown }).moves), auto: restoreAuto((raw as { auto?: unknown }).auto) };
  return restored.priorities ? restored : stepPriorities(restored); // eski kayıtta öncelikler ilk günü beklemez
}

const isFiniteNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const MAX_TIME = 8.64e15; // Date'in geçerli aralığı

function isValidSummary(s: unknown): s is SaveSummary {
  if (!s || typeof s !== 'object') return false;
  const x = s as Record<string, unknown>;
  return (
    typeof x.playerId === 'string' &&
    typeof x.playerName === 'string' &&
    isFiniteNumber(x.day) &&
    isFiniteNumber(x.gdp) &&
    isFiniteNumber(x.stability) &&
    isFiniteNumber(x.militaryStrength)
  );
}

/** Kayıt listesinde gösterilen özet; oyuncu yoksa null. */
function summarize(state: GameState): SaveSummary | null {
  const player = state.playerId ? state.countries[state.playerId] : undefined;
  if (!player) return null;
  return {
    playerId: player.id,
    playerName: player.name,
    day: state.day,
    gdp: player.gdp,
    stability: player.stability,
    militaryStrength: strength(player, state.customModels),
  };
}

function parseRecord(raw: unknown): SaveRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Omit<SaveRecord, 'version'>> & { version?: number };
  if (r.version !== 1 && r.version !== 2 && r.version !== 3 && r.version !== 4 && r.version !== 5) return null;
  if (!r.state || typeof r.state !== 'object' || typeof r.state.day !== 'number' || !r.state.countries) return null;
  if (!Array.isArray(r.history)) return null;
  const state = migrateState(r.state);
  // Özet ve tarih yalnızca gösterim içindir: elle bozulmuşsa durumdan yeniden çıkarılır,
  // çıkarılamıyorsa yuva boş sayılır (açılış ekranı bozuk bir dosya yüzünden çökmesin).
  let summary: SaveSummary | null = isValidSummary(r.summary) ? r.summary : null;
  if (!summary) {
    try {
      summary = summarize(state);
    } catch {
      summary = null;
    }
    if (!isValidSummary(summary)) return null;
  }
  return {
    version: 5,
    slotId: (r.slotId ?? 'slot-1') as SaveSlotId,
    savedAt: isFiniteNumber(r.savedAt) && Math.abs(r.savedAt) <= MAX_TIME ? r.savedAt : 0,
    summary,
    state,
    history: r.history,
  };
}

export function saveGame(slotId: SaveSlotId, state: GameState, history: HistorySample[]): SaveRecord | null {
  const summary = summarize(state);
  if (!summary) return null;
  const record: SaveRecord = {
    version: 5,
    slotId,
    savedAt: Date.now(),
    summary,
    state,
    history,
  };
  try {
    return getStore().set(storageKey(slotId), JSON.stringify(record)) ? record : null;
  } catch {
    return null;
  }
}

export function loadSave(slotId: SaveSlotId): SaveRecord | null {
  try {
    const raw = getStore().get(storageKey(slotId));
    if (!raw) return null;
    return parseRecord(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function deleteSave(slotId: SaveSlotId): void {
  try {
    getStore().remove(storageKey(slotId));
  } catch {
    // Sessizce yoksay
  }
}

export function listSaves(): Record<SaveSlotId, SaveRecord | null> {
  return {
    autosave: loadSave('autosave'),
    'slot-1': loadSave('slot-1'),
    'slot-2': loadSave('slot-2'),
    'slot-3': loadSave('slot-3'),
  };
}

export function getLatestSave(): SaveRecord | null {
  const all = Object.values(listSaves()).filter((r): r is SaveRecord => r !== null);
  if (all.length === 0) return null;
  return all.sort((a, b) => b.savedAt - a.savedAt)[0];
}
