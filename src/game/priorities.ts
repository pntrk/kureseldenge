import { getRelation } from '../sim/diplomacy/relations';
import { evaluateProposal } from '../sim/diplomacy/treaties';
import { PRIORITIES } from '../sim/priorities/catalog';
import { priorityProgress, swapBlock } from '../sim/priorities/engine';
import { GOODS } from '../sim/trade/goods';
import type { GameState, Priority, PriorityKind, TreatyType } from '../sim/types';
import type { AdviceAction } from './advisor';
import type { Chip, IconId } from './indicators';

export interface PriorityView {
  kind: PriorityKind;
  icon: IconId;
  name: string;
  flag: string | null; // ilgili ülke
  good: string | null; // ilgili mal
  progress: number; // 0–1
  now: string;
  goal: string | null; // var–yok türünde boş
  reward: Chip[];
  swap: string | null; // değiştirilemiyorsa nedeni
}

type Look = { icon: IconId; format?(v: number): string; unit?: string; state?: string };

const percent = (v: number) => `%${Math.round(v * 100)}`;
const plain = (v: number) => String(Math.round(v)).replace('-', '−');
const count = (unit: string) => (v: number) => `${Math.round(v)} ${unit}`;
const tab = (id: 'economy' | 'diplomacy' | 'military' | 'tech'): AdviceAction => ({ kind: 'tab', tab: id });
const supply: AdviceAction = { kind: 'trade', tab: 'supply' };

const LOOKS: Record<PriorityKind, Look> = {
  endWar: { icon: 'peace', state: 'Savaş sürüyor' },
  sanctions: { icon: 'sanction', format: count('ülke') },
  mend: { icon: 'relation', unit: 'İlişki', format: plain },
  befriend: { icon: 'relation', unit: 'İlişki', format: plain },
  partners: { icon: 'trade', format: count('ortak') },
  council: { icon: 'council', state: 'Üye değilsin' },
  debt: { icon: 'money', unit: 'Borç', format: percent },
  diversify: { icon: 'supply', unit: 'Payı', format: percent },
  science: { icon: 'tech', format: count('teknoloji') },
  rank: { icon: 'growth', unit: 'Oran', format: percent },
  army: { icon: 'army', unit: 'Oran', format: percent },
  shield: { icon: 'nuclear', state: 'Kalkanın yok' },
  ally: { icon: 'alliance', state: 'Müttefikin yok' },
  reserve: { icon: 'supply', format: count('gün') },
  stability: { icon: 'stability', format: plain },
  support: { icon: 'people', format: plain },
};

/** Listeden, oyuncunun teklifine en yatkın ülke: kabul edenlerin en büyüğü, yoksa en çok yaklaşan. */
function readiest(state: GameState, ids: string[], type: TreatyType): AdviceAction {
  const me = state.playerId!;
  const able: GameState = { ...state, countries: { ...state.countries, [me]: { ...state.countries[me], diplomaticCapital: 100 } } };
  const best = ids
    .map((id) => ({ id, gdp: state.countries[id].gdp, ...evaluateProposal(able, me, id, type) }))
    .filter((x) => x.accepted || x.reasons.length > 1) // tek nedenli ret: anlaşma zaten var ya da olamaz
    .sort((a, b) => Number(b.accepted) - Number(a.accepted) || (a.accepted ? b.gdp - a.gdp : b.score - a.score) || (a.id < b.id ? -1 : 1))[0];
  return best ? { kind: 'country', id: best.id } : tab('diplomacy');
}

/** "Nasıl?" düğmesinin açtığı yer: işin yapılabileceği ekran ya da ülke kartı. */
export function priorityHow(state: GameState, kind: PriorityKind): AdviceAction {
  const me = state.playerId!;
  const target = state.priorities?.active.find((p) => p.kind === kind)?.target;
  const others = Object.keys(state.countries).filter((id) => id !== me);
  switch (kind) {
    case 'endWar':
    case 'mend':
    case 'befriend':
      return target ? { kind: 'country', id: target } : tab('diplomacy');
    case 'sanctions': {
      const [near] = Object.values(state.sanctions).filter((s) => s.target === me && state.countries[s.by]).map((s) => s.by).sort((a, b) => getRelation(state, me, b) - getRelation(state, me, a) || (a < b ? -1 : 1));
      return near ? { kind: 'country', id: near } : tab('diplomacy');
    }
    case 'partners':
      return readiest(state, others, 'trade');
    case 'ally':
      return readiest(state, others, 'alliance');
    case 'shield':
      return readiest(state, Object.keys(state.nuclear?.arms ?? {}).filter((id) => id !== me && id !== target && state.countries[id]), 'alliance');
    case 'council':
      return { kind: 'council' };
    case 'diversify':
    case 'reserve':
      return supply;
    case 'science':
      return tab('tech');
    case 'army':
      return tab('military');
    default:
      return tab('economy');
  }
}

function viewOf(state: GameState, p: Priority): PriorityView {
  const spec = PRIORITIES[p.kind];
  const look = LOOKS[p.kind];
  const flag = p.target && state.countries[p.target] ? p.target : null;
  const measured = flag || !p.target ? spec.measure(state, state.countries[state.playerId!], p) : p.from;
  const { capital, support, credibility } = spec.reward;
  const gain = (icon: IconId, n?: number): Chip[] => (n ? [{ icon, text: `+${n}`, tone: 'good' }] : []);
  return {
    kind: p.kind,
    icon: look.icon,
    name: spec.name,
    flag,
    good: p.good && (p.kind === 'diversify' || p.kind === 'reserve') ? GOODS[p.good].label : null,
    progress: priorityProgress(state, p),
    now: look.format ? (look.unit ? `${look.unit} ` : '') + look.format(measured) : look.state!,
    goal: look.format ? look.format(p.goal) : null,
    reward: [...gain('capital', capital), ...gain('people', support), ...gain('credibility', credibility)],
    swap: swapBlock(state, p.kind),
  };
}

/** Oyuncunun açık öncelikleri. */
export function priorityViews(state: GameState): PriorityView[] {
  if (!state.playerId || !state.countries[state.playerId]) return [];
  return (state.priorities?.active ?? []).map((p) => viewOf(state, p));
}

/** Ödülün cümle içindeki yazılışı. */
export function rewardText(kind: PriorityKind): string {
  const { capital, support, credibility } = PRIORITIES[kind].reward;
  return [capital && `+${capital} diplomatik sermaye`, support && `+${support} halk desteği`, credibility && `+${credibility} itibar`].filter(Boolean).join(', ');
}
