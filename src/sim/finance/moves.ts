import { zaman } from '../clock';
import { adjustCredibility, canAffordCapital, spendCapital, type DiplomaticActionKind } from '../diplomacy/geopolitics';
import { adjustRelation, getRelation, isSanctioning } from '../diplomacy/relations';
import { logForPlayer } from '../log';
import { isAtWar } from '../military/war';
import { aggregateTechEffects } from '../tech/engine';
import { importValue } from '../trade/network';
import { GOOD_IDS } from '../trade/goods';
import { clamp, LIMITS, type Book, type Country, type FinanceState, type GameState, type GoodId, type Loan, type MoneyStance, type TaxMix } from '../types';
import { bookOf, creditScore, deficitShare, MAX_SOCIAL, MIXES, rateFor, STANCES, YEAR } from './books';
import { tx } from '../../i18n';

export const STANCE_DAYS = 90;
export const MIX_DAYS = 180;
export const BOND = { share: 0.02, days: 60, score: 20 } as const;
export const REPAY_SHARE = 0.02;
export const PRINT = { share: 0.02, days: 120, inflation: 5, more: 4, memory: 2 * YEAR, credibility: 4 } as const;
export const PROGRAM = { days: 2 * YEAR, share: 0.03, score: 50, deficit: 0.02, grace: 120, credibility: 10, retry: 3 * YEAR } as const;
export const RESTRUCTURE = { cut: 0.35, debt: 0.9, score: 35, stability: 8, relation: -25, credibility: 15, days: 5 * YEAR } as const;
export const LOAN_YEARS = 5;
export const LEND = { gdp: 0.02, treasury: 0.5, relation: 6, floor: -20, least: 0.1 } as const; // `least`: tam kredinin en az bu kadarı verilir
export const ASK = { gdp: 0.02, relation: 10 } as const;
export const FORGIVE_RELATION = 20;
export const FORGIVE_DAYS = YEAR;
export const VENTURE = { share: 0.002, yield: 0.1, max: 6, relation: 8, floor: 20 } as const;
const PLAYER_LOANS = 5; // aynı anda verilen ya da alınan
const CRISES = 12;

export const putBook = (state: GameState, id: string, change: Partial<Book>): GameState => ({ ...state, finance: { ...state.finance!, books: { ...state.finance!.books, [id]: { ...state.finance!.books[id], ...change } } } });
export const putFinance = (state: GameState, change: Partial<FinanceState>): GameState => ({ ...state, finance: { ...state.finance!, ...change } });
export const putCountry = (state: GameState, id: string, change: Partial<Country>): GameState => ({ ...state, countries: { ...state.countries, [id]: { ...state.countries[id], ...change } } });
const wait = (state: GameState, day: number | undefined, days: number): string | null => (day !== undefined && day + days > state.day ? tx`${zaman(day + days - state.day)} sonra` : null);
const ready = (state: GameState, id: string) => Boolean(state.finance?.books[id] && state.countries[id]);
const crisis = (state: GameState, id: string, kind: FinanceState['crises'][number]['kind']): GameState => putFinance(state, { crises: [{ id, day: state.day, kind }, ...state.finance!.crises].slice(0, CRISES) });

/** Hazineden öder; yetmeyeni borca yazar. Artıysa hazineye girer. */
export function pay(c: Country, amount: number): Pick<Country, 'treasury' | 'debt'> {
  const left = c.treasury + amount;
  return left >= 0 ? { treasury: left, debt: c.debt } : { treasury: 0, debt: c.debt - left };
}

export function stanceBlock(state: GameState, id: string): string | null {
  return ready(state, id) ? wait(state, bookOf(state, id)!.stanceDay, STANCE_DAYS) : tx('Ülke yok');
}
export function setStance(state: GameState, id: string, stance: MoneyStance): GameState {
  if (stanceBlock(state, id) !== null || bookOf(state, id)!.stance === stance) return state;
  return logForPlayer(putBook(state, id, { stance, stanceDay: state.day }), [id], tx`Para politikası: ${STANCES[stance].name}`);
}

export function mixBlock(state: GameState, id: string): string | null {
  return ready(state, id) ? wait(state, bookOf(state, id)!.mixDay, MIX_DAYS) : tx('Ülke yok');
}
export function setMix(state: GameState, id: string, mix: TaxMix): GameState {
  if (mixBlock(state, id) !== null || bookOf(state, id)!.mix === mix) return state;
  return logForPlayer(putBook(state, id, { mix, mixDay: state.day }), [id], tx`Vergi düzeni: ${MIXES[mix].name}`);
}

/** Sosyal harcama payı; istenen an değişir, halk farkı hisseder. */
export function setSocial(state: GameState, id: string, social: number): GameState {
  return ready(state, id) && Number.isFinite(social) ? putBook(state, id, { social: clamp(social, 0, MAX_SOCIAL) }) : state;
}

export function bondBlock(state: GameState, id: string): string | null {
  if (!ready(state, id)) return tx('Ülke yok');
  return creditScore(state, id) < BOND.score ? tx('Kimse almıyor: not düşük') : wait(state, bookOf(state, id)!.bondDay, BOND.days);
}
/** Tahvil: peşin para, borca yazılır. */
export function sellBonds(state: GameState, id: string): GameState {
  if (bondBlock(state, id) !== null) return state;
  const c = state.countries[id];
  const amount = c.gdp * BOND.share;
  return putBook(putCountry(state, id, { treasury: c.treasury + amount, debt: c.debt + amount }), id, { bondDay: state.day });
}

export const repayAmount = (c: Country): number => Math.min(c.debt, c.treasury, c.gdp * REPAY_SHARE);
export function repayBlock(state: GameState, id: string): string | null {
  if (!ready(state, id)) return tx('Ülke yok');
  const c = state.countries[id];
  return c.debt <= 0 ? tx('Borç yok') : c.treasury <= 0 ? tx('Hazine boş') : null;
}
export function repayDebt(state: GameState, id: string): GameState {
  if (repayBlock(state, id) !== null) return state;
  const c = state.countries[id];
  const amount = repayAmount(c);
  return putCountry(state, id, { treasury: c.treasury - amount, debt: c.debt - amount });
}

export function printBlock(state: GameState, id: string): string | null {
  if (!ready(state, id)) return tx('Ülke yok');
  return bookOf(state, id)!.program ? tx('IMF programı yasaklıyor') : wait(state, bookOf(state, id)!.printDay, PRINT.days);
}
/** Art arda basılan para her seferinde daha çok yakar; iki yıl basmayan sıfırdan başlar. */
const printsOf = (state: GameState, id: string): number => {
  const { prints, printDay } = bookOf(state, id)!;
  return printDay !== undefined && state.day - printDay < PRINT.memory ? (prints ?? 1) : 0;
};
export const printJump = (state: GameState, id: string): number => PRINT.inflation + PRINT.more * printsOf(state, id);
export function printMoney(state: GameState, id: string): GameState {
  if (printBlock(state, id) !== null) return state;
  const c = state.countries[id];
  const b = bookOf(state, id)!;
  const next = putBook(putCountry(state, id, { treasury: c.treasury + c.gdp * PRINT.share }), id, { printDay: state.day, prints: printsOf(state, id) + 1, inflation: b.inflation + printJump(state, id) });
  return logForPlayer(adjustCredibility(next, id, -PRINT.credibility), [id], tx('Merkez bankası hazineye para bastı'));
}

export function programBlock(state: GameState, id: string): string | null {
  if (!ready(state, id)) return tx('Ülke yok');
  const { program, programWait } = bookOf(state, id)!;
  if (program) return tx('Program sürüyor');
  if (programWait !== undefined && programWait > state.day) return tx`${zaman(programWait - state.day)} sonra`;
  return creditScore(state, id) >= PROGRAM.score ? tx('Notun iyi, gerek yok') : null;
}
export function startProgram(state: GameState, id: string): GameState {
  if (programBlock(state, id) !== null) return state;
  const c = state.countries[id];
  const amount = c.gdp * PROGRAM.share;
  const next = putBook(putCountry(state, id, { treasury: c.treasury + amount, debt: c.debt + amount }), id, { program: { since: state.day, until: state.day + PROGRAM.days } });
  return logForPlayer(crisis(next, id, 'program'), [id], tx('IMF programı başladı: faiz düşük, bütçe açığı sınırlı'));
}
/** Programın aylık denetimi: süresi dolar ya da açık sınırı aşılınca bozulur. */
export function auditProgram(state: GameState, id: string): GameState {
  const program = bookOf(state, id)?.program;
  if (!program) return state;
  if (state.day >= program.until) return logForPlayer(putBook(state, id, { program: undefined }), [id], tx('IMF programı tamamlandı'));
  if (state.day - program.since < PROGRAM.grace || deficitShare(state, id) <= PROGRAM.deficit) return state;
  return logForPlayer(adjustCredibility(crisis(putBook(state, id, { program: undefined, programWait: state.day + PROGRAM.retry }), id, 'broken'), id, -PROGRAM.credibility), [id], tx('IMF programı bozuldu: bütçe açığı sınırı aşıldı'));
}

export function restructureBlock(state: GameState, id: string): string | null {
  if (!ready(state, id)) return tx('Ülke yok');
  const c = state.countries[id];
  if (c.debt < RESTRUCTURE.debt * c.gdp) return tx`Borç %${RESTRUCTURE.debt * 100} altında`;
  if (creditScore(state, id) >= RESTRUCTURE.score) return tx('Ödeyebiliyorsun');
  return wait(state, bookOf(state, id)!.defaulted, RESTRUCTURE.days);
}
/** Temerrüt: borcun bir bölümü ve dış krediler silinir; alacaklılar darılır. */
export function restructure(state: GameState, id: string): GameState {
  if (restructureBlock(state, id) !== null) return state;
  const c = state.countries[id];
  let next = putCountry(state, id, { debt: c.debt * (1 - RESTRUCTURE.cut), stability: clamp(c.stability - RESTRUCTURE.stability, ...LIMITS.stability) });
  for (const l of state.finance!.loans) if (l.to === id) next = adjustRelation(next, id, l.from, RESTRUCTURE.relation);
  next = putFinance(next, { loans: next.finance!.loans.filter((l) => l.to !== id) });
  next = adjustCredibility(crisis(putBook(next, id, { defaulted: state.day, program: undefined }), id, 'default'), id, -RESTRUCTURE.credibility);
  return logForPlayer(next, [id], tx`${c.name} borcunu ödeyemedi: %${RESTRUCTURE.cut * 100} silindi`);
}

const broke = (state: GameState, me: string, action: DiplomaticActionKind): string | null => {
  const { ok, cost, have } = canAffordCapital(state, me, action);
  return ok ? null : tx`${cost - have} sermaye eksik`;
};
const hostile = (state: GameState, a: string, b: string): string | null => (isAtWar(state, a, b) ? tx('Savaştasınız') : isSanctioning(state, a, b) || isSanctioning(state, b, a) ? tx('Yaptırım var') : null);
const between = (state: GameState, from: string, to: string): Loan | undefined => state.finance?.loans.find((l) => l.from === from && l.to === to);

export const loanAmount = (state: GameState, from: string, to: string): number => Math.min(state.countries[to].gdp * LEND.gdp, state.countries[from].treasury * LEND.treasury);
export function openLoan(state: GameState, from: string, to: string, amount: number): GameState {
  const f = state.finance!;
  const loan: Loan = { id: f.nextLoan, from, to, amount, left: amount, rate: rateFor(creditScore(state, to)) + 0.01, since: state.day, due: state.day + LOAN_YEARS * YEAR };
  const [a, b] = [state.countries[from], state.countries[to]];
  const next = { ...state, countries: { ...state.countries, [from]: { ...a, treasury: a.treasury - amount }, [to]: { ...b, treasury: b.treasury + amount } } };
  return putFinance(next, { loans: [...f.loans, loan], nextLoan: f.nextLoan + 1 });
}

/** Kredinin borçlu için büyüklüğü, 0–1: minnet bununla ölçülür. */
const loanWeight = (state: GameState, to: string, amount: number): number => (state.countries[to] ? clamp(amount / (state.countries[to].gdp * LEND.gdp), 0, 1) : 0);
export const lendRelation = (state: GameState, to: string): number => LEND.relation * loanWeight(state, to, loanAmount(state, state.playerId!, to));

export function lendBlock(state: GameState, to: string): string | null {
  const me = state.playerId;
  if (!me || !ready(state, me) || !ready(state, to) || to === me) return tx('Ülke yok');
  const foe = hostile(state, me, to);
  if (foe) return foe;
  if (between(state, me, to)) return tx('Kredin sürüyor');
  if (state.finance!.loans.filter((l) => l.from === me).length >= PLAYER_LOANS) return tx`En çok ${PLAYER_LOANS} kredi`;
  if (getRelation(state, me, to) < LEND.floor) return tx('Senden para almaz');
  return loanWeight(state, to, loanAmount(state, me, to)) < LEND.least ? tx('Hazine yetmiyor') : broke(state, me, 'lend');
}
export function lend(state: GameState, to: string): GameState {
  if (lendBlock(state, to) !== null) return state;
  const me = state.playerId!;
  return adjustRelation(openLoan(spendCapital(state, me, 'lend'), me, to, loanAmount(state, me, to)), to, me, lendRelation(state, to));
}

export const askAmount = (state: GameState, from: string): number => Math.min(state.countries[state.playerId!].gdp * ASK.gdp, state.countries[from].treasury * LEND.treasury);
export function askBlock(state: GameState, from: string): string | null {
  const me = state.playerId;
  if (!me || !ready(state, me) || !ready(state, from) || from === me) return tx('Ülke yok');
  const foe = hostile(state, me, from);
  if (foe) return foe;
  if (between(state, from, me)) return tx('Borcun sürüyor');
  if (state.finance!.loans.filter((l) => l.to === me).length >= PLAYER_LOANS) return tx`En çok ${PLAYER_LOANS} kredi`;
  // Notu düşük olana yalnız dostu borç verir
  const need = Math.round(ASK.relation + Math.max(0, 60 - creditScore(state, me)));
  if (getRelation(state, me, from) < need) return tx`İlişki en az ${need}`;
  return askAmount(state, from) < state.countries[me].gdp * 0.001 ? tx('Verecek parası yok') : broke(state, me, 'askLoan');
}
export function askLoan(state: GameState, from: string): GameState {
  if (askBlock(state, from) !== null) return state;
  return openLoan(spendCapital(state, state.playerId!, 'askLoan'), from, state.playerId!, askAmount(state, from));
}

export function forgiveBlock(state: GameState, loanId: number): string | null {
  const loan = state.finance?.loans.find((l) => l.id === loanId && l.from === state.playerId);
  return loan ? wait(state, loan.since, FORGIVE_DAYS) : tx('Alacak yok');
}
/** Oyuncunun alacağını silmesi: ilk yıl geçmeden olmaz, minnet silinen tutarla ölçülür. */
export function forgive(state: GameState, loanId: number): GameState {
  const loan = state.finance?.loans.find((l) => l.id === loanId && l.from === state.playerId);
  if (!loan || forgiveBlock(state, loanId) !== null) return state;
  const next = putFinance(state, { loans: state.finance!.loans.filter((l) => l !== loan) });
  return adjustRelation(next, loan.to, loan.from, FORGIVE_RELATION * loanWeight(state, loan.to, loan.left));
}
/** Oyuncunun yabancı krediyi erken kapatması. */
export function settleLoan(state: GameState, loanId: number): GameState {
  const loan = state.finance?.loans.find((l) => l.id === loanId && l.to === state.playerId);
  if (!loan || state.countries[loan.to].treasury < loan.left) return state;
  const [a, b] = [state.countries[loan.from], state.countries[loan.to]];
  return putFinance({ ...state, countries: { ...state.countries, [loan.to]: { ...b, treasury: b.treasury - loan.left }, ...(a ? { [loan.from]: { ...a, treasury: a.treasury + loan.left } } : {}) } }, { loans: state.finance!.loans.filter((l) => l !== loan) });
}

/** Ortak tesisin malı: karşı ülkenin dışarıya en çok para ödediği. */
export const ventureGood = (state: GameState, to: string): GoodId => [...GOOD_IDS].sort((a, b) => importValue(state, to, b) - importValue(state, to, a))[0];
export const ventureCost = (state: GameState): number => state.countries[state.playerId!].gdp * VENTURE.share;
export const ventureYield = (c: Country): number => VENTURE.yield + aggregateTechEffects(c.techs).ventureYield;
export function ventureBlock(state: GameState, to: string): string | null {
  const me = state.playerId;
  if (!me || !ready(state, me) || !ready(state, to) || to === me) return tx('Ülke yok');
  const foe = hostile(state, me, to);
  if (foe) return foe;
  const mine = state.finance!.ventures.filter((v) => (v.by ?? me) === me);
  if (mine.some((v) => v.to === to)) return tx('Tesisin var');
  if (mine.length >= VENTURE.max) return tx`En çok ${VENTURE.max} tesis`;
  if (getRelation(state, me, to) < VENTURE.floor) return tx`İlişki en az ${VENTURE.floor}`;
  return state.countries[me].treasury < ventureCost(state) ? tx('Hazine yetmiyor') : broke(state, me, 'venture');
}
export function openVenture(state: GameState, to: string): GameState {
  if (ventureBlock(state, to) !== null) return state;
  const me = state.playerId!;
  const cost = ventureCost(state);
  const good = ventureGood(state, to);
  const next = putCountry(spendCapital(state, me, 'venture'), me, { treasury: state.countries[me].treasury - cost });
  return adjustRelation(putFinance(next, { ventures: [...next.finance!.ventures, { ...(state.seats ? { by: me } : {}), to, good, cost, since: state.day }] }), to, me, VENTURE.relation);
}
/** Yıllık getiri: küçük ekonomide dev tesis az kazanır. */
export const ventureIncome = (state: GameState, cost: number, to: string, by: string = state.playerId!): number => (state.countries[to] ? Math.min(cost, state.countries[to].gdp * 0.05) * ventureYield(state.countries[by]) : 0);

