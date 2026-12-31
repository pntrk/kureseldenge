import type { GameState, PersonalityId, TreatyType } from './types';
import { isHuman } from './seats';
import { moodTreatyBias } from './fortune/mood';
import { tx } from '../i18n';

export type { PersonalityId } from './types';

export interface Personality {
  name: string;
  description: string;
  warHate: number; // komşuya kara savaşı açmak için ilişkinin altında kalması gereken eşik
  warRatio: number; // hedef + yakın müttefiklerine karşı gereken güç üstünlüğü katı
  treatyBias: number; // anlaşma tekliflerine genel yaklaşım (alıcı olarak)
  tradeBias: number; // ekonomik anlaşmalara ek yaklaşım (alıcı olarak)
}

/** Yapay zekâ tutumları. Dengeli, kişilik sisteminden önceki sabitlerle aynıdır. */
export const PERSONALITIES: Record<PersonalityId, Personality> = {
  balanced: {
    name: tx('Dengeli'),
    description: tx('Çıkarına göre davranır: ne kavga arar ne de her teklife koşar.'),
    warHate: -55,
    warRatio: 1.35,
    treatyBias: 0,
    tradeBias: 0,
  },
  expansionist: {
    name: tx('Yayılmacı'),
    description: tx('Zayıf komşularda fırsat kollar; daha az öfkeyle ve daha küçük güç üstünlüğüyle savaşa girer, anlaşmalara mesafelidir.'),
    warHate: -38,
    warRatio: 0.98,
    treatyBias: -10,
    tradeBias: 0,
  },
  pacifist: {
    name: tx('Barışsever'),
    description: tx('Savaştan sonuna kadar kaçınır, anlaşma tekliflerine sıcak bakar.'),
    warHate: -80,
    warRatio: 3,
    treatyBias: 10,
    tradeBias: 0,
  },
  mercantile: {
    name: tx('Tüccar'),
    description: tx('Ticaret, yatırım ve enerji anlaşmalarına çok açıktır.'),
    warHate: -70,
    warRatio: 3,
    treatyBias: 0,
    tradeBias: 15,
  },
};

export const ECONOMIC_TREATIES: ReadonlySet<TreatyType> = new Set<TreatyType>(['trade', 'customsUnion', 'energyPact', 'investment', 'creditLine']);
/** Askeri paktlar tutumdan etkilenmez: ittifak ağını oynatmak koalisyon savaşı zincirlerini tetikliyor (ölçüm: 11 tohum). */
export const MILITARY_TREATIES: ReadonlySet<TreatyType> = new Set<TreatyType>(['alliance', 'militaryAccess', 'militaryBase', 'intelSharing']);

/** Tohum ve ülke kimliğinden [0, 1) aralığında kararlı bir sayı (rastgelelik akışını tüketmez). */
export function hash01(seed: number, id: string): number {
  let h = (2166136261 ^ (seed >>> 0)) >>> 0;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Ülkelere tutum dağıtır: yaklaşık %40 dengeli, %20'şer yayılmacı, barışsever ve tüccar. */
export function assignPersonalities(ids: readonly string[], seed: number): Record<string, PersonalityId> {
  const out: Record<string, PersonalityId> = {};
  for (const id of ids) {
    const x = hash01(seed, id);
    out[id] = x < 0.4 ? 'balanced' : x < 0.6 ? 'expansionist' : x < 0.8 ? 'pacifist' : 'mercantile';
  }
  return out;
}

export function personalityOf(state: GameState, id: string): PersonalityId {
  const p = state.personalities?.[id];
  return p && p in PERSONALITIES ? p : 'balanced';
}

/** Alıcı yapay zekânın tutumundan gelen anlaşma eğilimi (oyuncu alıcıysa 0). */
export function treatyAttitude(state: GameState, to: string, type: TreatyType): number {
  if (isHuman(state, to)) return 0;
  const mood = moodTreatyBias(state, type, ECONOMIC_TREATIES.has(type));
  if (MILITARY_TREATIES.has(type)) return mood;
  const p = PERSONALITIES[personalityOf(state, to)];
  return p.treatyBias + (ECONOMIC_TREATIES.has(type) ? p.tradeBias : 0) + mood;
}
