import { describe, expect, it } from 'vitest';
import { cardsFor, techChips } from '../../src/game/actionCards';
import { labOf } from '../../src/game/research';
import { createGame } from '../../src/sim/game';
import { TECH_IDS, TECHS } from '../../src/sim/tech/catalog';
import { rankResearch } from '../../src/sim/tech/choice';
import { startResearch, stepResearch } from '../../src/sim/tech/engine';
import type { Country, TechId } from '../../src/sim/types';
import { makeCountry } from '../helpers';

const world = (c: Partial<Country> = {}) => createGame([makeCountry({ id: 'TUR', ...c })], 'TUR');
const EXTRA = TECH_IDS.find((t) => TECHS[t].effects.extraResearchSlot)!;

it('bağımlılığı azaltan teknolojinin rozeti kazanılan puanı yazar', () => {
  expect(techChips(TECHS.eco_green.effects)).toContainEqual({ icon: 'energy', text: '+10', tone: 'good' });
  expect(techChips(TECHS.ind_automation.effects)).toContainEqual({ icon: 'industry', text: '+5', tone: 'good' });
});

describe('laboratuvar', () => {
  it('boş yuvada üç öneri: seçim sırası yapay zekâyla, süre eylem kartıyla aynı', () => {
    const g = world();
    const lab = labOf(g)!;
    expect(lab.slots).toEqual([null]);
    expect(lab.suggestions.map((t) => t.command!.tech)).toEqual(rankResearch(g, 'TUR').slice(0, 3));
    const card = cardsFor(g, new Map()).find((c) => c.title === 'Laboratuvar boş')!;
    const days = card.chips.find((c) => c.icon === 'later')!.text;
    expect(lab.suggestions[0]).toMatchObject({ state: 'ready', label: TECHS[lab.suggestions[0].command!.tech].short, note: `~${days}` });
    expect(lab.suggestions[0].effects.length).toBeGreaterThan(0);
  });

  it('yuva doluyken öneri yoktur; ilerleme ve kalan gün okunur', () => {
    const tech = rankResearch(world(), 'TUR')[0];
    let g = startResearch(world(), 'TUR', tech);
    for (let i = 0; i < 10; i++) g = stepResearch(g);
    const lab = labOf(g)!;
    expect(lab.suggestions).toEqual([]);
    expect(lab.slots[0]!.tech).toBe(tech);
    expect(lab.slots[0]!.progress).toBeGreaterThan(0);
    expect(lab.slots[0]!.daysLeft).toBeCloseTo((TECHS[tech].cost - g.countries.TUR.research[0].progress) / lab.rate, -1);
  });

  it('ikinci yuva açılınca boş yuva ve öneriler gelir; süre bölünen puana göredir', () => {
    const g = world({ techs: [EXTRA] });
    const one = labOf(g)!.suggestions;
    const busy = startResearch(g, 'TUR', one[0].command!.tech);
    const lab = labOf(busy)!;
    expect(lab.slots.map((s) => s?.tech ?? null)).toEqual([one[0].command!.tech, null]);
    const again = lab.suggestions.find((t) => t.id === one[1].id)!;
    expect(parseInt(again.note.slice(1))).toBeGreaterThan(parseInt(one[1].note.slice(1)));
  });

  it('dallar tamamlananı sayar; hepsi bitince boş yuva çağrısı yoktur', () => {
    expect(labOf(world({ techs: ['ind_ports'] }))!.branches.map((b) => [b.id, b.done, b.total])).toEqual([['military', 0, 5], ['defense', 0, 6], ['economy', 0, 6], ['industry', 1, 5], ['cyber', 0, 4], ['energy', 0, 4], ['society', 0, 4]]);
    const done = labOf(world({ techs: [...TECH_IDS] as TechId[] }))!;
    expect(done).toMatchObject({ allDone: true, suggestions: [], slots: [], score: 100 });
  });

  it('ülkesi olmayan oyuncuda null', () => {
    expect(labOf({ ...world(), playerId: 'YOK' })).toBeNull();
  });
});
