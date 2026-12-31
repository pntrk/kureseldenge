import { zaman } from '../clock';
import type { EventKind } from '../types';
import { tx } from '../../i18n';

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
  | { type: 'income'; gdpShare: number } // hazineye gelir
  | { type: 'capital'; amount: number } // diplomasi puanı
  | { type: 'truce'; days: number } // karşı ülkeyle karşılıklı saldırmama süresi
  | { type: 'front'; amount: number } // karşı ülkeyle cephede kayma (artı = lehine)
  | { type: 'mediate' } // karşı ülkenin süren savaşını bitirir
  | { type: 'gamble'; tilt: GambleTilt; win: EventEffect[]; lose: EventEffect[] } // sonucu şarta bağlı
  | { type: 'chain'; kind: EventKind; delay: number | 'afterElection' };

/** Şartın baktığı değer. */
export type GambleTilt = 'power' | 'stability' | 'relation' | 'credibility';

const pct = (n: number) => tx`%${(Math.round(Math.abs(n) * 1000) / 10).toString().replace('.', ',')}`;
/** Oyuncunun gördüğü ölçü: 1 hazine puanı ve sezon başındaki ekonomi (100 hazine = %3'ü). */
const POINT = 9e7;
const START_GDP = (100 * POINT) / 0.03;
const signed = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)}`;

/** Bir etkinin kısa Türkçe özeti (seçenek etiketleri ve günlük için). Zinciri, sonucunu bilen `optionLabels` yazar. */
export function describeEffect(e: EventEffect, gdp = START_GDP): string | null {
  const points = (share: number) => Math.max(1, Math.round((gdp * share) / POINT));
  switch (e.type) {
    case 'gdp':
      return tx`ekonomi ${e.pct > 0 ? '+' : '−'}${pct(e.pct)}`;
    case 'stability':
      return tx`istikrar ${signed(e.amount)}`;
    case 'support':
      return tx`destek ${signed(e.amount)}`;
    case 'growth':
      return tx`ekonomi ${e.rate > 0 ? '+' : '−'}${pct((e.rate * e.days) / 365)}, ${zaman(e.days)} içinde`;
    case 'treasury':
      return tx`hazine ${signed(-points(e.gdpShare))}`;
    case 'debt':
      return tx`borç ${signed(points(e.gdpShare))}`;
    case 'unemployment':
      return tx`işsizlik ${signed(e.amount)}`;
    case 'relation': {
      const who = e.target === 'other' ? tx('karşı ülkeyle') : e.target === 'oilExporters' ? tx('petrol ülkeleriyle') : tx('demokrasilerle');
      return tx`${who} ilişki ${signed(e.amount)}`;
    }
    case 'energyShock':
      return tx`enerji fiyatı ${e.amount > 0 ? '↑' : '↓'}`;
    case 'taxCut':
      return tx`vergi −${e.points} puan`;
    case 'income':
      return tx`hazine ${signed(points(e.gdpShare))}`;
    case 'capital':
      return tx`diplomasi ${signed(e.amount)}`;
    case 'truce':
      return tx`${zaman(e.days)} karşılıklı saldırmazlık`;
    case 'front':
      return tx`cephe ${signed(e.amount)}`;
    case 'mediate':
      return tx('savaşları biter');
    case 'gamble':
    case 'chain':
      return null;
  }
}

/** Şartlı seçimin o an çıkacak kesin sonucu ve şartı. */
export function describeGamble(e: Extract<EventEffect, { type: 'gamble' }>, t: { won: boolean; have: number; need: number }, gdp?: number): string {
  const text = describeEffects(t.won ? e.win : e.lose, gdp) || tx('hiçbir şey olmaz');
  if (e.tilt === 'power') return t.won ? tx`gücün yetiyor: ${text}` : tx`gücün yetmiyor: ${text}`;
  const name = e.tilt === 'stability' ? tx('istikrar') : e.tilt === 'credibility' ? tx('itibar') : tx('ilişki');
  return t.won ? tx`${name} ${t.have}, gereken ${t.need}, yetiyor: ${text}` : tx`${name} ${t.have}, gereken ${t.need}, yetmiyor: ${text}`;
}

export function describeEffects(effects: readonly EventEffect[], gdp?: number): string {
  return effects.map((e) => describeEffect(e, gdp)).filter((x): x is string => x !== null).join(', ');
}
