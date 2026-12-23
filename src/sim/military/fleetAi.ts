import { hash } from '../../data/history';
import { buyLicense, evaluateLicense, licensePrice, sellableModels } from '../diplomacy/arms';
import type { GameState, ModelBranch } from '../types';
import { buildableModels, modelDef } from './models';
import { modernize, modernizeBlock, modernizeCost } from './upkeep';

const RESERVE = 3; // harcamanın bu katı kadar parası olmayan ülke girişmez
const MIN_FLEET_COST = 1e7; // bundan küçük iş uğraşmaya değmez
const LICENSE_BRANCHES: readonly ModelBranch[] = ['armor', 'air'];
const LICENSE_GDP = 5e11; // bölge gücü olmayan ülke hat kurmaz
const MAX_SELLERS = 12;

/** Her ülke filosuna üç ayda bir bakar. */
export const reviewsFleet = (state: GameState, id: string): boolean => (Math.floor(state.day / 30) + hash(id)) % 3 === 0;

/** Barıştaki yapay zekâ: eski silahını birer birer yeniler; kendi modeli olmayan bölge gücü dostundan bir lisans alır. */
export function improveFleet(state: GameState, id: string, topByGdp: string[]): GameState {
  const c = state.countries[id];
  if (c.modernizing) return state;
  let best: { model: string; cost: number } | null = null;
  for (const model in c.inventory) {
    const generation = modelDef(model, state.customModels)?.generation ?? 1;
    if (generation < 2 || generation > 3 || (c.modernized?.[model] ?? 0) >= c.inventory[model]) continue;
    const cost = modernizeCost(state, id, model);
    if (cost >= MIN_FLEET_COST && cost * RESERVE <= c.treasury && (!best || cost > best.cost) && modernizeBlock(state, id, model) === null) best = { model, cost };
  }
  if (best) return modernize(state, id, best.model);

  if (c.gdp < LICENSE_GDP || c.licenses) return state;
  for (const branch of LICENSE_BRANCHES) {
    if ((buildableModels(c, branch, state.customModels)[0]?.generation ?? 1) > 1) continue;
    for (const seller of topByGdp.slice(0, MAX_SELLERS)) {
      if (seller === id || !state.countries[seller]) continue;
      const offer = sellableModels(state.countries[seller], branch as 'armor' | 'air', state.customModels).find((m) => m.generation === 3);
      if (!offer || licensePrice(state.countries[seller], offer.id, state.customModels) * RESERVE > c.treasury) continue;
      if (evaluateLicense(state, id, seller, offer.id).accepted) return buyLicense(state, id, seller, offer.id).state;
    }
  }
  return state;
}
