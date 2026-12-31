// Araştırma önerisi: imza hedefi yerli silah olan ülkeye önce silah programını açan teknoloji önerilir.
import { canStartResearch } from '../sim/tech/engine';
import { TECHS } from '../sim/tech/catalog';
import { rankResearch } from '../sim/tech/choice';
import { hedefAdimi } from './yukselt';
import type { GameState, TechId } from '../sim/types';

export const YERLI_SILAH = new Set(['DEU', 'THA', 'KOR']);

export function arastirmaOneri(s: GameState, ben: string): TechId[] {
  const h = hedefAdimi(s, ben), L0 = rankResearch(s, ben), L = h ? [h, ...L0.filter((x) => x !== h)] : L0, c = s.countries[ben];
  if (h) return L; // oyuncunun hedefi her önerinin önünde: danışman ve bilim bakanı da ona uyar
  if (!c || !YERLI_SILAH.has(ben) || c.techs.includes('ind_modular')) return L;
  let t: TechId | undefined = 'ind_modular';
  while (t && canStartResearch(c, t)) t = TECHS[t].prereq as TechId | undefined;
  return t ? [t, ...L.filter((x) => x !== t)] : L;
}
