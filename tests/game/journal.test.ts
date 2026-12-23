// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { dueMove, instantChips, markTold, moveTitle, recordMove, restoreMoves, REVIEW_DAYS, sinceChips } from '../../src/game/journal';
import { loadSave, saveGame } from '../../src/game/storage';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { printMoney } from '../../src/sim/finance/moves';
import { setTaxRate } from '../../src/sim/actions';
import { advanceDays } from '../../src/sim/game';
import { realStart } from '../realStart';

const start = realStart('TUR');
const sanction = { key: 'sanction', icon: 'sanction', label: 'Yaptırım', target: 'RUS' } as const;

describe('hamle defteri', () => {
  it('hamleyi önceki değerlerle yazar; değişiklik yoksa yazmaz', () => {
    const after = recordMove(start, imposeSanction(start, 'TUR', 'RUS'), sanction);
    expect(after.moves).toHaveLength(1);
    expect(after.moves![0].before.stability).toBe(start.countries.TUR.stability);
    expect(sinceChips(after, after.moves![0])).toContainEqual(expect.objectContaining({ icon: 'relation', tone: 'bad' }));
    expect(recordMove(start, start, sanction)).toBe(start);
  });

  it('sürgüyle gelen art arda ayar tek satırdır ve ilk değerini korur', () => {
    const info = (r: number) => ({ key: 'tax', icon: 'money', label: `Vergi %${r}` }) as const;
    let s = start;
    for (const r of [26, 27, 28]) s = recordMove(s, setTaxRate(s, 'TUR', r / 100), info(r));
    expect(s.moves).toHaveLength(1);
    expect(s.moves![0].label).toBe('Vergi %28');
  });

  it('defter simülasyonu değiştirmez', () => {
    const plain = imposeSanction(start, 'TUR', 'RUS');
    const { moves, ...rest } = advanceDays(recordMove(start, plain, sanction), 40);
    expect(moves).toHaveLength(1);
    expect(JSON.stringify(rest)).toBe(JSON.stringify(advanceDays(plain, 40)));
  });

  it('para basmanın anlık etkisi enflasyonu da söyler', () => {
    const calm = { ...start, finance: { ...start.finance!, books: { ...start.finance!.books, TUR: { ...start.finance!.books.TUR, printed: undefined } } } };
    expect(instantChips(calm, printMoney(calm, 'TUR'))).toContainEqual(expect.objectContaining({ icon: 'inflation', tone: 'bad' }));
    expect(instantChips(start, start)).toEqual([]);
  });

  it(`sonuç ${REVIEW_DAYS} gün sonra bir kez bildirilir`, () => {
    const s = recordMove(start, imposeSanction(start, 'TUR', 'RUS'), sanction);
    expect(dueMove(s)).toBeNull();
    const later = { ...s, day: s.day + REVIEW_DAYS };
    const due = dueMove(later)!;
    expect(due.label).toBe('Yaptırım');
    expect(dueMove(markTold(later, due))).toBeNull();
  });

  it('kayıttan döner; bozuk satır atılır, eski kayıtta alan yoktur', () => {
    const s = recordMove(start, imposeSanction(start, 'TUR', 'RUS'), sanction);
    saveGame('slot-1', { ...s, moves: [...s.moves!, { day: 'x' } as never] }, []);
    expect(loadSave('slot-1')!.state.moves).toEqual(s.moves);
    expect(restoreMoves(undefined)).toBeUndefined();
    expect(restoreMoves([null, 5, { ...s.moves![0], before: { gdp: NaN } }])).toEqual([]);
  });

  it('haritadan silinen ülke defteri bozmaz', () => {
    const s = recordMove(start, imposeSanction(start, 'TUR', 'RUS'), sanction);
    const { RUS: _, ...countries } = s.countries;
    expect(() => sinceChips({ ...s, countries }, s.moves![0])).not.toThrow();
  });

  const tax = (from: number, to: number) => ({ key: 'tax', icon: 'money', label: `Vergi %${to}`, from, to }) as const;

  it('sürgü eski yerine dönünce satır kalkar', () => {
    let s = recordMove(start, setTaxRate(start, 'TUR', 0.4), tax(0.25, 0.4));
    s = recordMove(s, setTaxRate(s, 'TUR', 0.25), tax(0.4, 0.25));
    expect(s.moves).toEqual([]);
    expect(recordMove(start, setTaxRate(start, 'TUR', 0.25), tax(0.25, 0.25)).moves ?? []).toEqual([]);
  });

  it('iki sürgüyle oynamak sonucu beklenen hamleyi defterden itmez', () => {
    let s = recordMove(start, imposeSanction(start, 'TUR', 'RUS'), sanction);
    for (let i = 0; i < 30; i++) s = recordMove(s, setTaxRate(s, 'TUR', 0.3 + (i % 7) / 100), { key: i % 2 ? 'a' : 'b', icon: 'money', label: 'x' });
    expect(s.moves).toHaveLength(3);
    for (let i = 0; i < 40; i++) s = recordMove(s, { ...s }, { key: `k${i}`, icon: 'money', label: 'x' });
    expect(s.moves).toHaveLength(24);
    let told = recordMove(start, imposeSanction(start, 'TUR', 'RUS'), sanction);
    told = recordMove(told, { ...told }, { key: 'eski', icon: 'money', label: 'x' });
    told = markTold(told, told.moves![0]);
    for (let i = 0; i < 23; i++) told = recordMove(told, { ...told }, { key: `k${i}`, icon: 'money', label: 'x' });
    expect(told.moves!.some((m) => m.key === 'sanction')).toBe(true);
    expect(told.moves!.some((m) => m.key === 'eski')).toBe(false);
  });

  it('haritadan silinen ülkenin adı kalır; karşı tarafın büyümesi iyi ya da kötü diye boyanmaz', () => {
    const s = recordMove(start, imposeSanction(start, 'TUR', 'RUS'), sanction);
    const { RUS, ...countries } = s.countries;
    expect(moveTitle({ ...s, countries }, s.moves![0])).toBe('Yaptırım · Rusya');
    const poorer = { ...s, countries: { ...s.countries, RUS: { ...RUS, gdp: RUS.gdp * 0.95 } } };
    expect(sinceChips(poorer, s.moves![0]).find((c) => c.text.startsWith('Onlar'))!.tone).toBe('plain');
  });

  it('takvime sığmayan günü olan satır atılır', () => {
    const [move] = recordMove(start, imposeSanction(start, 'TUR', 'RUS'), sanction).moves!;
    expect(restoreMoves([{ ...move, day: 1e300 }, { ...move, day: -5 }, { ...move, from: 'x' }, move])).toEqual([move]);
  });
});
