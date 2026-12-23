import { describe, expect, it } from 'vitest';
import { dailyBudget } from '../../src/game/budget';
import { countryBars, menuBadges, playerGauges, type GaugeId, type PowerBar } from '../../src/game/indicators';
import { supplyAlert } from '../../src/sim/trade/view';
import { createGame } from '../../src/sim/game';
import { TECH_IDS } from '../../src/sim/tech/catalog';
import type { Country, GameState, GoodSupply, IncomingProposal } from '../../src/sim/types';
import { makeCountry } from '../helpers';
import { setSupply, tradeWorld, war } from '../sim/trade/world';

const world = () => createGame([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' })], 'TUR', { TUR: ['GRC'], GRC: ['TUR'] });
const patch = (s: GameState, c: Partial<Country>, id = 'TUR'): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...c } } });
const g = (s: GameState, id: GaugeId) => playerGauges(s).find((x) => x.id === id);
const bar = (s: GameState, id: PowerBar['id'], country = 'TUR') => countryBars(s, country).find((b) => b.id === id);

const MONTH = dailyBudget(world(), 'TUR').expense * (365 / 12);
const NEED = 0.72; // tradeWorld: Türkiye'nin enerjide dışa bağımlılığı
/** Türkiye enerjisinin `need` kadarı kesik; stok bugünkü kesintiye `days` gün yeter. */
const cutEnergy = (need: number, days: number, patchSupply: Partial<GoodSupply> = {}) => {
  const cut = need / NEED;
  return setSupply(tradeWorld(), 'TUR', { energy: { self: 1 - NEED, cut, adapt: 0, target: 45, stock: days * cut * 0.75, ...patchSupply } });
};

describe('halkalar', () => {
  it('altı halka her zaman, tehdit ve yorgunluk yalnız 5 ve üstünde', () => {
    expect(playerGauges(world()).map((x) => x.id)).toEqual(['stability', 'support', 'treasury', 'supply', 'capital', 'credibility']);
    expect(g(patch(world(), { threat: 4.9 }), 'threat')).toBeUndefined();
    expect(g(patch(world(), { threat: 5 }), 'threat')).toMatchObject({ text: '5', tone: 'mid', panel: 'diplomacy' });
    expect(g(patch(world(), { threat: 45 }), 'threat')).toMatchObject({ tone: 'bad' });
    expect(g(patch(world(), { warExhaustion: 30 }), 'exhaustion')).toMatchObject({ text: '%30', tone: 'bad', panel: 'military' });
    expect(g(patch(world(), { warExhaustion: 12 }), 'exhaustion')).toMatchObject({ text: '%12', tone: 'mid' });
  });

  it('oyuncu yoksa halka yok', () => {
    expect(playerGauges({ ...world(), playerId: null })).toEqual([]);
  });

  it.each([
    ['stability', 34.9, 'bad'],
    ['stability', 35, 'mid'],
    ['stability', 70, 'good'],
    ['support', 34, 'bad'],
    ['support', 60, 'good'],
    ['diplomaticCapital', 17, 'bad'],
    ['diplomaticCapital', 18, 'mid'],
    ['diplomaticCapital', 70, 'good'],
    ['credibility', 49, 'bad'],
    ['credibility', 50, 'mid'],
    ['credibility', 65, 'good'],
  ] as const)('%s %d → %s', (field, value, tone) => {
    const gauge = g(patch(world(), { [field]: value }), field === 'diplomaticCapital' ? 'capital' : field)!;
    expect(gauge.tone).toBe(tone);
    expect(gauge.fill).toBeCloseTo(value / 100, 5);
  });

  it('hazine: fazla veren ülke az parayla da yeşil; açık veren 3 ayın altında kırmızı, üstünde sarı', () => {
    expect(g(patch(world(), { taxRate: 0.4, treasury: 1 }), 'treasury')!.tone).toBe('good');
    expect(g(patch(world(), { taxRate: 0.1, treasury: 2 * MONTH }), 'treasury')!.tone).toBe('bad');
    expect(g(patch(world(), { taxRate: 0.1, treasury: 4 * MONTH }), 'treasury')!.tone).toBe('mid');
    expect(g(patch(world(), { taxRate: 0.1, treasury: 4 * MONTH }), 'treasury')!.fill).toBeCloseTo(4 / 12, 5);
    expect(g(patch(world(), { taxRate: 0.1, treasury: 0 }), 'treasury')).toMatchObject({ tone: 'bad', fill: 0 });
  });

  it('tedarik: %5 altındaki kesinti uyarı değildir; kesik malın kalan günü, bitince "Bitti"', () => {
    expect(g(cutEnergy(0.04, 12), 'supply')).toMatchObject({ text: 'Açık', tone: 'good', fill: 1, panel: 'trade' });
    expect(g(cutEnergy(0.36, 12), 'supply')).toMatchObject({ text: '12 gün', tone: 'bad' });
    expect(g(cutEnergy(0.36, 12), 'supply')!.fill).toBeCloseTo(12 / 45, 5);
    expect(g(cutEnergy(0.36, 20), 'supply')).toMatchObject({ text: '20 gün', tone: 'mid' });
    expect(g(cutEnergy(0.36, 0), 'supply')).toMatchObject({ text: 'Bitti', tone: 'bad', fill: 0 });
  });

  it('birden çok mal kesikse en az günü kalan anlatılır', () => {
    const s = setSupply(cutEnergy(0.36, 40), 'TUR', { chips: { self: 0.5, cut: 0.4, adapt: 0, target: 30, stock: 9 * 0.4 * 0.75 } });
    expect(supplyAlert(s, 'TUR')).toMatchObject({ row: { good: 'chips' } });
    expect(supplyAlert(s, 'TUR')!.days).toBeCloseTo(9, 5);
  });

  it('yön oku ve nedenler yalnız günlük kaydı olan değerlerde', () => {
    const reasons = [{ label: 'a', amount: 0.05 }, { label: 'b', amount: -0.3 }, { label: 'c', amount: 0.1 }, { label: 'd', amount: -0.05001 }];
    const s: GameState = { ...world(), lastChanges: [{ stat: 'stability', delta: -0.2, reasons }, { stat: 'treasury', delta: 0.4, reasons: [] }] };
    expect(g(s, 'stability')).toMatchObject({ trend: -1 });
    expect(g(s, 'stability')!.reasons.map((r) => r.label)).toEqual(['b', 'c', 'd']);
    expect(g(s, 'treasury')!.trend).toBe(0); // yarım dolardan küçük değişim görünmez
    expect(g(s, 'support')).toMatchObject({ trend: 0, reasons: [] });
  });

  it('kötü sayı ekrana sızmaz', () => {
    const s = patch(world(), { gdp: 0, debt: 0, troops: 0, treasury: 0, spending: { health: 0, education: 0, infrastructure: 0, military: 0 } });
    for (const x of playerGauges(s)) {
      expect(Number.isFinite(x.fill)).toBe(true);
      expect(x.fill).toBeGreaterThanOrEqual(0);
      expect(x.fill).toBeLessThanOrEqual(1);
      expect(x.text).not.toMatch(/NaN|Infinity|∞/);
    }
    const alone = createGame([makeCountry({ id: 'TUR', gdp: 0, troops: 0 })], 'TUR', { TUR: [] });
    for (const b of [...countryBars(s, 'TUR'), ...countryBars(alone, 'TUR')]) {
      expect(Number.isInteger(b.segments)).toBe(true);
      expect(b.segments).toBeGreaterThanOrEqual(0);
      expect(b.segments).toBeLessThanOrEqual(10);
    }
  });
});

describe('ülke çubukları', () => {
  it('çubuklar en büyüğe göre dolar, kelimeleri tablodan gelir', () => {
    const s = patch(patch(world(), { gdp: 5e8, stability: 60, support: 50 }, 'GRC'), { gdp: 2e13 });
    expect(bar(s, 'economy')).toMatchObject({ segments: 10, word: 'Dev', tone: 'good' });
    expect(bar(s, 'economy', 'GRC')).toMatchObject({ segments: 0, word: 'Küçük', tone: 'bad' });
    expect(bar(s, 'people', 'GRC')).toMatchObject({ segments: 6, word: 'Memnun', tone: 'good' });
    expect(bar(s, 'tech', 'GRC')).toMatchObject({ segments: 0, word: 'Zayıf' });
    expect(bar(s, 'army')).toMatchObject({ segments: 10, word: 'Süper' });
  });

  it('itibar 45 beş bölme alır ama kelimesi Düşük, tonu bad kalır', () => {
    expect(bar(patch(world(), { credibility: 45 }), 'credibility')).toMatchObject({ segments: 5, word: 'Düşük', tone: 'bad' });
    expect(bar(patch(world(), { credibility: 50 }), 'credibility')).toMatchObject({ segments: 5, word: 'Orta', tone: 'mid' });
    expect(bar(patch(world(), { credibility: 65 }), 'credibility')).toMatchObject({ word: 'Yüksek', tone: 'good' });
  });

  it('tedarik çubuğu ortalama kendine yeterliktir; mal kesikse kelimesi Kesik', () => {
    const own = setSupply(tradeWorld(), 'TUR', { energy: { self: 0.2, cut: 0 }, food: { self: 0.8, cut: 0 }, industry: { self: 0.5, cut: 0 }, chips: { self: 0.1, cut: 0 } });
    expect(bar(own, 'supply')).toMatchObject({ segments: 4, word: 'Orta', tone: 'mid' });
    expect(bar(cutEnergy(0.36, 20), 'supply')).toMatchObject({ word: 'Kesik', tone: 'bad' });
  });

  it('ticaret verisi olmayan kayıtta tedarik çubuğu yok, halka Açık', () => {
    const s: GameState = { ...world(), trade: undefined };
    expect(bar(s, 'supply')).toBeUndefined();
    expect(g(s, 'supply')).toMatchObject({ text: 'Açık', fill: 1 });
  });

  it('olmayan ülkenin çubuğu yok', () => {
    expect(countryBars(world(), 'XXX')).toEqual([]);
  });
});

describe('menü rozetleri', () => {
  const offer = (id: string): IncomingProposal => ({ id, from: 'GRC', kind: 'treaty', treatyType: 'trade', createdDay: 0, expiresDay: 30, summary: '' }) as IncomingProposal;

  it('bekleyen işi sayar', () => {
    expect(menuBadges(world())).toEqual({ economy: 0, diplomacy: 0, military: 0, tech: 1, trade: 0, goals: 0 });
    expect(menuBadges({ ...world(), auto: { offers: false }, incomingProposals: [offer('a'), offer('b')] }).diplomacy).toBe(2);
    expect(menuBadges(war(world(), 'GRC', 'TUR')).military).toBe(1);
    expect(menuBadges(patch(world(), { techs: [...TECH_IDS] })).tech).toBe(0);
    expect(menuBadges(patch(world(), { research: [{ techId: 'mil_infantry', progress: 0, cost: 100 }] })).tech).toBe(0);
    expect(menuBadges(cutEnergy(0.36, 20)).trade).toBe(1);
    expect(menuBadges(cutEnergy(0.04, 20)).trade).toBe(0);
    expect(menuBadges(patch(world(), { stability: 30, debt: 0.95e12 })).economy).toBe(2);
  });

  it('oyuncu yoksa hepsi 0', () => {
    expect(Object.values(menuBadges({ ...world(), playerId: null })).every((n) => n === 0)).toBe(true);
  });
});
