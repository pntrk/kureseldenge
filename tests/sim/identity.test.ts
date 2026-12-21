import { describe, expect, it } from 'vitest';
import { electionPeriod, exportsFor, firstElectionDay, isEnergyExporter, regimeFor } from '../../src/sim/identity';
import { makeCountry } from '../helpers';

describe('ülke kimliği', () => {
  it('tablodaki ülkeler', () => {
    expect(exportsFor('SAU', 1e12, 3e7, true)).toContain('oil');
    expect(exportsFor('DEU', 4e12, 8e7, true)).toContain('industry');
    expect(regimeFor('NOR')).toBe('democracy');
    expect(regimeFor('CHN')).toBe('authoritarian');
    expect(regimeFor('XXX')).toBe('hybrid');
  });

  it('kural tabanlı varsayılan', () => {
    expect(exportsFor('XXX', 5e9, 5e5, true)).toEqual(['tourism']);
    expect(exportsFor('XXX', 40_000 * 1e7, 1e7, false)).toEqual(['industry', 'tech']);
    expect(exportsFor('XXX', 10_000 * 1e7, 1e7, false)).toEqual(['industry', 'agriculture']);
    expect(exportsFor('XXX', 2_000 * 1e7, 1e7, false)).toEqual(['agriculture']);
  });

  it('seçim takvimi', () => {
    expect(electionPeriod('democracy')).toBe(1460);
    expect(electionPeriod('hybrid')).toBe(1825);
    expect(electionPeriod('authoritarian')).toBeNull();
    const d = firstElectionDay('TUR', 'hybrid')!;
    expect(d).toBeGreaterThanOrEqual(1);
    expect(d).toBeLessThanOrEqual(1825);
    expect(firstElectionDay('TUR', 'hybrid')).toBe(d);
    expect(firstElectionDay('CHN', 'authoritarian')).toBeNull();
  });

  it('ensureCountryFields kimliği doldurur, verilenleri korur', () => {
    const sau = makeCountry({ id: 'SAU', exports: undefined });
    expect(sau.exports).toContain('oil');
    expect(isEnergyExporter(sau)).toBe(true);
    expect(sau.support).toBe(55);
    expect(sau.regime).toBe('authoritarian');
    expect(sau.nextElection).toBeNull();
    const nor = makeCountry({ id: 'NOR' });
    expect(nor.regime).toBe('democracy');
    expect(nor.nextElection).toBeGreaterThanOrEqual(1);
    expect(nor.govSince).toBeLessThanOrEqual(0); // başlangıçta hükümetler farklı sürelerdir iktidarda
    expect(nor.govSince).toBeGreaterThan(-1460);
    const kept = makeCountry({ id: 'SAU', exports: ['tech'], support: 70, regime: 'democracy', nextElection: 99 });
    expect(kept).toMatchObject({ exports: ['tech'], support: 70, regime: 'democracy', nextElection: 99 });
    expect(isEnergyExporter(makeCountry({ id: 'DEU', exports: undefined }))).toBe(false);
  });
});
