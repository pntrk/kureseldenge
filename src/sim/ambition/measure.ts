import { defenseBlocAlliesOf } from '../diplomacy/actions';
import { alliesIndex, partnersIndex } from '../diplomacy/effects';
import { getRelation, hasTreaty, isGuaranteeing } from '../diplomacy/relations';
import { strength } from '../military/forces';
import { attackOdds } from '../military/odds';
import { truceUntil } from '../military/strategy';
import { warKey } from '../military/war';
import { dares, isArmed, shieldOf } from '../nuclear/shield';
import { PERSONALITIES, personalityOf } from '../personality';
import { GOODS } from '../trade/goods';
import { temperDrift } from '../fortune/step';
import { needFrom } from '../trade/network';
import { clamp, type Ambition, type GameState } from '../types';
import { CIRCLE_GAIN, CONTAIN_GAIN, EXPOSED_DAYS, SELF_RELY_NEED } from './catalog';
import { num, tx } from '../../i18n';

export interface Measure {
  progress: number; // 0–1
  done: boolean;
  void: boolean; // hedef anlamını yitirdi
  detail: string; // ölçünün kısa yazısı
}

const FRIENDLY_ENOUGH = 5; // hedefteki ülkeyle ilişki buna çıkınca düşmanlık biter
const SAFE_SELLER = 20;
const EXPOSED = { hate: -10, ratio: 1.25 };
const BYSTANDER = { hate: -2, ratio: 1 };
const DRIVEN = { hate: 12, ratio: 0.88 };
const BACKED_RATIO = 0.8;
const BACKER_SHARE = 0.5; // korunmak isteyeni destekleyen oyuncunun gücünden sayılan pay
const SLIPPED = 0.12; // öne geçmek isteyen bu kadar geriye düşerse vazgeçer
const VOID: Measure = { progress: 0, done: false, void: true, detail: '' };

const unit = (x: number) => clamp(Number.isFinite(x) ? x : 0, 0, 1);
const percent = (x: number) => tx`%${Math.round(x * 100)}`;
const times = (x: number) => num(x, { maximumFractionDigits: 1 });
const powerOf = (state: GameState, id: string) => strength(state.countries[id], state.customModels);

/** Gizli niyetin ifşa edilmesinin etkisi sürüyor mu? */
export const isExposed = (state: GameState, a: Ambition): boolean => a.exposed !== undefined && state.day - a.exposed < EXPOSED_DAYS;

/** Komşuya kara savaşı açmanın öfke eşiği ve gereken güç üstünlüğü: tutumdan gelir, boyun eğdirme hedefinde gevşer, hedefi bu olmayanda ve ifşa edilmişte sertleşir. */
export function warTemper(state: GameState, id: string, target: string): { hate: number; ratio: number } {
  const { warHate: calmHate, warRatio: calmRatio } = PERSONALITIES[personalityOf(state, id)];
  const drift = temperDrift(state, id, target); // dünyanın hali ve ülkenin o dönemki mizacı
  const warHate = calmHate + drift.hate, natural = Math.min(calmRatio, drift.nerve) * drift.ratio;
  const warRatio = natural * dares(state, id, target); // nükleer kalkan caydırır
  if (!state.ambitions) return { hate: warHate, ratio: warRatio };
  const a = state.ambitions.active[id];
  if (a?.kind !== 'dominate' || a.target !== target) return { hate: warHate + BYSTANDER.hate, ratio: warRatio * BYSTANDER.ratio };
  if (isExposed(state, a)) return { hate: warHate + EXPOSED.hate, ratio: warRatio * EXPOSED.ratio };
  return { hate: warHate + DRIVEN.hate, ratio: warRatio * (a.backed ? BACKED_RATIO : DRIVEN.ratio) };
}

/** Saldırıya uğrarsa yanında duracak ülkeler: müttefikler, garantörler, savunma bloğu; tehdidin müttefiki sayılmaz. */
export function protectorsOf(state: GameState, id: string, threat: string): string[] {
  const out = new Set([...(alliesIndex(state)[id] ?? []), ...defenseBlocAlliesOf(state, id, threat)]);
  for (const key in state.guarantees) if (state.guarantees[key].target === id) out.add(state.guarantees[key].guarantor);
  return [...out].filter((x) => x !== threat && state.countries[x] && !hasTreaty(state, x, threat, 'alliance'));
}

/** Kendi gücü ve koruyucularının toplamının, tehdidin gücüne oranı. */
export function protection(state: GameState, id: string, threat: string): number {
  return protectorsOf(state, id, threat).reduce((sum, x) => sum + powerOf(state, x), powerOf(state, id)) / Math.max(powerOf(state, threat), 1);
}

const isSheltering = (state: GameState, id: string, other: string) => hasTreaty(state, id, other, 'alliance') || isGuaranteeing(state, id, other) || defenseBlocAlliesOf(state, other).includes(id);

/** Rakibin, bu ülkenin yanında duran komşuları. */
export function containers(state: GameState, id: string, rival: string): string[] {
  return (state.neighbors[rival] ?? []).filter((n) => n !== id && state.countries[n] && isSheltering(state, id, n));
}

/** Ülkenin bölgesi: komşuları ve onların komşuları. */
export function regionOf(state: GameState, id: string): string[] {
  const near = state.neighbors[id] ?? [];
  const out = new Set(near);
  for (const n of near) for (const two of state.neighbors[n] ?? []) out.add(two);
  out.delete(id);
  return [...out].filter((x) => state.countries[x]);
}

/** Bölgede en az bir anlaşması olan ortakların sayısı. */
export function regionPartners(state: GameState, id: string): number {
  const partners = partnersIndex(state).get(id);
  return partners ? regionOf(state, id).filter((x) => partners.has(x)).length : 0;
}

const counted = (label: string, gained: number, goal: number): Measure => ({
  progress: unit(gained / goal),
  done: gained >= goal,
  void: false,
  detail: `${label} ${clamp(gained, 0, goal)}/${goal}`,
});

function dominance(state: GameState, id: string, target: string): Measure {
  if (state.annexed[target] === id || state.countries[target]?.overlordId === id) return { progress: 1, done: true, void: false, detail: tx('Boyun eğdi') };
  const t = state.countries[target];
  if (!t || t.overlordId || hasTreaty(state, id, target, 'alliance')) return VOID;
  const war = state.wars[warKey(id, target)];
  if (war) {
    const held = unit((war.attacker === id ? war.control : -war.control) / 100);
    return { progress: 0.5 + 0.5 * held, done: false, void: false, detail: tx`Cephe ${percent(held)}` };
  }
  if (truceUntil(state, id, target) > state.day || isArmed(state, target)) return VOID; // savaştı, ateşkes yaptı: hedef kapandı
  const { ratio } = warTemper(state, id, target);
  const odds = attackOdds(state, id, target);
  return { progress: 0.5 * unit(odds / ratio), done: false, void: odds < 1 || getRelation(state, id, target) >= FRIENDLY_ENOUGH, detail: tx`Güç ${times(odds)} / ${times(ratio)} kat` };
}

/** Hedefin bugünkü durumu. Yapay zekânın karar ölçüleriyle aynıdır. */
export function measure(state: GameState, id: string, a: Ambition): Measure {
  const me = state.countries[id];
  if (!me) return VOID;
  const { target } = a;
  const helped = a.backed ? 1 : 0; // desteği veren oyuncu da bir ortak sayılır
  if (a.kind === 'circle') return counted(tx('Ortak'), regionPartners(state, id) - a.base + helped, CIRCLE_GAIN);
  if (!target) return VOID;
  if (a.kind === 'dominate') return dominance(state, id, target);
  const other = state.countries[target];
  if (!other) return VOID;
  const relation = getRelation(state, id, target);
  switch (a.kind) {
    case 'contain':
      return relation >= FRIENDLY_ENOUGH || other.overlordId ? VOID : counted(tx('Komşu'), containers(state, id, target).length - a.base + helped, CONTAIN_GAIN);
    case 'shelter': {
      if (other.overlordId) return VOID; // uydu kendi başına tehdit değildir
      const backer = a.backed ? (a.backedBy ?? state.playerId) : null;
      const ratio = protection(state, id, target) + (backer && state.countries[backer] ? (BACKER_SHARE * powerOf(state, backer)) / Math.max(powerOf(state, target), 1) : 0);
      if (shieldOf(state, id, target)) return { progress: 1, done: true, void: false, detail: tx('Nükleer şemsiye') };
      return { progress: unit(ratio), done: ratio >= 1, void: relation >= 0 && !(warKey(id, target) in state.wars), detail: tx`Koruma ${percent(unit(ratio))}` };
    }
    case 'surpass': {
      const ratio = me.gdp / other.gdp;
      return { progress: ratio > 1 ? 1 : unit((ratio - a.base) / Math.max(1 - a.base, 1e-6)), done: ratio > 1, void: ratio < a.base - SLIPPED, detail: tx`GSYİH’sinin ${percent(ratio)} kadarı` };
    }
    case 'selfRely': {
      const good = a.good;
      if (!good || !state.trade?.supply[id] || relation >= SAFE_SELLER) return VOID;
      const need = needFrom(state, id, target, good);
      return { progress: unit((a.base - need) / Math.max(a.base - SELF_RELY_NEED, 1e-6)), done: need <= SELF_RELY_NEED, void: false, detail: `${GOODS[good].label} ${percent(need)}` };
    }
  }
}
