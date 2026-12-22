// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { pairKey } from '../../src/sim/diplomacy/relations';
import { grantTreatyDirect } from '../../src/sim/diplomacy/treaties';
import { createGame } from '../../src/sim/game';
import type { GameState } from '../../src/sim/types';
import { createCountryPanel } from '../../src/ui/countryPanel';
import { formatInt } from '../../src/ui/format';
import { makeCountry } from '../helpers';
import { sanction } from '../sim/trade/world';

const base: GameState = createGame(['TUR', 'GRC', 'BGR'].map((id) => makeCountry({ id, name: id })), 'TUR', { TUR: ['GRC'], GRC: ['TUR'] });
const show = (g: GameState, id = 'GRC') => {
  const p = createCountryPanel();
  p.update(g, id, []);
  const row = (name: string) => [...p.el.querySelectorAll('.stat-cell')].find((x) => x.querySelector('dt')!.textContent === name)?.querySelector('dd')!.textContent;
  return { p, row };
};

describe('ülke kartının ayrıntısı', () => {
  it('başka ülkede altı çubuk ve beş kol karşılaştırması; kendi ülkende ikisi de yok', () => {
    const { p } = show(base);
    expect(p.el.querySelectorAll('.power-bar').length).toBeGreaterThanOrEqual(5);
    expect(p.el.querySelectorAll('.unit-compare-row')).toHaveLength(5);
    expect(p.el.querySelector('.unit-compare-row')!.textContent).toContain(formatInt(Math.floor(base.countries.GRC.forces.infantry)));
    const own = show(base, 'TUR').p;
    expect(own.el.querySelectorAll('.power-bar, .unit-compare-row')).toHaveLength(0);
  });

  it('eksen ve enerji kimliği, imzalı anlaşmalar ve tarihleri', () => {
    const { p, row } = show(grantTreatyDirect({ ...base, day: 31 }, 'TUR', 'GRC', 'trade'));
    expect(p.el.querySelector('.country-meta')!.textContent).toMatch(/Enerji İ/);
    expect(row('Ticaret anlaşması')).toBe('1 Şubat 2025');
  });

  it('kendi ülkenin ayrıntısında eksen, enerji kimliği ve zorluk da yazar', () => {
    const text = show({ ...base, difficulty: 'realistic' }, 'TUR').p.el.querySelector('.country-meta')!.textContent;
    expect(text).toMatch(/Enerji İ/);
    expect(text).toContain('Zorluk: Gerçekçi');
  });

  it('garanti, ateşkes, yaptırım, koalisyon ve ikincil yaptırım uyarısı', () => {
    const g: GameState = {
      ...sanction(sanction(base, 'GRC', 'TUR'), 'BGR', 'GRC'),
      countries: { ...base.countries, BGR: { ...base.countries.BGR, gdp: 2e13 } },
      guarantees: { 'TUR>GRC': { guarantor: 'TUR', target: 'GRC', since: 0 } },
      truces: { [pairKey('TUR', 'GRC')]: 31 },
      coalitions: { TUR: { targetId: 'TUR', members: ['GRC', 'BGR'], formedDay: 0, lastInterventionDay: 0 } },
    };
    const { row } = show(g);
    expect(row('Garanti')).toBe('Sen koruyorsun');
    expect(row('Ateşkes')).toContain('1 Şubat 2025');
    expect(row('Yaptırım')).toBe('Sana uyguluyor');
    expect(row('Koalisyon')).toBe('Sana karşı');
    expect(row('Yaptırım riski')).toContain('BGR');
    expect(show(base).row('Garanti')).toBeUndefined();
  });
});
