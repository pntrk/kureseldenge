import type { GoodId, StraitId } from '../sim/types';

/**
 * Ticaret ağının verisi: dünya ihracatındaki kaba ağırlıklar, öz yeterlilikler, bilinen büyük hatlar ve deniz yolları.
 * Değerler elle hazırlanmış oyun içi tahminlerdir; resmî istatistik değildir. Tayvan, ülke verisinde olmadığı için yoktur.
 */
export const PRODUCTION: Record<GoodId, Readonly<Record<string, number>>> = {
  energy: {
    RUS: 15, SAU: 13, USA: 11, CAN: 8, AUS: 8, NOR: 6, IRQ: 6, ARE: 6, QAT: 6, KWT: 4, IDN: 4, IRN: 3, KAZ: 3,
    NGA: 3, DZA: 3, BRA: 2, AZE: 2, LBY: 2, AGO: 2, TKM: 2, OMN: 2, COL: 2, MEX: 1, VEN: 1, MYS: 1, GUY: 1, TTO: 0.5,
    ECU: 0.5, MOZ: 0.4, BRN: 0.4, PNG: 0.4, COG: 0.4, EGY: 0.3, UZB: 0.3, GAB: 0.3, BOL: 0.3,
  },
  food: {
    USA: 15, BRA: 15, RUS: 8, ARG: 7, UKR: 7, CAN: 7, AUS: 6, FRA: 5, IND: 5, THA: 4, VNM: 3, NLD: 3, DEU: 3, IDN: 3,
    CHN: 3, ESP: 2, TUR: 2, MYS: 2, NZL: 2, POL: 2, KAZ: 2, ROU: 2, ITA: 2, MEX: 2, ZAF: 1, PRY: 1, URY: 1, PAK: 1,
    HUN: 1, BGR: 1, DNK: 1, CHL: 1, PER: 1, MAR: 0.5, SRB: 0.5, CIV: 0.5,
  },
  industry: {
    CHN: 30, USA: 11, DEU: 10, JPN: 7, KOR: 6, ITA: 5, FRA: 4, MEX: 4, NLD: 3, GBR: 3, VNM: 3, IND: 3, POL: 3,
    ESP: 2.5, CZE: 2, TUR: 2, BEL: 2, CHE: 2, THA: 2, CAN: 2, SWE: 1.5, AUT: 1.5, MYS: 1.5, BRA: 1.5, HUN: 1, SVK: 1,
    ROU: 1, IDN: 1, SGP: 1, RUS: 1, ZAF: 0.6,
  },
  chips: {
    KOR: 18, CHN: 12, USA: 11, JPN: 9, MYS: 4, SGP: 4, NLD: 4, DEU: 3, IRL: 1.5, ISR: 1.5, PHL: 1,
  },
};

/** İhtiyacın yurt içinden karşılanan payı (0–1). Burada olmayan ülkeler için `baseSelfSufficiency` kuralla tahmin yapar. */
export const SELF_SUFFICIENCY: Record<GoodId, Readonly<Record<string, number>>> = {
  energy: {
    CHN: 0.8, IND: 0.62, GBR: 0.6, TUR: 0.28, DEU: 0.32, JPN: 0.13, KOR: 0.17, FRA: 0.52, ITA: 0.23, ESP: 0.3,
    UKR: 0.65, POL: 0.57, EGY: 0.9, PAK: 0.6, VNM: 0.6, THA: 0.45, ZAF: 0.95, ARG: 0.9, NLD: 0.35, SWE: 0.7,
    BGD: 0.75, SRB: 0.65, CZE: 0.6, ROU: 0.7,
  },
  food: {
    JPN: 0.4, KOR: 0.45, SAU: 0.25, ARE: 0.1, QAT: 0.1, KWT: 0.1, EGY: 0.55, DZA: 0.4, GBR: 0.6, CHN: 0.85, IND: 1,
    TUR: 0.92, NGA: 0.8, IRQ: 0.5, YEM: 0.2, ISR: 0.4,
  },
  industry: {
    CHN: 0.95, USA: 0.75, DEU: 0.8, JPN: 0.85, KOR: 0.85, TUR: 0.72, IND: 0.8, RUS: 0.6, ITA: 0.8, BRA: 0.75,
    IRN: 0.7,
  },
  chips: {
    KOR: 0.7, USA: 0.4, CHN: 0.35, JPN: 0.5,
  },
};

/** Coğrafyanın tek başına açıklamadığı enerji hatları (boru hattı, uzun süreli sözleşme): `satıcı>alıcı` → ağırlık çarpanı. */
export const KNOWN_FLOWS: Readonly<Record<string, number>> = {
  'AZE>TUR': 3.5, 'RUS>TUR': 2.5, 'KAZ>TUR': 2, 'IRN>TUR': 1.5, 'AZE>ITA': 4, 'DZA>ITA': 4, 'KAZ>ITA': 2,
  'RUS>ITA': 0.4, 'DZA>ESP': 4, 'NGA>ESP': 2, 'RUS>ESP': 0.4, 'NOR>DEU': 3, 'KAZ>DEU': 2, 'RUS>DEU': 0.3,
  'NOR>GBR': 4, 'RUS>GBR': 0.2, 'DZA>FRA': 3, 'NOR>FRA': 2, 'RUS>FRA': 0.4, 'NOR>POL': 3, 'RUS>POL': 0.2,
  'NOR>NLD': 2, 'RUS>NLD': 0.3, 'SAU>CHN': 3, 'IRQ>CHN': 3, 'ARE>CHN': 2, 'RUS>CHN': 1.2, 'CAN>CHN': 0.5,
  'NOR>CHN': 0.2, 'SAU>JPN': 5, 'ARE>JPN': 5, 'QAT>JPN': 3, 'KWT>JPN': 3, 'CAN>JPN': 0.4, 'RUS>JPN': 0.25,
  'SAU>KOR': 4, 'ARE>KOR': 3, 'QAT>KOR': 3, 'KWT>KOR': 3, 'CAN>KOR': 0.4, 'RUS>KOR': 0.3, 'IRQ>IND': 2,
  'ARE>IND': 1.5,
};

export type BasinId = 'black' | 'med' | 'atlantic' | 'red' | 'gulf' | 'indian' | 'pacific';

/** Deniz havzalarına kıyısı (Moldova'da nehir limanı) olan ülkeler; iki kıyılılar iki havzadadır. */
export const BASIN_COASTS: Record<BasinId, readonly string[]> = {
  black: [
    'UKR', 'RUS', 'ROU', 'BGR', 'GEO', 'TUR', 'MDA',
  ],
  med: [
    'TUR', 'GRC', 'ITA', 'FRA', 'ESP', 'EGY', 'LBY', 'TUN', 'DZA', 'MAR', 'ISR', 'LBN', 'SYR', 'CYP', 'MLT', 'HRV',
    'SVN', 'MNE', 'ALB', 'BIH', 'MCO', 'PSE',
  ],
  red: [
    'EGY', 'SAU', 'SDN', 'ERI', 'YEM', 'DJI', 'JOR', 'ISR',
  ],
  gulf: [
    'IRN', 'IRQ', 'KWT', 'SAU', 'BHR', 'QAT', 'ARE',
  ],
  indian: [
    'IND', 'PAK', 'LKA', 'BGD', 'MMR', 'OMN', 'YEM', 'SOM', 'KEN', 'TZA', 'MOZ', 'MDG', 'ZAF', 'MUS', 'MDV', 'SYC',
    'COM', 'AUS', 'IDN', 'MYS', 'THA', 'IRN', 'DJI', 'ARE',
  ],
  pacific: [
    'CHN', 'JPN', 'KOR', 'PRK', 'TWN', 'PHL', 'VNM', 'KHM', 'THA', 'MYS', 'SGP', 'IDN', 'BRN', 'TLS', 'PNG', 'AUS',
    'NZL', 'FJI', 'RUS', 'USA', 'CAN', 'MEX', 'GTM', 'SLV', 'NIC', 'CRI', 'PAN', 'COL', 'ECU', 'PER', 'CHL', 'HND',
    'WSM', 'TON', 'VUT', 'SLB', 'KIR', 'TUV', 'MHL', 'FSM', 'NRU', 'PLW',
  ],
  atlantic: [
    'USA', 'CAN', 'MEX', 'CUB', 'JAM', 'HTI', 'DOM', 'BHS', 'TTO', 'GUY', 'SUR', 'VEN', 'COL', 'PAN', 'CRI', 'NIC',
    'HND', 'GTM', 'BLZ', 'BRA', 'URY', 'ARG', 'GBR', 'IRL', 'FRA', 'ESP', 'PRT', 'BEL', 'NLD', 'DEU', 'DNK', 'NOR',
    'SWE', 'FIN', 'EST', 'LVA', 'LTU', 'POL', 'ISL', 'RUS', 'MAR', 'MRT', 'SEN', 'GMB', 'GNB', 'GIN', 'SLE', 'LBR',
    'CIV', 'GHA', 'TGO', 'BEN', 'NGA', 'CMR', 'GNQ', 'GAB', 'COG', 'COD', 'AGO', 'NAM', 'ZAF', 'CPV', 'STP', 'BRB',
    'ATG', 'DMA', 'GRD', 'KNA', 'LCA', 'VCT',
  ],
};

/** Havzalar arası deniz yolları: iki uç, geçilen dar geçit (yoksa null) ve göreli uzaklık. */
export const SEA_LANES: readonly (readonly [BasinId, BasinId, StraitId | null, number])[] = [
  ['black', 'med', 'bosphorus', 1],
  ['med', 'atlantic', 'gibraltar', 2],
  ['med', 'red', 'suez', 1],
  ['red', 'indian', 'mandeb', 2],
  ['gulf', 'indian', 'hormuz', 1],
  ['indian', 'pacific', 'malacca', 3],
  ['indian', 'pacific', null, 6],
  ['atlantic', 'pacific', 'panama', 8.5],
  ['atlantic', 'indian', null, 9],
  ['atlantic', 'pacific', null, 14],
];

/** Geçitleri kimin denetlediği, tam kapanınca enerji fiyatı hedefine etkisi ve haritadaki yeri (boylam, enlem). */
export const STRAITS: Record<StraitId, { controllers: readonly string[]; price: number; point: readonly [number, number] }> = {
  bosphorus: { controllers: ['TUR'], price: 0.1, point: [29.1, 41.1] },
  hormuz: { controllers: ['IRN', 'OMN'], price: 0.5, point: [56.5, 26.6] },
  suez: { controllers: ['EGY'], price: 0.1, point: [32.4, 30.5] },
  mandeb: { controllers: ['YEM', 'DJI'], price: 0.1, point: [43.3, 12.6] },
  malacca: { controllers: ['MYS', 'IDN', 'SGP'], price: 0.1, point: [101, 2.9] },
  gibraltar: { controllers: ['ESP', 'MAR', 'GBR'], price: 0.05, point: [-5.6, 35.95] },
  panama: { controllers: ['PAN'], price: 0.05, point: [-79.7, 9.1] },
};
