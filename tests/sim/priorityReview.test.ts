// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { loadSave, saveGame } from '../../src/game/storage';
import { priorityHow, priorityViews } from '../../src/game/priorities';
import { noticesBetween } from '../../src/game/notifications';
import { evaluateProposal } from '../../src/sim/diplomacy/treaties';
import { declareWar } from '../../src/sim/military/war';
import { drift, PRIORITIES, PRIORITY_KINDS } from '../../src/sim/priorities/catalog';
import { stepPriorities, swapBlock, swapPriority } from '../../src/sim/priorities/engine';
import type { Country, GameState, Priority } from '../../src/sim/types';
import { countries, realStart } from '../realStart';

const patch = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
const only = (s: GameState, ...active: Priority[]): GameState => ({ ...s, priorities: { ...s.priorities!, active } });
const world = realStart('TUR');
/** Aynı dünyada başka bir ülkeden bakış. */
const as = (id: string): GameState => {
  const { priorities: _, ...s } = { ...world, playerId: id };
  return stepPriorities(s as GameState);
};
const has = (s: GameState, kind: string) => s.priorities!.active.some((p) => p.kind === kind);

describe('kendiliğinden tamamlanmayan hedefler', () => {
  it('işsizlik ve itibar öncelik değildir: ilki kendiliğinden düşer, ikincisini yükselten eylem yoktur', () => {
    expect(PRIORITY_KINDS).not.toContain('jobs');
    expect(PRIORITY_KINDS).not.toContain('trust');
  });

  it('istikrar ve borç hedefleri, hiçbir şey yapılmazsa iki yılda varılacak yerin ötesindedir', () => {
    let seen = 0;
    for (const id of Object.keys(world.countries)) {
      const me = world.countries[id];
      for (const c of PRIORITIES.stability.find(world, me)) expect(c.goal, id).toBeGreaterThan(drift(me, world).stability + 5);
      for (const c of PRIORITIES.debt.find(world, me)) {
        seen++;
        expect(c.goal, id).toBeLessThan(drift(me, world).debt / drift(me, world).gdp);
        expect(c.goal, id).toBeLessThan(c.from);
      }
    }
    expect(seen).toBeGreaterThan(5);
    // İşsizlik düştükçe kendiliğinden düzelecek (parasını sıkmayan) ülkeye istikrar önceliği gelmez.
    const jobless = patch(world, 'POL', { stability: 40, unemployment: 25, baseStability: 60 });
    expect(PRIORITIES.stability.find(jobless, jobless.countries.POL)).toEqual([]);
  });

  it('sıra yalnız arayı kapatmaya yakınken hedef olur; çok soğuk komşuda küçük adım', () => {
    for (const id of Object.keys(world.countries)) for (const c of PRIORITIES.rank.find(world, world.countries[id])) expect(c.from).toBeGreaterThanOrEqual(0.9);
    const ind = PRIORITIES.mend.find(world, world.countries.PAK).find((c) => c.target === 'IND')!;
    expect(ind.goal - ind.from).toBe(15);
  });

  it('stok önceliği enerji ve gıda içindir; çip yalnız büyük teknoloji ekonomisinde', () => {
    for (const id of ['TON', 'NRU', 'SSD', 'MLI', 'SOM']) for (const c of PRIORITIES.reserve.find(world, world.countries[id])) expect(c.good, id).not.toBe('chips');
    const share = countries.filter((c: { id: string }) => has(as(c.id), 'reserve')).length / countries.length;
    expect(share).toBeLessThan(0.45);
  });

  it('her ülkede en az iki, çoğunda üç öncelik; ülkeler birbirinden ayrışır', () => {
    const sets = countries.map((c: { id: string }) => as(c.id).priorities!.active.map((p) => p.kind));
    expect(Math.min(...sets.map((x: string[]) => x.length))).toBeGreaterThanOrEqual(2);
    expect(sets.filter((x: string[]) => x.length === 3).length).toBeGreaterThan(170);
    const names = sets.map((x: string[]) => [...x].sort().join());
    const most = Math.max(...names.map((n: string) => names.filter((m: string) => m === n).length));
    expect(most).toBeLessThan(45);
  });
});

describe('takılan ve yanlış ödüllenen', () => {
  it('ana satıcıya saldırınca aynı öncelik her gün yeniden seçilmez', () => {
    let s = declareWar({ ...realStart('ITA'), truces: {} }, 'ITA', 'DZA');
    for (let d = 1; d < 40; d++) {
      s = stepPriorities({ ...s, day: d });
      expect(s.priorities!.active.some((p) => p.kind === 'diversify' && p.target === 'DZA'), String(d)).toBe(false);
    }
  });

  it('silahsızlandırılarak biten savaş ödül getirmez', () => {
    const ukr = as('UKR');
    const lost = stepPriorities({ ...patch(ukr, 'UKR', { demilitarizedUntil: 2000 }), wars: {}, day: 10 });
    expect(lost.priorities!.total).toBe(0);
  });

  it('oyundan önce başlayan savaşı saldıran da bitirebilir; müttefik için girilen savaş sayılmaz', () => {
    expect(as('RUS').priorities!.active[0]).toMatchObject({ kind: 'endWar', target: 'UKR' });
    const base = as('DEU');
    const [key] = Object.keys(world.wars);
    const helped = { ...base, wars: { ...base.wars, 'DEU|RUS': { ...world.wars[key], attacker: 'RUS', defender: 'DEU', allyOf: 'POL' } } };
    expect(PRIORITIES.endWar.find(helped as GameState, helped.countries.DEU)).toEqual([]);
  });

  it('kendi başına kurulan blok müttefik sayılmaz; bağlı ülke komşu önceliklerinden düşer', () => {
    const bra = as('BRA');
    const alone = { ...bra, blocs: { ...bra.blocs, x: { ...Object.values(bra.blocs)[0], id: 'x', kind: 'defense' as const, members: ['BRA'], leaderId: 'BRA' } } };
    expect(PRIORITIES.ally.measure(alone, alone.countries.BRA, { kind: 'ally', from: 0, goal: 1, since: 0 })).toBe(0);
    const pak = only(as('PAK'), { kind: 'mend', target: 'IND', from: -100, goal: -85, since: 0 });
    expect(stepPriorities(patch(pak, 'IND', { overlordId: 'PAK' })).priorities!.active.some((p) => p.target === 'IND')).toBe(false);
  });

  it('üstüne savaş açılınca "Savaşı bitir" dolu listeye de girer', () => {
    const ger = as('DEU');
    expect(ger.priorities!.active).toHaveLength(3);
    const s = stepPriorities(declareWar({ ...ger, truces: {} }, 'RUS', 'DEU'));
    expect(s.priorities!.active).toHaveLength(3);
    expect(s.priorities!.active.some((p) => p.kind === 'endWar' && p.target === 'RUS')).toBe(true);
  });

  it('BM üyesi olamayan ülkeye Konsey önceliği gelmez', () => {
    expect(PRIORITIES.council.find(world, world.countries.XKX)).toEqual([]);
    expect(PRIORITIES.council.find(world, world.countries.JPN)).toHaveLength(1);
  });
});

describe('değiştirme ve yol gösterme', () => {
  it('yerine gelecek yoksa değiştirilemez', () => {
    const kor = as('KOR');
    const closed = Object.fromEntries(PRIORITY_KINDS.flatMap((k) => PRIORITIES[k].find(kor, kor.countries.KOR).map((c) => [`${k}|${k === 'rank' ? '' : (c.target ?? '')}`, 9999])));
    const s: GameState = { ...kor, priorities: { ...kor.priorities!, closed } };
    const { kind } = s.priorities!.active[0];
    expect(swapBlock(s, kind)).toBe('Başka aday yok');
    expect(swapPriority(s, kind)).toBe(s);
  });

  it('başlangıçta her ülkenin değiştirecek adayı vardır; dost adayı büyük, savaşsız ve yaptırımsızdır', () => {
    for (const { id } of countries as { id: string }[]) {
      const s = as(id);
      expect(s.priorities!.active.some((p) => swapBlock(s, p.kind) === null), id).toBe(true);
    }
    const [friend] = PRIORITIES.befriend.find(world, world.countries.FRA);
    expect(world.countries[friend.target!].gdp).toBeGreaterThan(1e12);
    expect(PRIORITIES.befriend.find(world, world.countries.RUS)[0]?.target).not.toBe('USA');
  });

  it('türle değiştirilir: liste kayınca yanlış öncelik gitmez', () => {
    const tur = as('TUR');
    const { kind } = tur.priorities!.active[2];
    const shifted: GameState = { ...tur, priorities: { ...tur.priorities!, active: tur.priorities!.active.slice(1) } };
    expect(swapPriority(shifted, kind).priorities!.active.some((p) => p.kind === kind)).toBe(false);
    expect(swapBlock(shifted, tur.priorities!.active[0].kind)).toBe('Öncelik yok');
  });

  it('"Nasıl?" oyuncunun iş yapabileceği ülkeyi açar', () => {
    const fra = only(as('FRA'), { kind: 'partners', from: 1, goal: 4, since: 0 });
    const how = priorityHow(fra, 'partners');
    expect(how.kind).toBe('country');
    expect(evaluateProposal(fra, 'FRA', (how as { id: string }).id, 'trade').accepted).toBe(true);
    const rus = as('RUS');
    const sanction = priorityHow(rus, 'sanctions');
    expect(Object.values(rus.sanctions).some((x) => x.target === 'RUS' && x.by === (sanction as { id: string }).id)).toBe(true);
    const ukr = as('UKR');
    const shield = priorityHow(ukr, 'shield') as { id: string };
    expect(ukr.nuclear!.arms[shield.id]).toBeDefined();
    expect(shield.id).not.toBe('RUS');
    expect(priorityHow(as('BRA'), 'ally').kind).toBe('country');
    expect(priorityHow(rus, 'endWar')).toEqual({ kind: 'country', id: 'UKR' });
  });

  it('düşen öncelik bildirilir; oyuncunun değiştirdiği bildirilmez', () => {
    const pak = as('PAK');
    const gone = stepPriorities({ ...patch(pak, 'IND', { overlordId: 'PAK' }), day: 3 });
    const [notice] = noticesBetween(pak, gone).filter((n) => n.id.startsWith('priority'));
    expect(notice).toMatchObject({ tone: 'info', title: 'Öncelik değişti' });
    expect(noticesBetween(pak, swapPriority(pak, pak.priorities!.active[0].kind)).filter((n) => n.id.startsWith('priority'))).toEqual([]);
  });

  it('eski kayıtta öncelikler yüklenir yüklenmez hazırdır', () => {
    const { priorities: _, ...old } = { ...world, day: 41 };
    saveGame('slot-1', old as GameState, []);
    expect(loadSave('slot-1')!.state.priorities!.active.length).toBeGreaterThanOrEqual(2);
  });

  it('oran görünen önceliklerde neyin oranı olduğu yazılır', () => {
    const [army] = priorityViews(only(as('UKR'), { kind: 'army', target: 'RUS', from: 0.28, goal: 0.37, since: 0 }));
    expect(army.now).toBe('Oran %28');
  });
});
