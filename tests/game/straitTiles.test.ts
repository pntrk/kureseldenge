import { describe, expect, it } from 'vitest';
import { blockadeTiles, runStrait, straitOutcome, straitTiles, type StraitCommand } from '../../src/game/straitTiles';
import { STRAITS } from '../../src/data/trade';
import { getRelation } from '../../src/sim/diplomacy/relations';
import { closureImpact } from '../../src/sim/trade/view';
import { seaPower } from '../../src/sim/trade/straits';
import type { Country, GameState, StraitId } from '../../src/sim/types';
import { realWorld } from '../realWorld';
import { close, seal, war } from '../sim/trade/world';

const g = realWorld();
const IDS = Object.keys(STRAITS) as StraitId[];
const patch = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
const navy = (s: GameState, id: string, ships: number) => patch(s, id, { forces: { ...s.countries[id].forces, navy: ships } });
const faces = (s: GameState, strait: StraitId) => straitTiles(s, strait).map((t) => [t.label, t.state, t.note]);
const name = (id: string) => g.countries[id].name;
const as = (s: GameState, playerId: string): GameState => ({ ...s, playerId });

describe('geçit karoları', () => {
  it('denetlediğin açık geçit: tek ülkeye ve herkese kapatma', () => {
    const [one, all] = straitTiles(g, 'bosphorus');
    expect([one.label, one.command]).toEqual(['Tek ülkeye kapat', { kind: 'pickTarget', strait: 'bosphorus' }]);
    expect(all).toMatchObject({ label: 'Herkese kapat', confirm: true, cost: { icon: 'capital', text: '20' }, command: { kind: 'closeStrait', strait: 'bosphorus', target: null } });
    expect(straitTiles(g, 'hormuz')).toEqual([]);
  });

  it('adıyla kapalı her ülke kendi açma karosunu alır; herkese kapalıysa yalnız Herkese aç', () => {
    const named = close(g, 'bosphorus', 'TUR', { RUS: 'war', UKR: 'peace' });
    expect(faces(named, 'bosphorus')).toEqual([
      ['Tek ülkeye kapat', 'ready', ''],
      ['Herkese kapat', 'ready', ''],
      [name('RUS'), 'ready', 'savaşta · yeniden aç'],
      [name('UKR'), 'ready', 'yeniden aç'],
      ['Herkese aç', 'ready', ''],
    ]);
    expect(faces(close(g, 'bosphorus', 'TUR'), 'bosphorus')).toEqual([['Herkese aç', 'ready', '']]);
  });

  it('kilit nedeni kısa yazılır, tam cümlesi ipucundadır', () => {
    const poor = straitTiles(patch(g, 'TUR', { diplomaticCapital: 3 }), 'bosphorus').find((t) => t.id === 'closeAll')!;
    expect(poor).toMatchObject({ state: 'locked', note: '17 sermaye eksik', hint: 'Diplomatik sermaye yetersiz (3/20)' });
    const forced: GameState = { ...g, trade: { ...g.trade!, forced: { bosphorus: { by: 'USA', against: 'TUR', until: g.day + 40 } } } };
    expect(straitTiles(forced, 'bosphorus').map((t) => [t.state, t.note])).toEqual([['locked', '40 gün açık kalır'], ['locked', '40 gün açık kalır']]);
  });

  it('geçidi hem sen hem başkası denetlerken her karo kendi nedenini taşır', () => {
    const both = as(navy(patch(close(g, 'hormuz', 'IRN'), 'OMN', { diplomaticCapital: 3 }), 'OMN', 1), 'OMN');
    const tiles = straitTiles(both, 'hormuz');
    expect(tiles.find((t) => t.id === 'closeAll')).toMatchObject({ state: 'locked', note: expect.stringContaining('sermaye eksik') });
    expect(tiles.find((t) => t.id === 'force')).toMatchObject({ state: 'locked', note: 'donanman yetersiz', hint: expect.stringContaining('gereken ×1,5') });
  });

  it('hazır her karonun komutu durumu değiştirir; kilitlisi aynı nesneyi bırakır', () => {
    const worlds = [g, close(g, 'hormuz', 'IRN'), close(close(g, 'bosphorus', 'TUR'), 'hormuz', 'OMN', { TUR: 'peace' }), navy(patch(close(g, 'hormuz', 'IRN'), 'TUR', { diplomaticCapital: 0 }), 'TUR', 1e5), close(g, 'bosphorus', 'TUR', { RUS: 'peace', UKR: 'peace' })];
    let checked = 0;
    for (const s of worlds) {
      for (const strait of IDS) {
        for (const t of straitTiles(s, strait)) {
          if (!t.command || t.command.kind === 'pickTarget') continue;
          const after = runStrait(s, t.command);
          expect(after === s, `${strait} ${t.id}`).toBe(t.state !== 'ready');
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(8);
  });
});

describe('geçit özeti', () => {
  const run = (c: StraitCommand, s = g) => ({ o: straitOutcome(s, c), after: runStrait(s, c) });
  const chip = (o: ReturnType<typeof straitOutcome>, icon: string) => o.losses.find((c) => c.icon === icon)?.text;

  it('herkese kapatma gerçekleşenle aynıdır: itibar, tehdit, sermaye, ilişkisi düşenler', () => {
    const { o, after } = run({ kind: 'closeStrait', strait: 'bosphorus', target: null });
    const impact = closureImpact(g, 'bosphorus', 'TUR');
    const [was, is] = [g.countries.TUR, after.countries.TUR];
    expect(chip(o, 'credibility')).toBe(`−${was.credibility! - is.credibility!}`);
    expect(chip(o, 'threat')).toBe(`+${is.threat! - was.threat!}`);
    expect(chip(o, 'capital')).toBe(`−${impact.start}`);
    expect(chip(o, 'energy')).toBe('Fiyat +%10');
    expect(o.angryTotal).toBe(impact.countries);
    expect(o.angry[0]).toEqual({ id: impact.worst[0].id, delta: getRelation(after, 'TUR', impact.worst[0].id) - getRelation(g, 'TUR', impact.worst[0].id) });
    expect(o.notes).toContain(`30 günde bir ${impact.hold} sermaye`);
  });

  it('zorla açma: kapatanlarla ilişki −40, geçit 90 gün açık', () => {
    const shut = navy(close(close(g, 'hormuz', 'IRN'), 'hormuz', 'OMN', { KOR: 'peace' }), 'TUR', 1e5);
    const { o } = run({ kind: 'forceStrait', strait: 'hormuz', target: null }, shut);
    expect(o.angry.map((a) => a.id).sort()).toEqual(['IRN', 'OMN']);
    expect(o.angry.find((a) => a.id === 'OMN')!.delta).toBe(-40);
    expect(o.notes).toContain('90 gün açık kalır');
  });

  it('olmayan ülkeyi hedefleyen eski komutta çökmez', () => {
    expect(() => straitOutcome(g, { kind: 'closeStrait', strait: 'bosphorus', target: 'YOK' })).not.toThrow();
  });
});

describe('abluka karoları', () => {
  const fighting = war(g, 'TUR', 'GRC');

  it('barışta boş; savaşta düşmanın adıyla karo', () => {
    expect(blockadeTiles(g)).toEqual([]);
    const weak = navy(navy(fighting, 'GRC', 10), 'TUR', 1000);
    expect(blockadeTiles(weak)).toMatchObject([{ id: 'blockade:GRC', label: name('GRC'), state: 'ready', confirm: true, command: { kind: 'blockade', target: 'GRC' } }]);
    expect(blockadeTiles(weak)[0].note).toMatch(/^donanman ×[\d,]+$/);
    expect(blockadeTiles(seal(weak, 'TUR', 'GRC'))[0]).toMatchObject({ state: 'active', command: { kind: 'liftBlockade', target: 'GRC' } });
  });

  it('kurulu ablukada ve seni ablukaya alanda da donanma oranı görünür', () => {
    const strong = navy(navy(fighting, 'GRC', 10), 'TUR', 1000);
    expect(blockadeTiles(seal(strong, 'TUR', 'GRC'))[0]).toMatchObject({ state: 'active', note: expect.stringMatching(/^donanman ×[\d,]+$/) });
    const against = blockadeTiles(seal(strong, 'GRC', 'TUR'))[0];
    expect(against).toMatchObject({ state: 'ready', note: 'seni ablukada tutuyor', hint: expect.stringMatching(/donanman ×[\d,]+$/) });
  });

  it('donanması olmayan düşmanda oran yerine "donanması yok" yazar', () => {
    const none = navy(fighting, 'GRC', 0);
    expect(seaPower(none, 'GRC')).toBe(0);
    expect(blockadeTiles(none)[0].note).toBe('donanması yok');
  });

  it('kurabileceğin ve kurduğun ablukalar kilitlilerden önce gelir', () => {
    const three = navy(navy(war(war(war(g, 'TUR', 'BGR'), 'TUR', 'USA'), 'TUR', 'GRC'), 'GRC', 10), 'TUR', 400);
    const states = blockadeTiles(three).map((t) => t.state);
    expect(states).toContain('locked');
    expect(states).toEqual([...states].sort((a, b) => Number(a === 'locked') - Number(b === 'locked')));
  });

  it('seni ablukaya alan düşman bunu yazar', () => {
    expect(blockadeTiles(seal(navy(fighting, 'TUR', 1), 'GRC', 'TUR'))[0]).toMatchObject({ state: 'locked', note: 'seni ablukada tutuyor' });
  });
});
