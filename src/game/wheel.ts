import type { GameState } from '../sim/types';
import type { FinderGoal } from './finder';
import type { IconId } from './indicators';
import { mainTiles } from './tiles';

/** Haritanın üstünde açılan çarktaki bir iş. */
export interface WheelItem {
  id: string;
  icon: IconId;
  label: string;
  note: string; // yapılamıyorsa neden, yapılabiliyorsa bedel
  off: boolean;
  tone: 'plain' | 'bad';
  goal: Extract<FinderGoal, { kind: 'act' | 'open' | 'country' }>;
}

const HARSH: ReadonlySet<string> = new Set(['war', 'sanction', 'blockade']);

const own = (id: string, icon: IconId, label: string, goal: WheelItem['goal']): WheelItem => ({ id, icon, label, note: '', off: false, tone: 'plain', goal });

/** Ülkeyle en sık yapılan işler ve kartı; kendi ülkende yönetim yerleri. */
export function wheelItems(state: GameState, id: string): WheelItem[] {
  if (!state.countries[id]) return [];
  if (id === state.playerId)
    return [
      own('economy', 'money', 'Ekonomi', { kind: 'open', action: { kind: 'tab', tab: 'economy' } }),
      own('finance', 'credit', 'Maliye', { kind: 'open', action: { kind: 'finance' } }),
      own('military', 'army', 'Ordu', { kind: 'open', action: { kind: 'tab', tab: 'military' } }),
      own('tech', 'tech', 'Ar-Ge', { kind: 'open', action: { kind: 'tab', tab: 'tech' } }),
      own('trade', 'trade', 'Ticaret', { kind: 'open', action: { kind: 'trade', tab: 'supply' } }),
      own('goals', 'goal', 'Hedefler', { kind: 'open', action: { kind: 'goals' } }),
    ];
  return [
    ...mainTiles(state, id).map((t): WheelItem => {
      const off = t.state === 'locked' || t.state === 'refused';
      return { id: t.id, icon: t.icon, label: t.label, note: off ? t.note : t.state === 'active' ? 'var' : (t.cost?.text ?? ''), off, tone: HARSH.has(t.id) ? 'bad' : 'plain', goal: { kind: 'act', target: id, tile: t.id } };
    }),
    own('card', 'look', 'Kartı aç', { kind: 'country', id }),
  ];
}
