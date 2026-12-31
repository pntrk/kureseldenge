import { setSpending, setTaxRate } from '../actions';
import { adjustRelation, getRelation, isSanctioning } from '../diplomacy/relations';
import { logForPlayer } from '../log';
import { isAtWar } from '../military/war';
import { recovering } from '../military/recovery';
import { GOOD_IDS, GOODS } from '../trade/goods';
import { clamp, type Book, type Country, type FinanceState, type GameState, type Loan, type Venture } from '../types';
import { bookOf, createFinance, creditScore, deficitShare, MAX_SOCIAL, MIXES, nextBook, STANCES, YEAR } from './books';
import { auditProgram, loanAmount, mixBlock, openLoan, pay, PROGRAM, programBlock, putFinance, restructure, restructureBlock, sellBonds, setMix, setSocial, setStance, stanceBlock, startProgram, ventureIncome } from './moves';
import { copyTable } from '../table';
import { humans, isHuman } from '../seats';
import { tx } from '../../i18n';

const MONTH = 30;
const REFRESH_DAYS = 5; // yabancı ülkenin defteri bu sıklıkta işlenir
const SPILL = 0.3; // ortağın dünyadan farklı büyümesinin bulaşan payı
const RESERVE = 0.01; // yapay zekânın tutmak istediği en az kasa, GSYİH payı
const MAX_SPILL = 0.006;
const MAX_PULSE = 0.1; // ilhak gibi sıçramalar konjonktür sayılmaz
const DEFAULT_SHOCK = -0.04; // iflas eden ortağın bir yıl süren etkisi
export const MAX_LOANS = 60;
const MAX_INFLATION = 1000;

/** Bir ülkenin ticaretinin ortaklara dağılımı: aldıkları ve sattıkları, ihtiyacın değeriyle. */
export function linkWeights(state: GameState): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  const add = (a: string, b: string, x: number) => {
    const row = (out[a] ??= {});
    row[b] = (row[b] ?? 0) + x;
  };
  for (const buyer in state.trade?.supply ?? {}) {
    const c = state.countries[buyer];
    if (!c) continue;
    for (const good of GOOD_IDS) {
      const { self, shares } = state.trade!.supply[buyer][good];
      const imports = Math.max(0, 1 - self) * GOODS[good].importShare;
      for (const seller in shares) {
        const s = state.countries[seller];
        const part = imports * shares[seller];
        if (!s || part <= 0) continue;
        add(buyer, seller, part);
        add(seller, buyer, (part * c.gdp) / s.gdp);
      }
    }
  }
  return out;
}

/** Aylık konjonktür: herkesin son ayı ve ortaklarından ona yansıyan. */
function takePulse(state: GameState): GameState {
  const f = state.finance!;
  const pulse: Record<string, number> = {};
  const gdp: Record<string, number> = {};
  let [sum, world] = [0, 0];
  for (const id in state.countries) {
    const now = state.countries[id].gdp;
    gdp[id] = now;
    pulse[id] = f.gdp[id] ? clamp((now / f.gdp[id] - 1) * (YEAR / MONTH), -MAX_PULSE, MAX_PULSE) : 0;
    sum += pulse[id] * now;
    world += now;
  }
  const mean = world > 0 ? sum / world : 0;
  const weights = linkWeights(state);
  const spill: Record<string, number> = {};
  for (const id in weights) {
    let x = 0;
    for (const other in weights[id]) {
      const defaulted = f.books[other]?.defaulted;
      // Yansıyan büyüme yeniden yansımaz: kendi payı düşülür
      const own = pulse[other] - (f.spill[other] ?? 0) - mean;
      x += Math.min(0.3, weights[id][other]) * (SPILL * own * 4 + (defaulted !== undefined && state.day - defaulted < YEAR ? DEFAULT_SHOCK : 0));
    }
    spill[id] = clamp(x, -MAX_SPILL, MAX_SPILL);
  }
  return putFinance(state, { pulse, gdp, spill });
}

const broken = (state: GameState, a: string, b: string): boolean => !state.countries[a] || !state.countries[b] || isAtWar(state, a, b);

/** Kredilerin ve tesislerin bir günü. Taraflardan biri yok olur ya da savaş çıkarsa düşer. */
function flows(state: GameState): GameState {
  const f = state.finance!;
  if (f.loans.length === 0 && f.ventures.length === 0) return state;
  const countries: Record<string, Country> = copyTable(state.countries);
  const move = (id: string, amount: number) => {
    countries[id] = { ...countries[id], ...pay(countries[id], amount) };
  };
  const loans: Loan[] = [];
  const lost: [string, string][] = [];
  for (const l of f.loans) {
    if (broken(state, l.from, l.to)) {
      if (isHuman(state, l.from) && state.countries[l.from]) lost.push([l.from, tx`Alacak yandı: ${state.countries[l.to]?.name ?? l.to}`]);
      continue;
    }
    if (recovering(state.countries[l.to])) {
      loans.push({ ...l, due: l.due + 1 });
      continue;
    }
    const principal = l.left / Math.max(1, l.due - state.day + 1);
    const paid = principal + (l.left * l.rate) / YEAR;
    move(l.to, -paid);
    move(l.from, paid);
    if (l.left - principal > 1 && state.day < l.due) loans.push({ ...l, left: l.left - principal });
  }
  const ventures: Venture[] = [];
  for (const v of f.ventures) {
    const me = v.by ?? state.playerId;
    if (!me || broken(state, me, v.to) || isSanctioning(state, me, v.to) || isSanctioning(state, v.to, me)) {
      if (me) lost.push([me, tx`Tesis yitirildi: ${state.countries[v.to]?.name ?? v.to}`]);
      continue;
    }
    move(me, ventureIncome(state, v.cost, v.to, me) / YEAR);
    ventures.push(v);
  }
  let next = putFinance({ ...state, countries }, { loans, ventures: ventures.length === f.ventures.length ? f.ventures : ventures });
  for (const [id, text] of lost) next = logForPlayer(next, [id], text);
  return next;
}

/** Maliyenin günlük adımı. */
export function stepFinance(state: GameState): GameState {
  if (!state.finance) return state;
  const books: Record<string, Book> = {};
  let i = 0;
  for (const id in state.countries) if (state.finance.books[id]) {
    const due = (state.day + i++) % REFRESH_DAYS === 0;
    books[id] = isHuman(state, id) ? nextBook(state, id) : due ? nextBook(state, id, REFRESH_DAYS) : state.finance.books[id];
  }
  let next = flows(putFinance(state, { books }));
  if (state.day % MONTH === 0) next = takePulse(next);
  if (state.day % MONTH === 0) for (const me of humans(next)) next = auditProgram(next, me);
  return next;
}

/** Bütçeyi borcun kaldıracağı açığa yaklaştırır: önce sosyal harcama, halk huzursuzsa vergi. Bolluk halka ve altyapıya döner. */
function balance(state: GameState, id: string, score: number): GameState {
  const c = state.countries[id];
  const { social, program } = bookOf(state, id)!;
  const debt = c.debt / Math.max(c.gdp, 1);
  // Kasası boş devlet borçla yaşamaz: önce gelirini giderinin üstüne çıkarır
  const broke = c.treasury < RESERVE * 0.2 * c.gdp;
  const aim = broke ? -0.005 : program ? PROGRAM.deficit / 2 : debt > 0.9 ? 0.005 : debt > 0.6 ? 0.015 : 0.03;
  const gap = deficitShare(state, id) - aim;
  if (gap > 0.005) {
    const calm = c.stability > 45 && c.support > 45;
    if (social > 0.02 && (calm || score < 35)) return setSocial(state, id, social - (program || broke ? 0.01 : 0.005));
    return c.taxRate < 0.42 && (c.stability >= 40 || score < 35) ? setTaxRate(state, id, Math.min(0.42, c.taxRate + 0.01)) : state;
  }
  if (gap > -0.02) return state;
  if (c.support < 50 || c.stability < 55) return setSocial(state, id, social + 0.005);
  if (c.taxRate > 0.25) return setTaxRate(state, id, c.taxRate - 0.005);
  return c.spending.infrastructure < 0.06 ? setSpending(state, id, 'infrastructure', c.spending.infrastructure + 0.005) : setSocial(state, id, social + 0.005);
}

/** Yapay zekâ devletinin aylık mali kararı: önce bunalım, sonra para politikası, vergi düzeni ve dış kredi. */
export function financeAction(state: GameState, id: string, top: readonly string[]): GameState {
  const book = bookOf(state, id);
  if (!book || !state.countries[id]) return state;
  let next = auditProgram(state, id);
  const c = next.countries[id];
  const score = creditScore(next, id);
  next = balance(next, id, score);
  if (c.debt > 1.6 * c.gdp && score < 15 && restructureBlock(next, id) === null) return restructure(next, id);
  if (score < 35 && c.treasury === 0 && c.debt > 0.7 * c.gdp && programBlock(next, id) === null) return startProgram(next, id);
  if (stanceBlock(next, id) === null) {
    const { inflation, stance } = bookOf(next, id)!;
    const want = inflation > 9 ? 'tight' : inflation < 3.5 && c.unemployment > 9 ? 'loose' : inflation < 6 || stance !== 'tight' ? 'neutral' : 'tight';
    next = setStance(next, id, want);
  }
  if (mixBlock(next, id) === null) next = setMix(next, id, c.support < 38 ? 'wealth' : c.treasury === 0 ? 'consumption' : c.unemployment > 10 ? 'business' : 'balanced');
  // Kasası boşalan ama notu iyi olan devlet tahville nakit tutar
  if (c.treasury < RESERVE * c.gdp && score >= 55 && c.debt < 0.9 * c.gdp) next = sellBonds(next, id);
  return top.includes(id) ? foreignCredit(next, id, score) : next;
}

/** Büyük ve sağlam devlet, notu düşük bir dostuna borç verir. */
function foreignCredit(state: GameState, id: string, score: number): GameState {
  const { loans } = state.finance!;
  const c = state.countries[id];
  if (score < 65 || c.treasury < 0.002 * c.gdp || loans.length >= MAX_LOANS || loans.filter((l) => l.from === id).length >= 6) return state;
  let best: string | null = null;
  let worst = 55;
  for (const other in state.countries) {
    if (other === id || isHuman(state, other) || state.countries[other].gdp > c.gdp / 4 || getRelation(state, id, other) < 35 || isAtWar(state, id, other)) continue;
    if (loans.some((l) => l.from === id && l.to === other)) continue;
    const s = creditScore(state, other);
    if (s > 12 && s < worst) [best, worst] = [other, s];
  }
  return best ? adjustRelation(openLoan(state, id, best, loanAmount(state, id, best)), id, best, 5) : state;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numbers = (raw: unknown, state: GameState): Record<string, number> => Object.fromEntries(Object.entries(isRecord(raw) ? raw : {}).filter((e): e is [string, number] => Object.hasOwn(state.countries, e[0]) && isNumber(e[1])));

/** Kayıttan maliye; eski kayıtta bugünden kurulur, bozuk satır atılır. */
export function restoreFinance(raw: unknown, state: GameState): FinanceState | undefined {
  if (!state.personalities) return undefined;
  const fresh = createFinance(state, true);
  if (!isRecord(raw)) return fresh;
  const books = { ...fresh.books };
  const day = (v: unknown) => (isNumber(v) ? v : undefined);
  for (const [id, b] of Object.entries(isRecord(raw.books) ? raw.books : {})) {
    if (!books[id] || !isRecord(b) || !isNumber(b.inflation) || !isNumber(b.usual)) continue;
    const social = isNumber(b.social) ? clamp(b.social, 0, MAX_SOCIAL) : books[id].social;
    const p = b.program;
    const book: Book = {
      inflation: clamp(b.inflation, 0, MAX_INFLATION),
      usual: clamp(b.usual, 0, MAX_INFLATION),
      social,
      socialUsual: isNumber(b.socialUsual) ? b.socialUsual : social,
      stance: Object.hasOwn(STANCES, String(b.stance)) ? (b.stance as Book['stance']) : 'neutral',
      mix: Object.hasOwn(MIXES, String(b.mix)) ? (b.mix as Book['mix']) : 'balanced',
    };
    for (const key of ['stanceDay', 'mixDay', 'defaulted', 'bondDay', 'printDay', 'prints', 'programWait', 'rate'] as const) if (day(b[key]) !== undefined) book[key] = day(b[key]);
    if (isRecord(p) && isNumber(p.since) && isNumber(p.until)) book.program = { since: p.since, until: p.until };
    books[id] = book;
  }
  const live = (id: unknown): id is string => typeof id === 'string' && Object.hasOwn(state.countries, id);
  const list = (v: unknown) => (Array.isArray(v) ? v : []).filter(isRecord);
  const seen = new Set<unknown>();
  const sane = (l: Record<string, unknown>) => {
    if (!live(l.from) || !live(l.to) || l.from === l.to || ![l.id, l.amount, l.left, l.rate, l.since, l.due].every(isNumber) || seen.has(l.id)) return false;
    const { amount, left, rate } = l as unknown as Loan;
    if (left <= 0 || left > amount || amount > state.countries[l.from].gdp || rate < 0 || rate > 0.5) return false;
    seen.add(l.id);
    return true;
  };
  const loans = list(raw.loans).filter(sane) as unknown as Loan[];
  return {
    books,
    loans,
    ventures: list(raw.ventures).filter((v) => live(v.to) && GOOD_IDS.includes(v.good as never) && isNumber(v.cost) && v.cost >= 0 && isNumber(v.since)) as unknown as Venture[],
    gdp: { ...fresh.gdp, ...numbers(raw.gdp, state) },
    pulse: numbers(raw.pulse, state),
    spill: numbers(raw.spill, state),
    nextLoan: Math.max(isNumber(raw.nextLoan) ? raw.nextLoan : 1, ...loans.map((l) => l.id + 1)),
    crises: list(raw.crises).filter((x) => typeof x.id === 'string' && isNumber(x.day) && ['default', 'program', 'broken'].includes(String(x.kind))) as unknown as FinanceState['crises'],
  };
}
