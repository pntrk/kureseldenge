import { joinersOf } from '../sim/diplomacy/reactions';
// Ekonominin oyunun geri kalanıyla bağı: ekranda gösterilen her sayı motorun kendi hesabından gelir.
import { countryName, tx } from '../i18n';
import { hasTreaty, isSanctioning } from '../sim/diplomacy/relations';
import { capitalCostFor } from '../sim/diplomacy/geopolitics';
import { evaluateProposal } from '../sim/diplomacy/treaties';
import { buildPace, economicPull, outputOf, outputReasons, outputTarget, payCombatMult, researchPace, sanctionBite, sanctionCost, sanctionLoss, selfShield, supplyPace, TREATY_OUTPUT, treatyGain, unpaidOf, warCost } from '../sim/output';
import { RELIEF, reliefAnswer, sanctionLeft, standingOf } from '../sim/diplomacy/relief';

import type { Country, GameState, TreatyType } from '../sim/types';

const GUN = 24; // sezonun bir günü
const bir = (x: number) => Math.round(x * 10) / 10;

/** Üretimdeki bir puanın bir sezon günündeki vergi karşılığı, hazine. */
export const puanDegeri = (c: Country, paraBirim: number) => (c.gdp * c.taxRate * 0.01 * GUN) / 365 / paraBirim;

export interface EkonomiNeden { ad: string; n: number }
export interface EkonomiEtki { id: string; ad: string; n: number; yuzde: boolean }

export function ekonomiOzet(s: GameState, ben: string) {
  const c = s.countries[ben];
  if (!c) return null;
  const duzey = Math.round(outputOf(c) * 100);
  const hedef = Math.round(outputTarget(s, ben) * 100);
  const etki = (id: string, ad: string, x: number): EkonomiEtki => ({ id, ad, n: Math.round((x - 1) * 100), yuzde: true });
  const etkiler: EkonomiEtki[] = [
    etki('vergi', tx('Vergi geliri'), outputOf(c)),
    etki('uretim', tx('Birlik üretim hızı'), buildPace(c)),
    etki('cephane', tx('Cephane, yakıt ve füze'), supplyPace(c)),
    etki('arastirma', tx('Araştırma hızı'), researchPace(c)),
    { id: 'anlasma', ad: tx('Anlaşma masasındaki cazibe'), n: economicPull(c), yuzde: false },
    etki('ordu', tx('Cephe gücü (maaşlar)'), payCombatMult(c)),
  ];
  return {
    duzey, hedef,
    yon: Math.sign(hedef - duzey),
    nedenler: outputReasons(s, ben).map((r): EkonomiNeden => ({ ad: r.label, n: bir(r.amount) })).filter((r) => Math.abs(r.n) >= 0.3).sort((a, b) => Math.abs(b.n) - Math.abs(a.n)),
    etkiler,
    geciken: Math.round(unpaidOf(c) * 100),
    yaptirimlar: yaptirimOzet(s, ben),
  };
}

/** Bir ülkenin sana uyguladığı yaptırım: ne götürüyor, ne zaman kalkacak, istersen ne der. */
export function yaptirimDetay(s: GameState, ben: string, id: string, pay = 0) {
  if (!isSanctioning(s, id, ben)) return null;
  const c = reliefAnswer(s, ben, id), kalan = sanctionLeft(s, id, ben);
  return {
    id, ad: countryName(id, s.countries[id].name), kayip: bir(pay), kalan: kalan === null || !Number.isFinite(kalan) ? null : Math.max(1, kalan), oyuncu: kalan === null, karsi: isSanctioning(s, ben, id),
    olur: c.ok, eksik: Math.max(0, Math.ceil(c.need - c.score)), engel: c.block, bedel: RELIEF.cost, nedenler: c.reasons.map((r) => ({ ad: r.label, n: r.amount })),
  };
}
/** Üstündeki bütün yaptırımlar, en çok zarar verenden başlayarak. */
export function yaptirimOzet(s: GameState, ben: string) {
  const c = s.countries[ben], L = Object.values(s.sanctions).filter((x) => x.target === ben && s.countries[x.by]).map((x) => ({ id: x.by, ham: sanctionBite(s, x.by, ben) }));
  if (!c || L.length === 0) return null;
  const ham = L.reduce((n, x) => n + x.ham, 0), kayip = sanctionLoss(s, ben);
  return {
    kayip: bir(kayip), durum: standingOf(s, ben), tehdit: Math.round(c.threat ?? 0), esik: RELIEF.threat, kendine: Math.round(selfShield(s, ben) * 100),
    liste: L.sort((a, b) => b.ham - a.ham || (a.id < b.id ? -1 : 1)).map((x) => yaptirimDetay(s, ben, x.id, ham > 0 ? (kayip * x.ham) / ham : 0)!),
  };
}

/** Bu ülkeyle atılacak adımların aylık hazine karşılığı. */
export function ekonomiBag(s: GameState, ben: string, id: string, paraBirim: number) {
  const [a, b] = [s.countries[ben], s.countries[id]];
  if (!a || !b) return null;
  const [d, dO] = [puanDegeri(a, paraBirim), puanDegeri(b, paraBirim)];
  const yap = isSanctioning(s, ben, id) ? null : sanctionCost(s, ben, id);
  return {
    uretim: Math.round(outputOf(b) * 100),
    savas: { ben: Math.round(warCost(s, ben, id, joinersOf(s, ben, id).joins.length) * d), o: Math.round(warCost(s, id, ben) * dO) },
    yaptirim: yap && { ben: Math.round(yap.me * d), o: Math.round(yap.them * dO) },
  };
}

export const anlasmaDegeri = (s: GameState, ben: string, id: string, t: TreatyType, paraBirim: number) => bir(treatyGain(s, ben, id, t) * puanDegeri(s.countries[ben], paraBirim));

/** Bugün kabul edilecek ekonomik anlaşmalar, en kazançlısı önce. */
export function hazirAnlasmalar(s: GameState, ben: string, adaylar: Iterable<string>, paraBirim: number) {
  const c = s.countries[ben];
  if (!c) return [];
  const L: { id: string; tur: TreatyType; kazanc: number; bedel: number }[] = [];
  for (const id of adaylar) {
    if (id === ben || !s.countries[id]) continue;
    let en: (typeof L)[number] | null = null;
    for (const tur of Object.keys(TREATY_OUTPUT) as TreatyType[]) {
      if (hasTreaty(s, ben, id, tur)) continue;
      const bedel = capitalCostFor(s, tur);
      if ((c.diplomaticCapital ?? 0) < bedel) continue;
      const kazanc = anlasmaDegeri(s, ben, id, tur, paraBirim);
      if ((!en || kazanc > en.kazanc) && evaluateProposal(s, ben, id, tur).accepted) en = { id, tur, kazanc, bedel };
    }
    if (en) L.push(en);
  }
  return L.sort((x, y) => y.kazanc - x.kazanc || (x.id < y.id ? -1 : 1)).slice(0, 4);
}
