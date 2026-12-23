import { concerns, electionsOf, GRATITUDE, gratitude, GRUDGE, holdsElections, neededShare, SMALL_THANKS, SWING } from '../sim/elections/engine';
import { BROKEN, CAMPAIGN_DAYS, callBlock, endorseBlock, HELD_DAYS, KEPT, promiseBlock, promiseChoices, PROMISES, type PromiseChoice } from '../sim/elections/player';
import { getRelation } from '../sim/diplomacy/relations';
import { PERSONALITIES, personalityOf } from '../sim/personality';
import type { Country, ElectionResult, GameState, PromiseKind } from '../sim/types';
import { costChip } from './actionCards';
import type { Chip, IconId, Tone } from './indicators';
import type { GameNotice } from './notifications';

const MAX_WORLD = 8;
export const PROMISE_ICONS: Record<PromiseKind, IconId> = { peace: 'peace', debt: 'credit', tax: 'money', works: 'jobs', health: 'aid' };

export interface PollView {
  share: number; // iktidarın bugünkü oyu
  needed: number;
  tone: Tone;
  word: string;
}

export interface PromiseView {
  kind: PromiseKind;
  icon: IconId;
  name: string;
  from: string;
  goal: string;
}

export interface MadePromiseView extends PromiseView {
  now: string;
  status: { tone: Tone; text: string };
  left: number | null; // hesabın sorulacağı güne kalan
}

export interface WorldElection {
  id: string;
  name: string;
  days: number;
  postponed: boolean;
  poll: PollView;
  temper: string; // bugünkü hükümetin tutumu
  relation: number;
  backed: 1 | -1 | null;
  block: string | null;
}

export interface ElectionsView {
  mine: { days: number; postponed: boolean; poll: PollView } | null; // rejimde seçim yoksa boş
  promise: { options: PromiseView[]; block: string | null; made: MadePromiseView | null };
  call: { block: string | null; cost: Chip };
  world: WorldElection[];
  cost: Chip; // taraf tutmanın bedeli
  past: ElectionResult[];
}

const signed = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`;
const gain = (icon: IconId, n: number): Chip => ({ icon, text: signed(n), tone: n < 0 ? 'bad' : 'good' });
export const KEPT_CHIPS: Chip[] = [gain('people', KEPT.support), gain('stability', KEPT.stability)];
export const BROKEN_CHIPS: Chip[] = [gain('people', BROKEN.support), gain('stability', BROKEN.stability)];
export const SIDE_CHIPS = { won: gain('relation', GRATITUDE), easy: gain('relation', SMALL_THANKS), lost: gain('relation', GRUDGE) };

/** Yazılan oy: kaybedilen seçim yuvarlanınca eşiğe ulaşmış görünmez. */
export const shownShare = ({ share, needed, won }: Pick<ElectionResult, 'share' | 'needed' | 'won'>): number => (won ? Math.round(share) : Math.min(Math.round(share), needed - 1));

/** Anket: sandıktaki en büyük sapma bile sonucu değiştirmiyorsa önde ya da geride. */
export function pollOf({ support, regime }: Pick<Country, 'support' | 'regime'>): PollView {
  const needed = neededShare(regime);
  const [tone, word]: [Tone, string] = support - SWING >= needed ? ['good', 'Önde'] : support + SWING < needed ? ['bad', 'Geride'] : ['mid', 'Başa baş'];
  return { share: support, needed, tone, word };
}

const amount = (kind: PromiseKind, x: number): string => (kind === 'peace' ? (x === 0 ? 'barış' : `${x} savaş`) : `%${(x * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`);
const viewOf = ({ kind, from, goal }: PromiseChoice): PromiseView => ({ kind, icon: PROMISE_ICONS[kind], name: PROMISES[kind].name, from: amount(kind, from), goal: amount(kind, goal) });

/** Verilmiş söz: bugünkü değer ve hesap gününe dek durumu. */
export function promiseView(state: GameState): MadePromiseView | null {
  const p = state.elections?.promise;
  const me = state.countries[state.playerId ?? ''];
  if (!p || !me) return null;
  const now = amount(p.kind, PROMISES[p.kind].measure(state, me));
  if (p.due === null) return { ...viewOf(p), now, status: { tone: 'mid', text: 'seçimden sonra sayılır' }, left: null };
  const start = p.due - HELD_DAYS; // en geç bugün tutulmaya başlanmalı
  const [tone, text]: [Tone, string] =
    p.met !== undefined && p.met <= start ? ['good', 'tutuluyor'] : p.met === undefined && state.day < start ? ['mid', `${start - state.day} gün içinde başla`] : ['bad', 'geç kalındı'];
  return { ...viewOf(p), now, status: { tone, text }, left: p.due - state.day };
}

/** Kampanyası süren, sandığa gidebilen ülke. */
function campaigns(state: GameState, id: string): boolean {
  const { nextElection } = state.countries[id];
  return nextElection !== null && nextElection >= state.day && nextElection - state.day <= CAMPAIGN_DAYS && holdsElections(state, id);
}

/** Seçimine 180 günden az kalan yabancı ülke; tutumsuz dünyada hiçbiri. */
export const nearElection = (state: GameState, id: string): boolean => !!state.personalities && id !== state.playerId && id in state.countries && campaigns(state, id);

function worldOf(state: GameState, aimed?: string): WorldElection[] {
  const { countries, playerId } = state;
  const backed = electionsOf(state).backed;
  const near = Object.keys(countries).filter((id) => id !== aimed && nearElection(state, id));
  const borders = new Set(state.neighbors[playerId!] ?? []);
  // Önce taraf tutulanlar ve komşular, sonra müttefikler ve büyükler
  const weight = new Map(near.map((id) => [id, (backed[id] || borders.has(id) ? 2e18 : concerns(state, id) ? 1e18 : 0) + countries[id].gdp]));
  const picked = near.sort((a, b) => weight.get(b)! - weight.get(a)! || (a < b ? -1 : 1)).slice(0, MAX_WORLD);
  if (aimed && aimed !== playerId && countries[aimed]?.nextElection != null) picked.push(aimed);
  return picked
    .map((id): WorldElection => ({
      id,
      name: countries[id].name,
      days: Math.max(0, countries[id].nextElection! - state.day),
      postponed: !holdsElections(state, id),
      poll: pollOf(countries[id]),
      temper: PERSONALITIES[personalityOf(state, id)].name,
      relation: getRelation(state, playerId!, id),
      backed: backed[id]?.side ?? null,
      block: endorseBlock(state, id),
    }))
    .sort((a, b) => a.days - b.days || (a.id < b.id ? -1 : 1));
}

/** Seçimler penceresi. `aimed`: ülke kartından gelindiyse listede hep yer alacak ülke. */
export function electionsView(state: GameState, aimed?: string): ElectionsView {
  const me = state.countries[state.playerId!];
  return {
    mine: me && me.nextElection !== null ? { days: Math.max(0, me.nextElection - state.day), postponed: !holdsElections(state, me.id), poll: pollOf(me) } : null,
    promise: { options: promiseChoices(state).map(viewOf), block: promiseBlock(state), made: promiseView(state) },
    call: { block: callBlock(state), cost: costChip(state, 'callElection') },
    world: worldOf(state, aimed),
    cost: costChip(state, 'endorse'),
    past: electionsOf(state).past,
  };
}

/** Diplomasi panelindeki satır: önce kendi yakın seçimin, sonra seni ilgilendiren en yakını. */
export function headline(state: GameState): { id: string; days: number; call: boolean } | null {
  const me = state.playerId;
  if (!me || !state.countries[me] || !state.personalities) return null;
  const at = (id: string) => state.countries[id].nextElection! - state.day;
  if (campaigns(state, me)) return { id: me, days: at(me), call: promiseBlock(state) === null };
  const [id] = Object.keys(state.countries)
    .filter((x) => nearElection(state, x))
    .sort((a, b) => at(a) - at(b))
    .filter((x) => concerns(state, x));
  return id ? { id, days: at(id), call: false } : null;
}

/** İki durum arasında sonuçlanan, oyuncuyu ilgilendiren seçimler. */
function freshResults(prev: GameState, next: GameState): ElectionResult[] {
  if (prev.elections === next.elections || !next.elections) return [];
  const known = new Set(prev.elections?.past.map((r) => `${r.id}@${r.day}`));
  return next.elections.past.filter((r) => !known.has(`${r.id}@${r.day}`));
}

/** Oyuncunun yeni sonuçlanan seçimi: seçim gecesi penceresi açılır. */
export const freshElection = (prev: GameState, next: GameState): ElectionResult | null => freshResults(prev, next).find((r) => r.id === next.playerId) ?? null;

/** Yabancı seçim sonuçları ve seçim sözünün hesabı. */
export function electionNotices(prev: GameState, next: GameState): GameNotice[] {
  const out: GameNotice[] = [];
  for (const r of freshResults(prev, next)) {
    if (r.id === next.playerId || (r.won && !r.backed)) continue;
    const pleased = r.backed ? (r.backed === 1) === r.won : null;
    const text = [
      ...(r.temper ? [`Yeni hükümet: ${PERSONALITIES[r.temper].name.toLocaleLowerCase('tr')}.`] : []),
      ...(pleased === null ? [] : [pleased ? `Tuttuğun taraf kazandı: ilişki ${signed(gratitude(r))}.` : `Tuttuğun taraf kaybetti: ilişki ${signed(GRUDGE)}.`]),
    ].join(' ');
    out.push({
      id: `election-${r.id}@${r.day}`,
      tone: pleased === null ? 'info' : pleased ? 'good' : 'alert',
      title: `${next.countries[r.id]?.name ?? r.id}: ${r.won ? 'iktidar kaldı' : 'iktidar değişti'}`,
      text,
      ...(next.countries[r.id] ? { countryId: r.id } : {}),
    });
  }
  const kept = next.elections?.kept;
  if (kept && kept.day !== prev.elections?.kept?.day) {
    const { support, stability } = kept.ok ? KEPT : BROKEN;
    out.push({
      id: `promise@${kept.day}`,
      tone: kept.ok ? 'good' : 'alert',
      title: kept.ok ? 'Sözünü tuttun' : 'Sözünü tutmadın',
      text: `“${PROMISES[kept.kind].name}”: destek ${signed(support)}, istikrar ${signed(stability)}.`,
    });
  }
  return out;
}
