import { readFileSync } from 'node:fs';
import type { Topology } from 'topojson-specification';
import world50m from 'world-atlas/countries-50m.json';
import { historicalRelations } from '../src/data/history';
import { computeNeighbors, mergeDependencies } from '../src/data/neighbors';
import { createGame } from '../src/sim/game';
import type { DifficultyId, GameState } from '../src/sim/types';

const file = JSON.parse(readFileSync('public/data/countries.json', 'utf8'));
const neighbors = mergeDependencies(computeNeighbors(world50m as unknown as Topology, file.numericToId), file.dependencies);
const history = historicalRelations(neighbors);

/** Gerçek ülke verisi ve haritayla kurulmuş oyun (tarayıcıdaki yeni oyunla aynı girdiler). */
export function realWorld(playerId: string | null = 'TUR', seed = 1, difficulty: DifficultyId = 'realistic', personalities = true): GameState {
  return createGame(file.countries, playerId, neighbors, history, file.dependencies, seed, difficulty, { personalities });
}
