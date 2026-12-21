import type { EventKind } from '../types';

/** Veriyle tanımlanan olay etkisi. Yüzdeler oran olarak (0,01 = %1). */
export type EventEffect =
  | { type: 'gdp'; pct: number } // anlık GSYİH değişimi
  | { type: 'stability'; amount: number }
  | { type: 'support'; amount: number }
  | { type: 'growth'; rate: number; days: number } // süreli yıllık büyüme etkisi
  | { type: 'treasury'; gdpShare: number } // hazineden ödeme (yetmezse borç)
  | { type: 'debt'; gdpShare: number }
  | { type: 'unemployment'; amount: number }
  | { type: 'relation'; target: 'other' | 'oilExporters' | 'democracies'; amount: number } // 'democracies': yalnızca ülke demokrasiyse
  | { type: 'energyShock'; amount: number }
  | { type: 'taxCut'; points: number }
  | { type: 'chain'; kind: EventKind; delay: number | 'afterElection'; chance?: number };

const pct = (n: number) => `%${(Math.round(Math.abs(n) * 1000) / 10).toString().replace('.', ',')}`;
const signed = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)}`;

/** Bir etkinin kısa Türkçe özeti (seçenek etiketleri ve günlük için). Zincirler gizlidir. */
export function describeEffect(e: EventEffect): string | null {
  switch (e.type) {
    case 'gdp':
      return `GSYİH ${e.pct > 0 ? '+' : '−'}${pct(e.pct)}`;
    case 'stability':
      return `istikrar ${signed(e.amount)}`;
    case 'support':
      return `destek ${signed(e.amount)}`;
    case 'growth':
      return `büyüme ${e.rate > 0 ? '+' : '−'}${pct(e.rate)}/yıl, ${e.days} gün`;
    case 'treasury':
      return `hazine −GSYİH ${pct(e.gdpShare)}`;
    case 'debt':
      return `borç +GSYİH ${pct(e.gdpShare)}`;
    case 'unemployment':
      return `işsizlik ${signed(e.amount)}`;
    case 'relation': {
      const who = e.target === 'other' ? 'karşı ülkeyle' : e.target === 'oilExporters' ? 'petrol ülkeleriyle' : 'demokrasilerle';
      return `${who} ilişki ${signed(e.amount)}`;
    }
    case 'energyShock':
      return `enerji fiyatı ${e.amount > 0 ? '↑' : '↓'}`;
    case 'taxCut':
      return `vergi −${e.points} puan`;
    case 'chain':
      return null;
  }
}

export function describeEffects(effects: readonly EventEffect[]): string {
  return effects.map(describeEffect).filter((x): x is string => x !== null).join(', ');
}
