// Dinamik Dünya Pazarı: küresel arz-talep fiyat motoru ve anlık spot alım-satım.
import { zaman } from '../clock';
import { GOOD_IDS, GOODS, STOCK_MAX } from '../trade/goods';
import { importValue } from '../trade/network';
import { clamp, type GameState, type GoodId, type MarketGoodState, type WorldMarketState } from '../types';
import { ensureFacilities, facilityGoodOutput, reserveCap } from './facilities';
import { tx } from '../../i18n';

const MIN_PRICE = 0.62;
const MAX_PRICE = 2.15;
const SPOT_BUY_DAYS = 18;
const SPOT_SELL_DAYS = 18;
const MAX_DAILY_SPOTS = 3;

export function createWorldMarket(state: GameState): WorldMarketState {
  const baseEnergy = clamp(state.energyPrice || 1, 0.85, 1.35);
  const mk = (p: number): MarketGoodState => ({
    price: p,
    prevPrice: p,
    trend: 0,
    history: [p, p, p, p, p, p],
    shock: 0,
    globalBalance: 0,
  });
  return {
    goods: {
      energy: mk(baseEnergy),
      food: mk(1),
      industry: mk(1),
      chips: mk(1.04),
    },
    lastSpotDay: {},
    dailyVolume: {},
  };
}

export function ensureWorldMarket(state: GameState): GameState {
  if (state.market) return state;
  return { ...state, market: createWorldMarket(state) };
}

/** Küresel savaşlar, boğaz kapanmaları, abluka ve tesis arzına göre günlük fiyatları günceller. */
export function stepWorldMarket(state: GameState): GameState {
  const base = ensureWorldMarket(ensureFacilities(state));
  const market = base.market!;
  const warCount = Object.keys(base.wars).length;
  const closureCount = Object.keys(base.trade?.closures ?? {}).length;
  const blockadeCount = Object.keys(base.trade?.blockades ?? {}).length;
  const sanctionCount = Object.keys(base.sanctions).length;

  // Küresel tesis üretimi bolluk oluşturdukça fiyatları aşağı çeker
  let totalEnergyFac = 0;
  let totalFoodFac = 0;
  let totalIndFac = 0;
  let totalChipFac = 0;
  const facBy = base.facilities?.byCountry ?? {};
  let countryCount = 0;
  for (const id in base.countries) {
    countryCount++;
    const cf = facBy[id];
    if (!cf) continue;
    totalEnergyFac += cf.counts.energyPlant;
    totalFoodFac += cf.counts.agriComplex;
    totalIndFac += cf.counts.heavyIndustry;
    totalChipFac += cf.counts.chipFab;
  }
  const denom = Math.max(1, countryCount);
  const avgEnergy = totalEnergyFac / denom;
  const avgFood = totalFoodFac / denom;
  const avgInd = totalIndFac / denom;
  const avgChip = totalChipFac / denom;

  // Deterministik hafif dalga (küresel konjonktür)
  const wave = (offset: number) => Math.sin((base.day + offset) * 0.045) * 0.06 + Math.cos((base.day + offset * 2) * 0.019) * 0.04;

  const targets: Record<GoodId, number> = {
    energy: clamp(
      1.0 +
        (base.energyPrice - 1) * 0.55 +
        warCount * 0.024 +
        closureCount * 0.09 +
        blockadeCount * 0.04 +
        wave(0) -
        Math.max(0, avgEnergy - 2.2) * 0.07,
      MIN_PRICE,
      MAX_PRICE,
    ),
    food: clamp(
      1.0 + warCount * 0.015 + closureCount * 0.055 + blockadeCount * 0.035 + wave(25) - Math.max(0, avgFood - 2.2) * 0.06,
      MIN_PRICE,
      MAX_PRICE,
    ),
    industry: clamp(
      1.0 + warCount * 0.028 + sanctionCount * 0.008 + blockadeCount * 0.03 + wave(50) - Math.max(0, avgInd - 2.2) * 0.065,
      MIN_PRICE,
      MAX_PRICE,
    ),
    chips: clamp(
      1.03 + warCount * 0.022 + sanctionCount * 0.012 + closureCount * 0.065 + wave(85) - Math.max(0, avgChip - 1.5) * 0.08,
      MIN_PRICE,
      MAX_PRICE,
    ),
  };

  const nextGoods = { ...market.goods };
  const recordHistory = base.day % 5 === 0;
  for (const good of GOOD_IDS) {
    const cur = market.goods[good];
    const shock = cur.shock * 0.92;
    const rawTarget = clamp(targets[good] + shock, MIN_PRICE, MAX_PRICE);
    const nextPrice = clamp(cur.price + (rawTarget - cur.price) * 0.14, MIN_PRICE, MAX_PRICE);
    const trend = Math.round(((nextPrice - cur.price) / Math.max(0.1, cur.price)) * 1000) / 10;
    const history = recordHistory ? [...cur.history.slice(-11), Math.round(nextPrice * 100) / 100] : cur.history;
    const globalBalance = Math.round((1 - nextPrice) * 100);
    nextGoods[good] = {
      price: Math.round(nextPrice * 1000) / 1000,
      prevPrice: cur.price,
      trend,
      history,
      shock,
      globalBalance,
    };
  }

  return {
    ...base,
    market: {
      ...market,
      goods: nextGoods,
    },
  };
}

export interface SpotQuote {
  good: GoodId;
  label: string;
  price: number; // 1.00 = taban
  changePct: number; // başlangıca göre % fark
  trend: number;
  history: number[];
  stockDays: number;
  dailyBalance: number; // +fazla / -açık
  buyCost: number; // hazine birimi (PARA cinsinden değil, ham dolar)
  sellRevenue: number;
  buyBlock: string | null;
  sellBlock: string | null;
}

export function spotBaseUnitCost(state: GameState, countryId: string, good: GoodId): number {
  const c = state.countries[countryId];
  if (!c) return 0;
  const spec = GOODS[good];
  const gdpBase = Math.max(1.4e11, Math.min(c.gdp, 5.5e11));
  // 18 günlük spot paketin baz bedeli
  return gdpBase * Math.max(0.025, spec.importShare) * (SPOT_BUY_DAYS / 365) * 1.15;
}

/** Stokun bir günü, stoku dolduran hesapla aynı ölçüde satılır: ucuza doldurup pahalıya satmak yalnız fiyat arttıysa kazandırır. */
const spotSellValue = (state: GameState, countryId: string, good: GoodId): number => (importValue(state, countryId, good) * SPOT_SELL_DAYS) / 365;

export function spotQuote(state: GameState, countryId: string, good: GoodId): SpotQuote {
  const withM = ensureWorldMarket(ensureFacilities(state));
  const c = withM.countries[countryId];
  const mg = withM.market!.goods[good];
  const sup = withM.trade?.supply[countryId]?.[good];
  const stockDays = Math.round(sup?.stock ?? 30);
  const facOut = facilityGoodOutput(withM, countryId, good);
  const selfPct = Math.round((sup?.self ?? 0.5) * 100);
  const dailyBalance = Math.round((selfPct - 55) * 0.25 + facOut * 0.35 - (sup?.cut ?? 0) * 35);

  const rawBase = spotBaseUnitCost(withM, countryId, good);
  const buyCost = Math.round(rawBase * mg.price * 1.06);
  const sellRevenue = Math.round(spotSellValue(withM, countryId, good) * mg.price * 0.94);

  const volKey = `${countryId}:${withM.day}`;
  const usedToday = withM.market!.dailyVolume[volKey] ?? 0;

  let buyBlock: string | null = null;
  if (!c) buyBlock = tx('Ülke yok');
  else if (usedToday >= MAX_DAILY_SPOTS) buyBlock = tx('Günlük piyasa limiti doldu');
  else if ((sup?.stock ?? 0) > STOCK_MAX - SPOT_BUY_DAYS) buyBlock = tx('Stok deposu dolu');
  else if (c.treasury < buyCost) buyBlock = tx('Hazine yetersiz');

  let sellBlock: string | null = null;
  if (!c) sellBlock = tx('Ülke yok');
  else if (usedToday >= MAX_DAILY_SPOTS) sellBlock = tx('Günlük piyasa limiti doldu');
  else if ((sup?.stock ?? 0) < SPOT_SELL_DAYS + GOODS[good].startStock || sellRevenue <= 0) sellBlock = tx('Satılabilir stok fazlası yok');

  return {
    good,
    label: GOODS[good].label,
    price: mg.price,
    changePct: Math.round((mg.price - 1) * 100),
    trend: mg.trend,
    history: mg.history,
    stockDays,
    dailyBalance,
    buyCost,
    sellRevenue,
    buyBlock,
    sellBlock,
  };
}

export function executeSpotTrade(
  state: GameState,
  countryId: string,
  good: GoodId,
  side: 'buy' | 'sell',
): { state: GameState; ok: boolean; amount: number; message: string } {
  const base = ensureWorldMarket(ensureFacilities(state));
  const q = spotQuote(base, countryId, good);
  if (side === 'buy' && q.buyBlock) return { state, ok: false, amount: 0, message: q.buyBlock };
  if (side === 'sell' && q.sellBlock) return { state, ok: false, amount: 0, message: q.sellBlock };

  const c = base.countries[countryId];
  const mg = base.market!.goods[good];
  const volKey = `${countryId}:${base.day}`;
  const nextVol = (base.market!.dailyVolume[volKey] ?? 0) + 1;
  // Eski günlerin hacim kayıtlarını hafif tut
  const dailyVolume: Record<string, number> = {};
  for (const [k, v] of Object.entries(base.market!.dailyVolume)) {
    if (k.endsWith(`:${base.day}`)) dailyVolume[k] = v;
  }
  dailyVolume[volKey] = nextVol;

  const deltaTreasury = side === 'buy' ? -q.buyCost : q.sellRevenue;
  const nextCountry = { ...c, treasury: Math.max(0, c.treasury + deltaTreasury) };

  // Ticaret stoğunu güncelle
  let nextTrade = base.trade;
  if (nextTrade && nextTrade.supply[countryId]?.[good]) {
    const sup = nextTrade.supply[countryId][good];
    const nextStock =
      side === 'buy'
        ? Math.min(STOCK_MAX, sup.stock + SPOT_BUY_DAYS)
        : sup.stock - SPOT_SELL_DAYS;
    nextTrade = {
      ...nextTrade,
      supply: {
        ...nextTrade.supply,
        [countryId]: {
          ...nextTrade.supply[countryId],
          [good]: { ...sup, stock: nextStock },
        },
      },
    };
  }

  // Enerji veya sanayi spot alımı doğrudan askerî yakıt / cephane rezervine de nefes aldırır
  let nextLogistics = base.logistics;
  if (side === 'buy' && nextLogistics && nextLogistics.byCountry[countryId] && (good === 'energy' || good === 'industry')) {
    const curLog = nextLogistics.byCountry[countryId];
    const cap = reserveCap(base, countryId);
    nextLogistics = {
      ...nextLogistics,
      byCountry: {
        ...nextLogistics.byCountry,
        [countryId]: {
          ...curLog,
          fuelDays: good === 'energy' ? clamp(curLog.fuelDays + 10, 0, cap) : curLog.fuelDays,
          ammoDays: good === 'industry' ? clamp(curLog.ammoDays + 8, 0, cap) : curLog.ammoDays,
        },
      },
    };
  }

  // Küresel piyasa fiyatını hafifçe etkile (gerçek arz/talep hissi)
  const shockDelta = side === 'buy' ? 0.035 : -0.03;
  const nextGoods = {
    ...base.market!.goods,
    [good]: {
      ...mg,
      shock: clamp(mg.shock + shockDelta, -0.3, 0.45),
      price: clamp(Math.round((mg.price + shockDelta * 0.45) * 1000) / 1000, MIN_PRICE, MAX_PRICE),
    },
  };

  return {
    state: {
      ...base,
      countries: { ...base.countries, [countryId]: nextCountry },
      ...(nextTrade ? { trade: nextTrade } : {}),
      ...(nextLogistics ? { logistics: nextLogistics } : {}),
      market: {
        ...base.market!,
        goods: nextGoods,
        lastSpotDay: { ...base.market!.lastSpotDay, [countryId]: base.day },
        dailyVolume,
      },
    },
    ok: true,
    amount: Math.abs(deltaTreasury),
    message:
      side === 'buy'
        ? tx`${q.label} için spot alım yapıldı (+${zaman(SPOT_BUY_DAYS)} stok).`
        : tx`${q.label} fazlası dünya pazarına satıldı.`,
  };
}
