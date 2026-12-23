import { readFileSync } from 'node:fs';
import type { Topology } from 'topojson-specification';
import world50m from 'world-atlas/countries-50m.json';
import { historicalRelations } from '../src/data/history';
import { computeNeighbors, mergeDependencies } from '../src/data/neighbors';
import { hydrateCountry } from '../src/data/normalize';
import { realWorld } from '../src/data/startWorld';
import { createGame } from '../src/sim/game';
import type { GameState } from '../src/sim/types';

const file = JSON.parse(readFileSync('public/data/countries.json', 'utf8'));
export const neighbors = mergeDependencies(computeNeighbors(world50m as unknown as Topology, file.numericToId), file.dependencies);
export const countries = file.countries.map((c: { id: string }) => hydrateCountry(c as never, (neighbors[c.id] ?? []).length));
const world = realWorld(file.countries.map((c: { id: string }) => c.id), neighbors);

/** Savaşı, nükleer programı ve kimseyi tedirgin eden ülkesi olmayan dünya: Konsey'in gündemi boştur. */
export const quiet = (s: GameState): GameState => ({
  ...s,
  countries: Object.fromEntries(Object.entries(s.countries).map(([id, c]) => [id, { ...c, threat: 0 }])),
  wars: {},
  truces: {},
  nuclear: { ...s.nuclear!, programs: {} },
});

/** Gerçek veriyle Ocak 2025 dünyası. */
export const realStart = (player: string | null, seed = 7): GameState =>
  createGame(countries, player, neighbors, historicalRelations(neighbors), file.dependencies, seed, 'realistic', { personalities: true, world });
