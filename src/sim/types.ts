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

export type TreatyType = 'trade' | 'nonAggression' | 'alliance';

export interface Treaty {
  type: TreatyType;
  a: string; // a < b (alfabetik)
  b: string;
  since: number;
}

export interface Sanction {
  by: string;
  target: string;
  since: number;
}

export interface Recruitment {
  countryId: string;
  count: number;
  arrives: number; // gün
}

export interface War {
  attacker: string;
  defender: string;
  since: number;
  control: number; // −100…100; artı = saldıran ilerliyor
}

export type EventKind = 'earthquake' | 'crisis' | 'boom' | 'govCrisis' | 'coup' | 'border' | 'discovery' | 'refugees' | 'pandemic' | 'tech' | 'rapprochement';

export interface ActiveEvent {
  kind: EventKind;
  countryId: string;
  start: number;
  end: number;
  growth: number; // yıllık büyüme etkisi
  stability: number; // günlük istikrar etkisi
}

export interface PendingDecision {
  kind: EventKind;
  countryId: string;
  otherId: string | null;
  day: number;
}

export interface GameState {
  day: number; // 0 = START_DATE
  countries: Record<string, Country>;
  playerId: string | null;
  lastChanges: Change[]; // oyuncu ülkesinin son günkü değişimleri
  log: LogEntry[]; // en yeni sonda, en fazla 200
  relations: Record<string, number>; // anahtar pairKey(a,b); yoksa 0
  treaties: Record<string, Treaty>; // anahtar treatyKey(type,a,b)
  sanctions: Record<string, Sanction>; // anahtar sanctionKey(by,target)
  neighbors: Record<string, string[]>; // değişmez, haritadan
  history: Record<string, number>; // değişmez; pairKey → tarihsel ilişki (kayıt yoksa ilişki budur)
  recruitment: Recruitment[];
  deployments: Record<string, number>; // anahtar frontKey(from, to): from'un to sınırındaki askeri
  wars: Record<string, War>; // anahtar warKey(a, b)
  annexed: Record<string, string>; // ilhak edilen → ilhak eden
  cooldowns: Record<string, number>; // sanctionKey → yapay zekânın bu yaptırımı yeniden uygulayabileceği gün
  rng: number; // tohumlu rastgelelik durumu
  activeEvents: ActiveEvent[];
  pendingDecision: PendingDecision | null; // oyuncunun karar vermesi beklenen olay
  lastDecisionDay: number;
  recentEvents: { kind: EventKind; countryId: string; day: number }[]; // son 30 günün olayları (harita işareti)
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
