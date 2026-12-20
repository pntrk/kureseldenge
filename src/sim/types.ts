export type SpendingKey = 'health' | 'education' | 'infrastructure' | 'military';

export interface Country {
  id: string; // ISO3, ör. 'TUR'
  name: string; // Türkçe ad
  population: number;
  gdp: number; // USD, yıllık
  unemployment: number; // yüzde, 0–50
  stability: number; // 0–100
  taxRate: number; // GSYİH oranı, 0–0.6
  spending: Record<SpendingKey, number>; // her biri GSYİH oranı, 0–0.3
  treasury: number; // USD, ≥ 0
  debt: number; // USD, ≥ 0
  troops: number;
}

export type StatKey = 'gdp' | 'unemployment' | 'stability' | 'treasury' | 'debt';

export interface Reason {
  label: string;
  amount: number;
}

export interface Change {
  stat: StatKey;
  delta: number;
  reasons: Reason[];
}

export interface LogEntry {
  day: number;
  countryId: string;
  text: string;
}

export interface GameState {
  day: number; // 0 = START_DATE
  countries: Record<string, Country>;
  playerId: string | null;
  lastChanges: Change[]; // oyuncu ülkesinin son günkü değişimleri
  log: LogEntry[]; // en yeni sonda, en fazla 200
}

export const START_DATE = '2025-01-01';

export const LIMITS = {
  taxRate: [0, 0.6],
  spending: [0, 0.3],
  stability: [0, 100],
  unemployment: [0, 50],
} as const;

export const SPENDING_KEYS: readonly SpendingKey[] = ['health', 'education', 'infrastructure', 'military'];

export function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}
