import { describe, expect, it } from 'vitest';
import { economyGauges, leverChips, type Lever } from '../../src/game/levers';
import { stepEconomy } from '../../src/sim/economy';
import { createGame } from '../../src/sim/game';
import { quality } from '../../src/sim/military/forces';
import { dailyResearchPoints } from '../../src/sim/tech/engine';
import type { Country, SpendingKey } from '../../src/sim/types';
import { makeCountry } from '../helpers';

const spend = (x: Partial<Record<SpendingKey, number>>): Partial<Country> => ({ spending: { ...makeCountry().spending, ...x } });
const texts = (c: Partial<Country>, lever: Lever) => leverChips(makeCountry(c), lever).map((x) => `${x.icon} ${x.text}`);

describe('vergi ve harcamanın bir puanlık etkisi', () => {
  it('vergi %25: para artar, istihdam düşer; %30 üstünde istikrar ve büyüme de düşer', () => {
    expect(texts({ taxRate: 0.25 }, 'tax')).toEqual(['money ▲', 'jobs ▼']);
    expect(texts({ taxRate: 0.35 }, 'tax')).toEqual(['money ▲', 'stability ▼', 'growth ▼']);
  });

  it('sağlık istikrarı artırır; etkisi tavana ulaşınca En çok', () => {
    expect(texts(spend({ health: 0.06 }), 'health')).toEqual(['stability ▲']);
    expect(texts(spend({ health: 0.12 }), 'health')).toEqual(['stability En çok']);
  });

  it('eğitim büyüme ve teknoloji, altyapı büyüme ve istihdam, ordu harcaması ordu', () => {
    expect(texts(spend({ education: 0.05 }), 'education')).toEqual(['growth ▲', 'tech ▲']);
    expect(texts(spend({ education: 0.11 }), 'education')).toEqual(['growth En çok', 'tech ▲']);
    expect(texts(spend({ infrastructure: 0.04 }), 'infrastructure')).toEqual(['growth ▲', 'jobs ▲']);
    expect(texts(spend({ infrastructure: 0.1 }), 'infrastructure')).toEqual(['growth En çok', 'jobs ▲']);
    expect(texts(spend({ military: 0.02 }), 'military')).toEqual(['army ▲']);
    expect(texts({ ...spend({ military: 0.3 }), troops: 1000 }, 'military')).toEqual(['army En çok']);
  });

  it('rozetin yönü simülasyonun bir günlük farkıyla aynıdır', () => {
    for (const c of [makeCountry(), makeCountry({ taxRate: 0.4, stability: 20, debt: 2e12, ...spend({ health: 0.02, education: 0.01, infrastructure: 0.01 }) })]) {
      for (const lever of ['tax', 'health', 'education', 'infrastructure', 'military'] as const) {
        const more = lever === 'tax' ? { ...c, taxRate: c.taxRate + 0.01 } : { ...c, spending: { ...c.spending, [lever]: c.spending[lever] + 0.01 } };
        const [a, b] = [stepEconomy(c).next, stepEconomy(more).next];
        const moved = { money: lever === 'tax' ? b.treasury - a.treasury : 0, stability: b.stability - a.stability, growth: b.gdp - a.gdp, jobs: a.unemployment - b.unemployment, tech: dailyResearchPoints(more) - dailyResearchPoints(c), army: quality(more) - quality(c) };
        for (const chip of leverChips(c, lever)) expect(Math.sign(moved[chip.icon as keyof typeof moved]), `${lever} ${chip.icon}`).toBe(chip.text === '▲' ? 1 : -1);
      }
    }
  });

  it('GSYİH ya da nüfus sıfırken de çökmez, sayı dışı değer yazmaz', () => {
    const empty = { ...makeCountry(), gdp: 0, population: 0, troops: 0 };
    for (const lever of ['tax', 'health', 'education', 'infrastructure', 'military'] as const) for (const chip of leverChips(empty, lever)) expect(chip.text).toMatch(/^(▲|▼|En çok)$/);
  });
});

describe('ekonomi halkaları', () => {
  const gauges = (c: Partial<Country>, price = 1) => economyGauges({ ...createGame([makeCountry({ id: 'TUR', ...c })], 'TUR'), energyPrice: price });

  it('borç yükü bugünkü eşiklerle renklenir', () => {
    expect(gauges({ gdp: 1e12, debt: 3e11 }).debt).toMatchObject({ text: '%30', tone: 'good' });
    expect(gauges({ gdp: 1e12, debt: 8e11 }).debt).toMatchObject({ text: '%80', tone: 'mid' });
    const heavy = gauges({ gdp: 1e12, debt: 1.2e12 }).debt;
    expect(heavy).toMatchObject({ text: '%120', tone: 'bad' });
    expect(heavy.fill).toBeCloseTo(0.8);
  });

  it('enerji fiyatının tonu ülkeye etkisinden gelir', () => {
    expect(gauges({ exports: ['industry'] }, 1.24).energy).toMatchObject({ text: '1,24×', tone: 'bad' });
    expect(gauges({ exports: ['oil'] }, 1.24).energy.tone).toBe('good');
    expect(gauges({ exports: ['industry'] }, 1).energy.tone).toBe('mid');
  });

  it('GSYİH sıfırken borç halkası sayı dışı değer yazmaz', () => {
    expect(gauges({ gdp: 1e12, debt: 0 }).debt.text).toBe('%0');
    const g = createGame([makeCountry({ id: 'TUR' })], 'TUR');
    expect(economyGauges({ ...g, countries: { TUR: { ...g.countries.TUR, gdp: 0 } } }).debt.text).not.toMatch(/NaN|∞|Infinity/);
  });
});
