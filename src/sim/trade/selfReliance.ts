import { getRelation } from '../diplomacy/relations';
import { logForPlayer } from '../log';
import { TECHS } from '../tech/catalog';
import type { GameState, GoodId, GoodSupply, TechId, TradeState } from '../types';
import { ALERT_NEED, DOMESTIC_COST, DOMESTIC_DAYS, DOMESTIC_STEP, GOOD_IDS, GOODS, MAX_PREFERRED } from './goods';
import { dependency, needFrom, productionOf } from './network';
import { lower, num, tx } from '../../i18n';

/** Dışa bağımlılığı azaltan kararlar: yerli üretim, öncelikli tedarikçi ve teknolojinin payı. */

const RISKY_SHARE = 0.4; // ithalattaki payı bunu aşan satıcıya, ilişki de soğuksa, fazla bağlı kalınmıştır
export const COLD_RELATION = 10;

const round = (x: number) => Math.round(x * 1e6) / 1e6;
const goodName = (good: GoodId) => lower(GOODS[good].label);

/** Öz yeterliliği artırır; ihtiyaç kalmayınca tedarikçi, kesinti ve yıldız kayıtları da kalkar. */
export function raiseSelf(g: GoodSupply, by: number): GoodSupply {
  const self = Math.min(1, round(g.self + by));
  if (self < 1) return { ...g, self };
  const { preferred: _stars, ...rest } = g;
  return { ...rest, self, shares: {}, blocked: [], cut: 0, adapt: 0 };
}

export function withGood(state: GameState, id: string, good: GoodId, g: GoodSupply): GameState {
  const trade = state.trade!;
  return { ...state, trade: { ...trade, supply: { ...trade.supply, [id]: { ...trade.supply[id], [good]: g } } } };
}

/** Tedarikçiye yıldız verir ya da kaldırır; mal başına en çok MAX_PREFERRED. Kurala uymazsa durum değişmez. */
export function setPreferred(state: GameState, id: string, good: GoodId, seller: string, on: boolean): GameState {
  const g = state.trade?.supply[id]?.[good];
  if (!g) return state;
  const stars = g.preferred ?? [];
  if (stars.includes(seller) === on) return state;
  if (on) {
    if (g.self >= 1 || stars.length >= MAX_PREFERRED || seller === id || !state.countries[seller] || productionOf(state, seller, good) <= 0) return state;
    return withGood(state, id, good, { ...g, preferred: [...stars, seller] });
  }
  const { preferred: _stars, ...rest } = g;
  const left = stars.filter((x) => x !== seller);
  return withGood(state, id, good, left.length > 0 ? { ...rest, preferred: left } : rest);
}

/** Satıcıyı öne alır; öne alınanların yeri doluysa yolu kesik olanın yerine geçer. Bir şey değişmiyorsa durumu olduğu gibi döndürür. */
export function preferSeller(state: GameState, id: string, good: GoodId, seller: string): GameState {
  const direct = setPreferred(state, id, good, seller, true);
  const g = state.trade?.supply[id]?.[good], dead = g?.preferred?.find((x) => g.blocked.includes(x));
  if (direct !== state || !dead) return direct;
  const freed = setPreferred(state, id, good, dead, false), next = setPreferred(freed, id, good, seller, true);
  return next === freed ? state : next;
}

export function domesticCost(state: GameState, id: string): number {
  return DOMESTIC_COST * (state.countries[id]?.gdp ?? 0);
}

/** Bir programın bu malda bağımlılıktan düşeceği pay (0–1): kalan ihtiyaç ve üretim sınırıyla kırpılır. */
export function domesticGain(state: GameState, id: string, good: GoodId): number {
  const g = state.trade?.supply[id]?.[good];
  return g ? Math.max(0, round(Math.min(DOMESTIC_STEP, GOODS[good].domesticMax - (g.built ?? 0), dependency(state, id, good)))) : 0;
}

/** Yerli üretim programının neden başlatılamayacağı; başlatılabiliyorsa null. */
export function domesticBlock(state: GameState, id: string, good: GoodId): string | null {
  const c = state.countries[id];
  if (!c || !state.trade?.supply[id] || dependency(state, id, good) <= 0) return tx('Kendine yetiyor');
  if (state.trade.programs?.[id]) return tx('Başka bir program sürüyor');
  if (domesticGain(state, id, good) <= 0) return tx('Üretim sınırına ulaştın');
  return c.treasury < domesticCost(state, id) ? tx('Hazine yetersiz') : null;
}

/** Bedeli peşin alır ve programı başlatır; engel varsa durum değişmez. */
export function startDomestic(state: GameState, id: string, good: GoodId): GameState {
  if (domesticBlock(state, id, good)) return state;
  const c = state.countries[id];
  const next: GameState = {
    ...state,
    countries: { ...state.countries, [id]: { ...c, treasury: c.treasury - domesticCost(state, id) } },
    trade: { ...state.trade!, programs: { ...state.trade!.programs, [id]: { good, since: state.day, until: state.day + DOMESTIC_DAYS } } },
  };
  return logForPlayer(next, [id], tx`Yerli üretim başladı: ${goodName(good)}`);
}

/** Süresi dolan programlar biter ve bağımlılığı düşürür; ihtiyacı kalmayan malınki beklemeden kapanır. */
export function finishDomestic(state: GameState): GameState {
  const { programs } = state.trade ?? {};
  if (!programs) return state;
  let next = state;
  for (const [id, { good, until }] of Object.entries(programs)) {
    const idle = state.countries[id] !== undefined && dependency(state, id, good) <= 0;
    if (until > state.day && !idle) continue;
    const { [id]: _over, ...left } = next.trade!.programs!;
    const { programs: _all, ...rest } = next.trade!;
    const trade: TradeState = Object.keys(left).length > 0 ? { ...rest, programs: left } : rest;
    next = { ...next, trade };
    if (idle) {
      next = logForPlayer(next, [id], tx`Yerli üretim programı kapandı: ${goodName(good)} artık tümüyle kendi üretiminden`);
      continue;
    }
    const g = trade.supply[id]?.[good];
    const gain = domesticGain(next, id, good);
    if (!g || gain <= 0) continue;
    next = withGood(next, id, good, { ...raiseSelf(g, gain), built: round((g.built ?? 0) + gain) });
    next = logForPlayer(next, [id], tx`Yerli üretim tamamlandı: ${goodName(good)} bağımlılığın ${num(Math.round(gain * 1000) / 10)} puan azaldı`);
  }
  return next;
}

/** Tamamlanan teknolojilerin bu malda kazandırdığı öz yeterlilik (0–1). */
export function techSelf(techs: readonly TechId[], good: GoodId): number {
  let total = 0;
  for (const id of techs) total += TECHS[id]?.effects.selfSupply?.[good] ?? 0;
  return total;
}

/** Henüz işlenmemiş teknoloji payını ekler; yoksa aynı kaydı döndürür. */
export function withTechSelf(g: GoodSupply, techs: readonly TechId[], good: GoodId): GoodSupply {
  const total = techSelf(techs, good);
  const fresh = total - (g.tech ?? 0);
  return fresh > 1e-9 ? { ...raiseSelf(g, fresh), tech: total } : g;
}

export interface Exposure {
  good: GoodId;
  seller: string;
  share: number; // ithalattaki payı
  need: number; // ihtiyaçtaki payı
}

const dominantCache = new WeakMap<GoodSupply['shares'], readonly string[]>(); // pay tablosu ayda bir değişir, her karar turunda sorulur

/** İthalatın RISKY_SHARE'inden fazlasını sağlayan satıcılar (en çok iki). */
function dominantSellers(shares: GoodSupply['shares']): readonly string[] {
  let out = dominantCache.get(shares);
  if (!out) dominantCache.set(shares, (out = Object.keys(shares).filter((seller) => shares[seller] > RISKY_SHARE)));
  return out;
}

/** Soğuk ilişkili tek bir satıcıya fazla bağlı olunan mallar, en büyük ihtiyaçtan başlayarak. */
export function exposures(state: GameState, id: string): Exposure[] {
  const goods = state.trade?.supply[id];
  if (!goods) return [];
  const out: Exposure[] = [];
  for (const good of GOOD_IDS) {
    const { shares } = goods[good];
    for (const seller of dominantSellers(shares)) {
      const need = needFrom(state, id, seller, good);
      if (need > ALERT_NEED && getRelation(state, id, seller) < COLD_RELATION) out.push({ good, seller, share: shares[seller], need });
    }
  }
  return out.length > 1 ? out.sort((a, b) => b.need - a.need) : out;
}
