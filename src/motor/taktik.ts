// Cephe taktik analizi, sade vergi-bütçe iç yönetimi ve müttefiklere silah/lisans/teknoloji desteği.
import { zaman } from '../sim/clock';
import { outputOf } from '../sim/output';
import { setSpending, setTaxRate } from '../sim/actions';
import {
  ARMS_DELIVERY_DAYS,
  ARMS_PACKAGES,
  buyArms,
  buyLicense,
  armsDeliveryModel,
  dealTerms,
  SERVICE_DAYS,
  evaluateArmsBuy,
  evaluateArmsExport,
  evaluateLicense,
  exportArms,
  licensePrice,
  recordTrade,
  sellableModels,
  TRADABLE_UNITS,
  armsPackagePrice,
  type TradableUnit,
  techBuyBlock,
  techPrice,
  techsForSale,
} from '../sim/diplomacy/arms';
import { analyzeDiplomaticAction, capitalCostFor } from '../sim/diplomacy/geopolitics';
import { adjustRelation, getRelation, hasTreaty, isSanctioning } from '../sim/diplomacy/relations';
import { repayShare, spendPace, stabilityOffset } from '../sim/economy';
import { armyNet } from '../sim/military/armyBudget';
import { EVENTS } from '../sim/events/catalog';
import { eventFlow } from '../sim/events/active';
import { diplomaticFiscalMods } from '../sim/diplomacy/effects';
import { owedAbroad, BASE_INTEREST, inflationReasons, withFinance } from '../sim/finance/books';
import { modelDef } from '../sim/military/models';
import { contractRuns, fuelSupplyFactor, TERRAIN_DEFS, tributeFlow } from '../sim/military/strategy';
import { isAtWar } from '../sim/military/war';
import { supportReasons } from '../sim/politics';
import { courseOf, plantsOf } from '../sim/course';
import { energyIncome, facilityDailyUpkeep } from '../sim/sru/facilities';
import { TECHS } from '../sim/tech/catalog';
import { aggregateTechEffects } from '../sim/tech/engine';
import { countryName, num, original, tx } from '../i18n';
import type { GameState, ModelId, SpendingKey, TechId } from '../sim/types';

// ---------- 1) Canlı Cephe Taktik Analizi ----------

export interface CepheAnaliz {
  araziAd: string;
  araziEtkisi: number; // oyuncu bakış açısından (%): savunuyorsa +, saldırıyorsa -
  hava: number; // -100..+100 (oyuncu lehine +)
  deniz: number | null; // deniz veya kıyı cephesinde -100..+100
  tedarikBen: number; // 0..100
  tedarikO: number; // 0..100
  yakitBen: number; // 0..100
  yakitO: number; // 0..100
  uyum: number; // müşterek harekât + karşı-birlik farkı (%)
  yorgunlukBen: number; // 0..100
  yorgunlukO: number; // 0..100
  ikmalUzama: number; // derin ilerleyiş ikmal baskısı (%)
  tahkimat: number; // cephe mevzi tahkimatı (%)
  gunlukEgim: number; // oyuncu lehine günlük ilerleme puanı
  uyari: string;
}

export function cepheAnaliz(s: GameState, ben: string, dusmanId: string): CepheAnaliz | null {
  const key = ben < dusmanId ? `${ben}|${dusmanId}` : `${dusmanId}|${ben}`;
  const w = s.wars[key];
  const me = s.countries[ben];
  const enemy = s.countries[dusmanId];
  if (!w || !me || !enemy) return null;

  const saldiran = w.attacker === ben;
  const b = w.lastBreakdown;
  const savunanTaraf = s.countries[w.control >= 0 ? w.defender : w.attacker] ?? enemy; // cephe kimin toprağındaysa
  const araziDef = TERRAIN_DEFS[savunanTaraf.terrain];
  const araziOran = b?.terrainBonus ?? araziDef.defenseBonus;
  const benSavunuyor = (saldiran && w.control < 0) || (!saldiran && w.control >= 0);
  const araziEtkisi = Math.round(araziOran * 100) * (benSavunuyor ? 1 : -1);

  const hava = b ? Math.round((saldiran ? b.airAdvantage : -b.airAdvantage) * 100) : 0;
  const deniz =
    w.kind === 'naval' || (me.coastal && enemy.coastal && b && Math.abs(b.navalSupport) > 0.05)
      ? Math.round((b ? (saldiran ? b.navalSupport : -b.navalSupport) : 0) * 100)
      : null;

  const tedarikBen = Math.round((b ? (saldiran ? b.attackerSupply : b.defenderSupply) : 0.85) * 100);
  const tedarikO = Math.round((b ? (saldiran ? b.defenderSupply : b.attackerSupply) : 0.85) * 100);
  const yakitBen = Math.round((b ? (saldiran ? (b.attackerFuel ?? fuelSupplyFactor(s, ben)) : (b.defenderFuel ?? fuelSupplyFactor(s, ben))) : fuelSupplyFactor(s, ben)) * 100);
  const yakitO = Math.round((b ? (saldiran ? (b.defenderFuel ?? fuelSupplyFactor(s, dusmanId)) : (b.attackerFuel ?? fuelSupplyFactor(s, dusmanId))) : fuelSupplyFactor(s, dusmanId)) * 100);
  const uyum = b ? Math.round(((saldiran ? 1 : -1) * (b.counterBonus + b.synergyBonus)) * 100) : 0;
  const yorgunlukBen = Math.round(b ? (saldiran ? (b.attackerExhaustion ?? me.warExhaustion) : (b.defenderExhaustion ?? me.warExhaustion)) : me.warExhaustion);
  const yorgunlukO = Math.round(b ? (saldiran ? (b.defenderExhaustion ?? enemy.warExhaustion) : (b.attackerExhaustion ?? enemy.warExhaustion)) : enemy.warExhaustion);
  const ikmalUzama = Math.round((b?.supplyStretch ?? 0) * 100);
  const tahkimat = Math.round((b?.entrenchmentBonus ?? w.entrenchment ?? 0) * 100);
  const gunlukEgim = b ? Math.round((saldiran ? b.dailyDelta : -b.dailyDelta) * 10) / 10 : 0;

  let uyari = tx('Cephe dengede. Birlik çeşitliliğini koruyup destek hattını açık tut.');
  if (yakitBen < 75) uyari = tx('Yakıt ve enerji ikmali düşük: yeni enerji satıcısı seç ya da yerli üretim kur.');
  else if (tedarikBen < 70) uyari = tx('Cephe lojistiği zorlanıyor: altyapı bütçesini artır ya da savunmaya geç.');
  else if (ikmalUzama >= 8 && !benSavunuyor) uyari = tx('Derin ilerleyişte ikmal hattı uzadı: altyapı ve lojistik desteğiyle hattı koru.');
  else if (yorgunlukBen >= 55) uyari = tx('Savaş yorgunluğu yüksek: barış ara ya da orduyu dinlendir.');
  else if (hava <= -25) uyari = tx('Düşman havada üstün: yeni uçak veya hava filosu ile dengeyi kur.');
  else if (deniz !== null && deniz <= -25) uyari = tx('Deniz üstünlüğü düşmanda: kıyı/denizaşırı ikmal için donanma güçlendir.');
  else if (tahkimat >= 12 && !benSavunuyor && gunlukEgim <= 0.1) uyari = tx`Düşman mevzileri +%${tahkimat} tahkim edilmiş: hava ve SİHA üstünlüğüyle hattı zayıflat.`;
  else if (araziEtkisi <= -20 && gunlukEgim <= 0) uyari = tx`${araziDef.label} arazisi savunmayı büyütüyor: hava ve SİHA desteğiyle hattı kır.`;
  else if (gunlukEgim > 0.3) uyari = tx('İnisiyatif sende: ikmal kesilmezse cephe lehine ilerliyor.');

  return {
    araziAd: araziDef.label,
    araziEtkisi,
    hava,
    deniz,
    tedarikBen,
    tedarikO,
    yakitBen,
    yakitO,
    uyum,
    yorgunlukBen,
    yorgunlukO,
    ikmalUzama,
    tahkimat,
    gunlukEgim,
    uyari,
  };
}

// ---------- 2) Sade Vergi ve Bütçe İç Yönetimi ----------

export type VergiKademe = 'dusuk' | 'dengeli' | 'yuksek';
export type ButceKademe = 'kisik' | 'normal' | 'yuksek';

export const VERGI_SECENEK: readonly { id: VergiKademe; ad: string; oran: number; etki: string }[] = [
  { id: 'dusuk', ad: tx('Düşük'), oran: 0.22, etki: tx('hızlı büyüme, az gelir') },
  { id: 'dengeli', ad: tx('Dengeli'), oran: 0.30, etki: tx('istikrarlı hazine') },
  { id: 'yuksek', ad: tx('Yüksek'), oran: 0.38, etki: tx('yüksek gelir, istikrar düşer') },
];

export const BUTCE_ALANLAR: readonly {
  id: SpendingKey;
  ad: string;
  etki: string;
  oranlar: Record<ButceKademe, number>;
}[] = [
  { id: 'health', ad: tx('Sağlık'), etki: tx('istikrarı yükseltir'), oranlar: { kisik: 0.04, normal: 0.06, yuksek: 0.09 } },
  { id: 'education', ad: tx('Eğitim'), etki: tx('büyüme ve Ar-Ge hızı'), oranlar: { kisik: 0.03, normal: 0.05, yuksek: 0.075 } },
  { id: 'infrastructure', ad: tx('Altyapı'), etki: tx('işsizlik ve cephe lojistiği'), oranlar: { kisik: 0.025, normal: 0.045, yuksek: 0.07 } },
  { id: 'military', ad: tx('Savunma'), etki: tx('ordunun gücü'), oranlar: { kisik: 0.015, normal: 0.03, yuksek: 0.05 } },
];

export const BUTCE_KADEME_AD: readonly { id: ButceKademe; ad: string }[] = [
  { id: 'kisik', ad: tx('Kısık') },
  { id: 'normal', ad: tx('Normal') },
  { id: 'yuksek', ad: tx('Yüksek') },
];

export function enYakinVergi(oran: number): VergiKademe {
  return oran < 0.26 ? 'dusuk' : oran > 0.34 ? 'yuksek' : 'dengeli';
}

export function enYakinButce(alan: SpendingKey, oran: number): ButceKademe {
  const t = BUTCE_ALANLAR.find((x) => x.id === alan)!.oranlar;
  const dK = Math.abs(oran - t.kisik);
  const dN = Math.abs(oran - t.normal);
  const dY = Math.abs(oran - t.yuksek);
  return dK <= dN && dK <= dY ? 'kisik' : dY < dN ? 'yuksek' : 'normal';
}

export interface IcYonetimOzet {
  vergi: VergiKademe;
  vergiYuzde: number;
  gunlukGelir: number;
  gunlukGider: number;
  gunlukNet: number;
  gunGelir: number;
  gunGider: number;
  gunNet: number;
  issizlik: number;
  borcYuzde: number;
  borc: { toplam: number; ic: number; dis: number; faiz: number; odenen: number; artan: number }; // hazine; faiz, ödenen ve artan günlüktür
  istikrarHedef: number;
  destek: number;
  destekNedenleri: { ad: string; n: number }[];
  enflasyonNedenleri: { ad: string; n: number }[];
  savunmaArtan: number; // ordunun kullanmadığı, kasaya dönen savunma bütçesi (günde)
  olaylar: { ad: string; gunluk: number; kalan: number }[]; // süren kararların ve olayların günlük hazine payı
  sozlesme: { ad: string; gunluk: number; gun: number }[]; // süren silah, lisans ve teknoloji destek ödemeleri; eksi olan bizden çıkar
  butce: { id: SpendingKey; ad: string; etki: string; kademe: ButceKademe; yuzde: number }[];
}

const SUREN_AD: Record<string, string> = { kredi: tx('Kredi taksiti'), takas: tx('Gümrük kolaylığı'), ortak: tx('Ortak yatırım') };
export function icYonetimOzet(s: GameState, ben: string, paraBirim: number): IcYonetimOzet | null {
  const c = s.countries[ben];
  if (!c) return null;
  const tech = aggregateTechEffects(c.techs);
  // stepEconomy ile aynı hesap: gösterilen net, hazinenin gerçek günlük değişimidir
  const mali = withFinance(s, ben, diplomaticFiscalMods(s, ben)) as { taxBonus: number; interestCut: number; social?: number };
  const haric = tributeFlow(s, ben), vergiGun = (c.gdp * outputOf(c) * c.taxRate * (1 + tech.taxEfficiency + mali.taxBonus + courseOf(c).tax)) / 365;
  const harcama = Object.values(c.spending).reduce((t, x) => t + x, 0) + (mali.social ?? 0);
  const faiz = c.recovery?.on ? 0 : Math.max(0.008, BASE_INTEREST - tech.debtInterestCut - mali.interestCut);
  const butceGider = (c.gdp * spendPace(outputOf(c)) * harcama + armyNet(c) + c.debt * faiz) / 365;
  const borcOdeme = Math.min(c.debt, Math.max(0, vergiGun - butceGider) * repayShare(c)); // borç varken bütçe fazlasının yarısı borca gider, kasaya girmez
  const olay = eventFlow(s, ben), gelirGun = vergiGun + haric.gain + Math.max(0, olay);
  const giderGun = butceGider + borcOdeme + haric.loss + Math.max(0, -olay) + (c.treasury > 0 ? facilityDailyUpkeep(s, ben) : 0); // boş kasadan bakım ödenmez
  const netGun = gelirGun - giderGun + energyIncome(c) * plantsOf(c, 'energyPlant');

  const destekNedenleri = supportReasons(s, ben)
    .filter((r) => Math.abs(r.amount) >= 0.8)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
    .slice(0, 4)
    .map((r) => ({ ad: r.label, n: Math.round(r.amount) }));

  const enflasyonNedenleri = inflationReasons(s, ben)
    .filter((r) => original(r.label) !== 'Olağan' && Math.abs(r.amount) >= 0.5)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
    .slice(0, 4)
    .map((r) => ({ ad: r.label, n: Math.round(r.amount * 10) / 10 }));

  return {
    vergi: enYakinVergi(c.taxRate),
    vergiYuzde: Math.round(c.taxRate * 100),
    gunlukGelir: Math.round((gelirGun / paraBirim) * 10) / 10,
    gunlukGider: Math.round((giderGun / paraBirim) * 10) / 10,
    gunlukNet: Math.round((netGun / paraBirim) * 10) / 10,
    gunGelir: Math.round((gelirGun * 24) / paraBirim),
    gunGider: Math.round((gelirGun * 24) / paraBirim) - Math.round((netGun * 24) / paraBirim),
    gunNet: Math.round((netGun * 24) / paraBirim) || 0, // eksi sıfır yazılmasın
    savunmaArtan: Math.round((Math.max(0, -armyNet(c)) * 24) / 365 / paraBirim),
    olaylar: s.activeEvents.filter((e) => e.countryId === ben && e.end > s.day && Math.abs(e.income ?? 0) * 24 >= 0.05 * paraBirim).map((e) => ({ ad: e.label ? SUREN_AD[e.label] ?? e.label : EVENTS[e.kind].label, gunluk: Math.round((e.income! * 240) / paraBirim) / 10, kalan: Math.min(720, e.end) - s.day })),
    sozlesme: (s.contracts ?? []).filter((r) => (r.payer === ben || r.receiver === ben) && contractRuns(s, r)).map((r) => { const o = r.payer === ben ? r.receiver : r.payer; return { ad: countryName(o, s.countries[o].name), gunluk: ((r.payer === ben ? -1 : 1) * Math.round((r.daily * 2400) / paraBirim)) / 100, gun: Math.ceil((r.untilDay - s.day) / 24) }; }),
    issizlik: Math.round(c.unemployment * 10) / 10,
    borcYuzde: Math.round((c.debt / Math.max(1, c.gdp)) * 100),
    borc: (() => {
      const dis = Math.round(owedAbroad(s, ben) / paraBirim), ic = Math.round(c.debt / paraBirim), g = (n: number) => Math.round(((n * 24) / paraBirim) * 10) / 10;
      const bos = c.treasury < Math.max(0, -netGun) * 24; // kasa bugünkü açığı karşılamıyorsa kalan açık borca yazılır
      return { toplam: ic + dis, ic, dis, faiz: g((c.debt * faiz) / 365), odenen: g(borcOdeme), artan: bos ? g(-netGun) : 0 };
    })(),
    istikrarHedef: Math.max(0, Math.min(100, Math.round((c.baseStability ?? 60) + stabilityOffset(c)))),
    destek: Math.round(c.support ?? 55),
    destekNedenleri,
    enflasyonNedenleri,
    butce: BUTCE_ALANLAR.map((a) => ({
      id: a.id,
      ad: a.ad,
      etki: a.etki,
      kademe: enYakinButce(a.id, c.spending[a.id]),
      yuzde: Math.round(c.spending[a.id] * 1000) / 10,
    })),
  };
}

export function vergiAyarla(s: GameState, ben: string, kademe: VergiKademe): GameState {
  const sec = VERGI_SECENEK.find((x) => x.id === kademe);
  return sec ? setTaxRate(s, ben, sec.oran) : s;
}

export function butceAyarla(s: GameState, ben: string, alan: SpendingKey, kademe: ButceKademe): GameState {
  const t = BUTCE_ALANLAR.find((x) => x.id === alan);
  return t ? setSpending(s, ben, alan, t.oranlar[kademe]) : s;
}

// ---------- 3) Silah Desteği, Üretim Lisansı ve Teknoloji Paylaşımı ----------

export const TEK_PAYLAS_BEDEL = 12;
export const TEK_PAYLAS_BEKLEME = 45;
export const TEK_PAYLAS_PUAN = 40;
export const TEK_PAYLAS_AZALIS = 5; // sezondaki her paylaşımdan sonra
export const TEK_PAYLAS_EN_AZ = 10;
export const SILAH_PUAN = 20;

const KOL_AD: Record<TradableUnit, string> = {
  armor: tx('Zırhlı paketi'),
  air: tx('Uçak paketi'),
  navy: tx('Donanma paketi'),
  drones: tx('SİHA paketi'),
};

export interface SilahSatir {
  tip: TradableUnit;
  ad: string;
  bedel: number;
  olur: boolean;
  engel: string;
  model: string; // model adı; genel modelde boş
  adet: number;
  dip: number; // harcanacak diplomasi
  gunluk: number; // alımda destek ödemesi, günde hazine
}

export interface LisansSatir {
  model: ModelId;
  ad: string;
  nesil: number;
  kol: TradableUnit;
  bedel: number;
  dip: number;
  gunluk: number;
  olur: boolean;
  engel: string;
}

export interface TekPaylasimDurum {
  bedel: number;
  bekle: number;
  engel: string;
  adaylar: { id: TechId; ad: string; ozet: string }[];
}

export interface DestekGorunum {
  tepki: string[]; // bu ülkeden her alımda doğan diplomatik sonuçlar
  tepkiSat: string[]; // bu ülkeye her satışta doğanlar
  destekGun: number;
  satilik: { id: TechId; ad: string; ozet: string; bedel: number; dip: number; gunluk: number; olur: boolean; engel: string }[];
  teslimGun: number;
  alim: SilahSatir[];
  ihrac: SilahSatir[];
  lisans: LisansSatir[];
  teknoloji: TekPaylasimDurum;
}

const nedenOzet = (e: ReturnType<typeof evaluateArmsBuy>): string => {
  if (e.accepted) return '';
  if (e.blocked) return e.reasons[0]?.label ?? tx('uygun değil');
  return tx`reddeder (${Math.max(1, Math.ceil(e.threshold - e.score))} puan eksik)`;
};

export function destekGorunum(
  s: GameState,
  ben: string,
  hedefId: string,
  paraBirim: number,
  tekPaylasSon: Record<string, number>,
): DestekGorunum | null {
  const me = s.countries[ben];
  const target = s.countries[hedefId];
  if (!me || !target || isAtWar(s, ben, hedefId)) return null;

  const para = (x: number) => Math.max(1, Math.round(x / paraBirim));
  // Alımın üç bedeli ayrı yazılır; satıcı kim olursa değişmeyen tepkiler tek yerde toplanır
  const karsilik = (tutar: number) => { const t = dealTerms(s, ben, hedefId, tutar); return { bedel: para(tutar), dip: t.capital, gunluk: Math.round((t.daily / paraBirim) * 100) / 100 }; };
  const ulkeAdi = (x: string) => countryName(x, s.countries[x]?.name ?? x);
  const tepkiler = (is: 'armsBuy' | 'armsExport'): string[] => {
    const L: string[] = [], etki = analyzeDiplomaticAction(s, ben, hedefId, is), soguyan = is === 'armsBuy' ? dealTerms(s, ben, hedefId, 0) : null;
    if (soguyan?.foes.length) L.push(tx`İlişki ${soguyan.anger}: ${soguyan.foes.map(ulkeAdi).join(', ')}`);
    for (const x of etki.secondarySanctioners) L.push(tx`${ulkeAdi(x.id)} ikincil yaptırım uygular, ilişki ${etki.reactions.find((r) => r.countryId === x.id)?.relationDelta ?? 0}`);
    for (const b of etki.blocConflicts) L.push(tx`${b.blocShort} içinde sadakat ${b.loyaltyDelta}`);
    if (etki.domesticSupportDelta) L.push(tx`Halk desteği ${num(etki.domesticSupportDelta, { maximumFractionDigits: 1 })}, istikrar ${num(etki.domesticStabilityDelta, { maximumFractionDigits: 1 })}`);
    return L;
  };
  const muttefik = hasTreaty(s, ben, hedefId, 'alliance'), satisDip = capitalCostFor(s, 'armsExport');
  const alim: SilahSatir[] = [];
  const ihrac: SilahSatir[] = [];

  for (const tip of TRADABLE_UNITS) {
    if (tip === 'navy' && (!me.coastal || !target.coastal)) continue;
    // Satışta da alımda da teslim edilecek model aynı kurala bağlıdır: 4. nesil yalnız müttefike
    const satir = (satan: typeof me, e: ReturnType<typeof evaluateArmsBuy>) => { const m = armsDeliveryModel(satan, tip, s.customModels, muttefik), md = modelDef(m, s.customModels); return { tutar: armsPackagePrice(satan, tip, s.customModels, m), x: { tip, ad: KOL_AD[tip], olur: e.accepted, engel: nedenOzet(e), model: md && !md.generic ? md.name : '', adet: ARMS_PACKAGES[tip].count } }; };
    const a = satir(target, evaluateArmsBuy(s, ben, hedefId, tip)), v = satir(me, evaluateArmsExport(s, ben, hedefId, tip));
    alim.push({ ...a.x, ...karsilik(a.tutar) });
    ihrac.push({ ...v.x, bedel: para(v.tutar), dip: satisDip, gunluk: 0 });
  }

  const lisans: LisansSatir[] = [];
  for (const tip of TRADABLE_UNITS) {
    const ozel = sellableModels(target, tip, s.customModels).find((m) => !m.generic && !me.licenses?.includes(m.id));
    if (!ozel) continue;
    const eL = evaluateLicense(s, ben, hedefId, ozel.id);
    lisans.push({
      model: ozel.id,
      ad: ozel.name,
      nesil: ozel.generation,
      kol: tip,
      ...karsilik(licensePrice(target, ozel.id, s.customModels)),
      olur: eL.accepted,
      engel: nedenOzet(eL),
    });
  }

  const anlasmali = hasTreaty(s, ben, hedefId, 'alliance') || hasTreaty(s, ben, hedefId, 'researchPact') || target.overlordId === ben;
  const bekle = Math.max(0, (tekPaylasSon[hedefId] ?? -999) + TEK_PAYLAS_BEKLEME - s.day);
  const yaptirimVar = isSanctioning(s, ben, hedefId) || isSanctioning(s, hedefId, ben);
  const paylasilabilir = me.techs
    .filter((t) => !target.techs.includes(t))
    .slice(0, 4)
    .map((id) => ({ id, ad: TECHS[id].name, ozet: TECHS[id].summary }));

  let tekEngel = '';
  if (yaptirimVar) tekEngel = tx('Yaptırım varken teknoloji paylaşılamaz');
  else if (!anlasmali) tekEngel = tx('İttifak, araştırma paktı ya da uydu bağın olmalı');
  else if (bekle > 0) tekEngel = tx`${zaman(bekle)} bekleme süresi var`;
  else if ((me.diplomaticCapital ?? 0) < TEK_PAYLAS_BEDEL) tekEngel = tx`${TEK_PAYLAS_BEDEL} diplomasi gerek`;
  else if (!paylasilabilir.length) tekEngel = tx('Onda olmayan açılmış teknolojin yok');

  const satilik = techsForSale(s, ben, hedefId).slice(0, 4).map((id) => {
    const engel = techBuyBlock(s, ben, hedefId, id);
    return { id, ad: TECHS[id].name, ozet: TECHS[id].summary, ...karsilik(techPrice(me, id)), olur: !engel, engel: engel ?? '' };
  });

  return {
    tepki: tepkiler('armsBuy'),
    tepkiSat: tepkiler('armsExport'),
    destekGun: SERVICE_DAYS / 24,
    satilik,
    teslimGun: ARMS_DELIVERY_DAYS,
    alim,
    ihrac,
    lisans,
    teknoloji: {
      bedel: TEK_PAYLAS_BEDEL,
      bekle,
      engel: tekEngel,
      adaylar: paylasilabilir,
    },
  };
}

export function silahSatinAl(s: GameState, ben: string, hedefId: string, tip: TradableUnit): { s: GameState; ok: boolean; neden?: string } {
  const r = buyArms(s, ben, hedefId, tip);
  return { s: r.state, ok: r.result.accepted, neden: nedenOzet(r.result) };
}

export function silahIhracEt(s: GameState, ben: string, hedefId: string, tip: TradableUnit): { s: GameState; ok: boolean; neden?: string } {
  const r = exportArms(s, ben, hedefId, tip);
  return { s: r.state, ok: r.result.accepted, neden: nedenOzet(r.result) };
}

export function uretimLisansiAl(s: GameState, ben: string, hedefId: string, model: ModelId): { s: GameState; ok: boolean; ad?: string; neden?: string } {
  const r = buyLicense(s, ben, hedefId, model);
  return { s: r.state, ok: r.result.accepted, ad: modelDef(model, s.customModels)?.name ?? model, neden: nedenOzet(r.result) };
}

export function teknolojiPaylas(
  s: GameState,
  ben: string,
  hedefId: string,
  techId: TechId,
  tekPaylasSon: Record<string, number>,
): { s: GameState; ok: boolean; ad?: string; neden?: string } {
  const me = s.countries[ben];
  const target = s.countries[hedefId];
  if (!me || !target || isAtWar(s, ben, hedefId)) return { s, ok: false, neden: tx('Uygun değil') };
  const anlasmali = hasTreaty(s, ben, hedefId, 'alliance') || hasTreaty(s, ben, hedefId, 'researchPact') || target.overlordId === ben;
  if (!anlasmali) return { s, ok: false, neden: tx('İttifak veya araştırma paktı gerekir') };
  if (isSanctioning(s, ben, hedefId) || isSanctioning(s, hedefId, ben)) return { s, ok: false, neden: tx('Yaptırım engel') };
  if (s.day < (tekPaylasSon[hedefId] ?? -999) + TEK_PAYLAS_BEKLEME) return { s, ok: false, neden: tx('Bekleme süresinde') };
  if ((me.diplomaticCapital ?? 0) < TEK_PAYLAS_BEDEL) return { s, ok: false, neden: tx('Diplomasi yetersiz') };
  if (!me.techs.includes(techId) || target.techs.includes(techId)) return { s, ok: false, neden: tx('Bu teknoloji paylaşılamaz') };

  let next: GameState = {
    ...s,
    countries: {
      ...s.countries,
      [ben]: { ...me, diplomaticCapital: Math.max(0, (me.diplomaticCapital ?? 0) - TEK_PAYLAS_BEDEL) },
      [hedefId]: { ...target, techs: [...target.techs, techId] },
    },
  };
  next = recordTrade(adjustRelation(next, ben, hedefId, getRelation(next, ben, hedefId) < 85 ? 12 : 6), { buyer: hedefId, seller: ben, kind: 'gift', price: 0, item: techId });
  tekPaylasSon[hedefId] = s.day;
  return { s: next, ok: true, ad: TECHS[techId].name };
}
