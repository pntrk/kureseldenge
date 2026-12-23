import { PRIORITIES } from '../sim/priorities/catalog';
import { priorityProgress, swapBlock } from '../sim/priorities/engine';
import { GOODS } from '../sim/trade/goods';
import type { GameState, Priority, PriorityKind } from '../sim/types';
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
  how: AdviceAction; // önceliğe götüren ekran
  swap: string | null; // değiştirilemiyorsa nedeni
}

type Look = { icon: IconId; how: AdviceAction | 'country'; format?(v: number): string; state?: string };

const percent = (v: number) => `%${Math.round(v * 100)}`;
const ofHundred = (v: number) => `%${v.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;
const plain = (v: number) => String(Math.round(v)).replace('-', '−');
const count = (unit: string) => (v: number) => `${Math.round(v)} ${unit}`;
const tab = (id: 'economy' | 'diplomacy' | 'military' | 'tech'): AdviceAction => ({ kind: 'tab', tab: id });
const supply: AdviceAction = { kind: 'trade', tab: 'supply' };

const LOOKS: Record<PriorityKind, Look> = {
  endWar: { icon: 'peace', how: 'country', state: 'Savaş sürüyor' },
  sanctions: { icon: 'sanction', how: tab('diplomacy'), format: count('ülke') },
  mend: { icon: 'relation', how: 'country', format: plain },
  partners: { icon: 'trade', how: tab('diplomacy'), format: count('ortak') },
  trust: { icon: 'credibility', how: tab('diplomacy'), format: plain },
  council: { icon: 'council', how: { kind: 'council' }, state: 'Üye değilsin' },
  debt: { icon: 'money', how: tab('economy'), format: percent },
  jobs: { icon: 'jobs', how: tab('economy'), format: ofHundred },
  diversify: { icon: 'supply', how: supply, format: percent },
  science: { icon: 'tech', how: tab('tech'), format: count('teknoloji') },
  rank: { icon: 'growth', how: tab('economy'), format: percent },
  army: { icon: 'army', how: tab('military'), format: percent },
  shield: { icon: 'nuclear', how: tab('diplomacy'), state: 'Kalkanın yok' },
  ally: { icon: 'alliance', how: tab('diplomacy'), state: 'Müttefikin yok' },
  reserve: { icon: 'supply', how: supply, format: count('gün') },
  stability: { icon: 'stability', how: tab('economy'), format: plain },
  support: { icon: 'people', how: tab('economy'), format: plain },
};

function viewOf(state: GameState, p: Priority, index: number): PriorityView {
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
    now: look.format ? look.format(measured) : look.state!,
    goal: look.format ? look.format(p.goal) : null,
    reward: [...gain('capital', capital), ...gain('people', support), ...gain('credibility', credibility)],
    how: look.how === 'country' ? { kind: 'country', id: p.target! } : look.how,
    swap: swapBlock(state, index),
  };
}

/** Oyuncunun açık öncelikleri. */
export function priorityViews(state: GameState): PriorityView[] {
  if (!state.playerId || !state.countries[state.playerId]) return [];
  return (state.priorities?.active ?? []).map((p, i) => viewOf(state, p, i));
}

/** Ödülün cümle içindeki yazılışı. */
export function rewardText(kind: PriorityKind): string {
  const { capital, support, credibility } = PRIORITIES[kind].reward;
  return [capital && `+${capital} diplomatik sermaye`, support && `+${support} halk desteği`, credibility && `+${credibility} itibar`].filter(Boolean).join(', ');
}
