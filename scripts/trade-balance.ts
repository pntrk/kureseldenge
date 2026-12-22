/**
 * Ticaret dengesini ölçer: gerçek veri, pasif Türkiye, Gerçekçi zorluk, tutumlar açık, 10 yıl.
 * Çalıştır: npx tsx scripts/trade-balance.ts 1 2 3   (tohum başına bir JSON satırı, tohum başına yaklaşık 20 sn)
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { historicalRelations } from '../src/data/history';
import { computeNeighbors, mergeDependencies } from '../src/data/neighbors';
import { hydrateCountry } from '../src/data/normalize';
import { resolveDecision } from '../src/sim/events/engine';
import { createGame, tick } from '../src/sim/game';
import { respondToWarCall } from '../src/sim/military/war';
import { tradeGrowth } from '../src/sim/trade/effects';
import { shortage } from '../src/sim/trade/flow';
import { AI_STOCK_DAYS, GOOD_IDS } from '../src/sim/trade/goods';
import { AMBITION_KINDS } from '../src/sim/ambition/catalog';
import { measure } from '../src/sim/ambition/measure';
import type { Ambition, Country, GameState } from '../src/sim/types';

const PLAYER = 'TUR';
const YEARS = 10;
const SAMPLE_DAYS = 10;

const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const file = read('public/data/countries.json');
const neighbors = mergeDependencies(computeNeighbors(read('node_modules/world-atlas/countries-50m.json'), file.numericToId), file.dependencies);
const relations = historicalRelations(neighbors);
const countries: Country[] = file.countries.map((c: Country) => (c.forces ? c : hydrateCountry(c, (neighbors[c.id] ?? []).length)));

const worldGdp = (g: GameState) => Object.values(g.countries).reduce((sum, c) => sum + c.gdp, 0);
const round = (value: number, digits: number) => Number(value.toFixed(digits));

function run(seed: number) {
  let g = createGame(countries, PLAYER, neighbors, relations, file.dependencies, seed, 'realistic', { personalities: true });
  const wars = new Set<string>();
  const sanctions = new Set<string>();
  const restrictions = new Set<string>();
  const closures = { tam: new Set<string>(), secici: new Set<string>() };
  const blockades = new Set<string>();
  const forced = new Set<string>();
  const programs = new Set<string>();
  const ambitions = Object.fromEntries(AMBITION_KINDS.map((kind) => [kind, { secildi: 0, ulasti: 0, bitti: 0 }]));
  let aims: Record<string, Ambition> = {};
  let cautious = 0; // yapay zekânın 90 günlük stok hedefleri (örnek günlerin toplamı)
  const shortYears = new Set<number>();
  let shortDays = 0;
  let lossSum = 0;
  let samples = 0;
  let ms = 0;
  for (let day = 0; day < YEARS * 365; day++) {
    const start = performance.now();
    g = tick(g);
    ms += performance.now() - start;
    while (g.pendingWarCall) g = respondToWarCall(g, false);
    if (g.pendingDecision) g = resolveDecision(g, 0);
    for (const [key, w] of Object.entries(g.wars)) wars.add(`${key}@${w.since}`);
    for (const key in g.sanctions) sanctions.add(key);
    for (const [key, r] of Object.entries(g.trade!.restrictions)) restrictions.add(`${key}@${r.since}`);
    for (const [key, c] of Object.entries(g.trade!.closures ?? {})) closures[c.targets ? 'secici' : 'tam'].add(`${key}@${c.since}`);
    for (const [key, b] of Object.entries(g.trade!.blockades ?? {})) blockades.add(`${key}@${b.since}`);
    for (const [key, f] of Object.entries(g.trade!.forced ?? {})) forced.add(`${key}@${f.until}`);
    for (const [key, p] of Object.entries(g.trade!.programs ?? {})) programs.add(`${key}@${p.since}`);
    const active = g.ambitions?.active ?? {};
    if (active !== aims) {
      for (const id in active) if (active[id].since !== aims[id]?.since) ambitions[active[id].kind].secildi++;
      for (const id in aims) {
        if (active[id]?.since === aims[id].since) continue;
        ambitions[aims[id].kind].bitti++;
        if (g.countries[id] && measure(g, id, aims[id]).done) ambitions[aims[id].kind].ulasti++;
      }
      aims = active;
    }
    if (g.countries[PLAYER] && GOOD_IDS.some((good) => shortage(g, PLAYER, good) > 0)) {
      shortYears.add(Math.floor(day / 365));
      shortDays++;
    }
    if (day % SAMPLE_DAYS === 0) {
      let lost = 0;
      for (const id in g.countries) for (const r of tradeGrowth(g, id)) lost += r.amount * g.countries[id].gdp;
      for (const goods of Object.values(g.trade!.supply)) for (const good of GOOD_IDS) if (goods[good].target === AI_STOCK_DAYS) cautious++;
      lossSum += (-lost / worldGdp(g)) * 100;
      samples++;
    }
  }
  const json = JSON.stringify(g);
  return {
    seed,
    dunyaT: round(worldGdp(g) / 1e12, 1),
    turkiyeT: g.countries[PLAYER] ? round(g.countries[PLAYER].gdp / 1e12, 3) : null,
    ozet: createHash('sha256').update(json).digest('hex').slice(0, 16), // son durumun parmak izi: aynıysa oyun birebir aynı yürümüştür
    kayitKB: Math.round(json.length / 1024),
    savas: wars.size,
    yaptirim: sanctions.size,
    kisitlama: restrictions.size,
    tam: closures.tam.size, // herkese kapatma
    secici: closures.secici.size,
    abluka: blockades.size,
    zorla: forced.size,
    yerliUretim: programs.size,
    temkinliStok: round(cautious / samples, 1), // aynı anda kaç malda
    hedefler: Object.fromEntries(Object.entries(ambitions).map(([kind, a]) => [kind, `${a.secildi}/${a.bitti}/${a.ulasti}`])), // seçilen/biten/ulaşılan
    garanti: Object.keys(g.guarantees).length,
    stokCezasiYil: shortYears.size,
    stokCezasiGun: shortDays,
    ticaretKaybiPuan: round(lossSum / samples, 3),
    msYil: Math.round(ms / YEARS),
  };
}

for (const seed of process.argv.slice(2).map(Number)) console.log(JSON.stringify(run(seed)));
