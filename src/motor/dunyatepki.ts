// Savaşa dünyanın tepkisinin ekrana giden hâli: savaştan önce "kim ne yapar", savaş sürerken "kim ne yapıyor",
// müttefik çağrısında hangi yanıt neye mal olur. Kural src/sim/diplomacy/reactions.ts içindedir, burada hesap yapılmaz.
import { STRAIT_NAMES } from '../sim/trade/goods';
import { tx } from '../i18n';
import { isGuaranteeing, hasTreaty, isSanctioning } from '../sim/diplomacy/relations';
import { AFTERMATH_DAYS, canCut, FOND, LATE_FRONT, REACTION_LEVELS, straitAgainst, warReactions, type ReactionHold } from '../sim/diplomacy/reactions';
import { strength } from '../sim/military/forces';
import { truceUntil } from '../sim/military/strategy';
import { zaman } from '../sim/clock';
import { CALL_COST, warKey, type CallAnswer, CALL_DECLINED, canDeclareWar } from '../sim/military/war';
import { relianceOn } from '../sim/trade/restrictions';
import { straitNeed } from '../sim/trade/straits';
import type { GameState, StraitId, WarReactionLevel } from '../sim/types';

type Ad = (id: string) => string;
type Guc = (id: string) => number;

export const TEPKI_AD: Record<WarReactionLevel, string> = {
  join: tx('Savaşa girer'),
  strait: tx('Boğazını kapatır'),
  arms: tx('Silah gönderir, yaptırım uygular'),
  sanction: tx('Yaptırım uygular'),
  trade: tx('Ticareti keser'),
  condemn: tx('Kınar'),
};
const ENGEL: Record<ReactionHold, string> = {
  weak: tx('gücü yetmiyor'),
  far: tx('ulaşamıyor'),
  pact: tx('seninle saldırmazlığı var'),
  truce: tx('seninle ateşkesi var'),
  busy: tx('iki savaşı var'),
  tired: tx('yorgun'),
  fond: tx('seninle arası iyi'),
  full: '', // zaten beş ülke giriyor
};
const yuzde = (n: number) => Math.round(n * 100);

export interface TepkiUlke {
  id: string;
  ad: string;
  guc: number;
  pay: number; // saldıranın bu ülkeye ya da boğaza muhtaçlığı, yüzde
  bogaz: string;
  engel: string; // sözü var ama savaşa girmiyor: nedeni
  gec: boolean; // cephe yarıyı geçerse girer
}
export interface TepkiGrup { id: WarReactionLevel; ad: string; ulkeler: TepkiUlke[] }

const grupla = (L: { level: WarReactionLevel; u: TepkiUlke }[]): TepkiGrup[] =>
  REACTION_LEVELS.map((id) => ({ id, ad: TEPKI_AD[id], ulkeler: L.filter((x) => x.level === id).map((x) => x.u) })).filter((g) => g.ulkeler.length > 0);

const ulkeYap = (s: GameState, saldiran: string, id: string, level: WarReactionLevel, strait: StraitId | undefined, ad: Ad, guc: Guc): TepkiUlke => ({
  id, ad: ad(id), guc: guc(id), gec: false, engel: '',
  pay: level === 'strait' && strait ? yuzde(straitNeed(s, saldiran, strait).need) : level === 'join' || level === 'condemn' ? 0 : yuzde(relianceOn(s, saldiran, id)),
  bogaz: strait ? STRAIT_NAMES[strait] : '',
});

/** `ben` bu ülkeye saldırırsa kim ne yapar? */
export function tepkiOnizle(s: GameState, ben: string, id: string, ad: Ad, guc: Guc) {
  const L = warReactions(s, ben, id), giren = L.filter((r) => r.level === 'join');
  const ham = (x: string) => strength(s.countries[x], s.customModels);
  const karsi = giren.reduce((n, r) => n + ham(r.id), ham(id)), benim = Math.max(1, ham(ben));
  return {
    gruplar: grupla(L.map((r) => ({ level: r.level, u: { ...ulkeYap(s, ben, r.id, r.level, r.strait, ad, guc), engel: r.hold ? ENGEL[r.hold] : '', gec: !!r.late } }))),
    giren: giren.length,
    onlem: L.filter((r) => r.level !== 'join' && r.level !== 'condemn').length,
    kinama: L.filter((r) => r.level === 'condemn').length,
    benGuc: guc(ben),
    karsiGuc: guc(id) + giren.reduce((n, r) => n + guc(r.id), 0),
    kat: Math.round((karsi / benim) * 100) / 100,
    esik: { dost: FOND, cephe: LATE_FRONT, sonra: AFTERMATH_DAYS },
  };
}

/** Süren savaşta alınmış önlemler. */
export function tepkiSuren(s: GameState, a: string, b: string, ad: Ad, guc: Guc) {
  const kayit = s.warReactions?.[warKey(a, b)];
  if (!kayit) return null;
  const { attacker } = kayit;
  return {
    saldiran: attacker,
    gruplar: grupla(Object.entries(kayit.by).filter(([id]) => s.countries[id] && s.countries[attacker]).map(([id, r]) => ({ level: r.level, u: { ...ulkeYap(s, attacker, id, r.level, r.strait, ad, guc), gec: !!r.late } }))),
    esik: { dost: FOND, cephe: LATE_FRONT, sonra: AFTERMATH_DAYS },
  };
}

/** Savaş çağrısına uymanın, önlemle yetinmenin ve uzak durmanın puanı. */
export const SOZ_PUAN: Record<WarReactionLevel, number> = { join: 40, strait: 20, arms: 20, sanction: 15, trade: 10, condemn: 0 };
export interface CagriSecenek { id: WarReactionLevel | 'refuse'; ad: string; alt: string; puan: number; bogaz?: StraitId; engel?: string }

const imza = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);
const CAGRI_AD: Record<CallAnswer, string> = {
  strait: tx('Boğazı kapat'),
  arms: tx('Silah gönder, yaptırım uygula'),
  sanction: tx('Yaptırım uygula'),
  trade: tx('Ticareti kes'),
  condemn: tx('Yalnız kına'),
};

/** Oyuncunun önündeki çağrıya verebileceği yanıtlar; her birinin bedeli baştan yazılıdır. Puanı motor ekler: biten anlaşmalar da hesaba girer. */
export function cagriSecenek(s: GameState, ben: string): CagriSecenek[] {
  const c = s.pendingWarCall;
  if (!c || !s.countries[c.attackerId] || !s.countries[ben]) return [];
  if (c.offensive) {
    const engel = canDeclareWar(s, ben, c.attackerId), toprak = c.pay === 'land' ? ' ' + tx('Alınan toprağın yarısı senin.') : '';
    return [{ id: 'join', ad: tx('Savaşa gir'), alt: tx('İlişki +14.') + toprak, puan: SOZ_PUAN.join, engel: engel ?? '' }, { id: 'refuse', ad: tx('Uzak dur'), alt: tx`İlişki ${imza(CALL_DECLINED)}, ittifakınız sürer.`, puan: 0 }];
  }
  const bogaz = straitAgainst(s, ben, c.attackerId), yaptirim = isSanctioning(s, ben, c.attackerId);
  const L: CallAnswer[] = [...(bogaz ? ['strait' as const] : []), 'arms', ...(yaptirim ? [] : ['sanction' as const]), ...(canCut(s, ben, c.attackerId) ? ['trade' as const] : []), 'condemn'];
  const alt = (id: CallAnswer) => {
    const { relation, credibility } = CALL_COST[id], B = [relation ? tx`ilişki ${imza(relation)}` : '', credibility ? tx`itibar ${imza(credibility)}` : ''].filter(Boolean).join(', ');
    const ne = id === 'strait' ? tx`${STRAIT_NAMES[bogaz!]} ona kapanır.` : id === 'arms' ? tx('Zırhlı, uçak ve İHA’larının %5’i gider.') : '';
    return [ne, B && `${B}.`].filter(Boolean).join(' ');
  };
  const ateskes = truceUntil(s, ben, c.attackerId) - s.day;
  return [
    { id: 'join', ad: tx('Savaşa gir'), alt: tx('İlişki +14, itibar +8.'), puan: SOZ_PUAN.join, engel: ateskes > 0 ? tx`Barış ateşkesi devam ediyor (${zaman(ateskes)} kaldı)` : '' },
    ...L.map((id) => ({ id, ad: CAGRI_AD[id], alt: alt(id), puan: SOZ_PUAN[id], ...(id === 'strait' ? { bogaz } : {}) })),
    { id: 'refuse', ad: tx('Uzak dur'), alt: hasTreaty(s, ben, c.allyId, 'alliance') ? tx('İttifak biter, itibarın çöker.') : isGuaranteeing(s, ben, c.allyId) ? tx('Koruma sözün düşer, itibarın çöker.') : tx('İlişki −35, itibarın çöker.'), puan: 0 },
  ];
}
