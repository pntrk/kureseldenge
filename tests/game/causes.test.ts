import { describe, expect, it } from 'vitest';
import { gaugeStory } from '../../src/game/causes';
import { playerGauges, type GaugeId } from '../../src/game/indicators';
import { mapEffects, reactionEffects } from '../../src/game/mapEffects';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { setTaxRate } from '../../src/sim/actions';
import { advanceDays } from '../../src/sim/game';
import { resolveDecision } from '../../src/sim/events/engine';
import { declareWar } from '../../src/sim/military/war';
import { bookOf } from '../../src/sim/finance/books';
import { setMix, setStance } from '../../src/sim/finance/moves';
import { supportReasons, supportTarget } from '../../src/sim/politics';
import type { GameState } from '../../src/sim/types';
import { realStart } from '../realStart';

const start = advanceDays(realStart('TUR'), 3);
const story = (s: GameState, id: GaugeId) => gaugeStory(s, [], playerGauges(s).find((g) => g.id === id)!);

describe('göstergenin nedeni ve çaresi', () => {
  it('destek nedenleri hedefin kendisini verir', () => {
    for (const s of [start, declareWar(start, 'TUR', 'GRC'), setTaxRate(start, 'TUR', 0.45)])
      for (const id of ['TUR', 'USA', 'CHN', 'UKR']) expect(55 + supportReasons(s, id).reduce((a, r) => a + r.amount, 0)).toBeCloseTo(supportTarget(s, id), 6);
  });

  it('her halkanın çaresi vardır; en çok üç, çıkmaz sokak yok', () => {
    for (const s of [start, { ...declareWar(start, 'TUR', 'GRC'), countries: { ...start.countries, TUR: { ...start.countries.TUR, warExhaustion: 20, threat: 30 } } }])
      for (const g of playerGauges(s)) {
        const { remedies } = gaugeStory(s, [], g);
        if ((g.id !== 'exhaustion' && g.id !== 'threat') || Object.keys(s.wars).some((k) => k.includes('TUR'))) expect(remedies.length, g.id).toBeGreaterThan(0);
        expect(remedies.length).toBeLessThanOrEqual(3);
      }
  });

  it('yüksek vergi önce nedende, sonra çarede görünür', () => {
    const s = setTaxRate(start, 'TUR', 0.5);
    const { lines, remedies, outlook } = story(s, 'support');
    expect(lines.map((l) => l.label)).toContain('Vergi yükü');
    expect(remedies.map((r) => r.label)).toContain('Vergiyi %30’un altına çek');
    expect(outlook).toContain('iniyor');
  });

  it('nedenler gerçek etkenlerdir: vergi düzeni ayrı görünür, kilitli para politikası ve etkisiz iş önerilmez', () => {
    const labels = (s: GameState) => supportReasons(s, 'TUR').map((r) => r.label);
    expect(labels(setMix(start, 'TUR', 'consumption'))).toContain('Vergi düzeni');
    expect(labels(start)).not.toContain('Vergi düzeni');
    const hot: GameState = { ...start, finance: { ...start.finance!, books: { ...start.finance!.books, TUR: { ...bookOf(start, 'TUR')!, inflation: 60, stance: 'neutral' } } } };
    const offers = (s: GameState) => story(s, 'support').remedies.map((r) => r.label);
    expect(offers(hot)).toContain('Parayı sıkıp fiyatları indir');
    expect(offers(setStance(hot, 'TUR', 'loose'))).not.toContain('Parayı sıkıp fiyatları indir'); // yeni değişti: kilitli
    const war = declareWar(start, 'TUR', 'GRC');
    expect(story(war, 'credibility').remedies.map((r) => r.label)).not.toContain('Savaşı bitir');
    const feared: GameState = { ...start, countries: { ...start.countries, TUR: { ...start.countries.TUR, threat: 30 } } };
    expect(story(feared, 'threat').remedies).toEqual([]); // barışta kendiliğinden düşer
  });

  it('sermayenin dolma günü gerçek yenilenmeyle tutar', () => {
    const s: GameState = { ...start, countries: { ...start.countries, TUR: { ...start.countries.TUR, diplomaticCapital: 95 } } };
    const days = Number(story(s, 'capital').outlook.match(/\d+/)![0]);
    let run = s;
    let n = 0;
    while (run.countries.TUR.diplomaticCapital < 100 && n < 60) [run, n] = [advanceDays(run, 1), n + 1];
    expect(Math.abs(days - n)).toBeLessThanOrEqual(1);
  });

  it('geçmiş çizgisi az örnekte çizilmez', () => {
    const samples = [1, 2, 3, 4, 5].map((i) => ({ day: start.day - i, gdp: 1, treasury: 1, debt: 1, stability: 50 + i, strength: 1 }));
    const g = playerGauges(start).find((x) => x.id === 'stability')!;
    expect(gaugeStory(start, samples, g).past).toHaveLength(5);
    expect(gaugeStory(start, samples.slice(0, 2), g).past).toEqual([]);
    expect(gaugeStory(start, samples, playerGauges(start).find((x) => x.id === 'support')!).past).toEqual([]); // eski kayıtta destek örneği yok
  });
});

describe('haritada oynayan olaylar', () => {
  it('savaş ve yaptırım iki ülke arasında darbe olur, oyuncununki önde gelir', () => {
    const war = declareWar(start, 'TUR', 'GRC');
    expect(mapEffects(start, war)[0]).toEqual({ kind: 'strike', from: 'TUR', to: 'GRC', tone: 'bad', label: 'Savaş' });
    expect(mapEffects(start, imposeSanction(start, 'TUR', 'RUS'))).toContainEqual({ kind: 'strike', from: 'TUR', to: 'RUS', tone: 'bad', label: 'Yaptırım' });
    expect(mapEffects(war, war)).toEqual([]);
  });

  it('bir adımda en çok dört olay gelir ve hepsi haritadaki ülkelere bakar', () => {
    let s: GameState = start;
    let seen = 0;
    for (let i = 0; i < 30; i++) {
      if (s.pendingDecision) s = resolveDecision(s, 0); // yanıtsız karar günleri durdurur
      const next = advanceDays(s, 10);
      const fx = mapEffects(s, next);
      expect(fx.length).toBeLessThanOrEqual(4);
      for (const f of fx) expect(next.countries[f.to]).toBeDefined();
      seen += fx.length;
      s = next;
    }
    expect(seen).toBeGreaterThan(5);
  });

  it('hamleye tepki veren ülkeler yanar', () => {
    const fx = reactionEffects(start, declareWar(start, 'TUR', 'GRC'));
    expect(fx).toContainEqual({ kind: 'glow', to: 'GRC', tone: 'bad' });
    expect(reactionEffects(start, start)).toEqual([]);
  });
});
