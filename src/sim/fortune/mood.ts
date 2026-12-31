import type { EventKind, GameState, MoodId, ResourceId, TreatyType } from '../types';
import { tx } from '../../i18n';

/** Dünyanın hali: her sezon başka bir havayla başlar, sezon içinde bir iki kez değişir. Herkesi aynı anda etkiler. */
export interface Mood {
  label: string;
  description: string;
  effects: string[]; // oyuncuya gösterilen etkiler
  energy: number; // enerji fiyatının dengesine eklenen
  growth: number; // herkese yıllık büyüme
  resource?: { id: ResourceId; have: number; lack: number }; // kaynağı olan ve olmayan ülkelere yıllık büyüme
  hate: number; // savaş açma eşiğine eklenen (artı = daha kolay kızar)
  friction: number; // kriz çıkma sıklığının çarpanı
  economic: number; // ekonomik anlaşmalara yatkınlık
  military: number; // ittifaklara yatkınlık
  events: Partial<Record<EventKind, number>>; // olay ağırlığı çarpanları
}

export const MOODS: Record<MoodId, Mood> = {
  calm: {
    label: tx('Sakin dünya'),
    description: tx('Büyük güçler soluklanıyor. Hazırlık yapmak ve dost edinmek için iyi bir zaman.'),
    effects: [tx('Krizler seyrek'), tx('Ülkeler anlaşmaya biraz daha açık')],
    energy: 0, growth: 0.004, hate: -4, friction: 0.7, economic: 4, military: 0, events: { diplomaticSummit: 1.6, investmentWave: 1.5, worldFair: 2 },
  },
  energy: {
    label: tx('Enerji krizi'),
    description: tx('Enerji pahalı ve kıt. Üretenler kazanıyor, dışarıdan alanlar zorlanıyor.'),
    effects: [tx('Enerji fiyatı yükselir'), tx('Petrolü olan ülkeler hızlı büyür, olmayanlar yavaşlar'), tx('Sınır gerilimi biraz artar')],
    energy: 0.4, growth: 0, resource: { id: 'oil', have: 0.012, lack: -0.006 }, hate: 1, friction: 1.1, economic: 0, military: 0, events: { energyCrisis: 3, opecCut: 2.5, offshoreDrill: 3, pipelineDeal: 2 },
  },
  arms: {
    label: tx('Silahlanma yarışı'),
    description: tx('Herkes ordusunu büyütüyor. Sınırlar gergin, küçük bir kıvılcım yetiyor.'),
    effects: [tx('Ülkeler savaşa daha çabuk girer'), tx('Sanayi ülkeleri hızlı büyür'), tx('Sınır krizleri sıklaşır')],
    energy: 0.05, growth: 0, resource: { id: 'industry', have: 0.008, lack: 0 }, hate: 5, friction: 1.6, economic: -3, military: 4, events: { border: 1.6, armsExportBoom: 3, spyRing: 2, borderShow: 2 },
  },
  trade: {
    label: tx('Ticaret baharı'),
    description: tx('Pazarlar açılıyor, yatırımcılar cesur. Anlaşma imzalayanların zamanı.'),
    effects: [tx('Bütün ekonomiler daha hızlı büyür'), tx('Ticaret anlaşmaları kolay kabul edilir'), tx('Savaş isteği azalır')],
    energy: -0.05, growth: 0.012, hate: -5, friction: 0.75, economic: 12, military: 0, events: { investmentWave: 2, techGiant: 2, oreTender: 2.5, worldFair: 2 },
  },
  coldWar: {
    label: tx('Soğuk savaş'),
    description: tx('Dünya kamplara bölünüyor. Tarafsız kalmak zorlaşıyor.'),
    effects: [tx('İttifaklar kolay kurulur, ama kolay da bozulur'), tx('Casusluk olayları artar'), tx('Krizler sıklaşır')],
    energy: 0.05, growth: -0.002, hate: 2, friction: 1.3, economic: -6, military: 8, events: { spyRing: 3, cyberAttack: 2.5, defector: 3, border: 1.3 },
  },
  famine: {
    label: tx('Büyük kuraklık'),
    description: tx('Hasat zayıf, gıda pahalı. Tarım ülkeleri pazarlıkta güçlü.'),
    effects: [tx('Tarımı güçlü ülkeler hızlı büyür, ötekiler yavaşlar'), tx('Göç ve protesto olayları artar')],
    energy: 0, growth: 0, resource: { id: 'agriculture', have: 0.008, lack: -0.007 }, hate: 1, friction: 1.15, economic: 3, military: 0, events: { drought: 4, refugees: 2, protests: 2, costOfLiving: 2.5, goodHarvest: 0.2 },
  },
  debt: {
    label: tx('Borç fırtınası'),
    description: tx('Bankalar para vermiyor, piyasalar gergin. Kasası dolu olan rahat eder.'),
    effects: [tx('Bütün ekonomiler yavaşlar'), tx('Ekonomik kriz olayları artar')],
    energy: -0.1, growth: -0.009, hate: 0, friction: 1, economic: 2, military: 0, events: { crisis: 3, factoryStrike: 2, scandal: 1.5, boom: 0.3, officers: 1.5 },
  },
};

export const MOOD_IDS = Object.keys(MOODS) as MoodId[];

export const moodOf = (state: GameState): Mood | null => (state.fortune ? MOODS[state.fortune.mood] ?? null : null);

const MILITARY: ReadonlySet<TreatyType> = new Set<TreatyType>(['alliance', 'nonAggression']);

/** Dünyanın halinden gelen anlaşma yatkınlığı. */
export function moodTreatyBias(state: GameState, type: TreatyType, economic: boolean): number {
  const m = moodOf(state);
  return !m ? 0 : economic ? m.economic : MILITARY.has(type) ? m.military : 0;
}
