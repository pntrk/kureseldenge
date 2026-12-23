// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/game';
import { TECH_IDS, TECH_MAX, TECHS } from '../../src/sim/tech/catalog';
import { rankResearch } from '../../src/sim/tech/choice';
import { startResearch, stepResearch } from '../../src/sim/tech/engine';
import type { Country, GameState } from '../../src/sim/types';
import { createTechPanel } from '../../src/ui/techPanel';
import { makeCountry } from '../helpers';
import { visibleText } from './visible';

const world = (c: Partial<Country> = {}) => createGame([makeCountry({ id: 'TUR', ...c })], 'TUR');
const EXTRA = TECH_IDS.find((t) => TECHS[t].effects.extraResearchSlot)!;
const setup = (state: GameState) => {
  const got: string[] = [];
  const clock = { t: 1000 };
  const p = createTechPanel({ onStartResearch: (id) => got.push(`start:${id}`), onCancelResearch: (id) => got.push(`cancel:${id}`), onOpenTree: () => got.push('tree'), now: () => clock.t });
  document.body.replaceChildren(p.el);
  p.update(state);
  const buttons = () => [...p.el.querySelectorAll('button')].filter((b) => !b.closest('[hidden]'));
  const button = (text: string) => buttons().find((b) => b.textContent!.includes(text));
  const press = (text: string) => {
    clock.t += 1000;
    button(text)!.click();
  };
  return { p, got, clock, buttons, button, press, text: () => visibleText(p.el) };
};
const best = rankResearch(world(), 'TUR')[0];
const busy = startResearch(world(), 'TUR', best);

describe('Ar-Ge paneli', () => {
  it('ilk görünüm: boş yuva, üç öneri, altı dal; en çok 45 kelime', () => {
    const t = setup(world());
    expect(t.text()).toContain('Boş yuva');
    expect(t.p.el.querySelectorAll('.tile')).toHaveLength(3);
    expect(t.p.el.querySelectorAll('.steps')).toHaveLength(6);
    expect((t.text().match(/\p{L}{2,}/gu) ?? []).length).toBeLessThanOrEqual(45);
    t.press('Teknoloji ağacı');
    expect(t.got).toEqual(['tree']);
  });

  it('öneri tek tıkla başlar; çift tıklama ikinci araştırma başlatmaz', () => {
    const g = world({ techs: [EXTRA] });
    const t = setup(g);
    const first = rankResearch(g, 'TUR')[0];
    t.press(TECHS[first].short);
    expect(t.got).toEqual([`start:${first}`]);
    t.p.update(startResearch(g, 'TUR', first));
    t.p.el.querySelector<HTMLButtonElement>('.tile')!.click(); // aynı yerde kalan parmak
    expect(t.got).toHaveLength(1);
  });

  it('dolu yuva halkası ilerler, düğmesi aynı düğüm kalır', () => {
    const t = setup(busy);
    const ring = t.button(TECHS[best].short)!;
    expect(ring.textContent).toContain('%0');
    let g = busy;
    for (let i = 0; i < 20; i++) g = stepResearch(g);
    t.p.update(g);
    expect(t.button(TECHS[best].short)).toBe(ring);
    expect(ring.textContent).not.toContain('%0');
    expect(t.p.el.querySelectorAll('.tile')).toHaveLength(0);
  });

  it('iptal ikinci adım ister; ilk düğme Vazgeç', () => {
    const t = setup(busy);
    t.press(TECHS[best].short);
    expect(t.text()).toContain('ilerleme silinir');
    expect(t.buttons()[0].textContent).toBe('Vazgeç');
    t.press('Vazgeç');
    expect(t.got).toEqual([]);
    t.press(TECHS[best].short);
    t.press('İptal et');
    expect(t.got).toEqual([`cancel:${best}`]);
  });

  it('görünüm açıkken araştırma biterse ana görünüme döner, iptal gönderilmez', () => {
    const t = setup(busy);
    t.press(TECHS[best].short);
    t.p.update(world({ techs: [best] }));
    expect(t.button('İptal et')).toBeUndefined();
    expect(t.text()).toContain('Boş yuva');
    t.clock.t += 100;
    t.p.el.querySelector<HTMLButtonElement>('.tile')!.click(); // düğmenin yerine gelen karo hemen basılmaz
    expect(t.got).toEqual([]);
  });

  it('back alt görünümü kapatır, anadayken false', () => {
    const t = setup(busy);
    expect(t.p.back()).toBe(false);
    t.press(TECHS[best].short);
    expect(t.p.back()).toBe(true);
    expect(t.button('Teknoloji ağacı')).toBeDefined();
  });

  it('reset açık iptal görünümünü kapatır', () => {
    const t = setup(busy);
    t.press(TECHS[best].short);
    t.p.reset();
    expect(t.text()).not.toContain('İptalde ilerleme silinir');
    expect(t.p.back()).toBe(false);
  });

  it('Ayrıntı: hız, tamamlanan ve başlatılabilecek bütün teknolojiler', () => {
    const t = setup(world());
    t.press('Ayrıntı');
    expect(t.text()).toMatch(/[\d,]+ puan\/gün/);
    expect(t.text()).toContain(`0/${TECH_MAX}`);
    expect(t.p.el.querySelectorAll('.details-body .tile')).toHaveLength(rankResearch(world(), 'TUR').length);
  });

  it('bütün teknolojiler tamamsa bunu söyler; ülke yoksa çökmez', () => {
    const t = setup(world({ techs: [...TECH_IDS] }));
    expect(t.text()).toContain('Bütün teknolojiler tamam');
    expect(t.text()).not.toContain('Boş yuva');
    t.p.update({ ...world(), playerId: 'YOK' });
    expect(t.p.el.hidden || t.text()).toBeDefined();
  });
});
