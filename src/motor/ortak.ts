// Ortak harekât: bir ülkeyi, karşılığı önceden anlaşılmış bir ortakla aynı gün vurmak. Kabul hesabı, bedel ve ayırma tek yerden çıkar.
import { areBlocPartners } from '../sim/diplomacy/actions';
import { joinersOf } from '../sim/diplomacy/reactions';
import { getRelation, hasTreaty, isGuaranteeing, pairKey } from '../sim/diplomacy/relations';
import { strength } from '../sim/military/forces';
import { helpersStrength } from '../sim/military/odds';
import { canDeclareWar, declareWar, defenceStake, isAtWar, signPeace } from '../sim/military/war';
import { warCost } from '../sim/output';
import { tx } from '../i18n';
import type { GameState, Pact, PlannedAttack } from '../sim/types';
import { puanDegeri } from './ekonomi';

/**
 * Planlı ortak saldırının anahtarı. Ölçüm (araclar/denge/dal_olc.mjs, aynı kayıttan üç dal, 34 çift, 16 günlük puan: hiç / yalnız / ortakla):
 * üstün hedef 1393/933/1240, denk 1393/706/933, zayıf 1363/234/490. Ortakla saldırmak her sınıfta yalnız saldırmaktan iyi.
 */
export const ortakAyar = { acik: true };
export type Bedel = 'toprak' | 'hazine' | 'yok';
const PAY: Record<Bedel, Pact['pay']> = { toprak: 'land', hazine: 'money', yok: 'none' };
export const BEDELLER: readonly Bedel[] = ['yok', 'hazine', 'toprak']; // ucuzdan pahalıya
const KATKI: Record<Bedel, number> = { toprak: 25, hazine: 15, yok: 0 };
export const ORTAK_ESIK = 50, ORTAK_DIPLO = 12, ORTAK_SURE = 48, AYIR_DIPLO = 10;
export const VAZGEC_ILISKI = 10; // planından dönen ülkenin ortağıyla ilişkisi bu kadar düşer
export const CESARET = 0.8; // iki ülke, güçleri hedefinkinin bu kadarına inmedikçe vazgeçmez
/** Ortak saldırıyı bozmak için savunanın geçmesi gereken güç. */
export const vazgecme = (saldiran: number): number => Math.floor(saldiran / CESARET);
const AYIR_PUAN = 25, AYIR_KAT = 1.5, AYNI_ORTAK = -15, EN_AZ_GUC = 0.25;

type Guc = (id: string) => number;
/** Hedefin sayılan gücü: kendisi ve ona katılacaklar. */
export const savunanGuc = (s: GameState, guc: Guc, saldiran: string, hedef: string): number => Math.round(guc(hedef) * (1 + helpersStrength(s, saldiran, hedef) / Math.max(1, strength(s.countries[hedef], s.customModels))));
/** Ortağın beş günlük savaş gideri, hazine. */
export const ortakHazine = (s: GameState, m: string, d: string, para: number): number => Math.max(10, Math.min(60, Math.round(warCost(s, m, d) * puanDegeri(s.countries[m], para) * 5)));

/** Ortağın bu savaşa ne kadar istekli olduğu ve nedenleri; 50 ve üstü kabul eder. */
export function ortakPuan(s: GameState, guc: Guc, ben: string, m: string, d: string, bedel: Bedel, savunan: number, gecmis: readonly string[] = []) {
  const oran = (guc(ben) + guc(m)) / Math.max(1, savunan);
  const nedenler = [
    { ad: tx('İlişkiniz'), n: getRelation(s, ben, m) }, { ad: tx('Hedefle ilişkisi'), n: -0.6 * getRelation(s, m, d) }, { ad: tx('Hedef ondan güçlü'), n: -0.3 * Math.max(0, guc(d) - guc(m)) },
    { ad: tx('Savaş yorgunluğu'), n: -0.5 * (s.countries[m]?.warExhaustion ?? 0) }, { ad: tx('Birlikte üstünsünüz'), n: oran >= 1.3 ? 15 : 0 }, { ad: tx('Birlikte zayıfsınız'), n: oran < 1 ? -15 : 0 },
    { ad: tx('Aynı ortakla yeniden'), n: gecmis.includes(m) ? AYNI_ORTAK : 0 }, { ad: tx('Verdiğin karşılık'), n: KATKI[bedel] },
  ].map((x) => ({ ...x, n: Math.round(x.n) })).filter((x) => x.n);
  return { puan: nedenler.reduce((n, x) => n + x.n, 0), nedenler };
}
const sozu = (s: GameState, m: string, d: string) => hasTreaty(s, m, d, 'alliance') || hasTreaty(s, m, d, 'nonAggression') || areBlocPartners(s, m, d) || isGuaranteeing(s, m, d);
const savasta = (s: GameState, id: string) => Object.values(s.wars).some((w) => w.attacker === id || w.defender === id);
const planda = (s: GameState, id: string) => (s.plannedAttacks ?? []).some((p) => p.by.includes(id));
/** Bu ülke hedefe karşı ortak olabilir mi? */
export const ortakOlur = (s: GameState, guc: Guc, ben: string, m: string, d: string): boolean =>
  m !== ben && m !== d && !!s.countries[m] && !!s.countries[d] && !s.countries[m].overlordId && !isAtWar(s, ben, m) && !savasta(s, m) && !planda(s, m) && !sozu(s, m, d) && guc(m) >= EN_AZ_GUC * guc(d) && !canDeclareWar(s, m, d);

/** Teklif listesi: en istekli dört ülke, her karşılığın sonucu yazılı. */
export function ortakListe(s: GameState, guc: Guc, ben: string, d: string, para: number, adi: (id: string) => string, gecmis: readonly string[], zafer: (oran: number) => number, odeyebilir: (n: number) => boolean) {
  const savunan = savunanGuc(s, guc, ben, d), stake = defenceStake(s, d, joinersOf(s, ben, d).joins), oz = (id: string) => strength(s.countries[id], s.customModels);
  const adaylar = Object.keys(s.countries).filter((m) => ortakOlur(s, guc, ben, m, d)).map((m) => ({ m, n: ortakPuan(s, guc, ben, m, d, 'toprak', savunan, gecmis).puan })).sort((x, y) => y.n - x.n || guc(y.m) - guc(x.m) || (x.m < y.m ? -1 : 1)).slice(0, 4).map(({ m }) => ({ id: m, ad: adi(m), ...secenekler(s, guc, ben, m, d, para, savunan, gecmis, odeyebilir), oran: stake / Math.max(1, oz(ben) + oz(m)), zafer: zafer(stake / Math.max(1, oz(ben) + oz(m))) }));
  return { savunan, oranYalniz: stake / Math.max(1, oz(ben)), zaferYalniz: zafer(stake / Math.max(1, oz(ben))), adaylar };
}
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

export const planKur = (s: GameState, lead: string, ally: string, target: string, bedel: Bedel, sure = ORTAK_SURE): GameState => ({ ...s, plannedAttacks: [...(s.plannedAttacks ?? []), { target, by: [lead, ally], day: s.day + sure, pact: { lead, ally, pay: PAY[bedel], since: s.day } }] });

/** Ortağı savaşa sokar ve anlaşmayı iki savaşa da yazar. Kuranın zafer puanı, ortağın gücü eklenince azalır. */
export function ortakGirer(s: GameState, lead: string, ally: string, d: string, pay: Pact['pay']): GameState {
  let n = isAtWar(s, ally, d) ? s : declareWar(s, ally, d, true, true);
  const a = pairKey(lead, d), b = pairKey(ally, d), w = n.wars[a], y = n.wars[b];
  if (!w || !y) return n;
  const pact: Pact = { lead, ally, pay, since: s.day }, ek = strength(n.countries[ally], n.customModels), yan = w.attacker === lead ? 'a' : 'd';
  n = { ...n, wars: { ...n.wars, [a]: { ...w, pact, ...(w.stake ? { stake: { ...w.stake, [yan]: w.stake[yan] + ek } } : {}) }, [b]: { ...y, pact } } };
  return n;
}
export const bedelPay = (b: Bedel): Pact['pay'] => PAY[b];

/** Kuran ülke savaşı bitirince ortağın cephesi de kapanır. */
export function ortakBitir(once: GameState, s: GameState): GameState {
  for (const k in once.wars) {
    const p = once.wars[k].pact; if (!p || k in s.wars) continue;
    const d = once.wars[k].attacker === p.lead || once.wars[k].attacker === p.ally ? once.wars[k].defender : once.wars[k].attacker, y = pairKey(p.ally, d);
    if (k === pairKey(p.lead, d) && y in s.wars && s.wars[y].pact && s.countries[p.ally] && s.countries[d]) s = signPeace(s, p.ally, d);
  }
  return s;
}
