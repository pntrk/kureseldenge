// 5 Bakanlı Geniş Yetkili Tam Otonom Kabine Motoru (Supreme Ruler Ultimate dinamikleri).
// Bakanlar önceliklerine ve Siyasi Ton'a göre hazine, tesis, dünya pazarı, lojistik, ordu ve diplomasiyi otonom yönetir.
// Kritik eşikler (savaş ilanı, barış şartı, gelen teklifler) oyuncuda kalır; savaşta füze yetkisi tek anahtarla açılıp kapatılır.
import { SEASON_STEPS, zaman } from '../sim/clock';
import { setSpending, setTaxRate } from '../sim/actions';
import { envoysOf, guaranteeIndependence, MAX_ENVOYS, sendEnvoy } from '../sim/diplomacy/actions';
import { capitalCostFor } from '../sim/diplomacy/geopolitics';
import { getRelation, hasTreaty, isGuaranteeing } from '../sim/diplomacy/relations';
import { evaluateProposal, proposeTreaty } from '../sim/diplomacy/treaties';
import { bondBlock, sellBonds, setStance } from '../sim/finance/moves';
import { unpaidOf } from '../sim/output';
import { stabilityOffset } from '../sim/economy';
import { movesOn, resistOf } from '../sim/siege';
import { behindInRace, warPrepsAgainst } from '../sim/ai';
import { armsMoney } from '../sim/military/fund';
import { branchPower, canDeployTo, strength } from '../sim/military/forces';
import { ARMY_ROLES, freeReserveForces, groupsOf, updateArmyGroup } from '../sim/military/groups';
import { addToInventory } from '../sim/military/inventory';
import { modelDef } from '../sim/military/models';
import { bestProducible, productionCost } from '../sim/military/parts';
import { orderUnits, recruitableCount, unitCost } from '../sim/military/recruit';
import { armyCost } from '../sim/military/armyBudget';
import { ELITE_IDS, graduate, trainBlock, trainCost, trainCount, trainElite } from '../sim/military/elite';
import type { Country, EliteId } from '../sim/types';
import { manpowerTotal } from '../sim/military/units';
import { modernize, modernizeBlock, modernizeCost } from '../sim/military/upkeep';
import { isAtWar, warsOf } from '../sim/military/war';
import { TECHS } from '../sim/tech/catalog';
import { arastirmaOneri } from './oneri';
import { canStartResearch, maxResearchSlots, startResearch } from '../sim/tech/engine';
import { setStockTarget } from '../sim/trade/flow';
import { GOOD_IDS } from '../sim/trade/goods';
import { preferSeller } from '../sim/trade/selfReliance';
import { sellerChoices, supplyRows } from '../sim/trade/view';
import { canBuildFacility, countryFacilities, energyIncome, FACILITIES, facilityCost, facilityUpkeep, startFacilityBuild } from '../sim/sru/facilities';
import { executeSpotTrade, spotQuote } from '../sim/sru/market';
import { countryLogistics, emergencyResupply, resupplyCost } from '../sim/sru/logistics';
import { launchStrike, rankTargets, salvoFor, strikeBlock } from '../sim/sru/strikes';
import { vurusRaporu } from './fuze';
import { UNIT_TYPES, type CourseId, type FacilityId, type GameState, type GoodId, type PressureKind, type TreatyType, type UnitType } from '../sim/types';
import { num, tx } from '../i18n';
import type { Karakter } from './tepki';
import type { DanismanDurum } from './danisman';

/** Savaşta savunma bakanının çıktığı savunma bütçesi (gelir payı). */
export const SAVAS_BUTCESI = 0.045;
export type BakanId = 'maliye' | 'sanayi' | 'savunma' | 'harekat' | 'disisleri';
export type OncelikSeviye = 'dusuk' | 'dengeli' | 'yuksek';
export type SiyasiTon = 'dengeli' | 'kalkinma' | 'savasEkonomisi' | 'tuccar' | 'kale';

export interface BakanAyar {
  id: BakanId;
  otonom: boolean;
  oncelik: OncelikSeviye;
  sonGun: number;
  sonOzet: string;
}

export interface KabineKayit {
  gun: number;
  bakan: BakanId;
  baslik: string;
  neden: string;
}

export interface KabineDurum {
  ton: SiyasiTon;
  otoFuze: boolean;
  tabanKoruma: boolean;
  bakanlar: Record<BakanId, BakanAyar>;
  rapor: KabineKayit[];
  vergiGun?: number; // bakanın vergiyi son değiştirdiği gün
  spot?: Partial<Record<GoodId, { yon: 'buy' | 'sell'; gun: number; el?: boolean }>>; // dünya pazarındaki son işlem ve onu oyuncunun mu yaptığı
  elEmir?: Record<string, number>; // oyuncunun orduyu elle taşıdığı gün: bakan bir gün boyunca o orduya dokunmaz
  barisSavunma?: number; // savaştan önceki savunma bütçesi; barışta geri dönülür
}

/** Bakan, oyuncunun elle alıp sattığı mala bu süre dokunmaz; kendi alıp sattığını da bu süre içinde geri çevirmez. */
const SPOT_BEKLE = 72;
/** Harekât Bakanı, oyuncunun elle taşıdığı orduyu bu süre yerinden oynatmaz. */
const EMIR_BEKLE = 24;

export const BAKAN_IDS: readonly BakanId[] = ['maliye', 'sanayi', 'savunma', 'harekat', 'disisleri'];

export const BAKAN_TANIM: Record<BakanId, { id: BakanId; ad: string; kisa: string; gorev: string; ikon: string }> = {
  maliye: {
    id: 'maliye',
    ad: tx('Maliye Bakanı'),
    kisa: tx('Maliye'),
    gorev: tx('Vergi, kamu bütçesi, enflasyon freni ve para politikasını yönetir.'),
    ikon: 'hazine',
  },
  sanayi: {
    id: 'sanayi',
    ad: tx('Sanayi ve Ticaret Bakanı'),
    kisa: tx('Sanayi'),
    gorev: tx('Ulusal tesis kurar, dinamik dünya pazarında spot alım-satım yapar ve tedariki onarır.'),
    ikon: 'uretim',
  },
  savunma: {
    id: 'savunma',
    ad: tx('Savunma ve Üretim Bakanı'),
    kisa: tx('Savunma'),
    gorev: tx('Hazine başına en çok güç katan birliği üretir, cephane ve yakıt depolarını doldurur.'),
    ikon: 'ordu',
  },
  harekat: {
    id: 'harekat',
    ad: tx('Harekât Bakanı'),
    kisa: tx('Harekât'),
    gorev: tx('Orduları cepheye/sınıra sevk eder, yedek takviye yapar, yetki verilirse füze desteği atar.'),
    ikon: 'savas',
  },
  disisleri: {
    id: 'disisleri',
    ad: tx('Dışişleri ve Bilim Bakanı'),
    kisa: tx('Dışişleri'),
    gorev: tx('Anlaşma imzalar, elçi gönderir, laboratuvarı boş bırakmaz. En az 25 diplomasiyi sana ayırır.'),
    ikon: 'diplomasi',
  },
};

export const SIYASI_TONLAR: readonly {
  id: SiyasiTon;
  ad: string;
  ozet: string;
  oncelikler: Record<BakanId, OncelikSeviye>;
}[] = [
  {
    id: 'dengeli',
    ad: tx('Dengeli Devlet'),
    ozet: tx('Tüm bakanlıklar dengeli tempoyla büyümeyi, ikmali ve diplomasiyi sürdürür.'),
    oncelikler: { maliye: 'dengeli', sanayi: 'dengeli', savunma: 'dengeli', harekat: 'dengeli', disisleri: 'dengeli' },
  },
  {
    id: 'kalkinma',
    ad: tx('Kalkınma Odaklı'),
    ozet: tx('Tesis inşası, enflasyon kontrolü ve Ar-Ge yatırımları önceliklidir.'),
    oncelikler: { maliye: 'yuksek', sanayi: 'yuksek', savunma: 'dusuk', harekat: 'dengeli', disisleri: 'yuksek' },
  },
  {
    id: 'savasEkonomisi',
    ad: tx('Savaş Ekonomisi'),
    ozet: tx('Mühimmat, cephane/yakıt ikmali, hızlı birlik üretimi ve aktif cephe sevki öne çıkar.'),
    oncelikler: { maliye: 'dengeli', sanayi: 'dengeli', savunma: 'yuksek', harekat: 'yuksek', disisleri: 'dusuk' },
  },
  {
    id: 'tuccar',
    ad: tx('Küresel Tüccar'),
    ozet: tx('Dünya pazarında aktif spot alım-satım, enerji/sanayi ihracatı ve ticaret paktları kurulur.'),
    oncelikler: { maliye: 'dengeli', sanayi: 'yuksek', savunma: 'dusuk', harekat: 'dusuk', disisleri: 'yuksek' },
  },
  {
    id: 'kale',
    ad: tx('Kale Devleti'),
    ozet: tx('Sınır tahkimatı, ikmal deposu, füze silosu ve güçlü savunma envanteri kurar.'),
    oncelikler: { maliye: 'yuksek', sanayi: 'dengeli', savunma: 'yuksek', harekat: 'yuksek', disisleri: 'dusuk' },
  },
];

export const ONCELIK_AD: readonly { id: OncelikSeviye; ad: string }[] = [
  { id: 'dusuk', ad: tx('Düşük') },
  { id: 'dengeli', ad: tx('Dengeli') },
  { id: 'yuksek', ad: tx('Yüksek') },
];

const MAX_RAPOR = 36;
/** Kabine tonunun devlete verdiği yön. */
export const TON_YON: Record<SiyasiTon, CourseId> = { dengeli: 'steady', kalkinma: 'growth', savasEkonomisi: 'war', tuccar: 'trade', kale: 'fortress' };

export function karakterTon(karakter: Karakter): SiyasiTon {
  if (karakter === 'fatih') return 'savasEkonomisi';
  if (karakter === 'kale') return 'kale';
  if (karakter === 'tuccar') return 'tuccar';
  if (karakter === 'sanayici' || karakter === 'enerji' || karakter === 'mucit') return 'kalkinma';
  return 'dengeli';
}

export function kabineBaslat(karakter: Karakter = 'fatih'): KabineDurum {
  const ton = karakterTon(karakter);
  const spec = SIYASI_TONLAR.find((t) => t.id === ton) ?? SIYASI_TONLAR[0];
  const bakanlar = {} as Record<BakanId, BakanAyar>;
  for (const id of BAKAN_IDS) {
    bakanlar[id] = {
      id,
      otonom: true, // Geniş yetkili tam otonom kabine varsayılan olarak açık başlar
      oncelik: spec.oncelikler[id],
      sonGun: -999,
      sonOzet: tx('Göreve hazır'),
    };
  }
  return {
    ton,
    otoFuze: false,
    tabanKoruma: true,
    bakanlar,
    rapor: [],
  };
}

/** Eski v1.1 kayıtlarındaki tekil danışman durumunu 5 bakanlı kabineye sorunsuz taşır. */
export function kabineYukselt(eski?: DanismanDurum, karakter: Karakter = 'fatih'): KabineDurum {
  const k = kabineBaslat(karakter);
  if (!eski) return k;
  // Eski kayıtta danışman kapalıysa kabine kendi başına para harcamaz
  if (eski.mod === 'kapali') for (const id of BAKAN_IDS) k.bakanlar[id].otonom = false;
  if (eski.mod === 'savun') tonUygula(k, 'kale');
  else if (eski.mod === 'biriktir') tonUygula(k, 'kalkinma');
  for (const r of eski.rapor.slice(-12)) {
    const bakan: BakanId =
      r.alan === 'ekonomi' ? 'maliye' : r.alan === 'kaynak' ? 'sanayi' : r.alan === 'diplomasi' || r.alan === 'arastirma' ? 'disisleri' : 'harekat';
    k.rapor.push({ gun: r.gun, bakan, baslik: r.baslik, neden: r.neden });
  }
  return k;
}

export function tonUygula(durum: KabineDurum, ton: SiyasiTon): void {
  const spec = SIYASI_TONLAR.find((t) => t.id === ton);
  if (!spec) return;
  durum.ton = ton;
  for (const id of BAKAN_IDS) {
    durum.bakanlar[id].oncelik = spec.oncelikler[id];
  }
}

export interface KabineBaglam {
  s: GameState;
  ben: string;
  karakter: Karakter;
  profiller: Record<string, Karakter>;
  paraBirim: number;
  adi: (id: string) => string;
  durum: KabineDurum;
  once?: string[]; // zirvesi süren bölgelerin ülkeleri: dışişleri bağları önce onlarla kurar
}

export interface KabineSonuc {
  s: GameState;
  alinan: KabineKayit[];
}

function periyotGun(bakan: BakanId, oncelik: OncelikSeviye, savasta: boolean): number {
  const temel: Record<BakanId, number> = {
    maliye: 6,
    sanayi: 4,
    savunma: savasta ? 3 : 5,
    harekat: savasta ? 2 : 5,
    disisleri: 5,
  };
  const carpan = oncelik === 'yuksek' ? 0.65 : oncelik === 'dusuk' ? 1.65 : 1;
  return Math.max(2, Math.round(temel[bakan] * carpan));
}

const SEZON = SEASON_STEPS;
const VERGI_BEKLE = 96; // bakan vergiyi dört günden sık değiştirmez
/** Bakanın bir seferde vereceği sipariş. */
const SIPARIS: Record<UnitType, number> = { infantry: 25_000, armor: 400, air: 60, navy: 12, drones: 200 };
const DIPLO_PAY = 25; // bakan bu kadar diplomasiyi oyuncunun kararlarına bırakır
const AZAMI_PAY = 0.5; // tek kol ordunun gücünün yarısını geçmesin

interface Siparis { u: UnitType; adet: number; bedel: number; verim: number; seckin?: EliteId }
/** Kasanın yettiği siparişler içinde hazine başına orduya en çok güç katanı. */
function enVerimliSiparis(s: GameState, ben: string, butce: number): Siparis | null {
  const c = s.countries[ben], once = strength(c, s.customModels);
  const toplam = Math.max(1, UNIT_TYPES.reduce((n, u) => n + branchPower(c, u, s.customModels), 0));
  // Alımın bedeli yalnız fiyatı değildir: sezon sonuna kadarki maaş ve bakım da hesaba girer
  const savasta = warsOf(s, ben).length > 0, yillik = (x: Country) => { const g = armyCost(x, savasta, s.customModels); return Math.max(0, g.pay + g.upkeep - g.cover); };
  const simdi = yillik(c), ekGider = (x: Country) => (Math.max(0, yillik(x) - simdi) * Math.max(0, SEZON - s.day)) / 365;
  let en: Siparis | null = null;
  for (const u of UNIT_TYPES) {
    if ((u === 'navy' && !c.coastal) || branchPower(c, u, s.customModels) / toplam > AZAMI_PAY) continue;
    const model = u === 'infantry' ? null : bestProducible(s, ben, u);
    const birim = model ? productionCost(s, ben, model) : unitCost(c, u);
    const adet = Math.min(recruitableCount(s, ben, SIPARIS[u], u), Math.floor(butce / Math.max(1, birim)));
    if (adet < SIPARIS[u] * 0.2) continue;
    const forces = { ...c.forces, [u]: c.forces[u] + adet };
    const yeni = model ? addToInventory(c, model, adet, s.customModels) : { ...c, forces, troops: manpowerTotal(forces) };
    const verim = (strength(yeni, s.customModels) - once) / (birim * adet + ekGider(yeni));
    if (verim > 0 && (!en || verim > en.verim)) en = { u, adet, bedel: birim * adet, verim };
  }
  for (const e of ELITE_IDS) {
    if (trainBlock(s, ben, e)) continue;
    const adet = trainCount(c, e), bedel = trainCost(c, e, adet);
    if (bedel > butce) continue;
    const verim = (strength(graduate(c, e, adet), s.customModels) - once) / (bedel + ekGider(graduate(c, e, adet)));
    if (verim > 0 && (!en || verim > en.verim)) en = { u: 'infantry', adet, bedel, verim, seckin: e };
  }
  return en;
}

/** Kuşatma hamlesini zayıflatan tesis; kabine süren baskıya önce bununla karşılık verir. */
const KALKAN: Partial<Record<PressureKind, FacilityId>> = { blockade: 'agriComplex', energy: 'energyPlant', hoard: 'heavyIndustry', cyber: 'chipFab' };
const KALKAN_YETER = 0.55; // baskı bunun altına indiyse yeni tesis gerekmez
function kalkanlar(s: GameState, ben: string): FacilityId[] {
  const cf = countryFacilities(s, ben), out: FacilityId[] = [];
  for (const m of movesOn(s, ben)) {
    const t = KALKAN[m.kind];
    if (!t || out.includes(t) || resistOf(s, m.by, ben, m.kind) <= KALKAN_YETER || SEZON - s.day - FACILITIES[t].buildDays < 72) continue;
    if (cf.building.some((b) => b.type === t)) continue;
    out.push(t);
  }
  return out;
}

/** Tesis, sezonun kalanında karşılığını verecekse kurulur. */
function tesisDeger(s: GameState, ben: string, id: FacilityId, ton: SiyasiTon, savasta: boolean): boolean {
  const c = s.countries[ben], cf = countryFacilities(s, ben), kalan = SEZON - s.day - FACILITIES[id].buildDays;
  const kurulan = cf.counts[id] - (cf.start?.[id] ?? cf.counts[id]) + cf.building.filter((b) => b.type === id).length;
  if (kalan < 96) return false;
  switch (id) {
    case 'energyPlant': return kurulan < 6 && (energyIncome(c) - facilityUpkeep(c, id)) * kalan > facilityCost(s, ben, id) * 1.15;
    case 'heavyIndustry': return kurulan < (ton === 'kalkinma' ? 4 : 2);
    case 'chipFab': return kurulan < (ton === 'kalkinma' ? 2 : 1) && kalan > SEZON / 2;
    case 'agriComplex': return kurulan < 3 && (c.baseStability ?? 60) + stabilityOffset(c) < 52;
    case 'armsFactory': return kurulan < 2 && kalan > SEZON / 2;
    case 'supplyDepot': return kurulan < (savasta ? 3 : ton === 'kale' ? 1 : 0);
    case 'missileSilo': return kurulan < (ton === 'kale' ? 2 : 1) && (savasta || ton === 'kale');
  }
}

/** 5 bakanlı kabine adımını çalıştırır. */
export function kabineCalistir(ctx: KabineBaglam, elle = false): KabineSonuc {
  const { ben, profiller, paraBirim, adi, durum, once: zirveUlke = [] } = ctx;
  let s = ctx.s;
  const me = () => s.countries[ben];
  if (!me()) return { s, alinan: [] };

  const savasta = warsOf(s, ben).length > 0;
  const alarm = [...new Set(warPrepsAgainst(s, ben).map((x) => x.by))]; // sınırına asker yığanlar, günü yakın olan önce
  const taban = durum.tabanKoruma ? paraBirim * (durum.ton === 'savasEkonomisi' ? 24 : 40) : paraBirim * 6;
  const alinan: KabineKayit[] = [];

  const kaydet = (bakan: BakanId, baslik: string, neden: string) => {
    const kayit: KabineKayit = { gun: s.day, bakan, baslik, neden };
    alinan.push(kayit);
    durum.rapor.push(kayit);
    if (durum.rapor.length > MAX_RAPOR) durum.rapor.shift();
    durum.bakanlar[bakan].sonGun = s.day;
    durum.bakanlar[bakan].sonOzet = baslik;
  };

  const uygunMu = (bakan: BakanId): boolean => {
    const ay = durum.bakanlar[bakan];
    if (!ay.otonom) return false; // manuel bakan, kabine elle toplansa da karar almaz
    if (elle) return true;
    return s.day - ay.sonGun >= periyotGun(bakan, ay.oncelik, savasta || (bakan === 'harekat' && alarm.length > 0));
  };

  // 1) MALİYE BAKANI: Vergi, enflasyon freni, bütçe dengesi
  if (uygunMu('maliye')) {
    const c = me()!;
    const bk = s.finance?.books[ben];
    const enf = bk?.inflation ?? 3;
    let yapti = false;
    if (bk && enf >= 9.5 && bk.stance !== 'tight' && (!bk.stanceDay || s.day - bk.stanceDay >= 45)) {
      const next = setStance(s, ben, 'tight');
      if (next !== s) {
        s = next;
        kaydet('maliye', tx('Sıkı para politikasına geçildi'), tx`Enflasyon (%${Math.round(enf)}) frenlendi.`);
        yapti = true;
      }
    } else if (bk && enf <= 3.5 && c.unemployment > 9.5 && bk.stance !== 'loose' && (!bk.stanceDay || s.day - bk.stanceDay >= 45)) {
      const next = setStance(s, ben, 'loose');
      if (next !== s) {
        s = next;
        kaydet('maliye', tx('Destekleyici para politikasına geçildi'), tx('İstihdam ve üretim ivmesi desteklendi.'));
        yapti = true;
      }
    } else if (bk && ((bk.stance === 'tight' && enf <= 5) || (bk.stance === 'loose' && enf >= 6.5)) && (!bk.stanceDay || s.day - bk.stanceDay >= 45)) {
      // Gerekçesi kalkan politika olağana döner; yoksa sıkı politika büyümeyi, gevşek politika fiyatları sezon boyu bozar
      const next = setStance(s, ben, 'neutral');
      if (next !== s) {
        s = next;
        kaydet('maliye', tx('Olağan para politikasına dönüldü'), tx`Enflasyon %${Math.round(enf)}: olağanüstü önlem gerekmiyor.`);
        yapti = true;
      }
    }
    // Boş kasa maaşları geciktirir, orduyu ve üretimi düşürür: önce nakit bulunur
    const sikisik = c.treasury < paraBirim * 8;
    if (!yapti && sikisik && c.debt < 0.6 * c.gdp && bondBlock(s, ben) === null) {
      s = sellBonds(s, ben);
      kaydet('maliye', tx('Tahvil satıldı'), tx('Kasa boşalıyordu; maaşlar ve ödemeler gecikmesin diye borçlanıldı.'));
      yapti = true;
    }
    // Vergi, istikrarın gideceği yere bakılarak değişir: anlık değere bakmak vergiyi sürekli indirip çıkarıyordu
    const vergiOlur = !yapti && s.day - (durum.vergiGun ?? -SEZON) >= VERGI_BEKLE;
    const gidis = Math.min(c.stability, (c.baseStability ?? 60) + stabilityOffset(c));
    if (vergiOlur && !(sikisik && unpaidOf(c) > 0.2) && c.taxRate > 0.25 && gidis < 42) {
      s = setTaxRate(s, ben, Math.max(0.24, Math.round((c.taxRate - 0.03) * 100) / 100));
      durum.vergiGun = s.day;
      kaydet('maliye', tx('Vergi yükü hafifletildi'), tx('İstikrarı toparlamak için hane halkı rahatlatıldı.'));
      yapti = true;
    } else if (vergiOlur && c.treasury < taban && gidis >= 50 && c.taxRate < 0.34) {
      s = setTaxRate(s, ben, Math.min(0.35, Math.round((c.taxRate + 0.02) * 100) / 100));
      durum.vergiGun = s.day;
      kaydet('maliye', tx('Hazine gelirini korumak için vergi güncellendi'), tx('Düşük rezerv nedeniyle mali denge korundu.'));
      yapti = true;
    }
    if (!yapti && savasta && c.spending.military < SAVAS_BUTCESI) {
      durum.barisSavunma = c.spending.military;
      s = setSpending(s, ben, 'military', SAVAS_BUTCESI);
      kaydet('maliye', tx('Savunma bütçesi savaş düzeyine çıkarıldı'), tx('Cephe ikmali ve lojistik desteği güçlendirildi.'));
    } else if (!yapti && !savasta && durum.barisSavunma !== undefined) {
      if (Math.abs(c.spending.military - SAVAS_BUTCESI) < 1e-6) {
        s = setSpending(s, ben, 'military', durum.barisSavunma);
        kaydet('maliye', tx('Savunma bütçesi barış düzeyine indirildi'), tx('Savaş bitti, hazine yükü hafifletildi.'));
      }
      durum.barisSavunma = undefined;
    } else if (!yapti && !savasta && durum.ton === 'kalkinma' && c.spending.infrastructure < 0.05 && c.treasury > taban * 2) {
      s = setSpending(s, ben, 'infrastructure', 0.05);
      kaydet('maliye', tx('Altyapı yatırımı artırıldı'), tx('Kalkınma tonu doğrultusunda lojistik kapasite büyütüldü.'));
    }
  }

  // 2) SANAYİ VE TİCARET BAKANI: Dinamik Dünya Pazarı spot alım-satım, tesis inşası, tedarik onarımı
  if (uygunMu('sanayi')) {
    const c = me()!;
    let yapti = false;
    // a) Kesik tedarik yolunu hemen onar
    if (s.trade) {
      for (const kesik of supplyRows(s, ben).filter((r) => r.cutNeed >= 0.08)) { // ilk malda yapacak iş kalmadıysa öteki kesik mala bakılır
        if (yapti) break;
        const sec = sellerChoices(s, ben, kesik.good, 5).find((x) => !x.preferred && !kesik.suppliers.some((y) => y.id === x.id));
        const yeni = sec ? preferSeller(s, ben, kesik.good, sec.id) : s;
        if (sec && yeni !== s) {
          s = yeni;
          kaydet('sanayi', tx`${kesik.label} tedarikine ${sec.name} öne alındı`, tx`Kesilen tedarik hattı (%${Math.round(kesik.cutNeed * 100)}) ikame edildi.`);
          yapti = true;
        } else if (kesik.target < 90) {
          s = setStockTarget(s, ben, kesik.good, 90);
          kaydet('sanayi', tx`${kesik.label} güvenlik stok hedefi ${zaman(90)} oldu`, tx('Tedarik kesintisine karşı tampon büyütüldü.'));
          yapti = true;
        }
      }
    }
    // b) Dinamik Dünya Pazarı spot arbitrajı (pahalıysa fazla sat, ucuzsa veya stok düşükse al)
    if (!yapti) {
      for (const good of GOOD_IDS) {
        const q = spotQuote(s, ben, good), son = durum.spot?.[good], yakin = !!son && s.day - son.gun < SPOT_BEKLE;
        if (yakin && son.el) continue;
        if (!q.sellBlock && q.price >= 1.16 && q.stockDays >= 38 && !(yakin && son.yon === 'buy')) {
          const r = executeSpotTrade(s, ben, good, 'sell');
          if (r.ok) {
            s = r.state;
            (durum.spot ??= {})[good] = { yon: 'sell', gun: s.day };
            kaydet('sanayi', tx`${q.label} dünya pazarında satıldı (+${Math.max(1, Math.round(r.amount / paraBirim))} haz)`, tx`Fiyat yüksek (${num(q.price, { maximumFractionDigits: 2 })}x) iken kâr realize edildi.`);
            yapti = true;
            break;
          }
        }
        if (!q.buyBlock && (q.stockDays <= 22 || q.price <= 0.86) && !(yakin && son.yon === 'sell') && c.treasury - q.buyCost >= taban) {
          const r = executeSpotTrade(s, ben, good, 'buy');
          if (r.ok) {
            s = r.state;
            (durum.spot ??= {})[good] = { yon: 'buy', gun: s.day };
            kaydet('sanayi', tx`${q.label} spot piyasadan takviye edildi`, q.price <= 0.86 ? tx`Uygun piyasa fiyatı (${num(q.price, { maximumFractionDigits: 2 })}x) değerlendirildi.` : tx('Düşük stok seviyesi hızla dolduruldu.'));
            yapti = true;
            break;
          }
        }
      }
    }
    // c) Ulusal tesis inşası (enflasyon ısısı aşırı değilse)
    if (!yapti) {
      const cf = countryFacilities(s, ben);
      if (cf.inflationHeat < 1.35 && cf.building.length === 0) {
        const siraliTesis: FacilityId[] =
          durum.ton === 'savasEkonomisi'
            ? ['armsFactory', 'supplyDepot', 'energyPlant', 'missileSilo', 'heavyIndustry']
            : durum.ton === 'kale'
              ? ['supplyDepot', 'missileSilo', 'armsFactory', 'energyPlant', 'agriComplex']
              : durum.ton === 'tuccar'
                ? ['energyPlant', 'heavyIndustry', 'chipFab', 'agriComplex', 'supplyDepot']
                : ['heavyIndustry', 'energyPlant', 'chipFab', 'agriComplex', 'supplyDepot'];
        // Bedelini en kesin çıkaran tesis enerji santralidir: önce o
        const kalkan = kalkanlar(s, ben);
        for (const tid of [...new Set<FacilityId>([...kalkan, 'energyPlant', ...siraliTesis])]) {
          if (canBuildFacility(s, ben, tid) || (!kalkan.includes(tid) && !tesisDeger(s, ben, tid, durum.ton, savasta))) continue;
          const bedel = facilityCost(s, ben, tid);
          if (c.treasury - bedel < taban) continue;
          const next = startFacilityBuild(s, ben, tid);
          if (next !== s) {
            s = next;
            kaydet('sanayi', tx`${FACILITIES[tid].label} inşaatı başlatıldı`, kalkan.includes(tid) ? tx('Üzerindeki baskıyı zayıflatır.') : tx('Ulusal üretim ve ikmal kapasitesi genişletildi.'));
            break;
          }
        }
      }
    }
  }

  // 3) SAVUNMA VE ÜRETİM BAKANI: Cephane/yakıt ikmali, birlik üretimi ve modernizasyon
  if (uygunMu('savunma')) {
    const c = me()!;
    const log = countryLogistics(s, ben);
    let yapti = false;
    // a) Cephane veya yakıt %45 altına düştüyse acil spot ikmal
    if ((log.ammoDays < 48 || log.fuelDays < 48) && armsMoney(c) - resupplyCost(s, ben) >= (savasta ? 0 : taban * 0.65)) {
      const r = emergencyResupply(s, ben);
      if (r.ok) {
        s = r.state;
        kaydet('savunma', tx('Acil cephane ve yakıt ikmali yapıldı'), tx`Stoklar kritik eşikteydi (cephane %${Math.round(log.ammoDays)}, yakıt %${Math.round(log.fuelDays)}).`);
        yapti = true;
      }
    }
    // b) Hazine başına en çok güç katan kolu üret; savaşta kasa tabanı yarıya iner. Güç yarışında geride kalan ülke iki siparişi birden yürütür
    if (!yapti && s.recruitment.filter((r) => r.countryId === ben).length < (behindInRace(s, ben) ? 2 : 1)) {
      const pay = (savasta ? 0.5 : 1) * (durum.bakanlar.savunma.oncelik === 'yuksek' ? 0.6 : durum.bakanlar.savunma.oncelik === 'dusuk' ? 1.25 : 0.8);
      const sip = enVerimliSiparis(s, ben, armsMoney(c) - taban * pay);
      if (sip) {
        s = sip.seckin ? trainElite(s, ben, sip.seckin) : orderUnits(s, ben, sip.u, sip.adet);
        const kolAd: Record<UnitType, string> = { infantry: tx('piyade'), armor: tx('zırhlı'), air: tx('uçak'), navy: tx('donanma'), drones: tx('İHA') };
        kaydet('savunma', sip.seckin ? (sip.seckin === 'commando' ? tx('Komando eğitimi başlatıldı') : tx('Özel kuvvet eğitimi başlatıldı')) : tx`Yeni ${kolAd[sip.u]} birliği siparişi verildi`, tx('Hazine başına orduya en çok güç katan kol seçildi.'));
        yapti = true;
      }
    }
    // c) Üretim olamıyorsa ve kasa boldaysa mevcut envanteri modernize et: aynı parayla daha az güç getirir
    if (!yapti && c.treasury > taban * 2 && (c.modernizing?.length ?? 0) === 0) {
      const modeller = Object.entries(c.inventory)
        .filter(([, n]) => n > 0.5)
        .sort((a, b) => b[1] - a[1]);
      for (const [m] of modeller) {
        if (modernizeBlock(s, ben, m)) continue;
        const bedel = modernizeCost(s, ben, m);
        if (armsMoney(c) - bedel < taban || c.treasury - bedel < taban) continue;
        const def = modelDef(m, s.customModels);
        s = modernize(s, ben, m);
        kaydet('savunma', tx`${def?.name ?? m} modernizasyonu başlatıldı`, tx('Mevcut birliklerin muharebe etkinliği yükseltildi.'));
        break;
      }
    }
  }

  // 4) HAREKÂT BAKANI: Cephe ve sınır konuşlandırma, yedek takviyesi, (yetkiliyse) füze desteği
  if (uygunMu('harekat')) {
    const ordular = groupsOf(s, ben).map((g) => ({ ...g }));
    let yapti = false;
    // Ordu taşıma: önce boş cephe, sonra alarm verilen sınır, sonra düşman komşu. İşi biten ordu orada beklemez.
    {
      const elde = (g: { id: string }) => s.day - (durum.elEmir?.[g.id] ?? -999) < EMIR_BEKLE, benimHedef = (s.plannedAttacks ?? []).filter((p) => p.by.includes(ben)).map((p) => p.target);
      const cephe = warsOf(s, ben).map((w) => ({ id: w.attacker === ben ? w.defender : w.attacker, pay: w.attacker === ben ? w.control : -w.control })).filter((x) => canDeployTo(s, ben, x.id)).sort((a, b) => a.pay - b.pay);
      const hasim = (s.neighbors[ben] ?? []).filter((n) => s.countries[n] && !isAtWar(s, ben, n) && getRelation(s, ben, n) < -25 && canDeployTo(s, ben, n)).sort((a, b) => getRelation(s, ben, a) - getRelation(s, ben, b));
      const acil = [...cephe.map((x) => x.id), ...alarm.filter((x) => canDeployTo(s, ben, x))], yer = (id: string) => ordular.filter((g) => g.assignedTo === id);
      const oynar = ordular.filter((g) => g.role !== 'fleet' && !elde(g)), gorevsiz = (g: (typeof ordular)[number]) => !g.assignedTo || !(acil.includes(g.assignedTo) || (hasim.includes(g.assignedTo) && yer(g.assignedTo)[0] === g) || benimHedef.includes(g.assignedTo));
      const bos = oynar.filter(gorevsiz).sort((a, b) => manpowerTotal(b.forces) - manpowerTotal(a.forces)), gonder = (g: (typeof ordular)[number], id: string, neden: string) => {
        const pay = cephe.find((x) => x.id === id)?.pay;
        s = updateArmyGroup(s, ben, g.id, { assignedTo: id, stance: pay !== undefined && pay >= 0 ? 'balanced' : 'defense' });
        g.assignedTo = id; bos.splice(bos.indexOf(g) >>> 0, 1); yapti = true;
        kaydet('harekat', pay !== undefined ? tx`${g.name}, ${adi(id)} cephesine sevk edildi` : tx`${g.name}, ${adi(id)} sınırına konuşlandırıldı`, neden);
      };
      for (const id of acil) {
        if (yer(id).length) continue;
        // Boşta ordu yoksa sakin sınırdan, o da yoksa kalabalık cepheden bir ordu gelir
        const g = bos[0] ?? oynar.find((x) => !acil.includes(x.assignedTo!) && !benimHedef.includes(x.assignedTo!)) ?? oynar.filter((x) => yer(x.assignedTo!).length > 1).sort((a, b) => yer(b.assignedTo!).length - yer(a.assignedTo!).length)[0];
        if (g) gonder(g, id, alarm.includes(id) ? tx('Sınırına asker yığan ülkeye karşı boş sınır tutuldu.') : tx('Aktif cephede birlik açığı hızla kapatıldı.'));
      }
      for (const id of hasim) if (bos.length && !yer(id).length) gonder(bos[0], id, tx('Gergin komşu sınırında caydırıcılık kuruldu.'));
      if (bos.length && acil.length) { const guc = (id: string) => yer(id).reduce((n, g) => n + manpowerTotal(g.forces), 0) / Math.max(1, s.countries[id].troops); while (bos.length) gonder(bos[0], [...acil].sort((a, b) => guc(a) - guc(b))[0], tx('Boştaki ordu en zayıf cepheyi destekliyor.')); }
      for (const g of bos.filter((x) => x.assignedTo)) { const id = g.assignedTo!; s = updateArmyGroup(s, ben, g.id, { assignedTo: null }); g.assignedTo = null; yapti = true; kaydet('harekat', tx`${g.name} eve döndü`, tx`${adi(id)} sınırında artık tehdit yok.`); }
    }

    for (const w of warsOf(s, ben)) {
      const d = w.attacker === ben ? w.defender : w.attacker;
      // Yetki açıksa füzeleri o gün en çok işe yarayacak hedefe at; dünyanın tepkisini çeken sanayi vuruşu oyuncuya kalır
      const salvo = !yapti && durum.otoFuze ? salvoFor(s, ben, d) : 0;
      if (salvo && !strikeBlock(s, ben, d, salvo)) {
        const hedefTur = rankTargets(s, ben, d, w).find((t) => t.id !== 'facility')!.id;
        const res = launchStrike(s, ben, d, hedefTur, salvo);
        if (res.event) {
          s = res.state;
          kaydet('harekat', tx`${adi(d)} hedefine füze ateş desteği sağlandı`, vurusRaporu(res.event, ben, adi).metin);
          yapti = true;
          break;
        }
      }
    }

    if (!yapti && ordular.length > 0) {
      const yedek = freeReserveForces(s, ben);
      const yedekToplam = UNIT_TYPES.reduce((n, u) => n + yedek[u], 0);
      if (yedekToplam >= 4500) {
        const hedefOrdu = ordular.find((g) => g.assignedTo) ?? ordular[0];
        const f = { ...hedefOrdu.forces };
        let eklendi = false;
        for (const u of UNIT_TYPES) {
          if (ARMY_ROLES[hedefOrdu.role].templateShares[u] > 0 && yedek[u] > 0) {
            f[u] += yedek[u];
            eklendi = true;
          }
        }
        if (eklendi) {
          s = updateArmyGroup(s, ben, hedefOrdu.id, { forces: f });
          kaydet('harekat', tx`${hedefOrdu.name} yedek birliklerle takviye edildi`, tx('Yedekteki mevcut aktif orduya aktarıldı.'));
        }
      }
    }
  }

  // 5) DIŞİŞLERİ VE BİLİM BAKANI: Ar-Ge laboratuvarı, elçi ağı, stratejik anlaşmalar
  if (uygunMu('disisleri')) {
    const c = me()!;
    let yapti = false;
    // a) Boş Ar-Ge yuvasını doldur
    if (c.research.length < maxResearchSlots(c)) {
      const siber = movesOn(s, ben).some((m) => m.kind === 'cyber' && resistOf(s, m.by, ben, 'cyber') > KALKAN_YETER) && !canStartResearch(c, 'cyb_shield');
      const oneri = siber ? 'cyb_shield' : arastirmaOneri(s, ben)[0];
      if (oneri) {
        const once = s;
        s = startResearch(s, ben, oneri);
        if (s !== once) {
          kaydet('disisleri', tx`${TECHS[oneri].name} araştırması başlatıldı`, tx('Bilim yuvası kesintisiz işletildi.'));
          yapti = true;
        }
      }
    }
    // b) Kabul edilecek anlaşma imzala (ticaret, enerji, araştırma, ittifak)
    if (!yapti) {
      const anlasmaSirasi: TreatyType[] =
        durum.ton === 'tuccar'
          ? ['trade', 'energyPact', 'researchPact', 'alliance']
          : durum.ton === 'kalkinma'
            ? ['trade', 'researchPact', 'energyPact']
            : ['trade', 'alliance', 'researchPact', 'energyPact'];
      for (const tur of anlasmaSirasi) {
        const bedel = capitalCostFor(s, tur);
        if ((c.diplomaticCapital ?? 0) < bedel + DIPLO_PAY) continue;
        const adaylar = [...new Set([...zirveUlke, ...(s.neighbors[ben] ?? []), ...Object.keys(profiller)])].filter(
          (id) => id !== ben && s.countries[id] && !isAtWar(s, ben, id) && !hasTreaty(s, ben, id, tur),
        );
        let en: { id: string; fark: number } | null = null;
        for (const id of adaylar) {
          const e = evaluateProposal(s, ben, id, tur);
          const fark = e.score - e.threshold + (zirveUlke.includes(id) ? 1000 : 0);
          if (e.accepted && (!en || fark > en.fark)) en = { id, fark };
        }
        if (en) {
          const r = proposeTreaty(s, ben, en.id, tur);
          if (r.result.accepted) {
            s = r.state;
            kaydet('disisleri', tx`${adi(en.id)} ile stratejik anlaşma imzalandı`, tx('Kabine diplomatik çıkarları güvenceye aldı.'));
            yapti = true;
            break;
          }
        }
      }
    }
    // c) İmzalanacak anlaşma kalmadıysa ve diplomasi boldaysa ilişki geliştirmek için elçi gönder
    if (!yapti && envoysOf(s, ben).length < MAX_ENVOYS && (c.diplomaticCapital ?? 0) >= capitalCostFor(s, 'envoy') + DIPLO_PAY + 10) {
      const mevcutElci = new Set(envoysOf(s, ben).map((e) => e.to));
      const hedef = [...new Set([...(s.neighbors[ben] ?? []), ...Object.keys(profiller)])]
        .filter((id) => id !== ben && s.countries[id] && !isAtWar(s, ben, id) && !mevcutElci.has(id) && getRelation(s, ben, id) >= -20 && getRelation(s, ben, id) < 68)
        .sort((a, b) => getRelation(s, ben, b) - getRelation(s, ben, a))[0];
      if (hedef) {
        const r = sendEnvoy(s, ben, hedef);
        if (r.ok) {
          s = r.state;
          kaydet('disisleri', tx`${adi(hedef)} ülkesine elçi gönderildi`, tx('Diplomatik etki ve ilişki ağı genişletildi.'));
          yapti = true;
        }
      }
    }
    // d) Zayıf dost komşuya koruma garantisi (eğer ton uygun ve diplomasi bolsa)
    if (!yapti && durum.ton === 'dengeli' && (c.diplomaticCapital ?? 0) >= capitalCostFor(s, 'guarantee') + 24) {
      const hedef = (s.neighbors[ben] ?? [])
        .filter((id) => s.countries[id] && !isAtWar(s, ben, id) && !isGuaranteeing(s, ben, id) && getRelation(s, ben, id) >= 30 && strength(s.countries[id], s.customModels) < strength(c, s.customModels) * 0.8)
        .sort((a, b) => getRelation(s, ben, b) - getRelation(s, ben, a))[0];
      if (hedef) {
        s = guaranteeIndependence(s, ben, hedef);
        kaydet('disisleri', tx`${adi(hedef)} koruma altına alındı`, tx('Bölgesel denge ve nüfuz alanı pekiştirildi.'));
      }
    }
  }

  return { s, alinan };
}
