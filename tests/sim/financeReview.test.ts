import { describe, expect, it } from 'vitest';
import { dailyBudget, yearlyBudget } from '../../src/game/budget';
import { adviseFor } from '../../src/game/advisor';
import { financeNotices } from '../../src/game/finance';
import { labOf } from '../../src/game/research';
import { adjustRelation, getRelation } from '../../src/sim/diplomacy/relations';
import { PROMISES } from '../../src/sim/elections/player';
import { deficitShare } from '../../src/sim/finance/books';
import * as M from '../../src/sim/finance/moves';
import { financeAction, restoreFinance, stepFinance } from '../../src/sim/finance/step';
import { mergeTechs } from '../../src/sim/tech/engine';
import { TECH_IDS, techCost } from '../../src/sim/tech/catalog';
import type { Book, Country, GameState } from '../../src/sim/types';
import { quiet, realStart } from '../realStart';

const tur = quiet(realStart('TUR'));
const C = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
const B = (s: GameState, id: string, p: Partial<Book>): GameState => M.putBook(s, id, p);
const warm = (s: GameState, id: string, r = 20) => adjustRelation(s, 'TUR', id, r - getRelation(s, 'TUR', id));

describe('inceleme: maliye', () => {
  it('küçük kredi ilişki satın almaz; alacak bir yıl silinemez', () => {
    const rich = warm(C(tur, 'TUR', { treasury: 5e11, diplomaticCapital: 90 }), 'GRC');
    const poor = warm(C(tur, 'TUR', { treasury: 1e7, diplomaticCapital: 90 }), 'GRC');
    expect(M.lendBlock(poor, 'GRC')).toBe('Hazine yetmiyor');
    const s = M.lend(rich, 'GRC');
    const { id } = s.finance!.loans[0];
    expect(M.forgiveBlock(s, id)).toBe('365 gün sonra');
    expect(M.forgive(s, id)).toBe(s);
    const later = { ...s, day: 365 };
    expect(getRelation(M.forgive(later, id), 'TUR', 'GRC')).toBeGreaterThan(getRelation(later, 'TUR', 'GRC') + 5);
    // Yarı kredi yarı ilişki getirir
    const half = M.lend(warm(C(tur, 'TUR', { treasury: 0.02 * tur.countries.GRC.gdp, diplomaticCapital: 90 }), 'GRC'), 'GRC');
    expect(getRelation(half, 'TUR', 'GRC')).toBeLessThan(getRelation(s, 'TUR', 'GRC'));
  });

  it('bozulan IMF programı üç yıl yenilenmez; yapay zekâ da uyar', () => {
    const sick = B(C(tur, 'TUR', { debt: 1.8 * tur.countries.TUR.gdp, stability: 40, treasury: 0 }), 'TUR', { inflation: 30 });
    const bad = C({ ...M.startProgram(sick, 'TUR'), day: 150 }, 'TUR', { taxRate: 0.05 });
    const broken = M.auditProgram(bad, 'TUR');
    expect(M.programBlock(broken, 'TUR')).toBe('1095 gün sonra');
    expect(M.startProgram(broken, 'TUR')).toBe(broken);
    expect(financeAction(broken, 'TUR', []).finance!.books.TUR.program).toBeUndefined();
    expect(M.programBlock({ ...broken, day: 150 + 1095 }, 'TUR')).toBeNull();
  });

  it('bütçe açığı her yerde aynıdır: anlaşma geliri ve kredi hattı dahil', () => {
    for (const id of ['ZAF', 'TUR', 'RUS', 'DEU', 'FRA', 'BRA']) {
      const { net } = yearlyBudget(tur, id);
      expect(-net / tur.countries[id].gdp, id).toBeCloseTo(deficitShare(tur, id), 6);
    }
    expect(deficitShare(tur, 'ZAF')).toBeCloseTo(0.05, 3); // açılış açığı gerçekteki kadar
    expect(dailyBudget(tur, 'TUR').net).toBeLessThan(0);
  });

  it('olağan açıkla boş hazine sürekli uyarı değildir; ağırsa ayarların olduğu ekrana götürür', () => {
    const ids = (s: GameState) => adviseFor(s, 20).filter((a) => a.id === 'debt');
    const usual = C(tur, 'TUR', { treasury: 0, debt: 0.27 * tur.countries.TUR.gdp });
    expect(ids(usual)).toEqual([]);
    const [heavy] = ids(M.setSocial(usual, 'TUR', usual.finance!.books.TUR.social + 0.04));
    expect(heavy.action).toEqual({ kind: 'tab', tab: 'economy' });
  });

  it('ağır borç uyarısı, açık küçültülünce susar', () => {
    const usa = quiet(realStart('USA'));
    const ids = (s: GameState) => adviseFor(s, 20).map((a) => a.id);
    expect(ids(usa)).toContain('debt');
    expect(ids(M.setSocial(usa, 'USA', usa.finance!.books.USA.social - 0.04))).not.toContain('debt');
  });

  it('para her basılışta daha çok yakar; ara verince unutulur', () => {
    const jump = (s: GameState) => M.printMoney(s, 'TUR').finance!.books.TUR.inflation - s.finance!.books.TUR.inflation;
    const once = { ...M.printMoney(tur, 'TUR'), day: 120 };
    const twice = { ...M.printMoney(once, 'TUR'), day: 240 };
    expect([jump(tur), jump(once), jump(twice)]).toEqual([5, 9, 13]);
    expect(jump({ ...twice, day: 120 + 800 })).toBe(5);
  });

  it('yabancı kredi borç vaadinden kaçırmaz', () => {
    const owed = M.openLoan(tur, 'QAT', 'TUR', 1e10);
    expect(PROMISES.debt.measure(owed, owed.countries.TUR)).toBeCloseTo(PROMISES.debt.measure(tur, tur.countries.TUR) + 1e10 / tur.countries.TUR.gdp, 6);
  });

  it('ilhak edilen ülkedeki tesis doğru nedenle haber olur', () => {
    const s = M.openVenture(warm(C(tur, 'TUR', { treasury: 5e10, diplomaticCapital: 90 }), 'AZE', 60), 'AZE');
    const { AZE: _a, ...countries } = s.countries;
    expect(financeNotices(s, stepFinance({ ...s, countries })).at(-1)!.text).toContain('artık yok');
  });

  it('eski kayıtta oyuncunun rahat bütçesi bir anda açığa dönmez', () => {
    const old = C({ ...tur, day: 2000, finance: undefined }, 'TUR', { taxRate: 0.42 });
    const s = { ...old, finance: restoreFinance(undefined, old) };
    expect(deficitShare(s, 'TUR')).toBeLessThan(0);
    expect(s.finance!.books.TUR.inflation).toBeLessThanOrEqual(10);
    expect(deficitShare(s, 'DEU')).toBeGreaterThan(0);
  });

  it('bozuk kayıttaki uçuk sayılar sınırlanır', () => {
    const loan = { id: 1, from: 'TUR', to: 'DEU', amount: 1e9, left: 1e9, rate: 0.03, since: 0, due: 900 };
    const r = restoreFinance({ books: { TUR: { inflation: -1e6, usual: 5e9 } }, loans: [loan, { ...loan, from: 'DEU' }, { ...loan, id: 2, left: 5e300 }, { ...loan, id: 3, left: -5 }, { ...loan }], nextLoan: 0 }, tur)!;
    expect(r.books.TUR.inflation).toBeGreaterThanOrEqual(0);
    expect(r.books.TUR.usual).toBeLessThanOrEqual(1000);
    expect(r.loans).toEqual([loan]);
    expect(r.nextLoan).toBe(2);
  });
});

describe('inceleme: teknoloji', () => {
  it('ilhak yol ayrımını atlatmaz', () => {
    expect(mergeTechs(['mil_infantry', 'mil_hypersonic'], ['mil_fleet', 'eco_digital'])).toEqual(['mil_infantry', 'mil_hypersonic', 'eco_digital']);
  });
  it('geniş bilgi birikimi yeni teknolojiyi pahalılaştırır; ilk beş aynı kalır', () => {
    const c = (n: number) => ({ ...tur.countries.TUR, techs: TECH_IDS.slice(0, n) });
    expect(techCost(c(5), 'soc_talent')).toBe(techCost(c(0), 'soc_talent'));
    expect(techCost(c(20), 'soc_talent')).toBeGreaterThan(1.5 * techCost(c(5), 'soc_talent'));
  });
  it('hepsi bitti sözü, gerçekten araştırılacak bir şey kalmayınca söylenir', () => {
    const lab = (techs: Country['techs']) => labOf(C(tur, 'TUR', { techs, research: [] }))!.allDone;
    const all = TECH_IDS.filter((t) => !['mil_fleet', 'cyb_space', 'nrg_renewable'].includes(t));
    expect(lab(all)).toBe(true);
    expect(lab([...all.filter((t) => t !== 'soc_biotech'), 'mil_fleet'])).toBe(false);
  });
});
