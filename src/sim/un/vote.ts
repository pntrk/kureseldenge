import { NON_MEMBERS } from '../../data/un2025';
import { getRelation, hasTreaty, isGuaranteeing, isSanctioning } from '../diplomacy/relations';
import { isAtWar } from '../military/war';
import { personalityOf } from '../personality';
import type { GameState, Reason, UnDraft, UnKind, UnVote } from '../types';
import { councilOf, isPermanent } from './council';
import { isHuman } from '../seats';
import { tx } from '../../i18n';

export const NEEDED = 9; // kararın kabulü için gereken evet
const YES = 15;
const NO = -15;
const VETO = -45; // daimî üye yalnız bu kadar karşıysa hayır der: hayırı vetodur
const LOBBY = 30;

const BASE: Record<UnKind, number> = { condemn: 10, embargo: 5, ceasefire: 25 };

/** İttifak antlaşması ya da ortak savunma bloğu. */
export const allied = (state: GameState, a: string, b: string): boolean =>
  hasTreaty(state, a, b, 'alliance') || Object.values(state.blocs ?? {}).some((x) => x.kind === 'defense' && x.members.includes(a) && x.members.includes(b));
const protects = (state: GameState, member: string, id: string) => allied(state, member, id) || isGuaranteeing(state, member, id) || state.countries[id]?.overlordId === member;

/** Üyenin tasarıya bakışı; toplamı artıysa evete, eksiyse hayıra yakındır. */
export function voteReasons(state: GameState, draft: UnDraft, member: string): Reason[] {
  const { kind, target, victim, by } = draft;
  const lobbied = draft.lobbied[member] ?? 0;
  const temper = personalityOf(state, member);
  const all: Reason[] = [
    { label: tx('Kararın türü'), amount: BASE[kind] },
    { label: tx('Hedefle ilişki'), amount: -0.5 * getRelation(state, member, target) },
    { label: tx('Hedefin koruyucusu'), amount: protects(state, member, target) ? -50 : 0 },
    { label: tx('Hedefin tehdidi'), amount: 0.3 * (state.countries[target].threat ?? 0) },
    { label: tx('Hedefe yaptırımda'), amount: isSanctioning(state, member, target) ? 15 : 0 },
    { label: tx('Hedefle savaşta'), amount: isAtWar(state, member, target) ? 50 : 0 },
    { label: tx('Mağdurla ilişki'), amount: victim && member !== victim ? 0.3 * getRelation(state, member, victim) : 0 },
    { label: tx('Mağdurun koruyucusu'), amount: victim && protects(state, member, victim) ? 20 : 0 },
    { label: tx('Getirenle ilişki'), amount: member !== by ? 0.15 * getRelation(state, member, by) : 0 },
    { label: tx('Barışsever'), amount: kind === 'ceasefire' && temper === 'pacifist' ? 10 : 0 },
    { label: tx('Ticareti düşünüyor'), amount: kind === 'embargo' && temper === 'mercantile' ? -10 : 0 },
    { label: tx('Kulis'), amount: lobbied * (isPermanent(member) ? LOBBY / 2 : LOBBY) },
  ];
  return all.filter((r) => Math.abs(r.amount) >= 0.5);
}

/** Üyenin oyu. Hedef hayır, mağdur ve getiren evet der; oyuncunun seçtiği oy bunların önündedir, seçmediyse çekimserdir. */
export function voteOf(state: GameState, draft: UnDraft, member: string): UnVote {
  if (member === state.playerId && draft.myVote) return draft.myVote;
  if (draft.votes?.[member] && isHuman(state, member)) return draft.votes[member];
  if (member === draft.target) return 'no';
  if (member === draft.by || member === draft.victim) return 'yes';
  if (isHuman(state, member)) return 'abstain';
  const score = voteReasons(state, draft, member).reduce((sum, r) => sum + r.amount, 0);
  return score >= YES ? 'yes' : score <= (isPermanent(member) ? VETO : NO) ? 'no' : 'abstain';
}

export interface Tally {
  yes: string[];
  no: string[];
  abstain: string[];
  vetoes: string[];
  passes: boolean;
}

export function tally(state: GameState, draft: UnDraft): Tally {
  const votes: Record<UnVote, string[]> = { yes: [], no: [], abstain: [] };
  for (const member of councilOf(state)) votes[voteOf(state, draft, member)].push(member);
  const vetoes = votes.no.filter(isPermanent);
  return { ...votes, vetoes, passes: vetoes.length === 0 && votes.yes.length >= NEEDED };
}

/** Veto edilen tasarının Genel Kurul oylaması: her üye bir oy, geçerli oyların üçte ikisi gerekir. Kulis Konsey üyelerine yapıldığı için burada da sayılır. */
export function assemblyTally(state: GameState, draft: UnDraft): { yes: number; no: number; abstain: number; passed: boolean } {
  const count: Record<UnVote, number> = { yes: 0, no: 0, abstain: 0 };
  for (const id in state.countries) {
    if (NON_MEMBERS.has(id)) continue;
    const score = isHuman(state, id) || id === draft.target || id === draft.by || id === draft.victim ? null : voteReasons(state, draft, id).reduce((sum, r) => sum + r.amount, 0);
    count[score === null ? voteOf(state, draft, id) : score >= YES ? 'yes' : score <= NO ? 'no' : 'abstain']++;
  }
  return { ...count, passed: count.yes > 0 && count.yes >= 2 * count.no };
}
