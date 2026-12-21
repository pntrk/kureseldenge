import type { ResourceId } from '../sim/types';

/**
 * Ana ihracat kalemleri (ISO3 → 1–3 kaynak), gerçek dünyaya kabaca uygun elle hazırlanmış tablo.
 * Maden ihracatı ayrı bir kaynak değildir; büyük maden ülkelerinde "sanayi" sayılır.
 * Tabloda olmayan ülkeler için `exportsFor` (src/sim/identity.ts) kural tabanlı tahmin yapar.
 */
export const RESOURCE_TABLE: Record<string, readonly ResourceId[]> = {
  // Amerika
  USA: ['tech', 'industry', 'oil'], CAN: ['oil', 'gas', 'agriculture'], MEX: ['industry', 'oil', 'tourism'],
  BRA: ['agriculture', 'industry', 'oil'], ARG: ['agriculture', 'gas'], CHL: ['industry', 'agriculture'],
  PER: ['agriculture', 'tourism'], COL: ['oil', 'agriculture'], VEN: ['oil'], ECU: ['oil', 'agriculture'],
  BOL: ['gas', 'agriculture'], URY: ['agriculture'], PRY: ['agriculture'], CUB: ['tourism', 'agriculture'],
  DOM: ['tourism', 'agriculture'], JAM: ['tourism'], PAN: ['tourism'], CRI: ['tourism', 'agriculture'],
  TTO: ['gas'], GUY: ['oil'], GTM: ['agriculture'], HND: ['agriculture'],
  // Avrupa
  GBR: ['tech', 'industry'], IRL: ['tech', 'industry'], FRA: ['industry', 'tourism', 'agriculture'],
  DEU: ['industry', 'tech'], ITA: ['industry', 'tourism'], ESP: ['tourism', 'industry', 'agriculture'],
  PRT: ['tourism'], NLD: ['industry', 'gas', 'agriculture'], BEL: ['industry'], CHE: ['industry', 'tech'],
  AUT: ['industry', 'tourism'], SWE: ['industry', 'tech'], NOR: ['oil', 'gas'], DNK: ['industry', 'agriculture'],
  FIN: ['industry', 'tech'], ISL: ['tourism'], POL: ['industry', 'agriculture'], CZE: ['industry'],
  SVK: ['industry'], HUN: ['industry'], ROU: ['industry', 'agriculture'], BGR: ['agriculture', 'tourism'],
  GRC: ['tourism', 'agriculture'], HRV: ['tourism'], SRB: ['agriculture', 'industry'], SVN: ['industry'],
  BIH: ['industry', 'agriculture'], ALB: ['tourism'], MNE: ['tourism'], CYP: ['tourism'], MLT: ['tourism'],
  LUX: ['tech'], EST: ['tech'], LVA: ['industry', 'agriculture'], LTU: ['industry', 'agriculture'],
  UKR: ['agriculture', 'industry'], BLR: ['industry', 'agriculture'], MDA: ['agriculture'],
  RUS: ['oil', 'gas', 'agriculture'],
  // Orta Doğu ve Kuzey Afrika
  TUR: ['industry', 'tourism', 'agriculture'], ISR: ['tech'], EGY: ['tourism', 'gas'], SAU: ['oil'],
  ARE: ['oil', 'tourism'], QAT: ['gas'], KWT: ['oil'], OMN: ['oil'], BHR: ['oil'], IRQ: ['oil'],
  IRN: ['oil', 'gas'], SYR: ['agriculture'], JOR: ['tourism'], LBN: ['tourism'], YEM: ['agriculture'],
  LBY: ['oil'], DZA: ['gas', 'oil'], MAR: ['agriculture', 'tourism'], TUN: ['tourism', 'agriculture'],
  // Sahra altı Afrika
  NGA: ['oil'], AGO: ['oil'], GAB: ['oil'], COG: ['oil'], GNQ: ['oil'], TCD: ['oil'], SSD: ['oil'],
  SDN: ['agriculture'], ETH: ['agriculture'], KEN: ['agriculture', 'tourism'], TZA: ['agriculture', 'tourism'],
  ZAF: ['industry', 'agriculture'], GHA: ['agriculture', 'oil'], CIV: ['agriculture'], SEN: ['agriculture'],
  COD: ['industry', 'agriculture'], ZMB: ['industry'], MOZ: ['gas'], UGA: ['agriculture'], CMR: ['oil', 'agriculture'],
  // Orta ve Güney Asya
  KAZ: ['oil', 'agriculture'], AZE: ['oil', 'gas'], TKM: ['gas'], UZB: ['gas', 'agriculture'],
  GEO: ['tourism', 'agriculture'], ARM: ['agriculture'], AFG: ['agriculture'], IND: ['tech', 'industry', 'agriculture'],
  PAK: ['agriculture', 'industry'], BGD: ['industry'], LKA: ['tourism', 'agriculture'], NPL: ['tourism'],
  MDV: ['tourism'],
  // Doğu ve Güneydoğu Asya, Okyanusya
  CHN: ['industry', 'tech'], JPN: ['industry', 'tech'], KOR: ['tech', 'industry'], PRK: ['industry'],
  TWN: ['tech', 'industry'], VNM: ['industry', 'agriculture'], THA: ['tourism', 'industry', 'agriculture'],
  MYS: ['industry', 'oil'], SGP: ['tech', 'industry'], IDN: ['industry', 'gas', 'agriculture'],
  PHL: ['industry', 'tourism'], MMR: ['agriculture', 'gas'], KHM: ['tourism', 'agriculture'], LAO: ['agriculture'],
  BRN: ['oil'], MNG: ['agriculture'], AUS: ['agriculture', 'gas', 'industry'], NZL: ['agriculture', 'tourism'],
  FJI: ['tourism'], PNG: ['gas'],
};
