// Müttefiki savaşa çağırmak ve yapay zekânın ortak saldırıları. Kabul hesabı, bedel ve ayırma tek yerden çıkar.
import { areBlocPartners } from '../sim/diplomacy/actions';
import { getRelation, hasTreaty, isGuaranteeing, pairKey } from '../sim/diplomacy/relations';
import { strength } from '../sim/military/forces';
import { helpersStrength } from '../sim/military/odds';
import { canDeclareWar, isAtWar, signPeace } from '../sim/military/war';
import { warCost } from '../sim/output';
import { tx } from '../i18n';
import type { GameState, Pact, PlannedAttack } from '../sim/types';
import { puanDegeri } from './ekonomi';

export type Bedel = 'toprak' | 'hazine' | 'yok';
const PAY: Record<Bedel, Pact['pay']> = { toprak: 'land', hazine: 'money', yok: 'none' };
export const BEDELLER: readonly Bedel[] = ['yok', 'hazine', 'toprak']; // ucuzdan pahalıya
const KATKI: Record<Bedel, number> = { toprak: 25, hazine: 15, yok: 0 };
export const ORTAK_ESIK = 50, ORTAK_DIPLO = 12, AYIR_DIPLO = 10;
export const CESARET = 0.8; // iki ülke, güçleri hedefinkinin bu kadarına inmedikçe vazgeçmez
/** Ortak saldırıyı bozmak için savunanın geçmesi gereken güç. */
export const vazgecme = (saldiran: number): number => Math.floor(saldiran / CESARET);
const AYIR_PUAN = 25, AYIR_KAT = 1.5, AYNI_ORTAK = -15, ITTIFAK = 15, BASKA_SAVAS = -15, EN_AZ_GUC = 0.25;

type Guc = (id: string) => number;
/** Hedefin sayılan gücü: kendisi ve ona katılacaklar. */
export const savunanGuc = (s: GameState, guc: Guc, saldiran: string, hedef: string): number => Math.round(guc(hedef) * (1 + helpersStrength(s, saldiran, hedef) / Math.max(1, strength(s.countries[hedef], s.customModels))));
/** Ortağın beş günlük savaş gideri, hazine. */
export const ortakHazine = (s: GameState, m: string, d: string, para: number): number => Math.max(10, Math.min(60, Math.round(warCost(s, m, d) * puanDegeri(s.countries[m], para) * 5)));

/** Ortağın bu savaşa ne kadar istekli olduğu ve nedenleri; 50 ve üstü kabul eder. */
export function ortakPuan(s: GameState, guc: Guc, ben: string, m: string, d: string, bedel: Bedel, savunan: number, gecmis: readonly string[] = []) {
  const oran = (guc(ben) + guc(m)) / Math.max(1, savunan);
  const nedenler = [
    { ad: tx('İlişkiniz'), n: getRelation(s, ben, m) }, { ad: tx('İttifakınız'), n: hasTreaty(s, ben, m, 'alliance') || areBlocPartners(s, ben, m) ? ITTIFAK : 0 }, { ad: tx('Başka savaşı var'), n: savasta(s, m, d) ? BASKA_SAVAS : 0 }, { ad: tx('Hedefle ilişkisi'), n: -0.6 * getRelation(s, m, d) }, { ad: tx('Hedef ondan güçlü'), n: -0.3 * Math.max(0, guc(d) - guc(m)) },
    { ad: tx('Savaş yorgunluğu'), n: -0.5 * (s.countries[m]?.warExhaustion ?? 0) }, { ad: tx('Birlikte üstünsünüz'), n: oran >= 1.3 ? 15 : 0 }, { ad: tx('Birlikte zayıfsınız'), n: oran < 1 ? -15 : 0 },
    { ad: tx('Daha önce de çağırdın'), n: gecmis.includes(m) ? AYNI_ORTAK : 0 }, { ad: tx('Verdiğin karşılık'), n: KATKI[bedel] },
  ].map((x) => ({ ...x, n: Math.round(x.n) })).filter((x) => x.n);
  return { puan: nedenler.reduce((n, x) => n + x.n, 0), nedenler };
}
export const sozu = (s: GameState, m: string, d: string) => hasTreaty(s, m, d, 'alliance') || hasTreaty(s, m, d, 'nonAggression') || areBlocPartners(s, m, d) || isGuaranteeing(s, m, d);
const savasta = (s: GameState, id: string, haric = '') => Object.values(s.wars).some((w) => (w.attacker === id && w.defender !== haric) || (w.defender === id && w.attacker !== haric));
const planda = (s: GameState, id: string) => (s.plannedAttacks ?? []).some((p) => p.by.includes(id));
/** Bu ülke hedefe karşı ortak olabilir mi? */
export const ortakOlur = (s: GameState, guc: Guc, ben: string, m: string, d: string): boolean =>
  m !== ben && m !== d && !!s.countries[m] && !!s.countries[d] && !s.countries[m].overlordId && !isAtWar(s, ben, m) && !savasta(s, m) && !planda(s, m) && !sozu(s, m, d) && guc(m) >= EN_AZ_GUC * guc(d) && !canDeclareWar(s, m, d);

export function secenekler(s: GameState, guc: Guc, ben: string, m: string, d: string, para: number, savunan: number, gecmis: readonly string[], odeyebilir: (n: number) => boolean) {
  const hz = ortakHazine(s, m, d, para);
  const secenek = [...BEDELLER].reverse().map((bedel) => {
    const { puan, nedenler } = ortakPuan(s, guc, ben, m, d, bedel, savunan, gecmis), eksik = Math.max(0, ORTAK_ESIK - puan), hazine = bedel === 'hazine' ? hz : 0;
    const engel = eksik ? tx`${eksik} puan eksik` : hazine && !odeyebilir(hazine) ? tx`${hazine} hazine gerek` : '';
    return { bedel, ad: bedel === 'toprak' ? tx('Toprağın yarısı') : bedel === 'hazine' ? tx`${hazine} hazine` : tx('Karşılıksız'), hazine, katki: KATKI[bedel], puan, esik: ORTAK_ESIK, olur: !eksik, eksik, engel, saglam: puan - AYIR_PUAN >= ORTAK_ESIK, nedenler };
  });
  return { guc: guc(m), saldiran: guc(ben) + guc(m), vazgecme: vazgecme(guc(ben) + guc(m)), secenek, oneri: BEDELLER.find((b) => !secenek.find((x) => x.bedel === b)!.engel) ?? ('' as const) };
}

/** Hedefin ortağı ayırma hamlesi: bedeli ve sonuç verip vermeyeceği. */
export function ayirSonuc(s: GameState, guc: Guc, p: PlannedAttack, para: number) {
  const { lead, ally, pay } = p.pact!, bedel = (Object.keys(PAY) as Bedel[]).find((b) => PAY[b] === pay)!;
  const { puan } = ortakPuan(s, guc, lead, ally, p.target, bedel, savunanGuc(s, guc, lead, p.target)), kalir = puan - AYIR_PUAN;
  return { hazine: Math.round(ortakHazine(s, ally, p.target, para) * AYIR_KAT), diplomasi: AYIR_DIPLO, olur: kalir < ORTAK_ESIK, direnir: Math.max(0, kalir - ORTAK_ESIK + 1) };
}
export const ayir = (s: GameState, p: PlannedAttack): GameState => ({ ...s, plannedAttacks: s.plannedAttacks!.map((x) => (x === p ? { ...p, by: p.by.filter((u) => u !== p.pact!.ally), pact: { ...p.pact!, split: true } } : x)) });

export const planKur = (s: GameState, lead: string, ally: string, target: string, bedel: Bedel, sure: number): GameState => ({ ...s, plannedAttacks: [...(s.plannedAttacks ?? []), { target, by: [lead, ally], day: s.day + sure, pact: { lead, ally, pay: PAY[bedel], since: s.day } }] });

export const bedelPay = (b: Bedel): Pact['pay'] => PAY[b];

/** Kuran ülke savaşı bitirince yanında girenlerin cephesi de kapanır. */
export function ortakBitir(once: GameState, s: GameState): GameState {
  for (const k in once.wars) {
    const w = once.wars[k], p = w.pact; if (!p || !(k in s.wars)) continue;
    const d = w.attacker === p.ally ? w.defender : w.attacker, asil = pairKey(p.lead, d);
    if (k !== asil && asil in once.wars && !(asil in s.wars) && s.countries[p.ally] && s.countries[d]) s = signPeace(s, p.ally, d);
  }
  return s;
}
