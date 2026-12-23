/**
 * Üretici ülkelerin Ocak 2025'teki parça düzeyleri: gövde, motor, elektronik, mühimmat (1–4).
 * Oyun dengesi için kabaca seçilmiştir, teknik veri değildir. Tabloda olmayan ülkenin düzeyi sanayisinden ve teknolojisinden gelir.
 */
export const START_PARTS: Record<string, readonly [hull: number, engine: number, electronics: number, munitions: number]> = {
  USA: [4, 4, 4, 4],
  RUS: [4, 4, 4, 4],
  CHN: [4, 4, 4, 4],
  FRA: [4, 4, 4, 4],
  GBR: [4, 4, 4, 4],
  DEU: [4, 4, 3, 4],
  ITA: [3, 3, 3, 3],
  ESP: [3, 2, 3, 2],
  SWE: [3, 2, 3, 3], // Gripen'in motoru dışarıdan
  NLD: [3, 2, 4, 2],
  KOR: [3, 3, 3, 3],
  JPN: [3, 3, 3, 3],
  ISR: [3, 2, 4, 4], // Merkava'nın motoru dışarıdan
  TUR: [3, 2, 3, 3], // Altay'ın motoru dışarıdan
  IND: [3, 2, 2, 3],
  UKR: [3, 3, 2, 3],
  IRN: [2, 2, 2, 3],
  PAK: [2, 1, 2, 2],
};
