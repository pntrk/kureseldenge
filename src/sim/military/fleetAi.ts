import { hash } from '../../data/history';
import { buyLicense, evaluateLicense, licensePrice, sellableModels } from '../diplomacy/arms';
import type { GameState, ModelBranch } from '../types';
import { armyShortfall, booksOf, COVER, coverOf, itemCost, retire, setLean } from './armyBudget';
import { buildableModels, modelDef } from './models';
import { modernize, modernizeBlock, modernizeCost } from './upkeep';
import { warsOf } from './war';

const RESERVE = 3; // harcamanın bu katı kadar parası olmayan ülke girişmez
const MIN_FLEET_COST = 1e7; // bundan küçük iş uğraşmaya değmez
const LICENSE_BRANCHES: readonly ModelBranch[] = ['armor', 'air'];
const LICENSE_GDP = 5e11; // bölge gücü olmayan ülke hat kurmaz
const MAX_SELLERS = 12;

const RICH = 2; // hazinesi tam bakımın açığını bu kadar yıl karşılayan ülke kısık bakımdan çıkar
const STRAIN = 0.1; // karşılanan giderin payı; bundan küçük açık sineye çekilir

const strainOf = (state: GameState, id: string): number => {
  const c = state.countries[id];
  return armyShortfall(c) / Math.max(coverOf(c), 1);
};
/** Ordusunun gideri, yoldaki siparişlerle birlikte, savunma bütçesinin tamamını aşan ülke barışta yeni birlik kurmaz. */
export function armyTooDear(state: GameState, id: string): boolean {
  const c = state.countries[id];
  const { pay, upkeep } = booksOf(c);
  let cost = pay + upkeep;
  for (const r of state.recruitment) if (r.countryId === id) cost += r.count * itemCost(state, id, r.modelId ?? 'infantry');
  return cost > coverOf(c) / COVER;
}

/** Barıştaki yapay zekâ: parası yetmiyorsa bakımı kısar, hazinesi boşsa asker azaltır; düzelince tam bakıma döner. */
export function tendArmy(state: GameState, id: string): GameState {
  const c = state.countries[id];
  const lean = booksOf(c).lean;
  if (warsOf(state, id).length > 0) return lean ? setLean(state, id, false) : state;
  if (lean) {
    const full = setLean(state, id, false);
    if (RICH * armyShortfall(full.countries[id]) <= c.treasury) return full;
  }
  if (strainOf(state, id) <= STRAIN) return state;
  if (c.treasury >= armyShortfall(c)) return state;
  const saved = lean ? state : setLean(state, id, true);
  return c.treasury <= 0 && strainOf(saved, id) > STRAIN ? retire(saved, id, 'infantry') : saved;
}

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
