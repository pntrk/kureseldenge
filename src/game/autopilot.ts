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
  offers: { icon: 'offer', label: 'Teklifler', hint: 'Yükümlülük getirmeyen teklifler kabul edilir. İttifak ve garanti sana kalır.' },
};

export interface AutoDone {
  task: AutoTask;
  text: string;
}

export function toggleAuto(state: GameState, task: AutoTask): GameState {
  const { [task]: on, ...rest } = state.auto ?? {};
  return { ...state, auto: on ? rest : { ...rest, [task]: true } };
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
    const ids = safeOffers(next);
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
