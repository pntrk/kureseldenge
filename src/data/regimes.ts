import type { RegimeId } from '../sim/types';

/**
 * Yönetim biçimi, Economist Demokrasi Endeksi sınıflarına kabaca uygun elle hazırlanmış tablo
 * ("tam" ve "kusurlu" demokrasiler → demokrasi; "otoriter" → otoriter). Listede olmayan ülke hibrittir.
 */
const DEMOCRACIES = [
  'NOR', 'NZL', 'ISL', 'SWE', 'FIN', 'DNK', 'IRL', 'CHE', 'NLD', 'TWN', 'LUX', 'DEU', 'CAN', 'AUS', 'URY', 'JPN',
  'CRI', 'AUT', 'GBR', 'GRC', 'MUS', 'KOR', 'FRA', 'ESP', 'CHL', 'CZE', 'EST', 'PRT', 'ITA', 'ISR', 'USA', 'SVN',
  'BWA', 'MLT', 'BEL', 'CYP', 'LVA', 'LTU', 'POL', 'SVK', 'IND', 'ZAF', 'TTO', 'JAM', 'IDN', 'PAN', 'BRA', 'COL',
  'ARG', 'HUN', 'ROU', 'BGR', 'HRV', 'PHL', 'MNG', 'MYS', 'NAM', 'GHA', 'DOM', 'SRB', 'ALB', 'MNE', 'SUR', 'LKA',
  'PRY', 'PER', 'MKD', 'THA', 'ECU', 'TLS', 'CPV', 'GUY',
];
const AUTHORITARIAN = [
  'CHN', 'RUS', 'PRK', 'IRN', 'SAU', 'ARE', 'QAT', 'KWT', 'OMN', 'BHR', 'SYR', 'BLR', 'AZE', 'TKM', 'TJK', 'UZB',
  'KAZ', 'VEN', 'CUB', 'NIC', 'AFG', 'MMR', 'LAO', 'VNM', 'KHM', 'ERI', 'TCD', 'SDN', 'SSD', 'CAF', 'COD', 'GNQ',
  'LBY', 'YEM', 'EGY', 'BDI', 'RWA', 'ETH', 'CMR', 'TGO', 'GIN', 'MLI', 'BFA', 'NER', 'GAB', 'COG', 'AGO', 'ZWE',
  'MOZ', 'DJI', 'IRQ', 'DZA', 'JOR', 'KGZ',
];

export const REGIME_TABLE: Record<string, RegimeId> = {
  ...Object.fromEntries(DEMOCRACIES.map((id) => [id, 'democracy' as const])),
  ...Object.fromEntries(AUTHORITARIAN.map((id) => [id, 'authoritarian' as const])),
};
