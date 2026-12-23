import { buildDiplomacyIndex } from '../sim/diplomacy/effects';
import { TREATY_SPECS } from '../sim/diplomacy/treaties';
import { TECHS } from '../sim/tech/catalog';
import { rankResearch } from '../sim/tech/choice';
import { canStartResearch, startResearch } from '../sim/tech/engine';
import type { AutoTask, GameState } from '../sim/types';
import { runCardCommand, safeOffers } from './actionCards';
import type { IconId } from './indicators';
import { recordMove } from './journal';
import { cardMove } from './moveInfo';

export const AUTO_TASKS: readonly AutoTask[] = ['research', 'offers'];

export const AUTO_LOOK: Record<AutoTask, { icon: IconId; label: string; hint: string }> = {
  research: { icon: 'tech', label: 'Ar-Ge', hint: 'Laboratuvar boşalınca önerilen teknoloji başlar. Yol ayrımlarını yine sen seçersin.' },
  offers: { icon: 'offer', label: 'Teklifler', hint: 'Yükümlülük getirmeyen teklifler kabul edilir. İttifak, saldırmazlık ve ortak sayısı sınırlı anlaşmanın son yeri sana kalır.' },
};

export interface AutoDone {
  task: AutoTask;
  text: string;
}

export function toggleAuto(state: GameState, task: AutoTask): GameState {
  const { [task]: on, ...rest } = state.auto ?? {};
  return { ...state, auto: on ? rest : { ...rest, [task]: true } };
}

/** Danışmanın kabul edeceği teklifler. Bozması pahalı saldırmazlık ve sınırlı anlaşmaların son boş yeri oyuncunundur. */
function routineOffers(state: GameState): string[] {
  const safe = new Set(safeOffers(state));
  if (safe.size === 0) return [];
  const { countsByType } = buildDiplomacyIndex(state);
  const taken = new Map<string, number>();
  return state.incomingProposals.filter((p) => {
    if (!safe.has(p.id) || p.treatyType === 'nonAggression') return false;
    const max = p.treatyType ? TREATY_SPECS[p.treatyType].maxPartners : 0;
    if (max === 0) return true;
    const count = taken.get(p.treatyType!) ?? countsByType[p.treatyType!]?.[state.playerId!] ?? 0;
    if (count + 1 >= max) return false;
    taken.set(p.treatyType!, count + 1);
    return true;
  }).map((p) => p.id);
}

/** Danışmana bırakılan işleri yapar; oyuncunun elle yapacağı komutların aynısıdır. Yapacak iş yoksa durum aynı nesne kalır. */
export function runAuto(state: GameState): { state: GameState; done: AutoDone[] } {
  const { auto, playerId } = state;
  const done: AutoDone[] = [];
  if (!auto || !playerId || !state.countries[playerId]) return { state, done };
  let next = state;
  if (auto.research) {
    // Karşıtını kapatan teknoloji geri alınamaz: seçim oyuncunundur
    for (const tech of rankResearch(next, playerId)) {
      if (TECHS[tech].rival || canStartResearch(next.countries[playerId], tech) !== null) continue;
      next = startResearch(next, playerId, tech);
      done.push({ task: 'research', text: `${TECHS[tech].short} araştırması başladı` });
    }
  }
  if (auto.offers) {
    const ids = routineOffers(next);
    if (ids.length > 0) {
      const command = { kind: 'acceptOffers', ids } as const;
      const result = runCardCommand(next, command);
      if (result.ok) {
        next = recordMove(next, result.state, cardMove(next, command)!);
        done.push({ task: 'offers', text: result.message });
      }
    }
  }
  return { state: next, done };
}

export function restoreAuto(raw: unknown): GameState['auto'] {
  if (!raw || typeof raw !== 'object') return undefined;
  return Object.fromEntries(AUTO_TASKS.filter((t) => (raw as Record<string, unknown>)[t] === true).map((t) => [t, true]));
}
