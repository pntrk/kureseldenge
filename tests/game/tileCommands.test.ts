import { describe, expect, it } from 'vitest';
import { runTile } from '../../src/game/tileCommands';
import { allTiles, mainTiles, type StateTileCommand } from '../../src/game/tiles';
import { envoysOf, sendEnvoy } from '../../src/sim/diplomacy/actions';
import { adjustRelation, hasTreaty, isGuaranteeing, isSanctioning } from '../../src/sim/diplomacy/relations';
import { grantTreatyDirect } from '../../src/sim/diplomacy/treaties';
import { createGame } from '../../src/sim/game';
import { TECH_IDS } from '../../src/sim/tech/catalog';
import type { Country, GameState } from '../../src/sim/types';
import { makeCountry } from '../helpers';
import { sanction, war } from '../sim/trade/world';

const patch = (g: GameState, id: string, c: Partial<Country>): GameState => ({ ...g, countries: { ...g.countries, [id]: { ...g.countries[id], ...c } } });
const rich = { coastal: true, gdp: 1e12, treasury: 1e12, techs: [], forces: { infantry: 400_000, armor: 9000, air: 900, navy: 200, drones: 9000 } } as Partial<Country>;
const base = createGame([makeCountry({ id: 'TUR', name: 'Türkiye', ...rich }), makeCountry({ id: 'GRC', name: 'Yunanistan', ...rich, techs: TECH_IDS.slice(0, 12) })], 'TUR', { TUR: ['GRC'], GRC: ['TUR'] });
const full = patch(adjustRelation(base, 'TUR', 'GRC', 100), 'TUR', { diplomaticCapital: 100 });
const every = (g: GameState) => [...mainTiles(g, 'GRC'), ...allTiles(g, 'GRC').flatMap((x) => x.sections.flatMap((s) => s.tiles))];
const isState = (c: unknown): c is StateTileCommand => Boolean(c) && !['peaceTable', 'warRoom'].includes((c as { kind: string }).kind);

describe('karo komutları', () => {
  const worlds: [string, GameState][] = [
    ['dost', full],
    ['düşman', adjustRelation(full, 'TUR', 'GRC', -170)],
    ['savaş', war(full, 'TUR', 'GRC')],
    ['imzalı', sendEnvoy(grantTreatyDirect(grantTreatyDirect(full, 'TUR', 'GRC', 'trade'), 'TUR', 'GRC', 'alliance'), 'TUR', 'GRC').state],
    ['yaptırım', sanction(full, 'TUR', 'GRC')],
    ['yoksul', patch(full, 'TUR', { diplomaticCapital: 0, treasury: 0 })],
  ];

  it.each(worlds)('%s: basılabilen karo durumu değiştirir; reddedilen ve kilitli karo değiştirmez', (_, g) => {
    const tiles = every(g);
    expect(tiles.some((t) => t.state === 'ready')).toBe(true);
    for (const t of tiles) {
      if (!isState(t.command)) continue;
      const r = runTile(g, t.command);
      const works = t.state === 'ready' || t.state === 'active';
      expect(r.ok, `${t.id} ${r.message}`).toBe(works);
      if (works) expect(r.state, t.id).not.toBe(g);
      else expect(r.state, t.id).toBe(g);
      expect(r.message, t.id).not.toBe('');
    }
  });

  it('dost dünyada silah, teknoloji, yardım ve garanti karolarının hepsi hazırdır', () => {
    const ready = new Set(every(full).filter((t) => t.state === 'ready').map((t) => t.id));
    for (const id of ['buy-armor', 'buy-air', 'buy-navy', 'buy-drones', 'sell-armor', 'sell-air', 'techTransfer', 'aid', 'guarantee', 'note', 'undermine']) expect(ready).toContain(id);
  });

  it('geri alma: iptal, geri çağırma, garanti ve yaptırım kaldırma', () => {
    const signed = worlds[3][1];
    expect(hasTreaty(runTile(signed, { kind: 'cancelTreaty', target: 'GRC', type: 'trade' }).state, 'TUR', 'GRC', 'trade')).toBe(false);
    expect(envoysOf(runTile(signed, { kind: 'recallEnvoy', target: 'GRC' }).state, 'TUR')).toEqual([]);
    const g = runTile(full, { kind: 'guarantee', target: 'GRC' }).state;
    expect(isGuaranteeing(g, 'TUR', 'GRC')).toBe(true);
    expect(isGuaranteeing(runTile(g, { kind: 'revokeGuarantee', target: 'GRC' }).state, 'TUR', 'GRC')).toBe(false);
    expect(isSanctioning(runTile(worlds[4][1], { kind: 'liftSanction', target: 'GRC' }).state, 'TUR', 'GRC')).toBe(false);
  });

  it('ülke haritadan kalkmışsa komut durumu değiştirmez', () => {
    const r = runTile(full, { kind: 'aid', target: 'YOK' });
    expect(r).toMatchObject({ ok: false, state: full });
  });
});
