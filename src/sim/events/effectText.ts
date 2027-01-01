import { SEASON_STEPS, zaman } from '../clock';
import type { EventKind } from '../types';
import { num, tx } from '../../i18n';
import { growthFlow, SUPPORT_DAYS } from './active';

/** Veriyle tanımlanan olay etkisi. Yüzdeler oran olarak (0,01 = %1). */
export type EventEffect =
  | { type: 'gdp'; pct: number } // anlık GSYİH değişimi
  | { type: 'stability'; amount: number }
  | { type: 'support'; amount: number }
  | { type: 'growth'; rate: number; days: number } // süreli yıllık büyüme etkisi
  | { type: 'treasury'; gdpShare: number } // hazineden ödeme (yetmezse borç)
  | { type: 'debt'; gdpShare: number }
  | { type: 'unemployment'; amount: number }
  | { type: 'calm'; amount: number; days: number } // her adım istikrara eklenen
  | { type: 'debtCut'; pct: number } // borcun silinen payı
  | { type: 'relation'; target: 'other' | 'oilExporters' | 'democracies' | 'neighbors'; amount: number } // 'democracies': yalnızca ülke demokrasiyse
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
/** Bir adımlık para akışının günlük hazine karşılığı: "+1,5". */
export const flowText = (perStep: number) => { const n = Math.round((perStep * 240) / POINT) / 10; return `${n > 0 ? '+' : '−'}${num(Math.abs(n))}`; };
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
      return tx`destek ${signed(e.amount)}, ${zaman(SUPPORT_DAYS)} sürer`;
    case 'growth':
      return tx`${zaman(Math.min(SEASON_STEPS, e.days))} boyunca günde ${flowText(growthFlow(gdp, e.rate))} hazine`;
    case 'calm':
      return tx`istikrar ${signed(Math.round(e.amount * e.days))}, ${zaman(e.days)} içinde`;
    case 'debtCut':
      return tx`borcun ${pct(e.pct)} kadarı silinir`;
    case 'treasury':
      return tx`hazine ${signed(-points(e.gdpShare))}`;
    case 'debt':
      return tx`borç ${signed(points(e.gdpShare))}`;
    case 'unemployment':
      return tx`işsizlik ${signed(e.amount)}`;
    case 'relation': {
      const who = e.target === 'other' ? tx('karşı ülkeyle') : e.target === 'oilExporters' ? tx('petrol ülkeleriyle') : e.target === 'neighbors' ? tx('komşularla') : tx('demokrasilerle');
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

/** Şartlı seçimin yalnız şartı: senin sayın, gereken, tutup tutmadığı. */
export function gambleNeed(e: Extract<EventEffect, { type: 'gamble' }>, t: { won: boolean; have: number; need: number }): string {
  if (e.tilt === 'power') return t.won ? tx('Gücün onunkinden fazla, şart tutuyor.') : tx('Gücün onunkinden az, şart tutmuyor.');
  const name = e.tilt === 'stability' ? tx('istikrar') : e.tilt === 'credibility' ? tx('itibar') : tx('ilişki');
  return t.won ? tx`Gereken ${name} ${t.need}, sende ${t.have}: tutuyor.` : tx`Gereken ${name} ${t.need}, sende ${t.have}: tutmuyor.`;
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
