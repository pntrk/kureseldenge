// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { loadSave, saveGame } from '../../src/game/storage';
import { createGame } from '../../src/sim/game';
import { makeCountry } from '../helpers';

const KEY = 'kuresel-denge:save:slot-1';
const game = () => createGame([makeCountry({ id: 'TUR', gdp: 1e12 }), makeCountry({ id: 'GRC', gdp: 2e12 })], 'TUR', { TUR: ['GRC'], GRC: ['TUR'] });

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
