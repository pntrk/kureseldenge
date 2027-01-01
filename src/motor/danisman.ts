// Karakterli danışman motoru: 8 ülke karakteri ve 4 çalışma moduyla güvenli rutin yönetim yapar.
// Asla savaş açmaz, anlaşma bozmaz, birlikten çıkmaz, teslim olmaz ve hazine tabanını aşmaz.
import { zaman } from '../sim/clock';
import { setSpending, setTaxRate } from '../sim/actions';
import { envoysOf, guaranteeIndependence, MAX_ENVOYS, respondToProposal, sendEnvoy } from '../sim/diplomacy/actions';
import { capitalCostFor } from '../sim/diplomacy/geopolitics';
import { getRelation, hasTreaty, isGuaranteeing } from '../sim/diplomacy/relations';
import { evaluateProposal, proposeTreaty, TREATY_NAMES } from '../sim/diplomacy/treaties';
import { armsMoney } from '../sim/military/fund';
import { branchPower, canDeployTo, strength } from '../sim/military/forces';
import { ARMY_ROLES, freeReserveForces, groupsOf, updateArmyGroup } from '../sim/military/groups';
import { modelDef } from '../sim/military/models';
import { bestProducible, productionCost } from '../sim/military/parts';
import { crewRoom, orderUnits, recruitableCount, unitCost } from '../sim/military/recruit';
import { UNITS } from '../sim/military/units';
import { modernize, modernizeBlock, modernizeCost } from '../sim/military/upkeep';
import { isAtWar, warsOf } from '../sim/military/war';
import { TECHS } from '../sim/tech/catalog';
import { arastirmaOneri } from './oneri';
import { maxResearchSlots, startResearch } from '../sim/tech/engine';
import { setStockTarget } from '../sim/trade/flow';
import { domesticBlock, domesticCost, preferSeller, startDomestic } from '../sim/trade/selfReliance';
import { sellerChoices, supplyRows } from '../sim/trade/view';
import { tx } from '../i18n';
import { UNIT_TYPES, type GameState, type GoodId, type TreatyType, type UnitType } from '../sim/types';
import type { Karakter } from './tepki';

export type DanismanMod = 'kapali' | 'karakter' | 'savun' | 'biriktir';

export interface DanismanKayit {
  gun: number;
  baslik: string;
  neden: string;
  alan: 'ordu' | 'diplomasi' | 'kaynak' | 'arastirma' | 'ekonomi';
}

export interface DanismanDurum {
  mod: DanismanMod;
  sonGun: number;
  rapor: DanismanKayit[];
}

export const DANISMAN_MODLARI: readonly { id: DanismanMod; ad: string; ozet: string }[] = [
  { id: 'kapali', ad: tx('Kapalı'), ozet: tx('Tüm kararlar sende; danışman yalnızca izler.') },
  { id: 'karakter', ad: tx('Karakterine göre'), ozet: tx('Ülkenin karakterine uygun güvenli adımlar atar.') },
  { id: 'savun', ad: tx('Yalnız savun'), ozet: tx('Sınırları tutar, birlikleri takviye eder ve araştırmayı sürdürür.') },
  { id: 'biriktir', ad: tx('Kaynak biriktir'), ozet: tx('Hazineyi korur, yerli üretim ve stokları güçlendirir.') },
];

export const KARAKTER_ONCELIK: Record<Karakter, string> = {
  fatih: tx('Orduları yedekten takviye eder, zırhlı ve piyade üretir, üstün cephede baskıyı artırır.'),
  kale: tx('Hasım sınırlara savunma ordusu çeker, zorlanan cepheyi korur, eldeki silahları yeniler.'),
  tuccar: tx('Kabul görecek ticaret anlaşmaları imzalar, kesilen tedarik yollarını alternatif satıcıya çevirir.'),
  sanayici: tx('Üretim sırasını boş bırakmaz, zayıf birlik kollarını dengeler ve yenileme başlatır.'),
  mucit: tx('Araştırma yuvalarını kesintisiz dolu tutar, istekli ülkelerle araştırma paktı kurar.'),
  diplomat: tx('Boş elçileri stratejik ülkelere yollar, dostane teklifleri yanıtlar ve ittifak zemini kurar.'),
  enerji: tx('Yerli enerji üretimine ve stok güvenliğine öncelik verir, enerji paktları kurar.'),
  kurtarici: tx('İstikrar düştüğünde vergi-sağlık dengesini düzeltir, tehdit altındaki dostlara koruma verir.'),
};

const PERİYOT_GUN = 5;
const MAX_RAPOR = 25;
const MAX_ADIM = 2;

export function danismanBaslat(): DanismanDurum {
  return { mod: 'kapali', sonGun: -999, rapor: [] };
}

export interface DanismanBaglam {
  s: GameState;
  ben: string;
  karakter: Karakter;
  profiller: Record<string, Karakter>;
  paraBirim: number;
  adi: (id: string) => string;
  durum: DanismanDurum;
}

export interface DanismanSonuc {
  s: GameState;
  alinan: DanismanKayit[];
}

function hazineTaban(mod: DanismanMod, paraBirim: number): number {
  return mod === 'biriktir' ? paraBirim * 55 : paraBirim * 25;
}

function zayifKolSec(s: GameState, ben: string, tercih?: UnitType[]): UnitType | null {
  const c = s.countries[ben];
  if (!c) return null;
  const kollar = (tercih ?? (['infantry', 'armor', 'drones', 'air', 'navy'] as UnitType[])).filter(
    (u) => u !== 'navy' || c.coastal,
  );
  const toplam = Math.max(1, UNIT_TYPES.reduce((n, u) => n + branchPower(c, u, s.customModels), 0));
  return [...kollar].sort((a, b) => branchPower(c, a, s.customModels) / toplam - branchPower(c, b, s.customModels) / toplam)[0] ?? null;
}

function birlikUretDene(s: GameState, ben: string, taban: number, tercih?: UnitType[]): { s: GameState; ad?: string } {
  const c = s.countries[ben];
  if (!c || s.recruitment.some((r) => r.countryId === ben)) return { s };
  const u = crewRoom(s, ben) < 1 ? 'infantry' : zayifKolSec(s, ben, tercih); // mürettebat yoksa önce piyade
  if (!u) return { s };
  const hedef = UNITS[u].orderSizes[0];
  const adet = recruitableCount(s, ben, hedef, u);
  if (adet < 1) return { s };
  const birim = u === 'infantry' ? unitCost(c, u) : productionCost(s, ben, bestProducible(s, ben, u));
  const bedel = birim * adet;
  if (armsMoney(c) - bedel < taban || c.treasury - bedel < taban) return { s };
  const kolAd: Record<UnitType, string> = { infantry: tx('piyade'), armor: tx('zırhlı'), air: tx('uçak'), navy: tx('donanma'), drones: tx('İHA') };
  return { s: orderUnits(s, ben, u, adet), ad: kolAd[u] };
}

function yenileDene(s: GameState, ben: string, taban: number): { s: GameState; ad?: string } {
  const c = s.countries[ben];
  if (!c || (c.modernizing?.length ?? 0) > 0) return { s };
  const modeller = Object.entries(c.inventory)
    .filter(([, n]) => n > 0.5)
    .sort((a, b) => b[1] - a[1]);
  for (const [m] of modeller) {
    if (modernizeBlock(s, ben, m)) continue;
    const bedel = modernizeCost(s, ben, m);
    if (armsMoney(c) - bedel < taban || c.treasury - bedel < taban) continue;
    const def = modelDef(m, s.customModels);
    return { s: modernize(s, ben, m), ad: def?.name ?? m };
  }
  return { s };
}

function anlasmaDene(
  s: GameState,
  ben: string,
  tur: TreatyType,
  profiller: Record<string, Karakter>,
): { s: GameState; ulke?: string } {
  const c = s.countries[ben];
  const bedel = capitalCostFor(s, tur);
  if (!c || (c.diplomaticCapital ?? 0) < bedel + 12) return { s };
  const adaylar = [...new Set([...(s.neighbors[ben] ?? []), ...Object.keys(profiller)])]
    .filter((id) => id !== ben && s.countries[id] && !isAtWar(s, ben, id) && !hasTreaty(s, ben, id, tur));
  let en: { id: string; fark: number } | null = null;
  for (const id of adaylar) {
    const e = evaluateProposal(s, ben, id, tur);
    if (e.accepted && (!en || e.score - e.threshold > en.fark)) {
      en = { id, fark: e.score - e.threshold };
    }
  }
  if (!en) return { s };
  const r = proposeTreaty(s, ben, en.id, tur);
  return r.result.accepted ? { s: r.state, ulke: en.id } : { s };
}

function tedarikOnar(s: GameState, ben: string): { s: GameState; kayit?: Omit<DanismanKayit, 'gun'> } {
  if (!s.trade) return { s };
  for (const kesik of supplyRows(s, ben).filter((r) => r.cutNeed >= 0.08)) {
    const r = kesikOnar(s, ben, kesik);
    if (r.kayit) return r;
  }
  return { s };
}

function kesikOnar(s: GameState, ben: string, kesik: ReturnType<typeof supplyRows>[number]): { s: GameState; kayit?: Omit<DanismanKayit, 'gun'> } {
  const secenek = sellerChoices(s, ben, kesik.good, 5).find((x) => !x.preferred && !kesik.suppliers.some((y) => y.id === x.id));
  const yeni = secenek ? preferSeller(s, ben, kesik.good, secenek.id) : s;
  if (secenek && yeni !== s) {
    return {
      s: yeni,
      kayit: {
        baslik: tx`${kesik.label} tedarikine ${secenek.name} öne alındı`,
        neden: tx`Kesinti (%${Math.round(kesik.cutNeed * 100)}) nedeniyle yeni satıcı seçildi.`,
        alan: 'kaynak',
      },
    };
  }
  if (kesik.target < 75) {
    return {
      s: setStockTarget(s, ben, kesik.good, 75),
      kayit: {
        baslik: tx`${kesik.label} stok hedefi ${zaman(75)} oldu`,
        neden: tx('Kesinti riskine karşı güvenlik stoku büyütüldü.'),
        alan: 'kaynak',
      },
    };
  }
  return { s };
}

function yerliUretimDene(s: GameState, ben: string, taban: number, oncelik?: GoodId): { s: GameState; ad?: string } {
  if (!s.trade) return { s };
  const c = s.countries[ben];
  if (!c) return { s };
  const satirlar = supplyRows(s, ben)
    .filter((r) => r.need >= 0.2 && !domesticBlock(s, ben, r.good))
    .sort((a, b) => (a.good === oncelik ? -1 : b.good === oncelik ? 1 : b.need - a.need));
  const sec = satirlar[0];
  if (!sec) return { s };
  const bedel = domesticCost(s, ben);
  if (c.treasury - bedel < taban) return { s };
  return { s: startDomestic(s, ben, sec.good), ad: sec.label };
}

function cepheVeSinirKoru(s: GameState, ben: string, adi: (id: string) => string): { s: GameState; kayit?: Omit<DanismanKayit, 'gun'> } {
  const c = s.countries[ben];
  if (!c) return { s };
  const ordular = groupsOf(s, ben);
  const bosOrdu = ordular.find((g) => !g.assignedTo && g.role !== 'fleet');

  // 1) Aktif savaşta geride veya desteksiz cepheye boş ordu gönder
  for (const w of warsOf(s, ben)) {
    const d = w.attacker === ben ? w.defender : w.attacker;
    const pay = w.attacker === ben ? w.control : -w.control;
    const cephedekiler = ordular.filter((g) => g.assignedTo === d);
    if (bosOrdu && cephedekiler.length === 0 && canDeployTo(s, ben, d)) {
      return {
        s: updateArmyGroup(s, ben, bosOrdu.id, { assignedTo: d, stance: pay < 0 ? 'defense' : 'balanced' }),
        kayit: {
          baslik: tx`${bosOrdu.name}, ${adi(d)} cephesine sevk edildi`,
          neden: tx('Açık cephede destek eksikliği giderildi.'),
          alan: 'ordu',
        },
      };
    }
  }

  // 2) Barışta hasım komşu sınırında boşta savunma ordusu varsa konuşlandır
  if (bosOrdu) {
    const hasim = (s.neighbors[ben] ?? [])
      .filter((n) => s.countries[n] && !isAtWar(s, ben, n) && getRelation(s, ben, n) < -25 && canDeployTo(s, ben, n))
      .filter((n) => !ordular.some((g) => g.assignedTo === n))
      .sort((a, b) => getRelation(s, ben, a) - getRelation(s, ben, b))[0];
    if (hasim) {
      return {
        s: updateArmyGroup(s, ben, bosOrdu.id, { assignedTo: hasim, stance: 'defense' }),
        kayit: {
          baslik: tx`${bosOrdu.name}, ${adi(hasim)} sınırına konuşlandırıldı`,
          neden: tx('Soğuk ilişkili komşuya karşı sınır güvenliği sağlandı.'),
          alan: 'ordu',
        },
      };
    }
  }

  // 3) Yedekte kayda değer birlik varsa ilk uygun orduyu takviye et
  const yedek = freeReserveForces(s, ben);
  const yedekToplam = UNIT_TYPES.reduce((n, u) => n + yedek[u], 0);
  if (yedekToplam >= 5000 && ordular.length > 0) {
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
      return {
        s: updateArmyGroup(s, ben, hedefOrdu.id, { forces: f }),
        kayit: {
          baslik: tx`${hedefOrdu.name} yedek birliklerle takviye edildi`,
          neden: tx('Boşta bekleyen yedek güç aktif orduya katıldı.'),
          alan: 'ordu',
        },
      };
    }
  }
  return { s };
}

/** Danışman döngüsünü çalıştırır. Otomatik modda 5 günde bir, elle çağrıldığında anında çalışır. */
export function danismanCalistir(ctx: DanismanBaglam, elle = false): DanismanSonuc {
  const { ben, karakter, profiller, paraBirim, adi, durum } = ctx;
  let s = ctx.s;
  const me = s.countries[ben];
  if (!me) return { s, alinan: [] };

  const etkinMod: DanismanMod = elle && durum.mod === 'kapali' ? 'karakter' : durum.mod;
  if (etkinMod === 'kapali') return { s, alinan: [] };
  if (!elle && s.day - durum.sonGun < PERİYOT_GUN) return { s, alinan: [] };

  const taban = hazineTaban(etkinMod, paraBirim);
  const alinan: DanismanKayit[] = [];
  const ekle = (k: Omit<DanismanKayit, 'gun'>) => {
    const kayit: DanismanKayit = { gun: s.day, ...k };
    alinan.push(kayit);
    durum.rapor.push(kayit);
    if (durum.rapor.length > MAX_RAPOR) durum.rapor.shift();
  };

  // Adım 1: Boş araştırma yuvasını doldur (tüm aktif modlarda güvenli ve yüksek değerli)
  const arastirmaDoldur = () => {
    const c = s.countries[ben];
    if (!c || c.research.length >= maxResearchSlots(c)) return false;
    const oneri = arastirmaOneri(s, ben)[0];
    if (!oneri) return false;
    const once = s;
    s = startResearch(s, ben, oneri);
    if (s !== once) {
      ekle({
        baslik: tx`${TECHS[oneri].name} araştırması başlatıldı`,
        neden: etkinMod === 'karakter' && karakter === 'mucit' ? tx('Mucit önceliği: laboratuvar kesintisiz çalışır.') : tx('Boş Ar-Ge yuvası değerlendirildi.'),
        alan: 'arastirma',
      });
      return true;
    }
    return false;
  };

  if (etkinMod === 'savun') {
    const kor = cepheVeSinirKoru(s, ben, adi);
    if (kor.kayit) { s = kor.s; ekle(kor.kayit); }
    if (alinan.length < MAX_ADIM) {
      const ted = tedarikOnar(s, ben);
      if (ted.kayit) { s = ted.s; ekle(ted.kayit); }
    }
    if (alinan.length < MAX_ADIM) arastirmaDoldur();
    if (alinan.length < MAX_ADIM) {
      const yen = yenileDene(s, ben, taban);
      if (yen.ad) {
        s = yen.s;
        ekle({ baslik: tx`${yen.ad} yenilemesi başlatıldı`, neden: tx('Savunma modu: mevcut birliklerin gücü artırıldı.'), alan: 'ordu' });
      }
    }
  } else if (etkinMod === 'biriktir') {
    const ted = tedarikOnar(s, ben);
    if (ted.kayit) { s = ted.s; ekle(ted.kayit); }
    if (alinan.length < MAX_ADIM) {
      const yer = yerliUretimDene(s, ben, taban);
      if (yer.ad) {
        s = yer.s;
        ekle({ baslik: tx`${yer.ad} için yerli üretim başlatıldı`, neden: tx('Kaynak biriktirme modu: dışa bağımlılık azaltıldı.'), alan: 'kaynak' });
      }
    }
    if (alinan.length < MAX_ADIM) arastirmaDoldur();
  } else {
    // Karakterine göre yönetim (8 karakter)
    if (karakter === 'mucit') {
      arastirmaDoldur();
      if (alinan.length < MAX_ADIM) {
        const an = anlasmaDene(s, ben, 'researchPact', profiller);
        if (an.ulke) {
          s = an.s;
          ekle({ baslik: tx`${adi(an.ulke)} ile araştırma paktı kuruldu`, neden: tx('Mucit önceliği: bilim hızı desteklendi.'), alan: 'diplomasi' });
        }
      }
    } else if (karakter === 'fatih') {
      const kor = cepheVeSinirKoru(s, ben, adi);
      if (kor.kayit) { s = kor.s; ekle(kor.kayit); }
      if (alinan.length < MAX_ADIM) {
        const ur = birlikUretDene(s, ben, taban, ['armor', 'infantry', 'drones', 'air']);
        if (ur.ad) {
          s = ur.s;
          ekle({ baslik: tx`Yeni ${ur.ad} siparişi verildi`, neden: tx('Fatih önceliği: taarruz gücü sürekli büyütüldü.'), alan: 'ordu' });
        }
      }
    } else if (karakter === 'kale') {
      const kor = cepheVeSinirKoru(s, ben, adi);
      if (kor.kayit) { s = kor.s; ekle(kor.kayit); }
      if (alinan.length < MAX_ADIM) {
        const yen = yenileDene(s, ben, taban);
        if (yen.ad) {
          s = yen.s;
          ekle({ baslik: tx`${yen.ad} yenilemesi başlatıldı`, neden: tx('Kale önceliği: mevcut savunma envanteri güçlendirildi.'), alan: 'ordu' });
        }
      }
      if (alinan.length < MAX_ADIM) {
        const ur = birlikUretDene(s, ben, taban, ['infantry', 'drones', 'armor']);
        if (ur.ad) {
          s = ur.s;
          ekle({ baslik: tx`Savunma için ${ur.ad} siparişi verildi`, neden: tx('Kale önceliği: sınır garnizonu pekiştirildi.'), alan: 'ordu' });
        }
      }
    } else if (karakter === 'tuccar') {
      const ted = tedarikOnar(s, ben);
      if (ted.kayit) { s = ted.s; ekle(ted.kayit); }
      if (alinan.length < MAX_ADIM) {
        const an = anlasmaDene(s, ben, 'trade', profiller);
        if (an.ulke) {
          s = an.s;
          ekle({ baslik: tx`${adi(an.ulke)} ile ticaret anlaşması imzalandı`, neden: tx('Tüccar önceliği: ticaret ağı ve puan geliri genişletildi.'), alan: 'diplomasi' });
        }
      }
    } else if (karakter === 'sanayici') {
      const ur = birlikUretDene(s, ben, taban);
      if (ur.ad) {
        s = ur.s;
        ekle({ baslik: tx`Yeni ${ur.ad} birliği üretime alındı`, neden: tx('Sanayici önceliği: üretim hattı kesintisiz işletildi.'), alan: 'ordu' });
      }
      if (alinan.length < MAX_ADIM) {
        const yen = yenileDene(s, ben, taban);
        if (yen.ad) {
          s = yen.s;
          ekle({ baslik: tx`${yen.ad} modernizasyonu başlatıldı`, neden: tx('Sanayici önceliği: silah nesli yükseltildi.'), alan: 'ordu' });
        }
      }
    } else if (karakter === 'diplomat') {
      // Dostane gelen ticaret/araştırma tekliflerini güvenle kabul et
      const gelen = s.incomingProposals.find((p) => p.treatyType === 'trade' || p.treatyType === 'researchPact' || p.treatyType === 'nonAggression');
      if (gelen) {
        s = respondToProposal(s, gelen.id, true);
        ekle({ baslik: tx`${adi(gelen.from)} teklifi kabul edildi`, neden: tx`Diplomat önceliği: ${TREATY_NAMES[gelen.treatyType!]} ağı büyütüldü.`, alan: 'diplomasi' });
      }
      if (alinan.length < MAX_ADIM && envoysOf(s, ben).length < MAX_ENVOYS && (s.countries[ben].diplomaticCapital ?? 0) >= capitalCostFor(s, 'envoy') + 10) {
        const mevcutElci = new Set(envoysOf(s, ben).map((e) => e.to));
        const hedef = [...new Set([...(s.neighbors[ben] ?? []), ...Object.keys(profiller)])]
          .filter((id) => id !== ben && s.countries[id] && !isAtWar(s, ben, id) && !mevcutElci.has(id) && getRelation(s, ben, id) >= -20 && getRelation(s, ben, id) < 70)
          .sort((a, b) => getRelation(s, ben, b) - getRelation(s, ben, a))[0];
        if (hedef) {
          const r = sendEnvoy(s, ben, hedef);
          if (r.ok) {
            s = r.state;
            ekle({ baslik: tx`${adi(hedef)} ülkesine elçi gönderildi`, neden: tx('Diplomat önceliği: ilişki geliştirme hattı açıldı.'), alan: 'diplomasi' });
          }
        }
      }
      if (alinan.length < MAX_ADIM) {
        const an = anlasmaDene(s, ben, 'alliance', profiller);
        if (an.ulke) {
          s = an.s;
          ekle({ baslik: tx`${adi(an.ulke)} ile ittifak kuruldu`, neden: tx('Diplomat önceliği: stratejik ittifak tamamlandı.'), alan: 'diplomasi' });
        }
      }
    } else if (karakter === 'enerji') {
      const yer = yerliUretimDene(s, ben, taban, 'energy');
      if (yer.ad) {
        s = yer.s;
        ekle({ baslik: tx`${yer.ad} yerli üretimi başlatıldı`, neden: tx('Enerji Beyi önceliği: enerji bağımsızlığı güçlendirildi.'), alan: 'kaynak' });
      }
      if (alinan.length < MAX_ADIM) {
        const an = anlasmaDene(s, ben, 'energyPact', profiller);
        if (an.ulke) {
          s = an.s;
          ekle({ baslik: tx`${adi(an.ulke)} ile enerji paktı imzalandı`, neden: tx('Enerji Beyi önceliği: enerji ortaklığı genişletildi.'), alan: 'diplomasi' });
        }
      }
    } else if (karakter === 'kurtarici') {
      const c = s.countries[ben];
      if (c.stability < 55 && c.taxRate > 0.24) {
        s = setTaxRate(s, ben, Math.max(0.24, c.taxRate - 0.02));
        ekle({ baslik: tx('Vergi oranı yumuşatıldı'), neden: tx('Kurtarıcı önceliği: halk istikrarı desteklendi.'), alan: 'ekonomi' });
      } else if (c.stability < 55 && c.spending.health < 0.08) {
        s = setSpending(s, ben, 'health', Math.min(0.08, c.spending.health + 0.01));
        ekle({ baslik: tx('Sağlık harcaması artırıldı'), neden: tx('Kurtarıcı önceliği: toplumsal destek güçlendirildi.'), alan: 'ekonomi' });
      }
      if (alinan.length < MAX_ADIM && (s.countries[ben].diplomaticCapital ?? 0) >= capitalCostFor(s, 'guarantee') + 15) {
        const hedef = (s.neighbors[ben] ?? [])
          .filter((id) => s.countries[id] && !isAtWar(s, ben, id) && !isGuaranteeing(s, ben, id) && getRelation(s, ben, id) >= 20 && strength(s.countries[id], s.customModels) < strength(s.countries[ben], s.customModels) * 0.85)
          .sort((a, b) => getRelation(s, ben, b) - getRelation(s, ben, a))[0];
        if (hedef) {
          s = guaranteeIndependence(s, ben, hedef);
          ekle({ baslik: tx`${adi(hedef)} koruma altına alındı`, neden: tx('Kurtarıcı önceliği: dost komşu güvenceye alındı.'), alan: 'diplomasi' });
        }
      }
    }

    // Karakter adımları sonrası hâlâ boş adım kaldıysa temel araştırma ve tedarik güvenliğini tamamla
    if (alinan.length < MAX_ADIM) arastirmaDoldur();
    if (alinan.length < MAX_ADIM) {
      const ted = tedarikOnar(s, ben);
      if (ted.kayit) { s = ted.s; ekle(ted.kayit); }
    }
    if (alinan.length < MAX_ADIM) {
      const kor = cepheVeSinirKoru(s, ben, adi);
      if (kor.kayit) { s = kor.s; ekle(kor.kayit); }
    }
  }

  durum.sonGun = s.day;
  return { s, alinan };
}
