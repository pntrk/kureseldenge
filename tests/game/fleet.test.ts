import { describe, expect, it } from 'vitest';
import { fleetChanges, fleetNote, fleetRows, sparesFrom, spareNotes, worstModel } from '../../src/game/fleet';
import { armyAlerts, armyTiles } from '../../src/game/forces';
import { noticesBetween } from '../../src/game/notifications';
import { outcomeOf } from '../../src/game/outcome';
import { mineralNote } from '../../src/game/materials';
import { partRows, partsFromText, techOpens } from '../../src/game/parts';
import { runTile } from '../../src/game/tileCommands';
import { allTiles, findTile } from '../../src/game/tiles';
import { adjustRelation, getRelation } from '../../src/sim/diplomacy/relations';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { stepPartOrders, switchSupplier } from '../../src/sim/military/parts';
import { orderModel } from '../../src/sim/military/recruit';
import { modernize } from '../../src/sim/military/upkeep';
import type { Country, GameState } from '../../src/sim/types';
import { realStart } from '../realStart';

const base = realStart('TUR');
const me = (s: GameState, c: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, TUR: { ...s.countries.TUR, ...c } } });
const rich = me(base, { treasury: 1e12 });
const row = (s: GameState, id: string) => fleetRows(s).find((r) => r.id === id)!;
const relation = (s: GameState, id: string, to: number) => adjustRelation(s, 'TUR', id, to - getRelation(s, 'TUR', id));

describe('filo', () => {
  it('eldeki modeller, hazırlık ve modernizasyon durumu', () => {
    expect(row(rich, 'f-16-b70')).toMatchObject({ name: 'F-16 Block 70', branch: 'air', ready: 100, tone: 'good', why: '', upgrade: { state: 'ready' } });
    const s = modernize(rich, 'TUR', 'f-16-b70');
    expect(row(s, 'f-16-b70').upgrade).toMatchObject({ state: 'running', note: '120 gün kaldı' });
    expect(fleetNote(s)).toBe('F-16 Block 70 yenileniyor');
    expect(row(me(base, { treasury: 1 }), 'f-16-b70').upgrade).toMatchObject({ state: 'locked', note: 'Hazine yetersiz' });
  });

  it('bağ kopunca neden, sonunda varacağı düzey ve uyarı', () => {
    const cut = me(imposeSanction(base, 'USA', 'TUR'), { readiness: { 'f-16-b70': 0.88 } });
    expect(row(cut, 'f-16-b70')).toMatchObject({ ready: 88, tone: 'warn', why: `${base.countries.USA.name} yedek parça vermiyor (yaptırım), %85 düzeyine inecek` });
    expect(worstModel(cut)?.name).toBe('F-16 Block 70');
    expect(armyAlerts(cut)).toContainEqual({ icon: 'forge', text: 'F-16 Block 70 %88', tone: 'bad', opens: 'fleet' });
    expect(armyTiles(cut).find((t) => t.id === 'fleet')).toMatchObject({ note: 'F-16 Block 70 hazırlığı %88', command: { kind: 'fleet' } });
    expect(row(me(base, { readiness: { 'f-16-b70': 0.88 } }), 'f-16-b70').why).toContain('toparlanıyor');
  });

  it('eşikler ve biten modernizasyon bir kez duyurulur', () => {
    const cut = imposeSanction(base, 'USA', 'TUR');
    const at = (r: number, day: number) => ({ ...me(cut, { readiness: { 'f-16-b70': r } }), day });
    expect(noticesBetween(at(0.905, 1), at(0.897, 2)).map((n) => n.title)).toEqual(['Hazırlık düşüyor: %90']);
    expect(noticesBetween(at(0.897, 2), at(0.89, 3))).toEqual([]);
    const s = modernize(rich, 'TUR', 'f-16-b70');
    expect(fleetChanges(s, me(s, { modernizing: undefined })).done).toEqual(['F-16 Block 70']);
  });

  it('yaptırım özeti ve ülke kartı yedek parçayı söyler', () => {
    expect(sparesFrom(base, 'USA')).toContain('F-16 Block 70');
    expect(partsFromText(base, 'USA')).toContain('yedek parçası');
    const notes = outcomeOf(base, { kind: 'sanction', target: 'USA' }).notes.join(' ');
    expect(notes).toMatch(/F-16 Block 70.*yedek parçasız kalır/);
    expect(spareNotes(base, base)).toEqual([]);
  });

  it('elektronik teknolojisi modernize edilecek modeli gösterir', () => {
    const s = me(base, { inventory: { ...base.countries.TUR.inventory, altay: 40 } });
    expect([...techOpens(s, 'def_aesa'), ...techOpens(s, 'def_guidance')].join()).toContain('modernizasyonu');
  });
});

describe('model karoları ve lisans', () => {
  const section = (s: GameState, target: string, title: string) => allTiles(s, target).find((g) => g.id === 'defense')!.sections.find((x) => x.title === title);

  it('satıcının modelleri adıyla, kol başına en çok üç; seçilen model gelir', () => {
    const s = relation(rich, 'KOR', 60);
    const tiles = section(s, 'KOR', 'Silah al')!.tiles;
    expect(tiles.map((t) => t.label)).toEqual(expect.arrayContaining(['K2 Kara Panter', 'KF-21']));
    const us = section(rich, 'USA', 'Silah al')!.tiles.filter((t) => t.command?.kind === 'buyArms' ? t.command.unit === 'air' : t.id.startsWith('buy-air'));
    expect(us.map((t) => t.label)).toEqual(['F-35', 'F-15EX', 'F-16 Block 70']);
    const f35 = findTile(relation({ ...rich, treaties: {} }, 'USA', 40), 'USA', 'buy-air')!;
    expect(f35).toMatchObject({ state: 'locked' });
    const done = runTile(s, { kind: 'buyArms', target: 'KOR', unit: 'air', model: 'kf-21' });
    expect(done).toMatchObject({ ok: true, message: 'Alındı: 16 KF-21' });
    expect(done.state.recruitment.at(-1)?.modelId).toBe('kf-21');
  });

  it('lisans karosu yalnız kendi hattından iyisini sunar', () => {
    const s = relation(rich, 'KOR', 60);
    const tiles = section(s, 'KOR', 'Üretim lisansı')!.tiles;
    expect(tiles.map((t) => t.label)).toContain('KF-21');
    const done = runTile(s, { kind: 'license', target: 'KOR', model: 'kf-21' });
    expect(done.ok).toBe(true);
    expect(done.state.countries.TUR.licenses).toEqual(['kf-21']);
    expect(section(done.state, 'KOR', 'Üretim lisansı')?.tiles.map((t) => t.label) ?? []).not.toContain('KF-21');
    expect(outcomeOf(s, { kind: 'license', target: 'KOR', model: 'kf-21' }).losses.some((c) => c.icon === 'money')).toBe(true);
  });
});

describe('inceleme: metinler', () => {
  it('düşüş süresi gerçek hıza göre yazılır', () => {
    expect(spareNotes(base, imposeSanction(base, 'USA', 'TUR'))[0]).toMatch(/hazırlık 14 ayda %70/);
  });
  it('stok varken mineral notu "stok bitince" der', () => {
    const s = me(base, { defenseStock: { days: 60, target: 90 } });
    expect(mineralNote(s, imposeSanction(s, 'TUR', 'CHN'))).toContain('stok bitince');
    expect(mineralNote(base, imposeSanction(base, 'TUR', 'CHN'))).not.toContain('stok');
  });
  it('bekleyen siparişte önerilen satıcı seçili sayılmaz: basınca hat yeniden başlar', () => {
    const order = orderModel(relation(rich, 'KOR', 80), 'TUR', 'altay', 10);
    const cut = stepPartOrders(imposeSanction(order, 'TUR', 'KOR'));
    expect(cut.recruitment.at(-1)?.waiting).toBe('engine');
    const sellers = partRows(cut, 'altay').find((r) => r.part === 'engine')!.suppliers;
    expect(sellers.length).toBeGreaterThan(0);
    expect(sellers.some((x) => x.chosen)).toBe(false);
    const again = switchSupplier(cut, 'TUR', 'engine', sellers[0].id);
    expect(partRows(again, 'altay').find((r) => r.part === 'engine')!.suppliers.find((x) => x.id === sellers[0].id)!.chosen).toBe(true);
  });
  it('kendi modelinin parçası yoksa öneri yerlileştirmedir', () => {
    const alone = { ...base, countries: { TUR: { ...base.countries.TUR, inventory: { altay: 100 } } } };
    const at = (r: number, day: number) => ({ ...me(alone, { readiness: { altay: r } }), day });
    const [n] = noticesBetween(at(0.905, 1), at(0.895, 2));
    expect(n.text).toContain('yerlileştir');
    expect(n.text).not.toContain('lisans');
  });
});
