// Tepkisel yapay zekâ katmanı: çekirdek 30 günlük döngüye dokunmadan sınır yığınağı,
// savaş başlangıcı, cephe kırılması ve ticari baskılara günler içinde karşılık verir.
import { isHuman } from '../sim/seats';
import { restrictKey, supplyAction, straitAction } from '../sim/ai';
import { adjustRelation, getRelation, hasTreaty, isSanctioning, pairKey, sanctionKey } from '../sim/diplomacy/relations';
import { imposeSanction } from '../sim/diplomacy/treaties';
import { branchPower, canDeployTo, setDeployment, strength } from '../sim/military/forces';
import { bestProducible, productionCost } from '../sim/military/parts';
import { orderUnits, recruitableCount, unitCost } from '../sim/military/recruit';
import { UNITS } from '../sim/military/units';
import { isAtWar, warsOf } from '../sim/military/war';
import { AI_RESTRICTION_DAYS } from '../sim/trade/goods';
import { bestRestriction, restrictExport } from '../sim/trade/restrictions';
import { tx } from '../i18n';
import { UNIT_TYPES, type GameState, type UnitType } from '../sim/types';

export type Karakter = 'fatih' | 'kale' | 'tuccar' | 'sanayici' | 'mucit' | 'diplomat' | 'enerji' | 'kurtarici';

export interface TepkiOlay {
  tur: 'iyi' | 'kotu' | 'bilgi';
  metin: string;
  ulke?: string;
}

export interface TepkiDurum {
  sonTepki: Record<string, number>;
  uyarilan: Record<string, number>;
  cepheEsik: Record<string, number>;
  sonGun: number;
}

export function tepkiBaslat(): TepkiDurum {
  return { sonTepki: {}, uyarilan: {}, cepheEsik: {}, sonGun: -1 };
}

export interface TepkiBaglam {
  s: GameState;
  ben: string;
  profiller: Record<string, Karakter>;
  cepheGuc: (id: string) => number;
  adi: (id: string) => string;
  durum: TepkiDurum;
}

export interface TepkiSonuc {
  s: GameState;
  olaylar: TepkiOlay[];
}

const SAVAS_BEKLEME = 6;
const SINIR_BEKLEME = 14;
const BASKI_BEKLEME = 10;

function cepheleriDengele(s: GameState, id: string, pay = 0.8): GameState {
  const c = s.countries[id];
  if (!c) return s;
  const wars = warsOf(s, id);
  const fronts = wars
    .map((w) => (w.attacker === id ? w.defender : w.attacker))
    .filter((e) => s.countries[e] && canDeployTo(s, id, e));
  if (!fronts.length) return s;

  const agirliklar = fronts.map((e) => Math.max(1, strength(s.countries[e], s.customModels)));
  const toplam = agirliklar.reduce((a, b) => a + b, 0);
  const havuz = c.troops * pay;
  let next = s;
  for (let i = 0; i < fronts.length; i++) {
    const hedef = fronts[i];
    const miktar = Math.round(havuz * (agirliklar[i] / toplam));
    next = setDeployment(next, id, hedef, miktar);
  }
  return next;
}

function acilBirlikSiparisi(s: GameState, id: string, dusmanId: string, karakter?: Karakter): { s: GameState; siparis: boolean } {
  const c = s.countries[id];
  if (!c || s.recruitment.some((r) => r.countryId === id)) return { s, siparis: false };
  const dusman = s.countries[dusmanId];
  const tercih: UnitType[] =
    karakter === 'fatih' || karakter === 'sanayici'
      ? ['armor', 'infantry', 'drones', 'air']
      : karakter === 'kale'
        ? ['infantry', 'drones', 'armor', 'air']
        : karakter === 'mucit'
          ? ['drones', 'air', 'armor', 'infantry']
          : ['infantry', 'armor', 'drones', 'air'];

  const hedefPay: Record<UnitType, number> = c.coastal
    ? { infantry: 0.3, armor: 0.22, air: 0.2, navy: 0.14, drones: 0.14 }
    : { infantry: 0.36, armor: 0.26, air: 0.22, navy: 0, drones: 0.16 };
  if (dusman) {
    const dTop = Math.max(1, UNIT_TYPES.reduce((n, u) => n + branchPower(dusman, u, s.customModels), 0));
    if (branchPower(dusman, 'armor', s.customModels) / dTop > 0.26) hedefPay.drones += 0.08;
    if (branchPower(dusman, 'air', s.customModels) / dTop > 0.24) hedefPay.air += 0.08;
    if (c.coastal && branchPower(dusman, 'navy', s.customModels) / dTop > 0.16) hedefPay.navy += 0.08;
  }

  const toplam = Math.max(1, UNIT_TYPES.reduce((n, u) => n + branchPower(c, u, s.customModels), 0));
  const adaylar = [...new Set([...tercih, ...(c.coastal ? (['navy'] as UnitType[]) : [])])]
    .filter((u) => u !== 'navy' || c.coastal)
    .sort((a, b) => (hedefPay[b] - branchPower(c, b, s.customModels) / toplam) - (hedefPay[a] - branchPower(c, a, s.customModels) / toplam));

  for (const u of adaylar) {
    const hedefAdet = UNITS[u].orderSizes[0];
    const adet = recruitableCount(s, id, hedefAdet, u);
    if (adet < 1) continue;
    const birim = u === 'infantry' ? unitCost(c, u) : productionCost(s, id, bestProducible(s, id, u));
    if (c.treasury > 2.4 * adet * birim) {
      return { s: orderUnits(s, id, u, adet), siparis: true };
    }
  }
  return { s, siparis: false };
}

/** Günlük tepkisel YZ denetimi: sınır yığınağı, yeni savaş ve cephe kırılmalarına anlık tepki verir. */
export function tepkiAdim(ctx: TepkiBaglam): TepkiSonuc {
  let s = ctx.s;
  const { ben, profiller, cepheGuc, adi, durum } = ctx;
  const me = s.countries[ben];
  if (!me) return { s, olaylar: [] };
  const olaylar: TepkiOlay[] = [];

  // 1) Barışta sınır yığınağına tepki: komşu 20+ güç yığıldığını görünce sınıra birlik çeker
  for (const nb of s.neighbors[ben] ?? []) {
    const c = s.countries[nb];
    if (!c || isHuman(s, nb) || isAtWar(s, ben, nb) || c.overlordId === ben || hasTreaty(s, ben, nb, 'alliance')) continue;
    const yiginak = cepheGuc(nb);
    if (yiginak < 20) continue;
    const son = durum.uyarilan[nb] ?? -999;
    if (s.day - son < SINIR_BEKLEME) continue;

    const karakter = profiller[nb];
    const savunmaPay = karakter === 'kale' ? 0.55 : karakter === 'fatih' ? 0.45 : 0.38;
    const mevcut = s.deployments[`${nb}>${ben}`] ?? 0;
    const hedef = Math.round(c.troops * savunmaPay);
    if (hedef > mevcut * 1.15 && canDeployTo(s, nb, ben)) {
      s = setDeployment(s, nb, ben, hedef);
      if (getRelation(s, ben, nb) < 25) {
        s = adjustRelation(s, ben, nb, -4);
      }
      durum.uyarilan[nb] = s.day;
      durum.sonTepki[nb] = s.day;
      olaylar.push({
        tur: 'kotu',
        metin: tx`${adi(nb)} sınırındaki yığınağa karşılık birliklerini öne çekti.`,
        ulke: nb,
      });
    }
  }

  // 2) Aktif savaşlarda hızlı cephe tepkisi: savaş başlangıcı, %25 cephe kayması veya 6 günlük periyot
  for (const w of warsOf(s, ben)) {
    const d = w.attacker === ben ? w.defender : w.attacker;
    const c = s.countries[d];
    if (!c || isHuman(s, d)) continue;
    const k = pairKey(ben, d);
    const esik = Math.trunc(w.control / 25);
    const oncekiEsik = durum.cepheEsik[k];
    const yeniSavas = s.day - w.since <= 2 && (durum.sonTepki[d] ?? -999) < w.since;
    const esikGecti = oncekiEsik !== undefined && oncekiEsik !== esik;
    durum.cepheEsik[k] = esik;

    const bekleme = s.day - (durum.sonTepki[d] ?? -999);
    if (!yeniSavas && !esikGecti && bekleme < SAVAS_BEKLEME) continue;

    const karakter = profiller[d];
    s = cepheleriDengele(s, d, 0.8);
    s = straitAction(supplyAction(s, d), d);
    const sip = acilBirlikSiparisi(s, d, ben, karakter);
    s = sip.s;
    durum.sonTepki[d] = s.day;

    if (yeniSavas) {
      olaylar.push({
        tur: 'kotu',
        metin: tx`${adi(d)} seferberlik ilan edip birliklerini cepheye sürdü.`,
        ulke: d,
      });
    } else if (sip.siparis && esikGecti) {
      olaylar.push({
        tur: 'bilgi',
        metin: tx`${adi(d)} cepheyi tutmak için acil birlik siparişi verdi.`,
        ulke: d,
      });
    }
  }

  // Biten savaşların eşik kayıtlarını temizle
  for (const k in durum.cepheEsik) {
    if (!(k in s.wars)) delete durum.cepheEsik[k];
  }
  durum.sonGun = s.day;
  return { s, olaylar };
}

/** Oyuncu yaptırım, boğaz kapama veya ültimatom uyguladığında hedef ülkenin hızlı ticari/diplomatik tepkisi. */
export function baskiTepkisi(ctx: TepkiBaglam, hedefId: string, tur: 'yaptirim' | 'ultimatom' | 'savas'): TepkiSonuc {
  let s = ctx.s;
  const c = s.countries[hedefId];
  if (!c || isHuman(s, hedefId)) return { s, olaylar: [] };
  const { durum, profiller, adi } = ctx;
  const olaylar: TepkiOlay[] = [];

  if (tur === 'savas') {
    const res = tepkiAdim(ctx);
    return res;
  }

  const son = durum.sonTepki[hedefId] ?? -999;
  if (s.day - son < BASKI_BEKLEME) return { s, olaylar };

  const { ben } = ctx;
  const onceki = s;
  s = supplyAction(s, hedefId);

  // Yaptırım veya reddedilen ültimatoma orantılı ekonomik misilleme
  let misilleme: 'kisit' | 'yaptirim' | '' = '';
  const gucOrani = strength(c, s.customModels) / Math.max(1, strength(s.countries[ben], s.customModels));
  if (gucOrani >= 0.35 && c.overlordId !== ben) {
    const rCd = restrictKey(hedefId, ben);
    const kisitMal = s.trade && (s.cooldowns[rCd] ?? -1) <= s.day ? bestRestriction(s, hedefId, ben) : null;
    if (kisitMal) {
      s = restrictExport(s, hedefId, ben, kisitMal, s.day + AI_RESTRICTION_DAYS);
      s = { ...s, cooldowns: { ...s.cooldowns, [rCd]: s.day + 365 } };
      misilleme = 'kisit';
    } else if (!isSanctioning(s, hedefId, ben) && (s.cooldowns[sanctionKey(hedefId, ben)] ?? -1) <= s.day) {
      s = imposeSanction(s, hedefId, ben);
      misilleme = 'yaptirim';
    }
  }

  durum.sonTepki[hedefId] = s.day;

  if (misilleme) {
    olaylar.push({
      tur: 'kotu',
      metin: misilleme === 'kisit'
        ? tx`${adi(hedefId)} baskına karşılık ihracat kısıtlamasıyla karşılık verdi.`
        : tx`${adi(hedefId)} baskına karşılık karşı yaptırım uyguladı.`,
      ulke: hedefId,
    });
  } else if (s !== onceki) {
    const k = profiller[hedefId];
    olaylar.push({
      tur: 'bilgi',
      metin: k === 'tuccar' || k === 'enerji'
        ? tx`${adi(hedefId)} baskına karşılık yeni tedarikçilere yönelip stokunu yükseltti.`
        : tx`${adi(hedefId)} baskına karşılık stok hedefini artırdı.`,
      ulke: hedefId,
    });
  }
  return { s, olaylar };
}
