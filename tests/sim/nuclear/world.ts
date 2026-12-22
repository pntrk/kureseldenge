import { createNuclear } from '../../../src/sim/nuclear/catalog';
import type { GameState, NuclearProgram } from '../../../src/sim/types';
import { ambitionWorld } from '../ambition/world';

/** MER–ZAY–GUC–UZK–OYN dünyası, nükleer kurallar açık ama kimse silahlı değil. */
export const nuclearWorld = (): GameState => ({ ...ambitionWorld(), nuclear: createNuclear(ambitionWorld()) });
export const arm = (s: GameState, ...ids: string[]): GameState => ({ ...s, nuclear: { ...s.nuclear!, arms: { ...s.nuclear!.arms, ...Object.fromEntries(ids.map((id) => [id, { base: 100, since: 0 }])) } } });
export const withProgram = (s: GameState, id: string, p: Partial<NuclearProgram> = {}): GameState => ({ ...s, nuclear: { ...s.nuclear!, programs: { ...s.nuclear!.programs, [id]: { since: s.day, progress: 0.4, ...p } } } });
