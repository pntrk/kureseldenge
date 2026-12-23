import { isSlowed, PROGRAM_SHARE, programBlock, programKnown, programYears, SANCTIONED } from '../sim/nuclear/program';
import { isArmed, shieldOf, warheadsOf, type Shield } from '../sim/nuclear/shield';
import { nextRedLine } from '../sim/nuclear/standoff';
import { warKey } from '../sim/military/war';
import type { GameState } from '../sim/types';
import type { Chip } from './indicators';

const count = (n: number) => n.toLocaleString('tr-TR');
const percent = (x: number) => `%${Math.floor(x * 100)}`;

/** Ülkenin nükleer durumu tek rozette; `by` şemsiyesini açan ülkedir. */
export interface ShieldBadge extends Chip {
  by: string | null;
  label: string;
}

/** Bilinen durum: silah, bilinen program, şemsiye. Gizli program hiçbir şey göstermez. */
export function shieldBadge(state: GameState, id: string): ShieldBadge | null {
  if (!state.nuclear || !state.countries[id]) return null;
  if (isArmed(state, id)) {
    const n = count(warheadsOf(state, id));
    return { icon: 'nuclear', text: n, by: null, tone: 'bad', label: `Nükleer güç: yaklaşık ${n} başlık` };
  }
  if (programKnown(state, id)) {
    const text = percent(state.nuclear.programs[id].progress);
    return { icon: 'nuclear', text, by: null, tone: 'plain', label: `Nükleer program: ${text}` };
  }
  const shield = shieldOf(state, id);
  return shield ? { icon: 'guarantee', text: '', by: shield.by, tone: 'plain', label: `${state.countries[shield.by].name} ülkesinin nükleer şemsiyesi altında` } : null;
}

export interface DeterrenceView {
  shield: Shield | null;
  warheads: number;
  program: { progress: number; known: boolean; stalled: boolean; slowed: boolean; yearsLeft: number } | null;
  block: string | null; // program başlatmayı engelleyen neden
  years: number;
  yearlyCost: number;
}

/** Oyuncunun caydırıcılığı ve programı; nükleer kural olmayan dünyada yok. */
export function deterrenceView(state: GameState): DeterrenceView | null {
  const me = state.playerId ? state.countries[state.playerId] : undefined;
  if (!me || !state.nuclear) return null;
  const p = state.nuclear.programs[me.id];
  const years = programYears(me);
  const yearlyCost = me.gdp * PROGRAM_SHARE;
  const slowed = isSlowed(state, me.id);
  return {
    shield: shieldOf(state, me.id),
    warheads: warheadsOf(state, me.id),
    program: p ? { progress: p.progress, known: Boolean(p.known), stalled: me.treasury < yearlyCost / 365, slowed, yearsLeft: Math.round((((1 - p.progress) * years) / (slowed ? SANCTIONED : 1)) * 10) / 10 } : null,
    block: programBlock(state, me.id),
    years: Math.round(years * 10) / 10,
    yearlyCost,
  };
}

/** Caydırıcılık karosunun tek satırı. */
export function deterrenceNote(state: GameState, v: DeterrenceView): string {
  if (v.shield?.own) return `Nükleer güç · ${count(v.warheads)}`;
  if (v.program) return `Program ${percent(v.program.progress)}`;
  return v.shield ? `${state.countries[v.shield.by].name} şemsiyesi` : 'Kalkanın yok';
}

/** Barış masasında istenebilecekler; nükleer güce karşı ilhak ve uydu hiç, silahsızlandırma son çizgiye kadar kapalıdır. */
export function tableTerms(state: GameState, enemy: string, won: boolean): string {
  if (!isArmed(state, enemy)) return won ? 'İlhak, uydu devlet, tazminat ya da silahsızlandırma isteyebilirsin.' : 'Tazminat ya da silahsızlandırma isteyebilirsin.';
  const war = state.wars[warKey(state.playerId!, enemy)];
  return war && nextRedLine(state, war, enemy) === null ? 'Silahsızlandırıp nükleer silahını alabilir ya da tazminat isteyebilirsin.' : 'Tazminat isteyebilirsin; silahsızlandırma son kırmızı çizgiden sonra açılır.';
}
