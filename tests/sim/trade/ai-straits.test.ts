import { describe, expect, it } from 'vitest';
import { runAi, straitAction } from '../../../src/sim/ai';
import { tick } from '../../../src/sim/game';
import { warKey } from '../../../src/sim/military/war';
import { blockadeBlock, closeBlock, seaPower, stepStraits, straitNeed } from '../../../src/sim/trade/straits';
import type { GameState, War } from '../../../src/sim/types';
import { realWorld } from '../../realWorld';
import { close, war } from './world';

const g: GameState = { ...realWorld(), day: 1000 };
/** `by`'ın kendi açısından denetimi `mine` olan savaş (saldıran karşı taraf). */
const losing = (s: GameState, by: string, enemy: string, mine: number, patch: Partial<War> = {}): GameState => {
  const w = war(s, enemy, by);
  const key = warKey(enemy, by);
  return { ...w, wars: { ...w.wars, [key]: { ...w.wars[key], control: -mine, ...patch } } };
};
const at = (s: GameState, day: number): GameState => ({ ...s, day });
const ships = (s: GameState, id: string, navy: number): GameState => ({
  ...s,
  countries: { ...s.countries, [id]: { ...s.countries[id], forces: { ...s.countries[id].forces, navy } } },
});
/** Donanma gücü `power` olacak kadar gemi verir. */
const withPower = (s: GameState, id: string, power: number): GameState => ships(s, id, Math.round((1000 * power) / seaPower(ships(s, id, 1000), id)));

describe('yapay zekâ geçitleri kapatır', () => {
  it('denetlediği geçidi yalnız savaştaki düşmanlarına kapatır; barışta dokunmaz', () => {
    const s = straitAction(war(war(g, 'IRN', 'TUR'), 'IRQ', 'IRN'), 'IRN');
    expect(s.trade!.closures).toEqual({ 'hormuz:IRN': { strait: 'hormuz', by: 'IRN', targets: { IRQ: 'war', TUR: 'war' }, since: 1000 } });
    expect(straitAction(s, 'IRN')).toBe(s);
    expect(straitAction(g, 'IRN')).toBe(g);
    expect(straitAction(war(g, 'IRQ', 'KWT'), 'IRN').trade).not.toHaveProperty('closures');
  });

  it('kendi karar turunda uygulanır', () => {
    expect(runAi(war(g, 'IRN', 'TUR'), 'IRN').trade!.closures!['hormuz:IRN'].targets).toEqual({ TUR: 'war' });
  });

  it('ağır yenilirken tam kapatır, müttefik olarak girdiği savaşta kapatmaz', () => {
    expect(straitAction(losing(g, 'IRN', 'SAU', -45), 'IRN').trade!.closures!['hormuz:IRN'].targets).toEqual({ SAU: 'war' });
    const s = straitAction(losing(g, 'IRN', 'SAU', -55), 'IRN');
    expect(s.trade!.closures!['hormuz:IRN'].targets).toBeNull();
    expect(s.cooldowns['strait:IRN']).toBe(1000 + 1095);
    expect(straitAction(losing(g, 'IRN', 'SAU', -55, { allyOf: 'IRQ' }), 'IRN').trade!.closures!['hormuz:IRN'].targets).toEqual({ SAU: 'war' });
    const attacker = war(g, 'IRN', 'SAU'); // saldıran İran: denetim −55 kendi aleyhine
    const key = warKey('IRN', 'SAU');
    expect(straitAction({ ...attacker, wars: { [key]: { ...attacker.wars[key], control: -55 } } }, 'IRN').trade!.closures!['hormuz:IRN'].targets).toBeNull();
  });

  it('tam kapatması 180. günde ya da savaşı bitince kalkar; 3 yıl dolmadan yinelemez', () => {
    const s = straitAction(losing(g, 'IRN', 'SAU', -55), 'IRN');
    expect(stepStraits(at(s, 1179)).trade!.closures).toHaveProperty('hormuz:IRN');
    const over = stepStraits(at(s, 1180));
    expect(over.trade!.closures).toEqual({});
    expect(over.log.at(-1)!.text).toBe(`${g.countries.IRN.name} Hürmüz geçidini açtı`);
    expect(stepStraits(at({ ...s, wars: {} }, 1001)).trade!.closures).toEqual({});
    expect(straitAction(at(over, 2094), 'IRN').trade!.closures!['hormuz:IRN'].targets).toEqual({ SAU: 'war' });
    expect(straitAction(at(over, 2095), 'IRN').trade!.closures!['hormuz:IRN'].targets).toBeNull();
  });

  it('birden çok geçidi denetleyen en çok ülkeyi etkileyeni kapatır', () => {
    const owner: GameState = { ...g, countries: { ...g.countries, EGY: { ...g.countries.EGY, overlordId: 'ESP' } } };
    const s = straitAction(losing(owner, 'ESP', 'FRA', -60), 'ESP');
    expect(s.trade!.closures!['suez:ESP'].targets).toBeNull();
    expect(s.trade!.closures!['gibraltar:ESP'].targets).toEqual({ FRA: 'war' });
  });
});

describe('yapay zekâ ablukası', () => {
  const base = withPower(war(g, 'USA', 'ROU'), 'ROU', 100);

  it('en az 15 gemi ve üç kat güçle kurar; müttefik savaşında kurmaz', () => {
    const strong = ships(base, 'USA', 15);
    expect(seaPower(strong, 'USA')).toBeGreaterThan(300);
    expect(straitAction(strong, 'USA').trade!.blockades).toHaveProperty('USA>ROU');
    expect(straitAction(ships(base, 'USA', 14), 'USA').trade).not.toHaveProperty('blockades');
    const key = warKey('USA', 'ROU');
    const helping: GameState = { ...strong, wars: { [key]: { ...strong.wars[key], allyOf: 'BGR' } } };
    expect(straitAction(helping, 'USA').trade).not.toHaveProperty('blockades');
    // Oyuncu iki katla kurabilir; yapay zekâ üç kat arar
    const ratio = (times: number) => withPower(withPower(base, 'ROU', 200_000), 'USA', times * 200_000);
    expect(blockadeBlock(ratio(2.9), 'USA', 'ROU')).toBeNull();
    expect(straitAction(ratio(2.9), 'USA').trade).not.toHaveProperty('blockades');
    expect(straitAction(ratio(3.1), 'USA').trade!.blockades).toHaveProperty('USA>ROU');
  });
});

describe('yapay zekâ geçidi zorla açar', () => {
  const strong = withPower(g, 'IND', 3 * seaPower(g, 'IRN'));

  it('60 gün beklemiş tam kapatmayı, ihtiyacı %10u aşan güçlü donanma açar', () => {
    expect(straitNeed(g, 'IND', 'hormuz').need).toBeGreaterThan(0.1);
    const shut = close(strong, 'hormuz', 'IRN');
    expect(straitAction(at(shut, 1059), 'IND')).toEqual(at(shut, 1059));
    const opened = straitAction(at(shut, 1060), 'IND');
    expect(opened.trade!.closures).toEqual({});
    expect(opened.trade!.forced!.hormuz).toEqual({ by: 'IND', against: 'IRN', until: 1150 });
    const weak = at(withPower(shut, 'IND', seaPower(g, 'IRN')), 1060);
    expect(straitAction(weak, 'IND')).toEqual(weak);
  });

  it('ihtiyacı az olan karışmaz; oyuncunun kapattığını da açar', () => {
    const { need } = straitNeed(g, 'USA', 'hormuz');
    expect(need).toBeLessThan(0.1);
    const calm = at(close(withPower(g, 'USA', 9 * seaPower(g, 'IRN')), 'hormuz', 'IRN'), 1100);
    expect(straitAction(calm, 'USA')).toEqual(calm);
    const mine = at(close(withPower(g, 'BGR', 9 * seaPower(g, 'TUR')), 'bosphorus', 'TUR'), 1060);
    const opened = straitAction(mine, 'BGR');
    expect(opened.trade!.closures).toEqual({});
    expect(closeBlock(opened, 'bosphorus', 'TUR', null)).toContain('açık tutuyor (90 gün)');
  });

  it('kapatma sırasında karar veren, kendi kapattığı geçidi zorlamaz', () => {
    const own = at(close(withPower(war(g, 'IRN', 'IRQ'), 'IRN', 1e6), 'hormuz', 'IRN'), 1100);
    expect(straitAction(own, 'IRN').trade!.closures).toHaveProperty('hormuz:IRN');
  });
});

it('geçit kararları tohumla yinelenir', () => {
  const run = () => {
    let s: GameState = losing({ ...realWorld('BRA', 5), playerId: null }, 'IRN', 'SAU', -70);
    const seen: string[] = [];
    for (let i = 0; i < 200; i++) {
      s = tick(s);
      seen.push(`${Object.keys(s.trade!.closures ?? {})}/${Object.keys(s.trade!.blockades ?? {})}/${Object.keys(s.annexed).includes('IRN')}`);
    }
    return { seen, end: JSON.stringify(s) };
  };
  const [a, b] = [run(), run()];
  expect(a.seen[20]).toContain('hormuz:IRN');
  expect(a.seen).toEqual(b.seen);
  expect(a.end).toBe(b.end);
}, 20000);
