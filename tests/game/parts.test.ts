// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { cardsFor, runCardCommand, type StateCommand } from '../../src/game/actionCards';
import { find } from '../../src/game/finder';
import { noticesBetween } from '../../src/game/notifications';
import { outcomeOf } from '../../src/game/outcome';
import { partRows, partsFromText, techOpens, waitingLine } from '../../src/game/parts';
import { orderTiles } from '../../src/game/production';
import { stopReason } from '../../src/game/skip';
import { loadSave, saveGame } from '../../src/game/storage';
import { adjustRelation, getRelation } from '../../src/sim/diplomacy/relations';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { stepPartOrders } from '../../src/sim/military/parts';
import { orderModel } from '../../src/sim/military/recruit';
import type { GameState } from '../../src/sim/types';
import { realStart } from '../realStart';

const relation = (s: GameState, b: string, to: number) => adjustRelation(s, 'TUR', b, to - getRelation(s, 'TUR', b));
const start = relation(relation(realStart('TUR'), 'KOR', 70), 'DEU', 30);
const ordered = orderModel(start, 'TUR', 'altay', 50);
const cut = stepPartOrders(imposeSanction(ordered, 'KOR', 'TUR'));
const alone = Object.keys(start.countries).reduce((s, id) => (id === 'TUR' ? s : relation(s, id, -60)), start);
const card = (s: GameState) => cardsFor(s, new Map(), Infinity).find((c) => c.id.startsWith('parts'))!;

describe('parça satırları', () => {
  it('yerli, dışarıdan ve yok; tedarikçiler yakından uzağa, seçilen işaretli', () => {
    const rows = partRows(start, 'altay');
    expect(rows.map((r) => [r.part, r.tone])).toEqual([['hull', 'own'], ['engine', 'foreign'], ['electronics', 'own'], ['munitions', 'own']]);
    const engine = rows[1];
    expect(engine.supplier).toBe('KOR');
    expect(engine.suppliers[0]).toMatchObject({ id: 'KOR', chosen: true });
    expect(engine.suppliers.length).toBeLessThanOrEqual(6);
    expect(partRows(start, 'generic-armor')).toEqual([]);
  });

  it('satıcı kalmayınca neden ve çare: teknoloji ya da yumuşatılacak ilişki', () => {
    const engine = partRows(alone, 'altay')[1];
    expect(engine).toMatchObject({ tone: 'missing', supplier: null, suppliers: [], tech: { id: 'ind_ports', ready: true } });
    expect(engine.note).toContain('Yerli Motor');
    expect(engine.note).toMatch(/ile ilişkiyi 0 yap/);
  });

  it('parçası olmayan modelin sipariş karosu nedenini yazar', () => {
    for (const t of orderTiles(alone, 'armor', 'altay')) expect(t).toMatchObject({ state: 'locked', note: 'motor yok' });
    expect(orderTiles(start, 'armor', 'altay')[0].cost!.text).not.toBe('');
  });

  it('teknolojinin açtıkları: modeller ve yerlileşen parçalar', () => {
    expect(techOpens(start, 'mil_air')).toContain('KAAN');
    expect(techOpens(start, 'def_engine')).toContain('Altay motoru');
    expect(techOpens(start, 'eco_green')).toEqual([]);
  });
});

describe('bekleyen hat', () => {
  it('bildirim, sarmayı durdurma ve metin; ertesi gün yinelenmez', () => {
    expect(noticesBetween(ordered, cut)[0]).toMatchObject({ tone: 'alert', title: 'Altay üretimi durdu', countryId: 'KOR' });
    expect(stopReason(ordered, cut)).toMatchObject({ title: 'Altay üretimi durdu' });
    expect(noticesBetween(cut, stepPartOrders(cut))).toEqual([]);
    expect(waitingLine(cut.recruitment.at(-1)!)).toBe('motor bekliyor');
    expect(waitingLine(ordered.recruitment.at(-1)!)).toBeNull();
  });

  it('eylem kartı yeni tedarikçiyi önerir ve hattı sürdürür', () => {
    const c = card(cut);
    expect(c).toMatchObject({ severity: 'warning', title: 'Altay üretimi durdu', main: { label: 'Tedarikçiyi değiştir', command: { kind: 'switchSupplier', part: 'engine', id: c.flags[0] }, blocked: null } });
    expect(c.flags).not.toContain('KOR');
    const done = runCardCommand(cut, c.main.command as StateCommand);
    expect(done.ok).toBe(true);
    expect(done.state.recruitment.at(-1)!.waiting).toBeUndefined();
    expect(card(done.state)).toBeUndefined();
  });

  it('başka satıcı yoksa: kendi yaptırımını kaldır, yoksa parçayı yerlileştir', () => {
    const none = stepPartOrders(imposeSanction(Object.keys(start.countries).reduce((s, id) => (['TUR', 'KOR'].includes(id) ? s : relation(s, id, -60)), ordered), 'TUR', 'KOR'));
    expect(card(none).main.command).toEqual({ kind: 'liftSanction', id: 'KOR' });
    const foe = stepPartOrders(relation(Object.keys(start.countries).reduce((s, id) => (id === 'TUR' ? s : relation(s, id, -60)), ordered), 'KOR', -60));
    expect(card(foe).main.command).toMatchObject({ kind: 'research' });
  });

  it('ülke kartı satırı ve yaptırım özeti', () => {
    expect(partsFromText(start, 'KOR')).toContain('Altay motoru');
    expect(partsFromText(start, 'GRC')).toBeNull();
    expect(outcomeOf(ordered, { kind: 'sanction', target: 'KOR' }).notes.join()).toContain('Altay hattın durur');
    expect(outcomeOf(ordered, { kind: 'war', target: 'KOR' }).notes.join()).toContain('Altay hattın durur');
    expect(outcomeOf(ordered, { kind: 'sanction', target: 'GRC' }).notes.join()).not.toContain('hattın');
  });

  it('kayıt bekleyen siparişi ve seçilen tedarikçiyi korur; eski siparişe parça sorulmaz', () => {
    const picked = { ...cut, countries: { ...cut.countries, TUR: { ...cut.countries.TUR, partSuppliers: { engine: 'DEU' } } } };
    saveGame('slot-1', picked, []);
    const back = loadSave('slot-1')!.state;
    expect(back.recruitment.at(-1)).toMatchObject({ waiting: 'engine', parts: { engine: 'KOR' } });
    expect(back.countries.TUR.partSuppliers).toEqual({ engine: 'DEU' });
    const old = { ...ordered, recruitment: ordered.recruitment.map(({ parts: _, ...r }) => r) };
    expect(stepPartOrders(imposeSanction(old, 'KOR', 'TUR')).recruitment).toBe(old.recruitment);
  });

  it('Bul "motor" ve "tedarikçi" yazınca üretimi açar', () => {
    for (const q of ['motor', 'tedarikçi parça']) expect(find(start, q).map((f) => f.id)).toContain('parts');
  });
});
