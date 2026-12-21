/** Dünya okyanuslarına doğrudan erişimi olmayan (denize kıyısız) ülkeler (ISO3). */
export const LANDLOCKED_ISO3 = new Set<string>([
  'AFG', 'AND', 'ARM', 'AUT', 'AZE', 'BDI', 'BFA', 'BLR', 'BOL', 'BTN',
  'BWA', 'CAF', 'CHE', 'CZE', 'ETH', 'HUN', 'KAZ', 'KGZ', 'LAO', 'LIE',
  'LSO', 'LUX', 'MDA', 'MKD', 'MLI', 'MNG', 'MWI', 'NER', 'NPL', 'PRY',
  'RWA', 'SMR', 'SRB', 'SSD', 'SVK', 'SWZ', 'TCD', 'TJK', 'TKM', 'UGA',
  'UZB', 'VAT', 'XKX', 'ZMB', 'ZWE',
]);

export function isCoastalCountry(iso3: string): boolean {
  return !LANDLOCKED_ISO3.has(iso3);
}
