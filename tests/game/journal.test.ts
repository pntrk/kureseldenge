// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { dueMove, instantChips, markTold, recordMove, restoreMoves, REVIEW_DAYS, sinceChips } from '../../src/game/journal';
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
});
