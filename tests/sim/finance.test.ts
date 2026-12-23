import { describe, expect, it } from 'vitest';
import { getRelation, adjustRelation } from '../../src/sim/diplomacy/relations';
import { dailyBudget } from '../../src/game/budget';
import { creditGrade, creditScore, deficitShare, financeStability, financeSupport, inflationTarget, interestRate, nextBook, rateFor } from '../../src/sim/finance/books';
import * as M from '../../src/sim/finance/moves';
import { financeAction, linkWeights, restoreFinance, stepFinance } from '../../src/sim/finance/step';
import { PROMISES } from '../../src/sim/elections/player';
import { drift } from '../../src/sim/priorities/catalog';
import { createGame, tick } from '../../src/sim/game';
import { declareWar } from '../../src/sim/military/war';
import type { Book, Country, GameState } from '../../src/sim/types';
import { countries, neighbors, quiet, realStart } from '../realStart';

const tur = quiet(realStart('TUR'));
const C = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
const B = (s: GameState, id: string, p: Partial<Book>): GameState => M.putBook(s, id, p);
const me = (s: GameState) => s.countries.TUR;
const friend = (s: GameState, id: string) => adjustRelation(s, 'TUR', id, 60 - getRelation(s, 'TUR', id));
const run = (s: GameState, days: number, f: (s: GameState) => GameState) => {
  for (let i = 0; i < days; i++) s = f({ ...s, day: s.day + 1 });
  return s;
};

describe('kredi notu ve faiz', () => {
  it('borç, istikrarsızlık ve enflasyon notu düşürür, faizi yükseltir', () => {
    const base = C(tur, 'TUR', { debt: 0.3 * me(tur).gdp, stability: 65 });
    const calm = B(base, 'TUR', { inflation: 3 });
    expect(creditScore(C(calm, 'TUR', { debt: 1.5 * me(tur).gdp }), 'TUR')).toBeLessThan(creditScore(calm, 'TUR') - 30);
    expect(creditScore(C(calm, 'TUR', { stability: 30 }), 'TUR')).toBeLessThan(creditScore(calm, 'TUR'));
    expect(creditScore(B(calm, 'TUR', { inflation: 40 }), 'TUR')).toBeLessThan(creditScore(calm, 'TUR') - 20);
    expect(rateFor(100)).toBe(0.02);
    expect(rateFor(0)).toBeCloseTo(0.12);
    expect([100, 70, 50, 0].map(creditGrade)).toEqual(['AAA', 'A', 'BB', 'D']);
  });
  it('gerçek dünyada sıralama akla yatkındır', () => {
    const s = (id: string) => creditScore(tur, id);
    for (const id of ['DEU', 'USA', 'CHE', 'NOR']) expect(s(id), id).toBeGreaterThan(60);
    for (const id of ['SDN', 'VEN', 'LBN']) expect(s(id), id).toBeLessThan(40);
    expect(s('TUR')).toBeLessThan(s('DEU'));
  });
});

describe('enflasyon', () => {
  it('gevşek para yükseltir, sıkı para daha hızlı düşürür; alışılan enflasyon direnç gösterir', () => {
    const at = (stance: Book['stance']) => B(tur, 'TUR', { stance, inflation: 20 });
    expect(inflationTarget(at('loose'), 'TUR')).toBeGreaterThan(inflationTarget(at('neutral'), 'TUR'));
    const drop = (s: GameState) => 20 - nextBook(s, 'TUR').inflation;
    expect(drop(at('tight'))).toBeGreaterThan(1.5 * Math.max(0, drop(at('neutral'))));
    const used = (usual: number) => inflationTarget(B(tur, 'TUR', { stance: 'neutral', usual }), 'TUR');
    expect(used(40)).toBeGreaterThan(used(3) + 20);
  });
  it('alışılandan yüksek enflasyon istikrarı ve büyümeyi düşürür', () => {
    const play = (inflation: number) => me(run(B(tur, 'TUR', { inflation, usual: 5 }), 60, (s) => tick({ ...s, day: s.day - 1 })));
    expect(play(40).stability).toBeLessThan(play(4).stability - 2);
    expect(play(40).gdp).toBeLessThan(play(4).gdp);
  });
});

describe('hamleler', () => {
  it('para politikası 90, vergi düzeni 180 günde bir değişir', () => {
    const s = M.setStance({ ...tur, day: 10 }, 'TUR', 'loose');
    expect(s.finance!.books.TUR.stance).toBe('loose');
    expect(M.stanceBlock(s, 'TUR')).toBe('90 gün sonra');
    expect(M.setStance(s, 'TUR', 'tight')).toBe(s);
    expect(M.mixBlock(M.setMix(s, 'TUR', 'wealth'), 'TUR')).toBe('180 gün sonra');
  });
  it('tahvil hazineyi ve borcu aynı kadar artırır; ödeme ikisini de azaltır', () => {
    const s = M.sellBonds(tur, 'TUR');
    const x = 0.02 * me(tur).gdp;
    expect(me(s).treasury - me(tur).treasury).toBeCloseTo(x, -3);
    expect(me(s).debt - me(tur).debt).toBeCloseTo(x, -3);
    expect(M.bondBlock(s, 'TUR')).toMatch(/gün sonra/);
    const r = M.repayDebt(s, 'TUR');
    expect(me(s).treasury - me(r).treasury).toBeCloseTo(me(s).debt - me(r).debt, -3);
  });
  it('para basmak enflasyonu ve itibarı vurur', () => {
    const s = M.printMoney(tur, 'TUR');
    expect(s.finance!.books.TUR.inflation).toBe(tur.finance!.books.TUR.inflation + 5);
    expect(me(s).credibility).toBeLessThan(me(tur).credibility);
  });
  it('sosyal kesinti bütçeyi rahatlatır, halkı ve istikrarı küstürür; zamanla alışılır', () => {
    const { social } = tur.finance!.books.TUR;
    expect(deficitShare(tur, 'TUR')).toBeCloseTo(0.045, 2);
    const cut = M.setSocial(tur, 'TUR', social - 0.03);
    expect(deficitShare(cut, 'TUR')).toBeCloseTo(deficitShare(tur, 'TUR') - 0.03, 4);
    expect(financeSupport(cut, 'TUR')).toBeCloseTo(financeSupport(tur, 'TUR') - 7.5, 4);
    expect(financeStability(cut, 'TUR').find((x) => x.label === 'Sosyal harcama')!.amount).toBeLessThan(0);
    expect(nextBook(cut, 'TUR').socialUsual).toBeLessThan(social);
  });
  it('ekrandaki bütçe, simülasyonun bir günüyle aynıdır', () => {
    const calm = C(tur, 'TUR', { treasury: 1e12 });
    const { net } = dailyBudget(calm, 'TUR');
    const reasons = tick(calm).lastChanges.find((x) => x.stat === 'treasury')!.reasons;
    const flow = reasons.filter((x) => ['Vergi geliri', 'Kamu harcamaları', 'Sosyal harcama', 'Borç faizi'].includes(x.label)).reduce((a, x) => a + x.amount, 0);
    expect(flow / net).toBeCloseTo(1, 1);
  });
  const sick = B(C(tur, 'TUR', { debt: 1.8 * me(tur).gdp, stability: 40, treasury: 0 }), 'TUR', { inflation: 30 });
  it('IMF programı faizi sınırlar, açık sürerse bozulur, süresi dolunca biter', () => {
    expect(M.programBlock(quiet(realStart('DEU')), 'DEU')).toBe('Notun iyi, gerek yok');
    const s = M.startProgram(sick, 'TUR');
    expect(interestRate(s, 'TUR')).toBeLessThanOrEqual(0.04);
    const bad = C({ ...s, day: 150 }, 'TUR', { taxRate: 0.05 });
    expect(deficitShare(bad, 'TUR')).toBeGreaterThan(0.02);
    expect(M.auditProgram(bad, 'TUR').finance!.books.TUR.program).toBeUndefined();
    const good = C({ ...s, day: 150 }, 'TUR', { taxRate: 0.4 });
    expect(M.auditProgram(good, 'TUR')).toBe(good);
    expect(M.auditProgram({ ...good, day: 730 }, 'TUR').finance!.crises.map((x) => x.kind)).toEqual(['program']);
  });
  it('yapılandırma borcu keser, dış alacaklıyı küstürür, beş yıl yinelenmez', () => {
    const owed = M.openLoan(C(sick, 'DEU', { treasury: 1e12 }), 'DEU', 'TUR', 1e9);
    const s = M.restructure(owed, 'TUR');
    expect(me(s).debt).toBeCloseTo(0.65 * me(owed).debt, -3);
    expect(s.finance!.loans).toEqual([]);
    expect(getRelation(s, 'TUR', 'DEU')).toBeLessThan(getRelation(owed, 'TUR', 'DEU'));
    expect(creditScore(s, 'TUR')).toBeLessThan(creditScore({ ...s, finance: { ...s.finance!, books: { ...s.finance!.books, TUR: { ...s.finance!.books.TUR, defaulted: undefined } } } }, 'TUR') - 5);
    expect(M.restructureBlock(tur, 'TUR')).toMatch(/altında/);
  });
});

describe('krediler ve tesisler', () => {
  const rich = friend(C(tur, 'TUR', { treasury: 5e11, diplomaticCapital: 90 }), 'AZE');
  it('verilen kredi beş yılda faiziyle döner', () => {
    const s = M.lend(rich, 'AZE');
    const [loan] = s.finance!.loans;
    expect(me(rich).treasury - me(s).treasury).toBeCloseTo(loan.amount, -2);
    expect(M.lendBlock(s, 'AZE')).toBe('Kredin sürüyor');
    const paid = run(s, 5 * 365 + 1, stepFinance);
    expect(paid.finance!.loans).toEqual([]);
    const back = me(paid).treasury - me(s).treasury;
    expect(back).toBeGreaterThan(loan.amount * 1.02);
    expect(back).toBeLessThan(loan.amount * 1.5);
  });
  it('savaşta alacak yanar; silinen alacak ilişkiye döner', () => {
    const s = M.lend(rich, 'AZE');
    const war = declareWar({ ...s, truces: {}, treaties: {}, blocs: {}, guarantees: {} }, 'TUR', 'AZE');
    expect(stepFinance(war).finance!.loans).toEqual([]);
    const kind = M.forgive({ ...s, day: 365 }, s.finance!.loans[0].id);
    expect(kind.finance!.loans).toEqual([]);
    expect(getRelation(kind, 'TUR', 'AZE')).toBeGreaterThan(getRelation(s, 'TUR', 'AZE') + 10);
  });
  it('kredi istemek için ilişki notla ters orantılıdır; erken kapatılabilir', () => {
    const lender = C(rich, 'AZE', { treasury: 1e11 });
    const s = M.askLoan(lender, 'AZE');
    expect(s.finance!.loans[0]).toMatchObject({ from: 'AZE', to: 'TUR' });
    expect(M.settleLoan(s, s.finance!.loans[0].id).finance!.loans).toEqual([]);
    expect(M.askBlock(adjustRelation(lender, 'TUR', 'AZE', -60), 'AZE')).toMatch(/^İlişki en az/);
  });
  it('ortak tesis her yıl kazandırır, ortağı büyütür, yaptırımda yitirilir', () => {
    const s = M.openVenture(rich, 'AZE');
    const [v] = s.finance!.ventures;
    const year = run(s, 365, stepFinance);
    expect(me(year).treasury - me(s).treasury).toBeCloseTo(M.ventureIncome(s, v.cost, 'AZE'), -6);
    const cut = { ...s, sanctions: { 'AZE>TUR': { by: 'AZE', target: 'TUR', since: 0 } } } as GameState;
    expect(stepFinance(cut).finance!.ventures.length).toBeLessThanOrEqual(1);
  });
});

describe('bağlar', () => {
  it('ortağın küçülmesi sana yansır, sınırı aşmaz', () => {
    const w = linkWeights(tur).TUR;
    const [top] = Object.entries(w).sort((a, b) => b[1] - a[1])[0];
    const s = { ...tur, day: 30 };
    const slump = { ...s, finance: { ...s.finance!, gdp: Object.fromEntries(Object.entries(s.finance!.gdp).map(([id, g]) => [id, id === top ? g * 1.02 : g])) } };
    expect(stepFinance(slump).finance!.spill.TUR).toBeLessThan(stepFinance(s).finance!.spill.TUR);
    for (const x of Object.values(stepFinance(slump).finance!.spill)) expect(Math.abs(x)).toBeLessThanOrEqual(0.006);
  });
  it('yapay zekâ yüksek enflasyonda sıkılaştırır, batık borçta temerrüde düşer', () => {
    const s = B(tur, 'GRC', { inflation: 15, stance: 'neutral' });
    expect(financeAction(s, 'GRC', []).finance!.books.GRC.stance).toBe('tight');
    const doomed = B(C(tur, 'GRC', { debt: 3 * tur.countries.GRC.gdp, stability: 15, treasury: 0 }), 'GRC', { inflation: 60 });
    expect(financeAction(doomed, 'GRC', []).finance!.crises[0]).toMatchObject({ id: 'GRC', kind: 'default' });
  });
});

describe('borç hedefi ve vaadi', () => {
  it('sosyal harcamalı bütçeyle hesaplanır: istenen düşüş yapılabilir düzeydedir', () => {
    const usa = quiet(realStart('USA'));
    const now = usa.countries.USA.debt / usa.countries.USA.gdp;
    const ahead = drift(usa.countries.USA, usa);
    expect(ahead.debt / ahead.gdp).toBeGreaterThan(now - 0.03); // açık veren bütçe borcu kendiliğinden eritmez
    const vow = PROMISES.debt.find(usa, usa.countries.USA)!;
    expect(vow.from - vow.goal).toBeLessThan(0.06);
  });
  it('ortak tesis, ülkenin en çok para ödediği malda kurulur', () => {
    expect(M.ventureGood(tur, 'DEU')).not.toBe('chips');
    expect(new Set(Object.keys(tur.countries).map((id) => M.ventureGood(tur, id))).size).toBeGreaterThan(1);
  });
});

describe('dünya', () => {
  it('tutumsuz dünyada maliye yoktur', () => {
    expect(createGame(countries, 'TUR', neighbors).finance).toBeUndefined();
  });
  it('kayıt geri yüklenir; eski kayıt kurulur; bozuk satır düşer', () => {
    const s = M.lend(C(tur, 'TUR', { treasury: 5e11, diplomaticCapital: 90 }), 'AZE');
    expect(restoreFinance(JSON.parse(JSON.stringify(s.finance)), s)).toEqual(s.finance);
    expect(restoreFinance(undefined, s)!.books.TUR.inflation).toBeGreaterThan(20);
    expect(restoreFinance({ books: { TUR: { inflation: 'x' } }, loans: [null, { from: 'YOK' }], ventures: 3 }, s)).toMatchObject({ loans: [], ventures: [] });
  });
  it('dört ayda değerler sonlu kalır, aynı tohum aynı sonucu verir', () => {
    let [a, b] = [realStart('TUR'), realStart('TUR')];
    for (let i = 0; i < 120; i++) [a, b] = [tick(a), tick(b)];
    expect(a.finance).toEqual(b.finance);
    for (const x of Object.values(a.finance!.books)) expect(Number.isFinite(x.inflation) && x.inflation > 0 && x.inflation < 200).toBe(true);
  });
});
