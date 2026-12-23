import { isAtWar } from '../sim/military/war';
import { bookOf, creditGrade, creditReasons, creditScore, deficitShare, inflationReasons, inflationTarget, MIXES, paidRate, STANCES } from '../sim/finance/books';
import { BOND, bondBlock, forgiveBlock, mixBlock, PRINT, printBlock, printJump, PROGRAM, programBlock, repayAmount, repayBlock, RESTRUCTURE, restructureBlock, stanceBlock, VENTURE, ventureIncome } from '../sim/finance/moves';
import { linkWeights } from '../sim/finance/step';
import type { GameState, GoodId, MoneyStance, Reason, TaxMix } from '../sim/types';
import { formatDecimal, formatMoneyShort } from '../ui/format';
import type { Chip, IconId, Tone } from './indicators';
import type { GameNotice } from './notifications';

const CHIP_NONE: Chip[] = [];
const PARTNERS = 6;
const NOTED_LINK = 0.01; // haber olacak kadar güçlü bağ
const BIG_ECONOMY = 8e11;

export interface Gauge {
  tone: Tone;
  value: string;
  note: string;
  fill: number; // 0–1
}
export interface Choice<K extends string> {
  id: K;
  name: string;
  chips: Chip[];
  on: boolean;
}
export type MoveId = 'bonds' | 'repay' | 'print' | 'program' | 'restructure';
export interface Move {
  id: MoveId;
  icon: IconId;
  name: string;
  amount: string;
  chips: Chip[];
  block: string | null;
  risky: boolean; // iki dokunuş ister
  hint: string;
}
export interface LoanView {
  id: number;
  other: string;
  mine: boolean; // alacaklı oyuncu
  left: string;
  rate: string;
  years: string;
  payable: boolean;
  block: string | null; // alacağı silmenin engeli
}
export interface FinanceView {
  grade: Gauge;
  inflation: Gauge;
  budget: Gauge;
  why: { grade: Reason[]; inflation: Reason[] };
  stance: { options: Choice<MoneyStance>[]; block: string | null };
  mix: { options: Choice<TaxMix>[]; block: string | null };
  moves: Move[];
  program: { left: number; limit: string; now: string; ok: boolean } | null;
  spill: number; // ortaklardan yansıyan yıllık büyüme
  partners: { id: string; share: number; pulse: number; defaulted: boolean }[];
  loans: LoanView[];
  ventures: { to: string; good: GoodId; income: string }[];
}

const chip = (icon: IconId, text: string, good: boolean): Chip => ({ icon, text, tone: good ? 'good' : 'bad' });
const percent = (x: number, digits = 1): string => `%${digits ? formatDecimal(Math.round(x * 1000) / 10).replace(/,00$/, '').replace(/(,\d)0$/, '$1') : Math.round(x * 100)}`;
export const signedPercent = (x: number): string => (Math.abs(x) < 0.0005 ? '%0' : `${x < 0 ? '−' : '+'}${percent(Math.abs(x))}`);
export const plainPercent = (x: number): string => percent(x);

export const inflationTone = (x: number): Tone => (x > 15 ? 'bad' : x > 7 || x < 1 ? 'mid' : 'good');
export const gradeTone = (score: number): Tone => (score >= 65 ? 'good' : score >= 45 ? 'mid' : 'bad');

const STANCE_CHIPS: Record<MoneyStance, Chip[]> = {
  loose: [chip('growth', '▲', true), chip('jobs', '▲', true), chip('inflation', '▲', false)],
  neutral: CHIP_NONE,
  tight: [chip('inflation', '▼▼', true), chip('growth', '▼', false), chip('jobs', '▼', false)],
};
const MIX_CHIPS: Record<TaxMix, Chip[]> = {
  balanced: CHIP_NONE,
  consumption: [chip('money', '+%8', true), chip('people', '−5', false), chip('inflation', '▲', false)],
  wealth: [chip('people', '+5', true), chip('money', '+%3', true), chip('growth', '▼', false)],
  business: [chip('growth', '▲', true), chip('jobs', '▲', true), chip('money', '−%7', false)],
};

/** Ülkenin notu, enflasyonu ve bütçesi; ekonomi panelindeki özet de buradan gelir. */
export function financeGauges(state: GameState, id: string): Pick<FinanceView, 'grade' | 'inflation' | 'budget'> | null {
  const book = bookOf(state, id);
  if (!book || !state.countries[id]) return null;
  const score = creditScore(state, id);
  const target = inflationTarget(state, id);
  const deficit = deficitShare(state, id);
  const way = Math.abs(target - book.inflation) < 0.5 ? '' : target > book.inflation ? ' ▲' : ' ▼';
  return {
    grade: { tone: gradeTone(score), value: creditGrade(score), note: `faiz ${percent(paidRate(state, id))}`, fill: score / 100 },
    inflation: { tone: inflationTone(book.inflation), value: `%${Math.round(book.inflation)}${way}`, note: `gidişat %${Math.round(target)}`, fill: book.inflation / 40 },
    budget: { tone: deficit > 0.04 ? 'bad' : deficit > 0.015 ? 'mid' : 'good', value: signedPercent(-deficit), note: deficit > 0 ? 'açık' : 'fazla', fill: 0.5 - deficit * 5 },
  };
}

export function financeView(state: GameState): FinanceView | null {
  const id = state.playerId;
  const gauges = id ? financeGauges(state, id) : null;
  if (!id || !gauges) return null;
  const c = state.countries[id];
  const book = bookOf(state, id)!;
  const f = state.finance!;
  const move = (m: MoveId, icon: IconId, name: string, amount: number | null, chips: Chip[], block: string | null, hint: string, risky = false): Move => ({ id: m, icon, name, amount: amount === null ? '' : formatMoneyShort(amount), chips, block, risky, hint });
  const weights = linkWeights(state)[id] ?? {};
  const deficit = deficitShare(state, id);
  return {
    ...gauges,
    why: { grade: creditReasons(state, id), inflation: inflationReasons(state, id) },
    stance: { options: (['loose', 'neutral', 'tight'] as const).map((k) => ({ id: k, name: STANCES[k].name, chips: STANCE_CHIPS[k], on: book.stance === k })), block: stanceBlock(state, id) },
    mix: { options: (['balanced', 'consumption', 'wealth', 'business'] as const).map((k) => ({ id: k, name: MIXES[k].name, chips: MIX_CHIPS[k], on: book.mix === k })), block: mixBlock(state, id) },
    moves: [
      move('bonds', 'money', 'Tahvil sat', c.gdp * BOND.share, [chip('credit', '+%2', false)], bondBlock(state, id), 'Peşin para gelir, aynı tutar borca yazılır'),
      move('repay', 'credit', 'Borç öde', repayAmount(c), [chip('credit', '▼', true)], repayBlock(state, id), 'Hazineden öder, faiz yükü iner'),
      move('print', 'inflation', 'Para bas', c.gdp * PRINT.share, [chip('inflation', `+${printJump(state, id)}`, false), chip('credibility', `−${PRINT.credibility}`, false)], printBlock(state, id), 'Borçsuz para; enflasyon hemen sıçrar, her tekrarda daha çok', true),
      move('program', 'council', 'IMF programı', c.gdp * PROGRAM.share, [chip('credit', 'faiz ≤%4', true), chip('people', '−5', false)], programBlock(state, id), `İki yıl ucuz para; ${PROGRAM.grace} gün sonra bütçe açığı %${PROGRAM.deficit * 100} sınırını aşarsa bozulur, üç yıl yenilenmez`, true),
      move('restructure', 'sanction', 'Yapılandır', c.debt * RESTRUCTURE.cut, [chip('credit', `−%${RESTRUCTURE.cut * 100}`, true), chip('stability', `−${RESTRUCTURE.stability}`, false), chip('credibility', `−${RESTRUCTURE.credibility}`, false)], restructureBlock(state, id), 'Borcun bir bölümü silinir; beş yıl notun düşük kalır', true),
    ],
    program: book.program ? { left: book.program.until - state.day, limit: percent(PROGRAM.deficit), now: signedPercent(-deficit), ok: deficit <= PROGRAM.deficit } : null,
    spill: f.spill[id] ?? 0,
    partners: Object.keys(weights)
      .filter((x) => state.countries[x])
      .sort((a, b) => weights[b] - weights[a] || (a < b ? -1 : 1))
      .slice(0, PARTNERS)
      .map((x) => ({ id: x, share: weights[x], pulse: f.pulse[x] ?? 0, defaulted: recentDefault(state, x) })),
    loans: f.loans
      .filter((l) => l.from === id || l.to === id)
      .map((l) => ({ id: l.id, other: l.from === id ? l.to : l.from, mine: l.from === id, left: formatMoneyShort(l.left), rate: percent(l.rate), years: `${Math.max(1, Math.ceil((l.due - state.day) / 365))} yıl`, payable: l.to === id && c.treasury >= l.left, block: l.from === id ? forgiveBlock(state, l.id) : null })),
    ventures: f.ventures.map((v) => ({ to: v.to, good: v.good, income: `+${formatMoneyShort(ventureIncome(state, v.cost, v.to))}/yıl` })),
  };
}

export const recentDefault = (state: GameState, id: string): boolean => {
  const day = bookOf(state, id)?.defaulted;
  return day !== undefined && state.day - day < 365;
};

/** Ülke kartının mali satırları. */
export function financeRows(state: GameState, id: string): [string, string][] {
  const book = bookOf(state, id);
  if (!book) return [];
  return [
    ['Kredi notu', `${creditGrade(creditScore(state, id))} · faiz ${percent(paidRate(state, id))}${book.program ? ' · IMF' : recentDefault(state, id) ? ' · temerrüt' : ''}`],
    ['Enflasyon', `%${Math.round(book.inflation)}`],
  ];
}

export const LOAN_CHIPS = { lend: [chip('money', 'faiz', true)], ask: [chip('money', '▲', true)], venture: [chip('money', `%${VENTURE.yield * 100}/yıl`, true), chip('relation', `+${VENTURE.relation}`, true)] };

/** Seni ilgilendiren mali haberler: ortağının ya da büyük bir ekonominin temerrüdü, yanan alacak, bozulan program. */
export function financeNotices(prev: GameState, next: GameState): GameNotice[] {
  const me = next.playerId;
  if (!me || !prev.finance || !next.finance || prev.finance === next.finance) return [];
  const out: GameNotice[] = [];
  const known = new Set(prev.finance.crises);
  const fresh = next.finance.crises.filter((x) => !known.has(x));
  const weights = fresh.some((x) => x.kind === 'default') ? (linkWeights(next)[me] ?? {}) : {};
  for (const x of fresh) {
    const name = next.countries[x.id]?.name ?? x.id;
    if (x.id === me) {
      if (x.kind === 'broken') out.push({ id: `imf-broken@${x.day}`, tone: 'alert', title: 'IMF programı bozuldu', text: 'Bütçe açığı sınırı aşıldı: ucuz faiz bitti, itibarın düştü.' });
      continue;
    }
    const link = weights[x.id] ?? 0;
    if (x.kind !== 'default' || !next.countries[x.id] || (link < NOTED_LINK && next.countries[x.id].gdp < BIG_ECONOMY)) continue;
    out.push({ id: `default-${x.id}@${x.day}`, tone: 'alert', title: `${name} iflas etti`, text: link >= NOTED_LINK ? 'Ticaret ortağın: büyümen bir yıl bundan etkilenir.' : 'Borcunu ödeyemedi.', countryId: x.id });
  }
  for (const l of prev.finance.loans) {
    if (l.from !== me || next.finance.loans.some((x) => x.id === l.id)) continue;
    const burnt = !next.countries[l.to] || isAtWar(next, me, l.to) || fresh.some((x) => x.id === l.to && x.kind === 'default');
    if (burnt) out.push({ id: `loan-${l.id}`, tone: 'alert', title: 'Alacağın yandı', text: `${prev.countries[l.to]?.name ?? l.to}: ${formatMoneyShort(l.left)} geri gelmeyecek.`, ...(next.countries[l.to] ? { countryId: l.to } : {}) });
  }
  for (const v of prev.finance.ventures) {
    if (next.finance.ventures.some((x) => x.to === v.to)) continue;
    out.push({ id: `venture-${v.to}@${next.day}`, tone: 'alert', title: 'Ortak tesisin yitirildi', text: `${prev.countries[v.to]?.name ?? v.to}: ${!next.countries[v.to] ? 'ülke artık yok' : isAtWar(next, me, v.to) ? 'savaş' : 'yaptırım'}.`, ...(next.countries[v.to] ? { countryId: v.to } : {}) });
  }
  return out;
}
