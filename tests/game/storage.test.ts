// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { HISTORY_INTERVAL_DAYS, MAX_HISTORY_SAMPLES, RECENT_HISTORY_SAMPLES, computeRankings, recordHistory } from '../../src/game/history';
import { deleteSave, getLatestSave, listSaves, loadSave, saveGame } from '../../src/game/storage';
import { modelDef } from '../../src/sim/military/models';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { advanceDays, createGame, tick } from '../../src/sim/game';
import { stepTrade } from '../../src/sim/trade/flow';
import { setPreferred, startDomestic } from '../../src/sim/trade/selfReliance';
import type { GameState } from '../../src/sim/types';
import { makeCountry } from '../helpers';
import { realWorld } from '../realWorld';

const game = () => createGame([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan', gdp: 3e11 })], 'TUR', { TUR: ['GRC'], GRC: ['TUR'] });

describe('kayıt sistemi', () => {
  beforeEach(() => localStorage.clear());

  it('kaydet ve yükle: özet ve durum geri gelir', () => {
    const g = { ...game(), day: 42 };
    const rec = saveGame('slot-1', g, [])!;
    expect(rec.summary).toMatchObject({ playerId: 'TUR', playerName: 'Türkiye', day: 42 });
    const back = loadSave('slot-1')!;
    expect(back.state.day).toBe(42);
    expect(back.state.countries.TUR).toEqual(g.countries.TUR);
    expect(back.state.armyGroups).toEqual(g.armyGroups);
  });

  describe('ticaret ağı', () => {
    const small = () => {
      const ids = ['TUR', 'RUS', 'IRQ', 'DEU'];
      return createGame(ids.map((id) => makeCountry({ id, name: id })), 'TUR', { TUR: ['IRQ'], IRQ: ['TUR'], RUS: [], DEU: [] });
    };
    const put = (state: unknown) =>
      localStorage.setItem('kuresel-denge:save:slot-1', JSON.stringify({ version: 5, slotId: 'slot-1', savedAt: 1, summary: {}, state, history: [] }));

    it('kaydet–yükle turu ağı birebir korur', () => {
      const g = advanceDays(imposeSanction(small(), 'TUR', 'IRQ'), 40);
      expect(g.trade!.supply.TUR.energy.cut).toBeGreaterThan(0);
      saveGame('slot-1', g, []);
      expect(loadSave('slot-1')!.state.trade).toEqual(g.trade);
    });

    it('ağsız eski kayıtta ağ kurulur, süren enerji şantajı enerji kısıtlamasına döner', () => {
      const { trade: _t, ...old } = small();
      put({ ...old, day: 300, energyLeverage: { 'RUS>TUR': { supplier: 'RUS', target: 'TUR', untilDay: 400, severity: 0.014 }, 'IRQ>TUR': { supplier: 'IRQ', target: 'TUR', untilDay: 200, severity: 0.014 } } });
      const s = loadSave('slot-1')!.state;
      expect(s.trade!.restrictions).toEqual({ 'RUS>TUR:energy': { by: 'RUS', target: 'TUR', good: 'energy', since: 300, until: 400 } });
      expect(s).not.toHaveProperty('energyLeverage');
      const next = tick(s);
      expect(next.trade!.supply.TUR.energy.blocked).toEqual(['RUS']);
      expect(tick({ ...next, day: 399 }).trade!.restrictions).toEqual({});
    });

    it('ilhak, komşuluk ve tarih alanları olmayan çok eski kayıt da açılır', () => {
      const { trade: _t, annexed: _a, neighbors: _n, history: _h, ...old } = small();
      put(old);
      expect(Object.keys(loadSave('slot-1')!.state.trade!.supply)).toHaveLength(4);
    });

    const fresh = small();
    const energy = (patch: object) => ({ ...fresh.trade!, supply: { ...fresh.trade!.supply, TUR: { ...fresh.trade!.supply.TUR, energy: { ...fresh.trade!.supply.TUR.energy, ...patch } } } });
    const { DEU: _deu, ...missing } = fresh.trade!.supply;
    it.each([
      ['metin', 'bozuk'],
      ['eksik ülke', { ...fresh.trade!, supply: missing }],
      ['sayı olmayan stok', energy({ stock: null })],
      ['olmayan tedarikçi', energy({ shares: { XXX: 1 } })],
      ['eksik bölüm', { supply: fresh.trade!.supply }],
      ['bozuk kısıtlama', { ...fresh.trade!, restrictions: { x: { by: 'YOK' } } }],
    ])('bozuk ağ (%s) yeniden kurulur', (_label, trade) => {
      put({ ...fresh, trade });
      const s = loadSave('slot-1')!.state;
      expect(s.trade).toEqual(fresh.trade);
      expect(() => advanceDays(s, 40)).not.toThrow();
    });
  });

  describe('yerli üretim ve öncelik kayıtları', () => {
    const base = () => {
      const g = realWorld();
      const rich = { ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, treasury: 1e12, techs: [...g.countries.TUR.techs, 'eco_green' as const] } } };
      return advanceDays(setPreferred(startDomestic(rich, 'TUR', 'energy'), 'TUR', 'energy', 'AZE', true), 3);
    };
    const put = (state: unknown) =>
      localStorage.setItem('kuresel-denge:save:slot-1', JSON.stringify({ version: 5, slotId: 'slot-1', savedAt: 1, summary: {}, state, history: [] }));
    const onlyTrade = (s: GameState, days: number) => {
      let next = s;
      for (let i = 0; i < days; i++) next = stepTrade({ ...next, day: next.day + 1 });
      return next.trade;
    };

    it('program, yıldız ve teknoloji payı birebir döner; program aynı gün biter', () => {
      const g = base();
      expect(g.trade!.supply.TUR.energy).toMatchObject({ preferred: ['AZE'], tech: 0.1 });
      saveGame('slot-1', g, []);
      const back = loadSave('slot-1')!.state;
      expect(back.trade).toEqual(g.trade);
      expect(onlyTrade(back, 400)).toEqual(onlyTrade(g, 400));
      expect(onlyTrade(back, 400)!.supply.TUR.energy.built).toBe(0.05);
    });

    it.each([
      ['olmayan ülkeye yıldız', { preferred: ['YOK'] }],
      ['üç yıldız', { preferred: ['AZE', 'IRQ', 'RUS'] }],
      ['aynı ülkeye iki yıldız', { preferred: ['IRQ', 'IRQ'] }],
      ['kendine yıldız', { preferred: ['TUR'] }],
      ['sınırı aşan üretim', { built: 9 }],
      ['sayı olmayan teknoloji payı', { tech: 'x' }],
    ])('bozuk mal alanı (%s) düşer, ağ korunur', (_label, patch) => {
      const g = base();
      const { preferred: _p, built: _b, tech: _t, ...energy } = g.trade!.supply.TUR.energy;
      put({ ...g, trade: { ...g.trade!, supply: { ...g.trade!.supply, TUR: { ...g.trade!.supply.TUR, energy: { ...energy, ...patch } } } } });
      const { trade } = loadSave('slot-1')!.state;
      expect(trade!.supply.TUR.energy).toEqual(energy);
      expect(trade!.programs).toEqual(g.trade!.programs);
    });

    it.each([['metin', 'x'], ['olmayan ülke', { YOK: { good: 'energy', since: 0, until: 9 } }], ['olmayan mal', { TUR: { good: 'su', since: 0, until: 9 } }], ['bitişsiz', { TUR: { good: 'energy', since: 0, until: null } }], ['yüzyıllık', { TUR: { good: 'energy', since: 0, until: 1e300 } }], ['başladığı gün biten', { TUR: { good: 'energy', since: 5, until: 5 } }]])(
      'bozuk program (%s) düşer, ağ korunur',
      (_label, programs) => {
        const g = base();
        put({ ...g, trade: { ...g.trade!, programs } });
        const { trade } = loadSave('slot-1')!.state;
        expect(trade).not.toHaveProperty('programs');
        expect(trade!.supply).toEqual(g.trade!.supply);
      },
    );
  });

  describe('geçit ve abluka kayıtları', () => {
    const base = () => {
      const g = realWorld();
      const closures = {
        'hormuz:IRN': { strait: 'hormuz', by: 'IRN', targets: null, since: 0 },
        'bosphorus:TUR': { strait: 'bosphorus', by: 'TUR', targets: { RUS: 'peace' }, since: 0 },
      } as const;
      const trade = { ...g.trade!, closures, blockades: { 'USA>CUB': { by: 'USA', target: 'CUB', since: 0 } }, forced: { suez: { by: 'USA', against: 'EGY', until: 90 } } };
      return { ...g, trade } as GameState;
    };
    const put = (state: unknown) =>
      localStorage.setItem('kuresel-denge:save:slot-1', JSON.stringify({ version: 5, slotId: 'slot-1', savedAt: 1, summary: {}, state, history: [] }));

    it('kapatma ve abluka sürerken kaydedilen oyun birebir geri gelir ve aynı sürer', () => {
      const g = advanceDays(base(), 3);
      saveGame('slot-1', g, []);
      const back = loadSave('slot-1')!.state;
      expect(back.trade).toEqual(g.trade);
      expect(advanceDays(back, 30).trade).toEqual(advanceDays(g, 30).trade);
    });

    it('geçit alanı olmayan kayıtta ağ korunur', () => {
      const g = advanceDays(imposeSanction(realWorld(), 'TUR', 'RUS'), 3);
      expect(g.trade).not.toHaveProperty('closures');
      put(g);
      expect(loadSave('slot-1')!.state.trade).toEqual(g.trade);
    });

    it.each([
      ['metin', { closures: 'bozuk' }],
      ['bilinmeyen geçit', { closures: { 'ay:TUR': { strait: 'ay', by: 'TUR', targets: null, since: 0 } } }],
      ['olmayan ülke', { closures: { 'suez:YOK': { strait: 'suez', by: 'YOK', targets: null, since: 0 } } }],
      ['olmayan hedef', { closures: { 'suez:EGY': { strait: 'suez', by: 'EGY', targets: { YOK: 'war' }, since: 0 } } }],
      ['bozuk abluka', { blockades: { x: { by: 'USA' } } }],
      ['bozuk zorla açma', { forced: { suez: { by: 'USA', against: 'EGY', until: null } } }],
    ])('bozuk geçit kaydı (%s) düşer, ağ korunur', (_label, patch) => {
      const g = advanceDays(imposeSanction(base(), 'TUR', 'RUS'), 3);
      put({ ...g, trade: { ...g.trade, ...patch } });
      const s = loadSave('slot-1')!.state;
      expect(s.trade!.supply).toEqual(g.trade!.supply);
      for (const key of ['closures', 'blockades', 'forced', 'detours']) expect(s.trade).not.toHaveProperty(key);
    });
  });

  it('tutumsuz eski kayıt yüklenince yapay zekâ ülkelerine tutum atanır; var olan tutum korunur', () => {
    saveGame('slot-1', game(), []);
    expect(Object.keys(loadSave('slot-1')!.state.personalities ?? {})).toEqual(['GRC']);
    saveGame('slot-2', { ...game(), personalities: { GRC: 'pacifist' } }, []);
    expect(loadSave('slot-2')!.state.personalities).toEqual({ GRC: 'pacifist' });
  });

  it('oyuncusu olmayan veya ilhak edilmiş oyun kaydedilmez', () => {
    const g = game();
    expect(saveGame('slot-1', { ...g, playerId: null }, [])).toBeNull();
    const { TUR: _gone, ...rest } = g.countries;
    expect(saveGame('slot-1', { ...g, countries: rest }, [])).toBeNull();
  });

  it('bozuk veya tanınmayan kayıt null döner', () => {
    localStorage.setItem('kuresel-denge:save:slot-2', '{bozuk');
    expect(loadSave('slot-2')).toBeNull();
    localStorage.setItem('kuresel-denge:save:slot-2', JSON.stringify({ version: 99 }));
    expect(loadSave('slot-2')).toBeNull();
  });

  it('eski kayıt yeni alanlarla tamamlanır (birlik kolları, savaş türü, gruplar)', () => {
    const g = game();
    const old = {
      ...g,
      armyGroups: undefined,
      countries: { TUR: { ...g.countries.TUR, forces: undefined, techs: undefined, research: undefined, doctrine: undefined } },
      wars: { 'GRC|TUR': { attacker: 'GRC', defender: 'TUR', since: 0, control: 10 } },
      recruitment: [{ countryId: 'TUR', count: 100, arrives: 50 }],
    };
    localStorage.setItem(
      'kuresel-denge:save:slot-3',
      JSON.stringify({ version: 1, savedAt: 1, summary: { playerId: 'TUR' }, state: old, history: [] }),
    );
    const s = loadSave('slot-3')!.state;
    expect(s.countries.TUR.forces.infantry).toBeGreaterThan(0);
    expect(Array.isArray(s.countries.TUR.techs)).toBe(true);
    expect(s.wars['GRC|TUR']).toMatchObject({ kind: 'land', attackerStance: 'balanced', defenderStance: 'defense', attackerCasualties: 0 });
    expect(s.recruitment[0]).toMatchObject({ unitType: 'infantry', source: 'domestic' });
    expect(s.armyGroups.length).toBeGreaterThan(0);
  });

  it('v3 kaydı yeni alanlarla açılır (kimlik, enerji, zincir olaylar)', () => {
    const g = game();
    const { exports: _e, regime: _r, support: _s, nextElection: _n, ...oldTur } = g.countries.TUR;
    const { energyPrice: _p, energyShock: _k, scheduledEvents: _q, ...oldState } = g;
    localStorage.setItem(
      'kuresel-denge:save:slot-3',
      JSON.stringify({ version: 3, savedAt: 1, summary: { playerId: 'TUR' }, state: { ...oldState, countries: { TUR: oldTur } }, history: [] }),
    );
    const rec = loadSave('slot-3')!;
    expect(rec.version).toBe(5);
    expect(rec.state.energyPrice).toBe(1);
    expect(rec.state.energyShock).toBe(0);
    expect(rec.state.scheduledEvents).toEqual([]);
    expect(rec.state.countries.TUR.support).toBe(55);
    expect(rec.state.countries.TUR.exports.length).toBeGreaterThan(0);
    expect(saveGame('slot-1', rec.state, [])!.version).toBe(5);
  });

  it('v4 kaydı v5e göç eder: envanter dolar, forces toplamları aynı, eski sipariş genel modele bağlanır', () => {
    const g = game();
    const { inventory: _i, ...v4Tur } = g.countries.TUR;
    const old = {
      ...g,
      countries: { TUR: v4Tur, GRC: (({ inventory: _x, ...r }) => r)(g.countries.GRC) },
      recruitment: [{ countryId: 'TUR', unitType: 'armor', count: 20, arrives: 50, source: 'domestic' }],
    };
    localStorage.setItem(
      'kuresel-denge:save:slot-3',
      JSON.stringify({ version: 4, savedAt: 1, summary: { playerId: 'TUR' }, state: old, history: [] }),
    );
    const rec = loadSave('slot-3')!;
    expect(rec.version).toBe(5);
    const c = rec.state.countries.TUR;
    expect(c.forces).toEqual(g.countries.TUR.forces);
    for (const b of ['armor', 'air', 'navy', 'drones'] as const) {
      const sum = Object.entries(c.inventory).filter(([m]) => modelDef(m)!.branch === b).reduce((t, [, n]) => t + n, 0);
      expect(sum).toBeCloseTo(c.forces[b], 6);
    }
    expect(Object.keys(c.inventory).length).toBeGreaterThan(0);
    expect(rec.state.recruitment[0].modelId).toBe('generic-armor');
    expect(saveGame('slot-1', rec.state, [])!.version).toBe(5);
  });

  it('bilinmeyen modelId taşıyan sipariş yüklemede kolun genel modeline bağlanır; customModels korunur', () => {
    const g = game();
    const customId = 'custom-tur-armor-g3';
    const customModels = {
      [customId]: {
        id: customId,
        name: 'Türkiye Yerli Tankı (3. nesil)',
        branch: 'armor' as const,
        generation: 3 as const,
        origins: ['TUR'],
        traits: ['armored' as const],
        requires: null,
        exportable: true,
        custom: true,
        powerScale: 0.9,
      },
    };
    const turWithCustom = {
      ...g.countries.TUR,
      inventory: { ...g.countries.TUR.inventory, [customId]: 25 },
      forces: { ...g.countries.TUR.forces, armor: g.countries.TUR.forces.armor + 25 },
    };
    const state = {
      ...g,
      customModels,
      countries: { ...g.countries, TUR: turWithCustom },
      recruitment: [
        { countryId: 'TUR', unitType: 'air', modelId: 'yok-boyle-model', count: 3, arrives: 50, source: 'domestic' },
        { countryId: 'TUR', unitType: 'armor', modelId: customId, count: 10, arrives: 60, source: 'domestic' },
      ],
    };
    localStorage.setItem('kuresel-denge:save:slot-2', JSON.stringify({ version: 5, savedAt: 1, summary: { playerId: 'TUR' }, state, history: [] }));
    const loaded = loadSave('slot-2')!.state;
    expect(loaded.recruitment[0].modelId).toBe('generic-air');
    expect(loaded.recruitment[1].modelId).toBe(customId);
    expect(loaded.customModels[customId]?.name).toBe('Türkiye Yerli Tankı (3. nesil)');
    expect(loaded.countries.TUR.inventory[customId]).toBeCloseTo(25, 5);
    expect(loaded.countries.TUR.programs).toEqual([]);
  });

  it('listeleme, en son kayıt ve silme', () => {
    const g = game();
    saveGame('autosave', g, []);
    saveGame('slot-1', { ...g, day: 9 }, []);
    const recs = listSaves();
    expect(recs['slot-2']).toBeNull();
    expect(recs.autosave?.state.day).toBe(0);
    const latest = getLatestSave()!;
    expect(['autosave', 'slot-1']).toContain(latest.slotId);
    deleteSave('slot-1');
    deleteSave('autosave');
    expect(getLatestSave()).toBeNull();
  });
});

describe('geçmiş ve sıralama', () => {
  it('örnekler haftada bir alınır; son yıl tam kalır, eskiler seyreltilir, toplam sınırlıdır', () => {
    let h = recordHistory([], game());
    expect(h).toHaveLength(1);
    h = recordHistory(h, { ...game(), day: HISTORY_INTERVAL_DAYS - 1 });
    expect(h).toHaveLength(1);
    for (let d = 1; d <= 600; d++) h = recordHistory(h, { ...game(), day: d * HISTORY_INTERVAL_DAYS });
    expect(MAX_HISTORY_SAMPLES).toBe(200);
    expect(h.length).toBeLessThanOrEqual(MAX_HISTORY_SAMPLES);
    expect(h.length).toBeGreaterThan(RECENT_HISTORY_SAMPLES);
    expect(h[0].day).toBe(0);
    expect(h.at(-1)!.day).toBe(600 * HISTORY_INTERVAL_DAYS);
    const recent = h.slice(-RECENT_HISTORY_SAMPLES);
    for (let i = 1; i < recent.length; i++) expect(recent[i].day - recent[i - 1].day).toBe(HISTORY_INTERVAL_DAYS);
    for (let i = 1; i < h.length; i++) expect(h[i].day).toBeGreaterThan(h[i - 1].day);
    expect(h.at(-1)!.worldShare).toBeCloseTo(1e12 / 1.3e12, 6);
    expect(recordHistory(h, { ...game(), playerId: null, day: 10_000 })).toBe(h);
  });

  it('sıralama büyük GSYİH’yi öne koyar ve sıralar 1’den başlar', () => {
    const r = computeRankings(game());
    expect(r.find((x) => x.id === 'TUR')!.gdpRank).toBe(1);
    expect(r.find((x) => x.id === 'GRC')!.gdpRank).toBe(2);
    expect(new Set(r.map((x) => x.powerRank))).toEqual(new Set([1, 2]));
  });
});
