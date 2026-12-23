import { hasTreaty } from '../sim/diplomacy/relations';
import { isAtWar } from '../sim/military/war';
import type { GameState, Reason, UnDraft, UnitedNations, UnKind, UnResult, UnVote } from '../sim/types';
import { causeOf, CONDEMN_CREDIBILITY, CONDEMN_THREAT, UN_KINDS, VETO_CREDIBILITY, VETO_RELATION, victimOf } from '../sim/un/agenda';
import { councilOf, draftOf, isPermanent, MONITORED_TRUCE_DAYS, nextVacancy, unOf, YEAR } from '../sim/un/council';
import { candidacyBlock, lobbyBlock, raiseBlock } from '../sim/un/player';
import { NEEDED, tally, voteOf, voteReasons } from '../sim/un/vote';
import { formatDate } from '../ui/format';
import { costChip } from './actionCards';
import type { Chip, IconId, Tone } from './indicators';

export const UN_ICONS: Record<UnKind, IconId> = { condemn: 'note', embargo: 'sanction', ceasefire: 'peace' };
const KINDS: readonly UnKind[] = ['condemn', 'embargo', 'ceasefire'];
/** Kabul edilen kararın hedefe etkisi. */
export const UN_EFFECTS: Record<UnKind, Chip[]> = {
  condemn: [{ icon: 'credibility', text: `−${CONDEMN_CREDIBILITY}`, tone: 'bad' }, { icon: 'threat', text: `+${CONDEMN_THREAT}`, tone: 'bad' }],
  embargo: [{ icon: 'sanction', text: 'evet diyenlerden', tone: 'bad' }],
  ceasefire: [{ icon: 'peace', text: `${MONITORED_TRUCE_DAYS / YEAR} yıl`, tone: 'good' }],
};
/** Oyuncunun vetosunun bedeli: itibarı ve getirenle mağdurun gönlü. */
export const VETO_COST: Chip[] = [{ icon: 'credibility', text: `−${VETO_CREDIBILITY}`, tone: 'bad' }, { icon: 'relation', text: String(VETO_RELATION).replace('-', '−'), tone: 'bad' }];
const MAX_REASONS = 3;
const MAX_TOPICS = 6;

export interface SeatView {
  id: string;
  name: string;
  permanent: boolean;
  mine: boolean;
  vote: UnVote | null; // masada tasarı yoksa boş
  reasons: Reason[]; // oyu en çok etkileyenler
  lobbied: 1 | -1 | null;
  lobby: { block: string | null; cost: Chip };
}

export interface UnView {
  seats: SeatView[];
  draft: {
    kind: UnKind;
    title: string;
    target: string;
    victim: string | null;
    by: string;
    days: number;
    yes: number;
    verdict: { tone: Tone; text: string };
    canVote: boolean;
    myVote: UnVote | null; // seçmediyse kendiliğinden sayılan oy
    veto: boolean; // oyuncunun hayırı vetodur
    vetoCosts: boolean; // kendini savunmayan veto itibar ve ilişki götürür
  } | null;
  topics: { target: string; victim: string | null; options: { kind: UnKind; block: string | null }[] }[];
  cost: Chip; // tasarı getirmenin bedeli
  membership: { text: string; canStand: boolean; block: string | null; cost: Chip };
  past: UnResult[];
}

const nameOf = (state: GameState, id: string) => state.countries[id]?.name ?? id;

function seatOf(state: GameState, draft: UnDraft | null, id: string): SeatView {
  const known = draft !== null && (id === state.playerId || id === draft.target || id === draft.by || id === draft.victim);
  return {
    id,
    name: nameOf(state, id),
    permanent: isPermanent(id),
    mine: id === state.playerId,
    vote: draft && voteOf(state, draft, id),
    reasons: draft && !known ? voteReasons(state, draft, id).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, MAX_REASONS) : [],
    lobbied: draft?.lobbied[id] ?? null,
    lobby: { block: lobbyBlock(state, id), cost: costChip(state, 'unLobby') },
  };
}

function verdictOf(state: GameState, draft: UnDraft): { yes: number; verdict: { tone: Tone; text: string } } {
  const t = tally(state, draft);
  const yes = t.yes.length;
  if (t.passes) return { yes, verdict: { tone: 'good', text: 'Geçiyor' } };
  if (t.vetoes.length > 0) return { yes, verdict: { tone: 'bad', text: `Veto: ${t.vetoes.map((id) => nameOf(state, id)).join(', ')}` } };
  return { yes, verdict: { tone: 'mid', text: `${NEEDED - yes} oy eksik` } };
}

/** Oyuncunun getirebileceği konular: ülke kartından gelinen, sonra kendisini ve müttefiklerini ilgilendirenler, sonra büyük ülkeler. */
function topicsOf(state: GameState, aimed?: string): UnView['topics'] {
  const me = state.playerId;
  if (!me || draftOf(state)) return [];
  const near = (id: string) => (id === aimed ? 3 : isAtWar(state, me, id) ? 2 : Object.values(state.wars).some((w) => w.attacker === id && hasTreaty(state, me, w.defender, 'alliance')) ? 1 : 0);
  return Object.keys(state.countries)
    .filter((id) => id !== me)
    .map((target) => ({ target, options: KINDS.filter((kind) => causeOf(state, target, kind) === null).map((kind) => ({ kind, block: raiseBlock(state, target, kind) })) }))
    .filter((t) => t.options.length > 0)
    .sort((a, b) => near(b.target) - near(a.target) || state.countries[b.target].gdp - state.countries[a.target].gdp)
    .slice(0, MAX_TOPICS)
    .map((t) => ({ ...t, victim: victimOf(state, t.target) }));
}

function membershipOf(state: GameState, un: UnitedNations): UnView['membership'] {
  const me = state.playerId!;
  const block = candidacyBlock(state);
  const vacancy = nextVacancy(state, me) ?? 0;
  const text = isPermanent(me)
    ? 'Daimî üyesin: hayır oyun vetodur'
    : un.elected[me]
      ? `Üyesin: ${formatDate(un.elected[me])} gününe dek`
      : un.candidate
        ? `Adaysın: seçim ${formatDate(vacancy)}`
        : block && !block.endsWith('eksik')
          ? `Üye değilsin · ${block}`
          : `Üye değilsin · ilk koltuk ${formatDate(vacancy)}`;
  return { text, canStand: !isPermanent(me) && !un.elected[me] && !un.candidate, block, cost: costChip(state, 'unCandidacy') };
}

/** Konsey penceresinin gösterdiği her şey. */
export function unView(state: GameState, aimed?: string): UnView {
  const un = unOf(state);
  const draft = draftOf(state);
  const me = state.playerId!;
  const settled = draft && [draft.target, draft.by, draft.victim].includes(me) && councilOf(state).includes(me) ? voteOf(state, draft, me) : null;
  return {
    seats: councilOf(state).map((id) => seatOf(state, draft, id)),
    draft: draft && {
      kind: draft.kind,
      title: UN_KINDS[draft.kind],
      target: draft.target,
      victim: draft.victim,
      by: draft.by,
      days: Math.max(0, draft.voteDay - state.day),
      ...verdictOf(state, draft),
      canVote: councilOf(state).includes(me),
      myVote: draft.myVote ?? settled,
      veto: isPermanent(me),
      vetoCosts: isPermanent(me) && draft.target !== me,
    },
    topics: topicsOf(state, aimed),
    cost: costChip(state, 'unRaise'),
    membership: membershipOf(state, un),
    past: un.past,
  };
}

/** Masadaki tasarı oyuncudan ne bekliyor: oy, kulis ya da hiçbiri. */
export function councilCall(state: GameState): { kind: 'vote' | 'accused' | 'victim' | 'ally'; draft: UnDraft } | null {
  const draft = draftOf(state);
  const me = state.playerId;
  if (!draft || !me) return null;
  if (draft.target === me) return { kind: 'accused', draft };
  if (draft.victim === me) return { kind: 'victim', draft };
  if (councilOf(state).includes(me) && !draft.myVote && draft.by !== me) return { kind: 'vote', draft };
  if ([draft.target, draft.victim].some((id) => id && hasTreaty(state, me, id, 'alliance')) && draft.by !== me && Object.keys(draft.lobbied).length === 0 && !draft.myVote) return { kind: 'ally', draft };
  return null;
}
