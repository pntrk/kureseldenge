import { describe, expect, it, vi } from 'vitest';
import { PRODUCTION } from '../../../src/data/trade';
import { barriersOf } from '../../../src/sim/trade/barriers';
import { GOOD_IDS } from '../../../src/sim/trade/goods';
import { annex } from '../../../src/sim/military/combat';
import { peaceRoute, routeBetween } from '../../../src/sim/trade/routes';
import type { GameState } from '../../../src/sim/types';
import { realWorld } from '../../realWorld';
import { close, seal, war } from './world';

const g = realWorld();

describe('engel dizini', () => {
  it('kapatma ve abluka yokken boştur; aynı durumda aynı nesneyi döndürür', () => {
    expect(barriersOf(g)).toBeNull();
    expect(barriersOf({ ...g, trade: undefined })).toBeNull();
    expect(barriersOf({ ...g, trade: { ...g.trade!, closures: {}, blockades: {} } })).toBeNull();
    const shut = close(g, 'hormuz', 'IRN');
    expect(barriersOf(shut)).toBe(barriersOf({ ...shut, day: 9 }));
  });

  it('tam kapalı geçitleri, adı geçen ülkeleri ve ablukadakileri ayırır', () => {
    const b = barriersOf(seal(close(close(g, 'suez', 'EGY'), 'hormuz', 'IRN', { JPN: 'war', QAT: 'peace' }), 'USA', 'CUB'))!;
    expect(b.full).toEqual(['suez']);
    expect(b.named.get('JPN')).toEqual(['hormuz']);
    expect(b.named.get('QAT')).toEqual(['hormuz']);
    expect([...b.sealed]).toEqual(['CUB']);
  });

  it('anahtar geçidi, kapatanı, türü ve hedefleri ayırt eder', () => {
    const keys = [
      close(g, 'hormuz', 'IRN'),
      close(g, 'hormuz', 'OMN'),
      close(g, 'suez', 'EGY'),
      close(g, 'hormuz', 'IRN', { JPN: 'war' }),
      close(g, 'hormuz', 'IRN', { KOR: 'war' }),
      seal(g, 'USA', 'IRN'),
      seal(g, 'USA', 'CUB'),
    ].map((s) => barriersOf(s)!.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('kapalı geçitlerde yol', () => {
  it('başka deniz yolu varsa uzar, yoksa kapanır; çip uçakla gider', () => {
    const suez = close(g, 'suez', 'EGY');
    const before = routeBetween(g, 'DEU', 'SAU')!;
    const after = routeBetween(suez, 'DEU', 'SAU')!;
    expect(before.straits).toContain('suez');
    expect(after.straits).not.toContain('suez');
    expect(after.cost).toBeGreaterThan(before.cost);

    const hormuz = close(g, 'hormuz', 'IRN');
    expect(routeBetween(hormuz, 'JPN', 'QAT')).toBeNull();
    expect(routeBetween(hormuz, 'JPN', 'QAT', 'energy')).toBeNull();
    expect(routeBetween(hormuz, 'JPN', 'QAT', 'chips')).toEqual(routeBetween(g, 'JPN', 'QAT'));
  });

  it('seçici kapatma yalnız adı geçen ülkenin alımını ve satışını etkiler', () => {
    const buyer = close(g, 'hormuz', 'IRN', { JPN: 'war' });
    expect(routeBetween(buyer, 'JPN', 'QAT')).toBeNull();
    expect(routeBetween(buyer, 'KOR', 'QAT')).toEqual(routeBetween(g, 'KOR', 'QAT'));
    const seller = close(g, 'hormuz', 'IRN', { QAT: 'peace' });
    expect(routeBetween(seller, 'JPN', 'QAT')).toBeNull();
    expect(routeBetween(seller, 'KOR', 'QAT')).toBeNull();
    expect(routeBetween(seller, 'KOR', 'KWT')).not.toBeNull();
  });

  it('Boğazlar Karadeniz ülkelerini keser, Türkiye Akdeniz kıyısından ticaret yapar', () => {
    const shut = close(g, 'bosphorus', 'TUR');
    expect(routeBetween(shut, 'ROU', 'BRA')).toBeNull();
    expect(routeBetween(shut, 'TUR', 'BRA')).not.toBeNull();
  });

  it('ablukadaki ülkenin deniz yolu yoktur, kara yolu açıktır; limanı kıyısızlara da kapanır', () => {
    const shut = seal(g, 'USA', 'BGR');
    expect(routeBetween(shut, 'BGR', 'BRA')).toBeNull();
    expect(routeBetween(shut, 'BRA', 'BGR')).toBeNull();
    expect(routeBetween(shut, 'BGR', 'ROU')).toMatchObject({ land: true });
    const port = routeBetween(g, 'TCD', 'USA')!.via!;
    const other = routeBetween(seal(g, 'FRA', port), 'TCD', 'USA');
    expect(other?.via).not.toBe(port);
  });

  it('art arda sorulan farklı geçitlerin ve savaşın yolları birbirine karışmaz', () => {
    const hormuz = close(g, 'hormuz', 'IRN');
    const bosphorus = close(g, 'bosphorus', 'TUR');
    const both = war(hormuz, 'TUR', 'GRC');
    for (let i = 0; i < 2; i++) {
      expect(routeBetween(hormuz, 'JPN', 'QAT')).toBeNull();
      expect(routeBetween(bosphorus, 'JPN', 'QAT')).not.toBeNull();
      expect(routeBetween(bosphorus, 'ROU', 'BRA')).toBeNull();
      expect(routeBetween(hormuz, 'ROU', 'BRA')).not.toBeNull();
      expect(routeBetween(both, 'JPN', 'QAT')).toBeNull();
      expect(routeBetween(g, 'JPN', 'QAT')).not.toBeNull();
    }
  });
});

describe('ilhaktan sonra yollar', () => {
  const sellers = [...new Set(GOOD_IDS.flatMap((good) => Object.keys(PRODUCTION[good])))];
  const routesOf = (s: GameState, find: typeof peaceRoute) =>
    Object.keys(s.countries).flatMap((buyer) => sellers.filter((x) => x !== buyer && s.countries[x]).map((seller) => [buyer, seller, find(s, buyer, seller)] as const));

  it('ilhakın dokunmadığı çiftin yolu yeniden hesaplanmaz', () => {
    const before = peaceRoute(g, 'JPN', 'QAT');
    expect(peaceRoute(annex(g, 'BRA', 'BOL'), 'JPN', 'QAT')).toBe(before);
  });

  it('taşınan yollar baştan hesaplananla aynıdır: kıyısı, komşusu ya da limanı değişenler dahil', async () => {
    let s = g;
    routesOf(s, peaceRoute);
    for (const [winner, loser] of [['ETH', 'ERI'], ['RUS', 'KAZ'], ['BRA', 'BOL'], ['SRB', 'MNE'], ['UGA', 'KEN'], ['HUN', 'HRV']]) {
      s = annex(s, winner, loser);
      vi.resetModules();
      const fresh = await import('../../../src/sim/trade/routes');
      expect(fresh.peaceRoute).not.toBe(peaceRoute); // ayrı modül: önbellekleri boş
      expect(routesOf(s, peaceRoute), `${winner} ${loser}`).toEqual(routesOf(s, fresh.peaceRoute));
    }
    expect(peaceRoute(s, 'ETH', 'BRA')?.via).toBeNull();
    expect(peaceRoute(g, 'ETH', 'BRA')?.via).not.toBeNull();
  });
});
