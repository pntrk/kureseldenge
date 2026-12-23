// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { loadSave, saveGame } from '../../src/game/storage';
import { createGame } from '../../src/sim/game';
import { makeCountry } from '../helpers';

const KEY = 'kuresel-denge:save:slot-1';
const game = () => createGame([makeCountry({ id: 'TUR', gdp: 1e12 }), makeCountry({ id: 'GRC', gdp: 2e12 })], 'TUR', { TUR: ['GRC'], GRC: ['TUR'] });

describe('ordu defteri', () => {
  const reload = (change: (c: { army?: unknown }) => void) => {
    saveGame('slot-1', game(), []);
    const rec = JSON.parse(localStorage.getItem(KEY)!);
    change(rec.state.countries.TUR);
    localStorage.setItem(KEY, JSON.stringify(rec));
    return loadSave('slot-1')!.state.countries.TUR;
  };
  it('eski kayıtta yüklenirken açılır, bozuksa yeniden kurulur, sağlamsa korunur', () => {
    const fresh = game().countries.TUR.army!;
    expect(reload((c) => delete c.army).army!.rate).toBeCloseTo(fresh.rate);
    expect(reload((c) => (c.army = { ...fresh, rate: 'çok' })).army!.rate).toBeCloseTo(fresh.rate);
    expect(reload((c) => (c.army = { ...fresh, fund: null })).army!.fund).toBe(0);
    expect(reload((c) => (c.army = { ...fresh, rate: 1.5, fund: 7, lean: true })).army).toMatchObject({ rate: 1.5, fund: 7, lean: true });
  });
});

describe('elle düzenlenmiş kayıtlar', () => {
  beforeEach(() => localStorage.clear());

  it('bozuk özet ve tarih: kayıt durumdan yeniden özetlenir, açılış ekranı çökmez', () => {
    const g = { ...game(), day: 42 };
    saveGame('slot-1', g, []);
    const rec = JSON.parse(localStorage.getItem(KEY)!);
    delete rec.summary.day;
    rec.summary.gdp = 'çok';
    rec.summary.playerName = 7;
    rec.savedAt = 1e300;
    localStorage.setItem(KEY, JSON.stringify(rec));
    const loaded = loadSave('slot-1')!;
    expect(loaded).not.toBeNull();
    expect(loaded.summary).toMatchObject({ playerId: 'TUR', day: 42, gdp: g.countries.TUR.gdp });
    expect(typeof loaded.summary.playerName).toBe('string');
    expect(Number.isFinite(new Date(loaded.savedAt).getTime())).toBe(true);
  });

  it('özet durumdan da çıkarılamıyorsa kayıt boş sayılır', () => {
    saveGame('slot-1', game(), []);
    const rec = JSON.parse(localStorage.getItem(KEY)!);
    delete rec.summary.day;
    rec.state.playerId = 'YOK';
    localStorage.setItem(KEY, JSON.stringify(rec));
    expect(loadSave('slot-1')).toBeNull();
  });
});
