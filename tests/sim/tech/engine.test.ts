import { describe, expect, it } from 'vitest';
import { stepEconomy } from '../../../src/sim/economy';
import { createGame, tick } from '../../../src/sim/game';
import { TECH_IDS, TECHS } from '../../../src/sim/tech/catalog';
import {
  aggregateTechEffects,
  cancelResearch,
  canStartResearch,
  dailyResearchPoints,
  initialTechsFor,
  maxResearchSlots,
  startResearch,
  stepResearch,
  techScore,
} from '../../../src/sim/tech/engine';
import { makeCountry } from '../../helpers';

const g = (over = {}) => createGame([makeCountry({ id: 'A', ...over })], 'A');

describe('Ar-Ge', () => {
  it('katalog tutarlı: 37 teknoloji, her önkoşul aynı dalda ve bir alt kademede (savunma sanayii öteki dallardan beslenir); yol ayrımı karşılıklı', () => {
    expect(TECH_IDS).toHaveLength(37);
    for (const id of TECH_IDS) {
      const t = TECHS[id];
      expect(t.id).toBe(id);
      const before = [...(t.prereq ? [t.prereq] : []), ...(t.anyOf ?? [])];
      for (const p of before) {
        expect(TECHS[p].tier).toBeLessThan(t.tier);
        if (t.branch !== 'defense') expect([TECHS[p].branch, TECHS[p].tier]).toEqual([t.branch, t.tier - 1]);
      }
      if (before.length === 0) expect(t.tier).toBe(1);
      if (t.rival) expect(TECHS[t.rival]).toMatchObject({ rival: id, tier: t.tier, branch: t.branch });
    }
  });

  it('etkiler toplanır; bilinmeyen kimlik yok sayılır', () => {
    const e = aggregateTechEffects(['mil_infantry', 'ind_automation', 'nope' as never]);
    expect(e.infantryBonus).toBeCloseTo(0.18);
    expect(e.extraResearchSlot).toBe(1);
    expect(aggregateTechEffects([]).gdpGrowth).toBe(0);
  });

  it('yol ayrımında yalnız biri seçilir; sonraki kademeye ikisi de götürür', () => {
    const base = ['nrg_grid', 'nrg_storage'] as const;
    expect(canStartResearch(makeCountry({ techs: [...base, 'nrg_nuclear'] }), 'nrg_renewable')).toBe('Yol seçildi: Nükleer Santral');
    expect(canStartResearch(makeCountry({ techs: [...base, 'ind_automation'], research: [{ techId: 'nrg_nuclear', progress: 0, cost: 340 }] }), 'nrg_renewable')).toBe('Yol seçildi: Nükleer Santral');
    expect(canStartResearch(makeCountry({ techs: [...base] }), 'nrg_fusion')).toBe('Önkoşul gerekli: Nükleer Santral ya da Güneş ve Rüzgâr');
    for (const way of ['nrg_nuclear', 'nrg_renewable'] as const) expect(canStartResearch(makeCountry({ techs: [...base, way] }), 'nrg_fusion')).toBeNull();
  });

  it('uzun menzilli güdüm hem akıllı mühimmat hem uydu ister', () => {
    expect(canStartResearch(makeCountry({ techs: ['cyb_satellites'] }), 'def_guidance')).toBe('Önkoşul gerekli: Akıllı Mühimmat');
    expect(canStartResearch(makeCountry({ techs: ['def_munitions'] }), 'def_guidance')).toContain('Önkoşul gerekli');
    expect(canStartResearch(makeCountry({ techs: ['def_munitions', 'cyb_satellites'] }), 'def_guidance')).toBeNull();
  });

  it('önkoşul, yuva ve tekrar kuralları', () => {
    const c = makeCountry();
    expect(canStartResearch(c, 'mil_armor')).toContain('Önkoşul gerekli');
    expect(canStartResearch(c, 'mil_infantry')).toBeNull();
    const busy = makeCountry({ research: [{ techId: 'mil_infantry', progress: 0, cost: 120 }] });
    expect(canStartResearch(busy, 'mil_infantry')).toBe('Zaten araştırılıyor');
    expect(canStartResearch(busy, 'eco_digital')).toBe('Araştırma yuvası dolu');
    expect(canStartResearch(makeCountry({ techs: ['mil_infantry'] }), 'mil_infantry')).toBe('Zaten tamamlandı');
    expect(maxResearchSlots(makeCountry({ techs: ['ind_automation'] }))).toBe(2);
  });

  it('araştırma başlar, günlük ilerler, tamamlanınca teknoloji eklenir ve günlüğe yazılır', () => {
    let s = startResearch(g(), 'A', 'mil_infantry');
    expect(s.countries.A.research).toEqual([{ techId: 'mil_infantry', progress: 0, cost: 120 }]);
    expect(s.log.at(-1)?.text).toContain('Ar-Ge başlatıldı');
    const rate = dailyResearchPoints(s.countries.A);
    expect(rate).toBeGreaterThan(0.5);
    s = stepResearch(s);
    expect(s.countries.A.research[0].progress).toBeCloseTo(rate);
    for (let i = 0; i < 1000 && s.countries.A.research.length > 0; i++) s = stepResearch(s);
    expect(s.countries.A.techs).toContain('mil_infantry');
    expect(s.log.at(-1)?.text).toContain('Teknoloji tamamlandı');
  });

  it('iki yuvada puan paylaşılır; iptal ilerlemeyi siler', () => {
    let s = g({ techs: ['ind_automation'] });
    s = startResearch(startResearch(s, 'A', 'mil_infantry'), 'A', 'eco_digital');
    const rate = dailyResearchPoints(s.countries.A);
    s = stepResearch(s);
    expect(s.countries.A.research.map((r) => r.progress)).toEqual([rate / 2, rate / 2]);
    s = cancelResearch(s, 'A', 'mil_infantry');
    expect(s.countries.A.research.map((r) => r.techId)).toEqual(['eco_digital']);
    expect(cancelResearch(s, 'A', 'mil_infantry')).toBe(s);
  });

  it('eğitim harcaması ve istikrar Ar-Ge hızını etkiler', () => {
    const base = dailyResearchPoints(makeCountry());
    expect(dailyResearchPoints(makeCountry({ spending: { health: 0.06, education: 0.1, infrastructure: 0.04, military: 0.02 } }))).toBeGreaterThan(base);
    expect(dailyResearchPoints(makeCountry({ stability: 20 }))).toBeCloseTo(base * 0.75);
  });

  it('teknoloji puanı ve başlangıç teknolojileri gelişmişliğe göre', () => {
    expect(techScore(makeCountry())).toBe(0);
    expect(techScore(makeCountry({ techs: [...TECH_IDS] }))).toBe(100);
    expect(initialTechsFor(2e13, 3e8, 0.03)).toEqual(expect.arrayContaining(['eco_digital', 'mil_infantry', 'cyb_shield']));
    expect(initialTechsFor(1e10, 5e7, 0.01)).toEqual([]);
  });

  it('ekonomi teknolojisi büyümeye katkı verir', () => {
    const plain = stepEconomy(makeCountry()).next.gdp;
    const digital = stepEconomy(makeCountry({ techs: ['eco_digital'] })).next.gdp;
    expect(digital).toBeGreaterThan(plain);
  });

  it('tick Ar-Ge’yi ilerletir', () => {
    const s = tick(startResearch(g(), 'A', 'mil_infantry'));
    expect(s.countries.A.research[0].progress).toBeGreaterThan(0);
  });

  it("teknoloji ihracatçısı Ar-Ge'yi %15 hızlı yapar", () => {
    const base = makeCountry({ id: 'A' });
    const tech = makeCountry({ id: 'A', exports: ['tech'] });
    expect(dailyResearchPoints(tech) / dailyResearchPoints(base)).toBeCloseTo(1.15);
  });
});
