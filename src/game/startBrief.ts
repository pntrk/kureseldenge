import { getRelation, hasTreaty } from '../sim/diplomacy/relations';
import { warsOf } from '../sim/military/war';
import { shieldOf, type Shield } from '../sim/nuclear/shield';
import type { GameState } from '../sim/types';

export interface StartBrief {
  friends: string[];
  rivals: string[];
  war: string[];
  shield: Shield | null;
}

const SHOWN = 5;
const FRIEND = 35;
const RIVAL = -30;

/** Seçilecek ülkenin dünyadaki yeri: önce müttefikler sonra en sıcak ilişkiler, en soğuk rakipler, süren savaş, nükleer kalkan. */
export function startBrief(state: GameState, id: string): StartBrief {
  const war = warsOf(state, id).map((w) => (w.attacker === id ? w.defender : w.attacker));
  const others = Object.keys(state.countries)
    .filter((o) => o !== id && !war.includes(o))
    .map((o) => ({ id: o, relation: getRelation(state, id, o), ally: hasTreaty(state, id, o, 'alliance'), near: (state.neighbors[id] ?? []).includes(o), gdp: state.countries[o].gdp }));
  // Eşit ilişkide komşu, sonra büyük ekonomi önce gelir
  const weight = (o: (typeof others)[number]) => (o.near ? 1e15 : 0) + o.gdp;
  return {
    friends: others
      .filter((o) => o.ally || o.relation >= FRIEND)
      .sort((a, b) => Number(b.ally) - Number(a.ally) || b.relation - a.relation || weight(b) - weight(a))
      .slice(0, SHOWN)
      .map((o) => o.id),
    rivals: others
      .filter((o) => !o.ally && o.relation <= RIVAL)
      .sort((a, b) => a.relation - b.relation || weight(b) - weight(a))
      .slice(0, SHOWN)
      .map((o) => o.id),
    war,
    shield: shieldOf(state, id),
  };
}
