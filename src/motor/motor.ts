import { askRelief, endSanction } from '../sim/diplomacy/relief';
import { gunNo, SEASON_STEPS, TEMPO, zaman } from '../sim/clock';
import { createFortune } from '../sim/fortune/step';
import { moodOf } from '../sim/fortune/mood';
import { optionLabels, optionNeed } from '../sim/events/catalog';
import { fitOf } from '../sim/events/fit';
import { KAYIT_EN, sonucKisa, sonucOku, type KararKaydi, type Sonuc } from './sonuc';
import { birlikVer, enIyiKol } from './ikiTeklif';
import { hash01 } from '../sim/personality';
// Harita ile asıl oyun motoru arasındaki köprü: eşit başlangıç, 100 üzerinden değerler, puan ve komutlar.
import dunya from './dunya.json';
import { countryName, num, original, tx } from '../i18n';
import { COUNTRY_FILE as ANA_DOSYA } from '../data/countries-data';
import { isCoastalCountry } from '../data/coastal';
import { ekle, EK_BASKENT } from './ek';
import { GENERIC_MODEL } from '../data/models';
import { CAPITALS } from '../data/capitals';
import { createGame, tick } from '../sim/game';
import { hasResource } from '../sim/identity';
import { coalitionMayStrike, coalitionThreat, warPrepsAgainst } from '../sim/ai';
import { EVENTS } from '../sim/events/catalog';
import { resolveDecision } from '../sim/events/engine';
import { applyEvent } from '../sim/events/apply';
import { optionPoints } from '../sim/events/points';
import { armsMoney } from '../sim/military/fund';
import { settleTies } from '../sim/diplomacy/consistency';
import { applyCasualtiesToGroups, ARMY_ROLES, buildTemplateForces, createArmyGroup, dissolveArmyGroup, freeReserveForces, forcesPower, frontWear, groupPower, groupsOf, updateArmyGroup, zeroForces } from '../sim/military/groups';
import { canDeployTo, strength } from '../sim/military/forces';
import { gateways, landingRoute, landRoute, marchRoute, mayPass, missingPasses } from '../sim/military/route';
import { modelDef, TRAIT_LABELS } from '../sim/military/models';
import { bestProducible, productionCost, productionDays } from '../sim/military/parts';
import { canStartProgram, canStartUpgradeProgram, hasOwnGen3Model, programCostAndDays, startProgram, startUpgradeProgram, upgradeableModels, BRANCH_TRAITS } from '../sim/military/programs';
import { crewRoom, orderUnits, recruitableCount, unitBuildDays, unitCost } from '../sim/military/recruit';
import { AID_COST, AID_DAYS, AID_WILL, aidBlock, chain, helpers, sendWarAid } from '../sim/military/links';
import { OCCUPY_COST, willDaily, willOf, willReasons, willSide, WILL_GATE, yields } from '../sim/military/will';
import { armyCost, retire, retireBlock, retireCount } from '../sim/military/armyBudget';
import { ELITES, ELITE_IDS, diluted, eliteShare, graduate, trainBlock, trainCost, trainCount, trainDays, trainElite } from '../sim/military/elite';
import { buyTech, recordTrade, techBuyBlock } from '../sim/diplomacy/arms';
import type { PolicyVote, EliteId } from '../sim/types';
import { modernize, modernizeBlock, modernizeCost, modernizeTechs, MODERNIZE_DAYS, repair } from '../sim/military/upkeep';
import { hatGorunum } from './hat';
import { settlePeace } from '../sim/military/combat';
import { coalitionAgainst, COALITION_BREAKS, COALITION_FORMS, estimateWarThreat, evaluatePeaceOption, SURRENDER_FRONT, PEACE_OPTION_IDS, PEACE_OPTIONS, TERRAIN_DEFS, THREAT_DECAY, truceUntil, warScoreFor } from '../sim/military/strategy';
import { courseFor, courseWait } from '../sim/course';
import { ekonomiOnizleme, tesisKazanc, tonlar } from './onizleme';
import { gucDokum, kusatmaGorunum, kusatmaOzet, seviyeler, TEK_SEVIYE } from './kusatma';
import { endSiege, isBroken, moveKey, PRESSURE_NAMES, siegeOf, startMove, stopMove, turnAlly } from '../sim/siege';
import { levelOf } from '../sim/military/levels';
import { DOCTRINES, manpowerTotal, UNITS } from '../sim/military/units';
import { addToInventory } from '../sim/military/inventory';
import { joinersOf } from '../sim/diplomacy/reactions';
import { ceasefireCall } from '../sim/un/council';
import { answerBid, buyShare, councilOf, jointOf, JOINT, partOf, sharePrice } from '../sim/military/joint';
import { answerTable, callTable, TABLE, tableOf } from '../sim/military/table';
import { apportion, baseOf, contributions, managerOf, zonePool } from '../sim/military/spoils';
import { bringAlly, RESCUE_FRONT, WORLD_FRONT, canChangeDoctrine, canDeclareWar, declareWar, defenceStake, joinAttack, evaluatePeace, isAtWar, proposePeace, respondToWarCall, setDoctrine, warsOf } from '../sim/military/war';
import { cancelTreaty, evaluateProposal, imposeSanction, liftSanction, proposeTreaty, sendAid, TREATY_NAMES, TREATY_SPECS } from '../sim/diplomacy/treaties';
import { blocsOf, canCreateBloc, createBloc, envoysOf, evaluateInviteToBloc, evaluateUltimatum, grantGuarantee, guaranteeIndependence, inviteToBloc, leaveBloc, MAX_ENVOYS, proposalStillValid, recallEnvoy, respondToProposal, sendDiplomaticNote, sendEnvoy, sendUltimatum, ULTIMATUM_DEMANDS, ULTIMATUM_SPECS } from '../sim/diplomacy/actions';
import { analyzeDiplomaticAction, capitalCostFor } from '../sim/diplomacy/geopolitics';
import { adjustRelation, getRelation, hasTreaty, isGuaranteeing, isSanctioning, pairKey, relationLabel, treatyKey } from '../sim/diplomacy/relations';
import { PERSONALITIES, personalityOf } from '../sim/personality';
import { TECH_BRANCHES, TECHS, TECH_IDS, techCost } from '../sim/tech/catalog';
import type { Province } from '../sim/types';
import { voteJoint, answerOffer, closeProvince, consentGoal, draftOf, governProvince, guardCover, guardNeed, guardPay, landPrice, newProvince, offerBlock, offerFor, PROVINCE, provinceKey, provincesOf, provinceTax, lostBy, RESIST, resistAct, resistBlock, resistDaily, resistReasons, revoltShare, vassalRate, wouldSell, worldBacking, worldLoss, type DraftLevel, type GuardLevel, type ResistKind, type TaxLevel } from '../sim/military/province';
import { restHours } from '../sim/military/wear';
import { RECOVERY, recoveryBlock, startRecovery } from '../sim/military/recovery';
import { canStartResearch, dailyResearchPoints, maxResearchSlots, startResearch } from '../sim/tech/engine';
import { arastirmaOneri, YERLI_SILAH } from './oneri';
import { hedefKoy, hedefYurut, modelTekleri, tekHedefGorunum, yukseltmeler, zincirGorunum } from './yukselt';
import { setStockTarget } from '../sim/trade/flow';
import { GOOD_IDS } from '../sim/trade/goods';
import { setPreferred, startDomestic } from '../sim/trade/selfReliance';
import { blockadeBlock, closeStrait, openStrait, setBlockade } from '../sim/trade/straits';
import { diplomaticResearchBonus } from '../sim/diplomacy/effects';
import { chipSpeed } from '../sim/trade/effects';
import { dependentRows, domesticView, sellerChoices, straitRows, supplyRows, tradeLines } from '../sim/trade/view';
import { UNIT_TYPES, type ArmyRole, type Country, type FacilityId, type FrontOrder, type GameState, type GoodId, type MissileStrikeEvent, type MissileTargetKind, type PressureKind, type ModelBranch, type ModelId, type MoneyStance, type PeaceOptionId, type SpendingKey, type StartWorld, type TechId, type TraitId, type TreatyType, type UltimatumDemand, type UnitType, type UnKind, type UnVote } from '../sim/types';
import type { AimGoal, Pact, PlannedAttack, War } from '../sim/types';
import type { TradableUnit } from '../sim/diplomacy/arms';
import { canBuildFacility, countryFacilities, ensureFacilities, FACILITIES, FACILITY_IDS, facilityCost, facilityDailyUpkeep, facilityUpkeep, MAX_CONCURRENT_BUILDS, missileDefenseRate, reserveCap, startFacilityBuild } from '../sim/sru/facilities';
import { ensureWorldMarket, executeSpotTrade, spotQuote } from '../sim/sru/market';
import { countryLogistics, emergencyResupply, ensureLogistics, maxMissileCap, MISSILE_COOLDOWN_DAYS, resupplyCost, resupplyDays, supplyHealthScore } from '../sim/sru/logistics';
import { launchStrike, repairSite } from '../sim/sru/strikes';
import { cepheKaybi, fuzeGorunum, hasarlar, sonVuruslar, vurusRaporu } from './fuze';
import { baskiTepkisi, tepkiAdim, tepkiBaslat, type Karakter, type TepkiDurum } from './tepki';
import { DANISMAN_MODLARI, KARAKTER_ONCELIK, danismanBaslat, danismanCalistir, type DanismanDurum, type DanismanMod } from './danisman';
import { BAKAN_IDS, BAKAN_TANIM, ONCELIK_AD, SIYASI_TONLAR, kabineBaslat, kabineCalistir, kabineYukselt, TON_YON, tonUygula, type BakanId, type KabineDurum, type OncelikSeviye, type SiyasiTon } from './kabine';
import { BOLGE_GUN_PERİYOT, BOLGE_RENK, DUZEN_SURE, IMZA_HEDEFLER, IMZA_PUAN, KARAKTER_CARPAN_AD, denetlenenGecitler, duzenDurum, enerjiOrtakSayisi, imzaHedefAl, karakterCarpan, ulkeBolgesi } from './bolge';
import { ayir, ayirSonuc, bedelPay, ORTAK_DIPLO, ORTAK_ESIK, ortakBitir, ortakHazine, ortakPuan, savunanGuc, secenekler, sozu, vazgecme, type Bedel } from './ortak';
import { AIM_NAMES, aimBlock, chooseAim, fortBlock, fortify } from '../sim/military/aim';
import { hedefGorunum, hedefIsaret } from './cepheHedef';
import { PINCER_MULT, pincers } from '../sim/military/pincer';
import { BOLGELER } from './bolge';
import { BOLGE_GUNLUK, BOLGE_ILK, hakimiyetGetirir, bagHamleleri, bolgeHarita, bolgelerDurum, bolgeSayfa, zirveAdim, zirveGorunum, type BagTur } from './nufuz';
import { unpaidOf } from '../sim/output';
import { yaptirimDetay, anlasmaDegeri, ekonomiBag, ekonomiOzet, hazirAnlasmalar } from './ekonomi';
import { cagriSecenek, type CagriSecenek, SOZ_PUAN, tepkiOnizle, tepkiSuren } from './dunyatepki';
import { CLASS_NAMES, classesOf, classShare, strongAgainst, weakAgainst } from '../sim/military/arsenal';
import type { ClassId } from '../sim/types';
import { envanter, odakSec, karsiHucum, casusBedel, casusluk, emirAd, ilerlemeKat, emirGorunum, emirPuan, emirVer, gucOrani, kayipPuan, savasHesap, zaferPuan } from './emir';
import { silahBagi, silahDunya, silahFirsat, silahTicaret } from './silahTicaret';
import { BUTCE_KADEME_AD, SILAH_PUAN, TEK_PAYLAS_AZALIS, TEK_PAYLAS_EN_AZ, TEK_PAYLAS_PUAN, VERGI_SECENEK, butceAyarla, cepheAnaliz, destekGorunum, icYonetimOzet, silahIhracEt, silahSatinAl, teknolojiPaylas, uretimLisansiAl, vergiAyarla, type ButceKademe, type VergiKademe } from './taktik';
import { BM_PUAN, PARA_POL_SECENEK, TESIS_PUAN, YUKSELT_PUAN, bmAdayOl, bmDurum, bmHedefSecenekleri, bmKulisYap, bmOyVer, bmTasariGetir, borcOdeYap, finansOzet, imfBaslat, karneOkundu, karneOzet, krediAffetYap, krediIsteYap, krediKapatYap, krediVerYap, paraBasYap, paraPolAyarla, tahvilSat, tesisKurYap, ulkeFinansBag } from './kurum';
import { DAGITMA_PUAN, sezonAyir, sezonBagla, sezonBaslat, sezonKur, type OrtakSezon, type SezonDurum } from './sezon';
import { offerBloc, offerPeace, offerTreaty } from '../sim/consent';
import { needsConsent, isHuman } from '../sim/seats';
import { NOTICE_DAYS } from '../sim/military/war';
import type { MotorAnlik } from './kayit';
export { KAYIT_SURUM, kayitOku, kayitOzetOku, kayitSil, kayitYaz, sezonGecmisi, sezonSonucuYaz, type KayitOzet, type KayitVerisi, type MotorAnlik } from './kayit';
export { DANISMAN_MODLARI, KARAKTER_ONCELIK, type DanismanMod } from './danisman';
export { BAKAN_IDS, BAKAN_TANIM, ONCELIK_AD, SIYASI_TONLAR, type BakanId, type KabineDurum, type OncelikSeviye, type SiyasiTon } from './kabine';
export { BOLGE_RENK, DUZEN_SURE, IMZA_HEDEFLER, IMZA_PUAN, KARAKTER_CARPAN_AD, imzaHedefAl, ulkeBolgesi } from './bolge';
export { BUTCE_KADEME_AD, VERGI_SECENEK, type ButceKademe, type VergiKademe } from './taktik';
export { BM_PUAN, PARA_POL_SECENEK, TESIS_PUAN, YUKSELT_PUAN } from './kurum';

const COUNTRY_FILE = ekle(ANA_DOSYA);
const K = (k: Karakter, s: string) => s.split(' ').map((id): [string, Karakter] => [id, k]);
export const PROFILLER = Object.fromEntries([...K('fatih', 'TUR RUS PAK ETH ESP'), ...K('kale', 'VNM UKR IRN AFG DZA'), ...K('tuccar', 'GBR IDN EGY KEN BGD'), ...K('sanayici', 'CHN DEU MEX THA ZAF'), ...K('mucit', 'USA JPN KOR IND CAN'), ...K('diplomat', 'FRA ITA BRA SWE PHL'), ...K('enerji', 'IRQ SAU AZE AUS ARG'), ...K('kurtarici', 'COL POL GRC KAZ MAR')]) as Record<string, Karakter>;
export const KARAKTER: Record<Karakter, { ad: string; hedef: string; kac: number; puan: number }> = {
  fatih: { ad: tx('Fatih'), hedef: tx('3 savaşta rakibine toprak, tazminat ya da silahsızlanma kabul ettir'), kac: 3, puan: 500 }, kale: { ad: tx('Kale'), hedef: tx('Sana yönelen bir saldırıyı püskürt ya da caydır'), kac: 1, puan: 500 },
  tuccar: { ad: tx('Tüccar'), hedef: tx('14 ticaret ya da yatırım anlaşması yap'), kac: 14, puan: 500 }, sanayici: { ad: tx('Sanayici'), hedef: tx('Ordunu 200 güce çıkar'), kac: 200, puan: 500 },
  mucit: { ad: tx('Mucit'), hedef: tx('8 teknoloji geliştir'), kac: 8, puan: 500 }, diplomat: { ad: tx('Diplomat'), hedef: tx('4 ülkeyle ittifak kur'), kac: 4, puan: 500 },
  enerji: { ad: tx('Enerji Beyi'), hedef: tx('6 ülkeyle enerji anlaşması ya da ortak tesis kur'), kac: 6, puan: 500 }, kurtarici: { ad: tx('Kurtarıcı'), hedef: tx('4 ülkeyi koruman altına al'), kac: 4, puan: 500 },
};
export const PUAN = { anlasma: 15, ittifak: 40, teknoloji: 25, model: 40, savasKazan: 200, uydu: 210, ilhak: 320, savasKayip: -120, toprak: -30, ilerleme: 20, emir: 15, emirKayip: -5, garanti: 25, istek: 10, birlik: 30, uye: 25, kusatma: 80, kusatmaKayip: -60, kiskac: 40, cepheHedef: 25, isyan: 15 };
/** Köşeye sıkışan ülkeden istenen toprak payı. */
export const KUSATMA_TOPRAK = 20;

const SEZON_ADIM = SEASON_STEPS, OLAY_EN_COK = 80;
const TOPRAK_EN = 30; // bir barışta alınabilecek en büyük toprak payı
const NUFUS = 80e6, GSYIH = 3e11, ESIT_SOSYAL = 0.162;
const cihan = dunya as unknown as { komsu: Record<string, string[]>; bagli: Record<string, string>; iliski: Record<string, number>; ulkeler: { id: string; nufus: number; gsyih: number }[] };
/** Baştan beri başka ülkeye bağlı bölgelerin adı: ülke listesinde yer almazlar. */
const BAGLI_AD: Record<string, string> = { ABW: 'Aruba', AIA: 'Anguilla', ALA: 'Åland Adaları', ASM: 'Amerikan Samoası', ATF: 'Fransız Güney Toprakları', BLM: 'Saint Barthélemy', BMU: 'Bermuda', CUW: 'Curaçao', CYM: 'Cayman Adaları', FLK: 'Falkland Adaları', FRO: 'Faroe Adaları', GGY: 'Guernsey', GRL: 'Grönland', GUM: 'Guam', HKG: 'Hong Kong', HMD: 'Heard ve McDonald Adaları', IMN: 'Man Adası', IOT: 'Britanya Hint Okyanusu Toprağı', JEY: 'Jersey', MAC: 'Makao', MAF: 'Saint Martin', MNP: 'Kuzey Mariana Adaları', MSR: 'Montserrat', NCL: 'Yeni Kaledonya', NFK: 'Norfolk Adası', PCN: 'Pitcairn Adaları', PRI: 'Porto Riko', PYF: 'Fransız Polinezyası', SGS: 'Güney Georgia', SHN: 'Saint Helena', SPM: 'Saint Pierre ve Miquelon', SXM: 'Sint Maarten', TCA: 'Turks ve Caicos Adaları', VGB: 'Britanya Virjin Adaları', VIR: 'ABD Virjin Adaları', WLF: 'Wallis ve Futuna' };
/** Başlangıç ekranı için ülke önizleme özeti (komşu, kıyı, bölge). */
export function ulkeOnizle(id: string): { komsu: number; kiyi: boolean; bolge: string } {
  return {
    komsu: cihan.komsu[id]?.length ?? 0,
    kiyi: isCoastalCountry(id),
    bolge: ulkeBolgesi(id)?.ad ?? '',
  };
}
/** Profil olmayan ülkenin büyüklüğü (profil = 1). */
const olcek = (id: string, nufus: number, gsyih: number) => (PROFILLER[id] ? 1 : nufus > 6e7 || gsyih > 9e11 ? 0.8 : nufus > 2e7 || gsyih > 3.5e11 ? 0.62 : nufus > 6e6 || gsyih > 9e10 ? 0.5 : nufus > 1e6 ? 0.38 : 0.15);

function esitle(rakip: string[]): Country[] {
  return COUNTRY_FILE.countries.map((h) => {
    const o = rakip.includes(h.id) ? Math.max(0.95, olcek(h.id, h.population, h.gdp)) : olcek(h.id, h.population, h.gdp);
    const ham = { id: h.id, name: countryName(h.id, h.name), population: NUFUS * o, gdp: GSYIH * o, unemployment: 7, stability: 62, taxRate: 0.3, spending: { health: 0.05, education: 0.045, infrastructure: 0.035, military: 0.025 }, treasury: GSYIH * o * 0.03, debt: 0, troops: Math.round(330_000 * o) } as unknown as Country;
    return { ...ham, forces: { infantry: Math.round(160_000 * o), armor: Math.round(2600 * o), air: Math.round(420 * o), navy: Math.round(56 * o), drones: Math.round(500 * o) }, inventory: { [GENERIC_MODEL.armor]: 2600 * o, [GENERIC_MODEL.air]: 420 * o, [GENERIC_MODEL.navy]: 56 * o, [GENERIC_MODEL.drones]: 500 * o }, techs: [], doctrine: 'defense', partBase: PROFILLER[h.id] ? [2, 2, 2, 2] : [1, 1, 1, 1] } as unknown as Country;
  });
}
/** Herkes aynı ekonomiyle başlar: enflasyon, devlet gideri ve geçmiş borçlar da eşittir. */
function esitMaliye(s: GameState): GameState['finance'] {
  if (!s.finance) return undefined;
  const books = { ...s.finance.books };
  for (const id in PROFILLER) if (books[id]) books[id] = { inflation: 3, usual: 3, social: ESIT_SOSYAL, socialUsual: ESIT_SOSYAL, stance: 'neutral', mix: 'balanced' };
  return { ...s.finance, books };
}
const kisalt = (s: string): string => { const y = s.replace(/\s*\([^()]*\)/g, ''); return y === s ? s : kisalt(y); }; // iç içe ayraçlar da gider

export interface Olay { tur: 'iyi' | 'kotu' | 'bilgi'; metin: string; puan?: number; ulke?: string; sessiz?: boolean; konu?: string; baris?: { sart: string; ad: string; sonuc: string; gunluk: number; sure: number; puan: number }; paylasim?: string }

/** Çevrimiçi dünyada bir oyuncunun motoru: dünya, toprak ve sezon kaydı ortaktır; puan, kabine ve görevler oyuncunundur. */
export interface KoltukBaglam {
  s: GameState; // oyuncunun gözünden dünya
  temel: number; // başlangıç ordusunun gücü
  kayip: Record<string, Record<string, number>>;
  yeniSinir: Set<string>;
  sezon: OrtakSezon;
  ev: () => boolean;
  motor: (id: string) => Motor | undefined;
  oteki: () => Motor[];
}
export type Motor = ReturnType<typeof dunyaKur>;
/** Çevrimiçi dünyanın ilk hali: kimsenin hazır rakibi yoktur, bütün oyuncular aynı ülkeyle başlar. */
export function ortakDunya(tohum: number, oyuncular: readonly string[]): { s: GameState; temel: number } {
  const iliski: Record<string, number> = {}; for (const k in cihan.iliski) iliski[k] = Math.round(cihan.iliski[k] * 0.75);
  const world: StartWorld = { relations: iliski, treaties: [], sanctions: [], guarantees: [['TUR', 'CYN']], wars: [], mobilized: {}, threats: {}, stability: {}, support: {}, personalities: {}, elections: {}, blocs: [] };
  let s = createGame(esitle([]), null, cihan.komsu, iliski, cihan.bagli, tohum, 'brutal', { personalities: true, world, seats: oyuncular });
  const temel = strength(s.countries[oyuncular[0] ?? 'TUR'], s.customModels);
  s = { ...s, countries: Object.fromEntries(Object.entries(s.countries).map(([id, c]) => [id, oyuncular.includes(id) ? c : { ...c, course: courseFor(s.personalities?.[id]) }])), fortune: createFortune(tohum), nuclear: undefined, finance: esitMaliye(s), blocs: {}, armyGroups: [] };
  return { s, temel };
}

export function dunyaKur(ben: string, tohum = 7, zorluk: 'standard' | 'realistic' | 'brutal' = 'brutal', anlik?: MotorAnlik, cok?: KoltukBaglam) {
  const iliski: Record<string, number> = {}; for (const k in cihan.iliski) iliski[k] = Math.round(cihan.iliski[k] * 0.75);
  const world: StartWorld = { relations: iliski, treaties: [], sanctions: [], guarantees: [['TUR', 'CYN']], wars: [], mobilized: {}, threats: {}, stability: {}, support: {}, personalities: {}, elections: {}, blocs: [] };
  // Ezeli rakipler: güçlü ve soğuk iki komşu yayılmacı olur
  const boy = (id: string) => { const c = cihan.ulkeler.find((x) => x.id === id); return c ? olcek(id, c.nufus, c.gsyih) : 0; };
  // Kim olacakları, ne kadar soğuk ve ne kadar saldırgan oldukları her sezon tohumdan çekilir
  const komsular = cihan.komsu[ben] ?? [], buyukler = komsular.filter((id) => boy(id) >= 0.5), aday = buyukler.length >= 3 ? buyukler : komsular.filter((id) => boy(id) >= 0.38);
  const husumet = (id: string) => (iliski[pairKey(ben, id)] ?? 0) - boy(id) * 30 - hash01(tohum, 'rakip' + id) * 70;
  const rakip = [...aday].sort((a, b) => husumet(a) - husumet(b)).slice(0, 2), ulkeler = cok ? [] : esitle(rakip);
  if (!cok) rakip.forEach((id, i) => { const x = hash01(tohum, 'huy' + id); iliski[pairKey(ben, id)] = Math.min(iliski[pairKey(ben, id)] ?? 0, Math.round((i ? -34 : -48) - x * 16)); world.personalities[id] = hash01(tohum, 'mizac' + id) < (i ? 0.6 : 0.8) ? 'expansionist' : 'balanced'; });
  let s: GameState = cok?.s ?? createGame(ulkeler, ben, cihan.komsu, iliski, cihan.bagli, tohum, zorluk, { personalities: true, world });
  if (!cok) s = { ...s, countries: Object.fromEntries(Object.entries(s.countries).map(([id, c]) => [id, id === ben ? c : { ...c, course: courseFor(s.personalities?.[id]) }])) };
  if (cok) { if (!anlik) s = { ...s, countries: { ...s.countries, [ben]: { ...s.countries[ben], diplomaticCapital: 60, course: undefined } } }; }
  else s = { ...s, fortune: createFortune(tohum, 0, ben, rakip), nuclear: undefined, finance: esitMaliye(s), blocs: {}, armyGroups: [], countries: { ...s.countries, [ben]: { ...s.countries[ben], diplomaticCapital: 60 } } };
  const me = () => s.countries[ben];
  const TEMEL = cok?.temel ?? strength(s.countries[ben], s.customModels), PARA = 9e7; // 100 güç = başlangıç ordusu; 1 kaynak = PARA
  const guc = (id: string) => (s.countries[id] ? Math.round((strength(s.countries[id], s.customModels) / TEMEL) * 100) : 0); // haritadan silinen ülkenin teklifi bir gün daha listede kalabilir
  const para = (x: number) => Math.max(1, Math.round(x / PARA));
  // Başlangıç orduları (kayıttan yüklenmiyorsa)
  const kurAd = (r: ArmyRole, n: string | number = groupsOf(s, ben).filter((g) => g.role === r).length + 1) => { return tx`${n}. ${({ assault: tx('Taarruz Ordusu'), defense: tx('Savunma Ordusu'), airWing: tx('Hava Filosu'), fleet: tx('Donanma'), mixed: tx('Ordu') } as Record<ArmyRole, string>)[r]}`; };
  const orduKur = (r: ArmyRole, pay = 1) => { const f = buildTemplateForces(freeReserveForces(s, ben), r, me().coastal); for (const u of UNIT_TYPES) f[u] = Math.floor(f[u] * pay); const n = s.armyGroups.length; s = createArmyGroup(s, ben, { name: kurAd(r), role: r, forces: f }); return s.armyGroups.length > n; };
  if (anlik && cok) { /* dünya ortak kayıttan gelir */ }
  else if (anlik) {
    const adlar = s.countries; // adlar bugünkü dilde: kayıt başka bir dilde tutulmuş olabilir
    s = ensureLogistics(ensureWorldMarket(ensureFacilities(structuredClone(anlik.s))));
    // eski kayıtta ordunun bütçe ve personel ölçüsü yazmaz: bugünkü hâli esas alınır
    s = { ...s, countries: Object.fromEntries(Object.entries(s.countries).map(([id, c]) => [id, { ...c, name: adlar[id]?.name ?? c.name, drill: c.drill ?? c.spending.military, armyBase: c.armyBase ?? c.troops, course: c.course ?? (id === ben ? undefined : courseFor(s.personalities?.[id])) }])),
      facilities: { byCountry: Object.fromEntries(Object.entries(s.facilities!.byCountry).map(([id, f]) => [id, f.start ? f : { ...f, start: { ...f.counts } }])) } };
    // bekleyen ortak plan kalktı: eski kayıttaki kendi planın düşer, müttefik artık savaşla aynı anda çağrılır
    if (s.plannedAttacks?.some((p) => p.pact && p.by.includes(ben))) s = { ...s, plannedAttacks: s.plannedAttacks.filter((p) => !p.pact || !p.by.includes(ben)) };
    if (!s.fortune) s = { ...s, fortune: createFortune(tohum, s.day, ben, rakip) }; // eski kayıtlar da dünyanın haline kavuşur
  } else {
    if (me().coastal) orduKur('fleet'); orduKur('assault', 0.8); orduKur('mixed', 0.9); orduKur('defense');
  }

  let puan = anlik?.puan ?? 0, bitti = anlik?.bitti ?? false; const ilkBagimli = anlik?.ilkBagimli ?? -1; // eski kayıtlarla uyum için taşınır
  let imzaBitti = anlik?.imzaBitti ?? false, sonBolgeGun = anlik?.sonBolgeGun ?? 0, duzenIlanGun: number | null = anlik?.duzenIlanGun ?? null, duzenZafer = anlik?.duzenZafer ?? false;
  const hakimBolgeler = new Set<string>(anlik?.hakimBolgeler ?? []);
  const oduller = new Set<string>(anlik?.oduller ?? (anlik?.hakimBolgeler ?? []).map((b) => 'b:' + b)); // sezonda bir kez verilen puanlar: 'b:' bölge, 'u:' uydu
  const tekPaylasSon: Record<string, number> = anlik?.tekPaylasSon ? { ...anlik.tekPaylasSon } : {};
  const olaylar: Olay[] = [], sayac: { teknoloji: number; savunma: number; caydirma?: number; taviz?: number; paylasim?: number; bos?: number } = anlik?.sayac ? { ...anlik.sayac } : { teknoloji: 0, savunma: 0 }, dokum: Record<string, number> = anlik?.dokum ? { ...anlik.dokum } : {};
  const tepkiDurum: TepkiDurum = anlik?.tepki ? structuredClone(anlik.tepki) : tepkiBaslat();
  const danismanDurum: DanismanDurum = anlik?.danisman ? structuredClone(anlik.danisman) : danismanBaslat();
  const benimKarakter = PROFILLER[ben] ?? 'fatih';
  const kabineDurum: KabineDurum = anlik?.kabine
    ? structuredClone(anlik.kabine)
    : anlik
      ? kabineYukselt(anlik.danisman, benimKarakter)
      : kabineBaslat(benimKarakter);
  const fuzeKuyruk: MissileStrikeEvent[] = [];
  /** Kabinenin tonu devletin yönüdür: seçilen ton kazancını ve bedelini oyuncunun ülkesine yazar. */
  const yonYaz = (gun?: number) => { const c = s.countries[ben]; if (c) s = { ...s, countries: { ...s.countries, [ben]: { ...c, course: TON_YON[kabineDurum.ton], courseDay: gun ?? c.courseDay } } }; };
  if (s.countries[ben] && !s.countries[ben].course) yonYaz();
  /** Model kimlikleri küçük harfle tutulur: custom-deu-armor-g2 */
  const benimModel = (m: string) => m.startsWith(`custom-${ben.toLowerCase()}-`);
  const sezonD: SezonDurum = anlik?.sezon ? structuredClone(anlik.sezon) : sezonBaslat(s.day);
  if (cok) sezonBagla(sezonD, cok.sezon);
  if (s.day < SEZON_ADIM) sezonD.perde = Math.min(2, sezonD.perde); // 30 günlük eski sezon kaydı yeni takvimde sürer
  /** Ülkenin karakter çarpanı işlemiş puan: verilen puan da ekranda yazan da buradan çıkar. Küsurat hep aşağı. */
  /** Kazanılan savaşın ham puanı: rakibin gücüne ve cephenin nereye geldiğine bağlıdır. */
  const kazanHam = (oran: number, pay: number) => zaferPuan(PUAN.savasKazan * ilerlemeKat(pay), oran);
  /** Tam ilhak, aynı anda alınabilecek en büyük toprak payından az etmez. */
  const ilhakPuan = (oran: number) => Math.max(carpili('ilhak', zaferPuan(PUAN.ilhak, oran) + TOPRAK_EN), carpili('savas', kazanHam(oran, 100)) + carpili('toprakAl', TOPRAK_EN));
  const carpili = (ad: string, n: number) => { const c = karakterCarpan(benimKarakter, ad, n); return c > 1 ? Math.floor(n * c) : n; };
  const say = (ad: string, n: number, metin: string, ulke?: string, ham = false) => {
    // Bozulan birlik, kurulurken verdiği puanın aynısını (çarpanıyla) geri alır; yoksa kur-boz ile puan toplanırdı
    const carp = ham ? 1 : karakterCarpan(benimKarakter, ad, ad === 'birlik' ? Math.abs(n) : n);
    const sonN = carp > 1 ? Math.sign(n) * Math.floor(Math.abs(n) * carp) : n;
    const fark = Math.max(0, puan + sonN) - puan; // puan eksiye inmez: döküme de olaya da gerçekten yazılan kadarı geçer
    puan += fark;
    dokum[ad] = (dokum[ad] ?? 0) + fark;
    olaylar.push({ tur: sonN > 0 ? 'iyi' : 'kotu', metin: carp > 1 ? tx`${metin} (1,5x)` : metin, puan: fark || undefined, ulke, konu: ad });
    return fark;
  };
  // İmzalanan anlaşmanın verdiği puan burada durur. Bozulunca aynısı geri alınır; savaşla biterse puan kalır ama aynı anlaşma yeniden puan vermez
  const anlasmaPuan: Record<string, number> = { ...anlik?.anlasmaPuan };
  if (anlik && !anlik.anlasmaPuan) for (const k in s.treaties) { const t = s.treaties[k], d = t.a === ben ? t.b : t.b === ben ? t.a : ''; if (d && s.countries[d]?.overlordId !== ben) anlasmaPuan[k] = carpili('anlasma', t.type === 'alliance' ? PUAN.ittifak : PUAN.anlasma); }
  /** Bu anlaşmayı bugün imzalamanın puanı. */
  const imzaPuan = (id: string, t: TreatyType) => (treatyKey(t, ben, id) in anlasmaPuan || s.countries[id]?.overlordId === ben ? 0 : carpili('anlasma', t === 'alliance' ? PUAN.ittifak : PUAN.anlasma)) + hakimEk(id, t);
  /** Bağın getireceği bölgenin ilk hâkimiyet ödülü. */
  const hakimEk = (id: string, t: BagTur): number => { const b = hakimiyetGetirir(s, ben, id, t); return b && !oduller.has('b:' + b) ? carpili('bolge', (BOLGELER.find((x) => x.id === b)?.yildiz ?? 0) * BOLGE_ILK) : 0; };
  /** Teknoloji paylaşmanın puanı her paylaşımda azalır; sayaç kayıtla birlikte taşınır. */
  const tekPuan = (say_ = true) => { const n = sayac.paylasim ?? 0; if (say_) sayac.paylasim = n + 1; return Math.max(TEK_PAYLAS_EN_AZ, TEK_PAYLAS_PUAN - TEK_PAYLAS_AZALIS * n); };
  const odulKalan = (k: string, n: number) => (oduller.has(k) ? 0 : n); // sezonda bir kez verilen ödül alındıysa ekranda da yazmaz
  /** Ortak paylaşımda bu ülkenin payına düşen ham puan: toplam, ortaklığı kuranın savaşından çıkar ve paylara bölünür. Alınan toprağın puanı içindedir. */
  const payPuani = (g: GameState, d: string, base: string, n: number) => Math.round((zaferPuan(PUAN.uydu, gucOrani(g, base, d, g.wars[pairKey(base, d)])) * n) / 100);
  const yeniPay = (o: GameState, d: string) => { const p = s.spoils?.[d]; return p && p !== o.spoils?.[d] && ben in p.shares ? p : null; };
  function paylasPuan(o: GameState, d: string) {
    const p = yeniPay(o, d)!, n = p.shares[ben], v = p.land[ben] ?? 0, yon = s.countries[d]?.overlordId, metin = p.mode === 'zones' ? tx`${adi(d)} bölgelere ayrıldı, payın %${n}.` : p.mode === 'single' && p.by === ben ? tx`${adi(d)} uydun oldu, ortakların payını aldı.` : yon === ben ? tx`${adi(d)} ortak yönetimde, payın %${n}. Ülkeyi sen yönetiyorsun.` : tx`${adi(d)} ortak yönetimde, payın %${n}. Ülkeyi ${adi(yon ?? '')} yönetiyor.`;
    if (p.mode !== 'single') olaylar.push({ tur: 'bilgi', metin, ulke: d, konu: 'paylasim', paylasim: d, sessiz: true });
    sezonD.zafer++; if (oduller.has('u:' + d)) { olaylar.push({ tur: 'iyi', metin, ulke: d }); return; }
    oduller.add('u:' + d); const ham = Math.max(0, payPuani(o, d, p.base, n) - v); if (ham) say('uydu', ham, metin, d); else olaylar.push({ tur: 'iyi', metin, ulke: d });
  }
  const uyduPuan = (id: string, oran = gucOrani(s, ben, id)) => { sezonD.zafer++; if (oduller.has('u:' + id)) olaylar.push({ tur: 'iyi', metin: tx`${adi(id)} uydun oldu.`, ulke: id }); else { oduller.add('u:' + id); say('uydu', zaferPuan(PUAN.uydu, oran), tx`${adi(id)} uydun oldu.`, id); } };
  const adi = (id: string) => countryName(id, s.countries[id]?.name ?? ulkeler.find((c) => c.id === id)?.name ?? BAGLI_AD[id] ?? id);
  const birlikAd = (id: string, k: 'defense' | 'economic') => (k === 'defense' ? tx`${adi(id)} Paktı` : tx`${adi(id)} Ekonomi Birliği`);
  // Ordu ve birlik adları da kayıtla değil, bugünkü dille yazılır
  if (anlik && !cok) s = { ...s, armyGroups: s.armyGroups.map((g) => { const n = /^\d+(?=\. )/.exec(g.name)?.[0]; return n ? { ...g, name: kurAd(g.role, n) } : g; }),
    blocs: Object.fromEntries(Object.entries(s.blocs ?? {}).map(([k, b]) => [k, b.leaderId === ben && (b.kind === 'defense' || b.kind === 'economic') ? { ...b, name: birlikAd(ben, b.kind) } : b])) };
  const benimAnlasma = (g: GameState, t?: TreatyType) => Object.values(g.treaties).filter((x) => (x.a === ben || x.b === ben) && (!t || x.type === t));
  const alinan = (g: GameState) => Object.keys(g.annexed).filter((k) => g.annexed[k] === ben && !cihan.bagli[k]);
  const uydular = (g: GameState) => Object.values(g.countries).filter((c) => c.overlordId === ben).map((c) => c.id);
  const garantiler = (g: GameState) => Object.values(g.guarantees).filter((x) => x.guarantor === ben).map((x) => x.target);

  /** Sezonda bir kez verilen puan: ilk seferinde doğru döner. */
  const ilk = (k: string) => !oduller.has(k) && !!oduller.add(k);
  /** Cephede el değiştiren hedefler ve tahkimatlar. */
  function hedefOlay(d: string, w: War, n: War) {
    if (w.aim === n.aim) return;
    const yan = n.attacker === ben ? 'a' : 'd', o = yan === 'a' ? 'd' : 'a', v = (x: War, q: 'a' | 'd') => x.aim?.[q]?.held ?? [];
    for (const g of v(n, yan)) if (!v(w, yan).includes(g)) { if (ilk(`hd:${d}:${n.since}:${g}`)) say('emir', PUAN.cepheHedef, tx`${adi(d)} cephesinde ele geçirdin: ${AIM_NAMES[g]}.`, d); else olaylar.push({ tur: 'iyi', metin: tx`${adi(d)} cephesinde geri aldın: ${AIM_NAMES[g]}.`, ulke: d }); }
    for (const g of v(w, yan)) if (!v(n, yan).includes(g)) olaylar.push({ tur: 'kotu', metin: tx`${adi(d)} geri aldı: ${AIM_NAMES[g]}.`, ulke: d });
    for (const g of v(n, o)) if (!v(w, o).includes(g)) olaylar.push({ tur: 'kotu', metin: tx`${adi(d)} ele geçirdi: ${AIM_NAMES[g]}.`, ulke: d, konu: 'alarm' });
    for (const g of v(w, o)) if (!v(n, o).includes(g)) olaylar.push({ tur: 'iyi', metin: tx`${adi(d)} ülkesinden geri aldın: ${AIM_NAMES[g]}.`, ulke: d });
    for (const g of n.aim?.[o]?.forts ?? []) if (!w.aim?.[o]?.forts.includes(g)) olaylar.push({ tur: 'bilgi', metin: tx`${adi(d)} tahkim etti: ${AIM_NAMES[g]}.`, ulke: d });
  }
  /** Oyuncuya sorulmadan imzalanan yenilgi barışı: şartı, sonucu ve günlük bedeli ekranda pencere olarak açılır. */
  let kendiBarisim = false, verilen: { id: string; v: number; puan: number } | null = null;
  function yenilgi(o: GameState, d: string, p: number) {
    const c = me(), kalan = Math.max(1, SEZON_ADIM - s.day), T = (s.reparations ?? []).find((r) => r.payer === ben && r.receiver === d && !(o.reparations ?? []).includes(r)), gunde = (n: number) => Math.round((n * 24) / PARA * 10) / 10;
    const pesin = Math.max(0, Math.round((o.countries[ben].treasury - c.treasury) / PARA)), sil = (c.demilitarizedUntil ?? 0) > (o.countries[ben].demilitarizedUntil ?? 0), toprak = verilen?.id === d ? verilen : null;
    const sure = (n: number) => (n >= kalan ? tx('sezon sonuna kadar') : tx`${zaman(n)} boyunca`), ver = (sart: PeaceOptionId, sonuc: string, gunluk = 0, n = 0, ad = PEACE_OPTIONS[sart].label) => olaylar.push({ tur: 'kotu', metin: tx`${adi(d)} ile yenilgi barışı: ${ad}. ${sonuc}`, ulke: d, konu: 'yenilgiBaris', baris: { sart, ad, sonuc, gunluk: -gunluk, sure: n, puan: p + (toprak?.puan ?? 0) } });
    const bol = s.spoils?.[ben]; if (bol && bol !== o.spoils?.[ben]) { if (bol.by !== d) return; const L = Object.entries(bol.shares).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)), v = Object.values(bol.land).reduce((x, y) => x + y, 0), n = gunde(c.gdp * vassalRate(s, c) / 365);
      ver('vassal', bol.mode === 'zones' ? tx`Topraklarının %${v} kadarı ${L.map(([x]) => adi(x)).join(', ')} arasında bölündü. Kalanında bağımsızsın, her bölgeyi direnişle geri alabilirsin.` : tx`${L.map(([x, y]) => `${adi(x)} %${y}`).join(', ')} payla ülkeni birlikte yönetiyor. Günde ${num(n)} hazine haraç ödersin.`, bol.mode === 'zones' ? 0 : n, kalan, bol.mode === 'zones' ? tx('Bölgelere ayrıldın') : tx('Ortak yönetim')); return; }
    if (c.overlordId === d) { const n = gunde(c.gdp * vassalRate(s, c) / 365); ver('vassal', tx`${adi(d)} ülkesine bağlandın. Günde ${num(n)} hazine haraç ödersin.`, n, kalan); }
    else if (T) { const n = gunde(c.gdp * T.share / 365), g = T.untilDay - s.day; ver('reparations', `${tx`Hazinenden ${pesin} gitti.`} ${sure(g)[0].toUpperCase() + sure(g).slice(1)} ${tx`günde ${num(n)} hazine ödersin.`}`, n, g); }
    else if (sil) { const g = c.demilitarizedUntil - s.day; ver('demilitarize', `${tx('Ağır silahlarının yarısından fazlası gitti.')} ${sure(g)[0].toUpperCase() + sure(g).slice(1)} ${tx('yeni ağır silah alamazsın.')}`, 0, g); }
    else ver('whitePeace', toprak ? tx`Topraklarının %${toprak.v} kadarı gitti.` : tx('Sınırlar aynı kaldı.'), 0, 0, toprak ? tx('Toprak kaybı') : PEACE_OPTIONS.whitePeace.label);
  }
  /** Biten savaşta rakip bir bedel ödedi mi: toprak, tazminat, silahsızlanma ya da bağlılık. */
  const tavizMi = (o: GameState, w: War, d: string) => !!yeniPay(o, d) || s.countries[d]?.overlordId === ben || (s.reparations ?? []).some((r) => r.payer === d && r.receiver === ben && !(o.reparations ?? []).includes(r)) || (s.countries[d]?.demilitarizedUntil ?? 0) > (o.countries[d]?.demilitarizedUntil ?? 0) || birakir(w) >= TOPRAK_ALT;
  /** Önceki ve sonraki hâli karşılaştırıp olay ve puan üretir. */
  function karsilastir(o: GameState) {
    if (!s.countries[ben]) { if (o.countries[ben]) say('savas', PUAN.savasKayip * 3, tx('Ülken düştü. Sezon senin için bitti.')); return; }
    for (const k in s.wars) if (!(k in o.wars)) { const w = s.wars[k]; if (w.defender === ben) olaylar.push({ tur: 'kotu', metin: tx`${adi(w.attacker)} sana savaş açtı.`, ulke: w.attacker, konu: 'ilan' }); else if (w.attacker === ben) olaylar.push({ tur: 'bilgi', metin: tx`${adi(w.defender)} ile savaştasın.`, ulke: w.defender, konu: 'ilan' }); else if (w.allyOf) olaylar.push({ tur: 'bilgi', metin: tx`${adi(w.defender)}, ${adi(w.allyOf)} için ${adi(w.attacker)} ülkesine karşı savaşa girdi.`, ulke: w.defender }); else olaylar.push({ tur: 'bilgi', metin: tx`${adi(w.attacker)}, ${adi(w.defender)} ülkesine savaş açtı.`, ulke: w.defender }); }
    for (const k in s.wars) { const w = s.wars[k], d = w.attacker === ben ? w.defender : w.defender === ben ? w.attacker : ''; if (d && k in o.wars && canDeployTo(o, ben, d) !== canDeployTo(s, ben, d)) olaylar.push(canDeployTo(s, ben, d) ? { tur: 'iyi', metin: tx`${adi(d)} cephesine yol açıldı.`, ulke: d } : { tur: 'kotu', metin: tx`${adi(d)} cephesine kara yolun kapandı, birliklerin yurda döndü. Aradaki ülkelerden geçiş hakkı al.`, ulke: d, konu: 'alarm' }); }
    for (const k in o.wars) { const w = o.wars[k], a = w.attacker === ben, b = w.defender === ben; if (!a && !b) continue; const n = s.wars[k], d = a ? w.defender : w.attacker; if (n) { hedefOlay(d, w, n); const e = (a ? 1 : -1) * w.control, y = (a ? 1 : -1) * n.control; for (const es of [-25, -50, -75]) if (e > es && y <= es && ilk(`t:${k}:${w.since}:${es}`)) say('savas', PUAN.toprak, tx`${adi(d)} topraklarında ilerliyor. Cepheye ordu gönder.`, d); for (const es of [25, 50, 75]) if (e < es && y >= es && ilk(`t:${k}:${w.since}:${es}`)) say('savas', PUAN.ilerleme, tx`${adi(d)} cephesinde ilerliyorsun: %${es}.`, d); for (const es of [-50, -75, -100]) if (e > es && y <= es && ilk(`z:${k}:${w.since}:${es}`)) olaylar.push({ tur: 'kotu', metin: tx`Topraklarının %${-es} kadarı ${adi(d)} işgalinde.`, ulke: d, konu: 'zorDurum', sessiz: true }); if (e < 100 && y >= 100) olaylar.push({ tur: 'iyi', metin: tx`${adi(d)} ordusu çöktü. Barış masasında şartını seç.`, ulke: d }); }
      else { const adv = (a ? 1 : -1) * w.control, oran = gucOrani(o, ben, d, w), baskasi = s.annexed[d] ?? (s.countries[d]?.overlordId !== o.countries[d]?.overlordId ? s.countries[d]?.overlordId : null); if ((yeniPay(o, d) || s.countries[d]?.overlordId === ben) && adv >= 35) say('savas', kazanHam(oran, adv), tx`${adi(d)} savaşını kazandın.`, d); if (yeniPay(o, d)) paylasPuan(o, d); else if (s.annexed[d] === ben) { sezonD.zafer++; say('ilhak', ilhakPuan(oran), tx`${adi(d)} ilhak edildi.`, d, true); } else if (s.countries[d]?.overlordId === ben) uyduPuan(d, oran); else if (adv >= 35) { sezonD.zafer++; say('savas', kazanHam(oran, adv), tx`${adi(d)} savaşını kazandın.`, d); } else if (adv < 35 && baskasi && baskasi !== ben) olaylar.push({ tur: 'bilgi', metin: tx`${adi(d)}, ${adi(baskasi)} eline geçti; seninle savaşı bitti.`, ulke: d }); else if (adv <= -35) { const p = say('savas', kayipPuan(PUAN.savasKayip, oran), tx`${adi(d)} savaşını kaybettin.`, d); if (!kendiBarisim) yenilgi(o, d, p); } else olaylar.push({ tur: 'bilgi', metin: tx`${adi(d)} ile barış imzalandı.`, ulke: d, konu: 'baris' }); if (b && adv >= 0) sayac.savunma++; if (adv > 0 && tavizMi(o, w, d)) sayac.taviz = (sayac.taviz ?? 0) + 1;
        const x = gucDokum(o, ben, TEMEL), y = gucDokum(o, d, TEMEL); if (x && y) olaylar.push({ tur: 'bilgi', metin: tx`Gücünde yatırımın payı: teknoloji +${x.teknoloji}, seviye +${x.seviye}, tesis +${x.tesis}. Onunki: +${y.teknoloji}, +${y.seviye}, +${y.tesis}.`, ulke: d }); } }
    if (s.wars !== o.wars) for (const [d, by] of pincers(s)) if (by.includes(ben) && s.wars[pairKey(ben, d)] && ilk(`kiskac:${d}:${s.wars[pairKey(ben, d)].since}`)) say('savas', PUAN.kiskac, tx`${adi(d)} kıskaca girdi: bütün cephelerinde gücü %${Math.round((1 - PINCER_MULT) * 100)} azaldı.`, d);
    const uy0 = uydular(o), uy1 = uydular(s); for (const k of uy1) if (!uy0.includes(k) && !(pairKey(ben, k) in o.wars)) { const eski = o.countries[k]?.overlordId; if (eski && (s.annexed[eski] === ben || uy1.includes(eski))) olaylar.push({ tur: 'iyi', metin: tx`${adi(k)} uydun oldu.`, ulke: k }); else uyduPuan(k); } // ültimatomla bağlanan puan verir; yenilen ülkeyle birlikte gelen uydusu vermez
    for (const k of uy0) if (!uy1.includes(k) && s.countries[k]) olaylar.push({ tur: 'kotu', metin: tx`${adi(k)} artık uydun değil.`, ulke: k });
    yonetimOlay(o); ortaklikOlay(o);
    // Kuşatma: bana yapılan hamleler, biten hamlelerim ve göstergenin eşikleri
    const m0 = o.siege?.moves ?? {}, m1 = s.siege?.moves ?? {};
    for (const k in m1) { const m = m1[k]; if (m.target !== ben || !s.countries[m.by]) continue; const h = PRESSURE_NAMES[m.kind];
      if (!(k in m0)) olaylar.push({ tur: 'kotu', metin: tx`${adi(m.by)} seni sıkıştırıyor: ${h}. ${zaman(m.start - s.day)} sonra başlar.`, ulke: m.by, konu: 'alarm' });
      else if (m.start === s.day && o.day !== s.day) olaylar.push({ tur: 'kotu', metin: tx`${adi(m.by)} hamlesi başladı: ${h}.`, ulke: m.by, konu: 'kusatma' }); }
    for (const k in m0) if (!(k in m1)) { const m = m0[k]; if (m.target === ben && s.countries[m.by]) olaylar.push({ tur: 'iyi', metin: tx`${adi(m.by)} hamlesi bitti: ${PRESSURE_NAMES[m.kind]}.`, ulke: m.by, konu: 'kusatmaKoptu' }); else if (m.by === ben && o.day !== s.day && s.countries[m.target]) olaylar.push({ tur: 'bilgi', metin: tx`${adi(m.target)} üzerindeki hamlen bitti: ${PRESSURE_NAMES[m.kind]}.`, ulke: m.target }); }
    for (const id in s.siege?.gauge ?? {}) { const g = s.siege!.gauge[id], v0 = siegeOf(o, id); if (id !== ben && g.by !== ben) continue;
      for (const e of [30, 60, 100]) if (g.v >= e && v0 < e) olaylar.push(id === ben ? { tur: 'kotu', metin: tx`Üstündeki kuşatma ${e} oldu.`, ulke: g.by ?? undefined, konu: 'alarm' } : { tur: 'iyi', metin: e === 100 ? tx`${adi(id)} köşeye sıkıştı. Şartını sen koyarsın.` : tx`${adi(id)} üzerindeki kuşatman ${e} oldu.`, ulke: id, konu: 'kusatma' }); }
    if ((s.siege?.gauge[ben]?.yielded ?? 0) > (o.siege?.gauge[ben]?.yielded ?? 0)) say('kusatma', PUAN.kusatmaKayip, tx('Kuşatmaya boyun eğdin: hazinenin dörtte biri haraç olarak gitti.'));
    // Güç dengesi: tehdit algısı yükselince kurulan savunma koalisyonu
    const kol0 = coalitionAgainst(o, ben), kol1 = coalitionAgainst(s, ben), kolAd = (k: { members: string[] }) => k.members.map(adi).join(', ');
    if (kol1 && !kol0) olaylar.push({ tur: 'kotu', metin: tx`Sana karşı savunma koalisyonu kuruldu: ${kolAd(kol1)}. Tehdit algın ${coalitionThreat(s)} olur ve bir ülkeye saldırırsan birlikte savaş açarlar. Şimdi ${Math.round(s.countries[ben].threat)}; ${COALITION_BREAKS} altına inerse dağılırlar.`, ulke: kol1.members[0], konu: 'alarm' });
    if (kol0 && !kol1) olaylar.push({ tur: 'iyi', metin: tx('Sana karşı kurulan savunma koalisyonu dağıldı.') });
    if (kol1 && coalitionMayStrike(s, ben) && !coalitionMayStrike(o, ben)) olaylar.push({ tur: 'kotu', metin: tx`Savunma koalisyonu artık her an savaş açabilir: ${kolAd(kol1)}. Tehdit algın ${coalitionThreat(s)} altına inerse ya da saldırdığın savaşı bitirirsen açamazlar.`, ulke: kol1.members[0], konu: 'alarm' });
    for (const k in s.annexed) if (!(k in o.annexed) && s.annexed[k] !== ben) olaylar.push({ tur: 'bilgi', metin: tx`${adi(s.annexed[k])}, ${adi(k)} ülkesini ilhak etti.`, ulke: k });
    for (const k in s.treaties) if (!(k in o.treaties)) { const t = s.treaties[k]; if (t.a !== ben && t.b !== ben) continue; const d = t.a === ben ? t.b : t.a; if (s.countries[d]?.overlordId === ben) continue; const metin = tx`${adi(d)}: ${TREATY_NAMES[t.type]} imzalandı.`; if (k in anlasmaPuan) olaylar.push({ tur: 'iyi', metin, ulke: d }); else anlasmaPuan[k] = say('anlasma', t.type === 'alliance' ? PUAN.ittifak : PUAN.anlasma, metin, d); }
    for (const k in o.treaties) if (!(k in s.treaties)) { const t = o.treaties[k]; if (t.a !== ben && t.b !== ben) continue; const d = t.a === ben ? t.b : t.a; if (!s.countries[d] || isAtWar(s, ben, d) || s.countries[d].overlordId === ben) continue; const v = anlasmaPuan[k] ?? 0, metin = tx`${adi(d)}: ${TREATY_NAMES[t.type]} bitti.`; delete anlasmaPuan[k]; if (v) say('anlasma', -v, metin, d, true); else olaylar.push({ tur: 'kotu', metin, ulke: d }); }
    // Bana karşı ya da benim için alınan önlemler tek satırda özetlenir; savaşa girenler yukarıda tek tek yazıldı
    const savasTepkisi = new Set<string>();
    for (const k in s.warReactions ?? {}) {
      const r = s.warReactions![k], r0 = o.warReactions?.[k]; if (r.attacker !== ben && r.defender !== ben) continue;
      const yeni = Object.entries(r.by).filter(([id, x]) => id !== ben && r0?.by[id]?.level !== x.level), say_ = (...L: string[]) => yeni.filter(([, x]) => L.includes(x.level)).length;
      if (r.attacker === ben) for (const [id, x] of yeni) if (x.sanction) savasTepkisi.add(id);
      const P = [[say_('join'), (n: number) => tx`${n} ülke savaşa girdi`], [say_('strait'), (n: number) => tx`${n} boğaz kapandı`], [say_('arms'), (n: number) => tx`${n} ülke silah gönderdi`], [say_('arms', 'sanction'), (n: number) => tx`${n} yaptırım`], [say_('trade'), (n: number) => tx`${n} ülke ticareti kesti`], [say_('condemn'), (n: number) => tx`${n} kınama`]] as [number, (n: number) => string][];
      const metin = P.filter(([n]) => n).map(([n, f]) => f(n)).join(', '); if (!metin) continue;
      olaylar.push(r.attacker === ben ? { tur: 'kotu', metin: tx`${adi(r.defender)} için dünyanın tepkisi: ${metin}.`, ulke: r.defender } : { tur: 'iyi', metin: tx`Dünya senin yanında: ${metin}.`, ulke: r.attacker });
    }
    for (const k in o.warReactions ?? {}) if (!(k in (s.warReactions ?? {})) && o.warReactions![k].attacker === ben) olaylar.push({ tur: 'iyi', metin: tx`${adi(o.warReactions![k].defender)} savaşı için sana karşı alınan önlemler kalktı.`, ulke: o.warReactions![k].defender });
    for (const k in s.sanctions) if (!(k in o.sanctions) && !savasTepkisi.has(s.sanctions[k].by) && s.sanctions[k].target === ben && ((s.neighbors[ben] ?? []).includes(s.sanctions[k].by) || PROFILLER[s.sanctions[k].by])) olaylar.push({ tur: 'kotu', metin: tx`${adi(s.sanctions[k].by)} sana yaptırım uyguluyor.`, ulke: s.sanctions[k].by });
    { const L = Object.keys(o.sanctions).filter((k) => !(k in s.sanctions) && o.sanctions[k].target === ben && s.countries[o.sanctions[k].by] && !(o.warReactions && Object.values(o.warReactions).some((r) => r.attacker === ben && r.by[o.sanctions[k].by]))).map((k) => o.sanctions[k].by); if (L.length) olaylar.push({ tur: 'iyi', metin: L.length === 1 ? tx`${adi(L[0])} sana uyguladığı yaptırımı kaldırdı.` : tx`${L.length} ülke sana uyguladığı yaptırımı kaldırdı.`, ulke: L[0] }); }
    const g0 = garantiler(o); for (const g of garantiler(s)) if (!g0.includes(g) && ilk('g:' + g)) say('garanti', PUAN.garanti, tx`${adi(g)} artık koruman altında.`, g);
    const yeniT = me().techs.filter((t) => !o.countries[ben].techs.includes(t)); if (alinan(s).length === alinan(o).length) for (const t of yeniT) { sayac.teknoloji++; say('teknoloji', PUAN.teknoloji, tx`${TECHS[t].name} geliştirildi.`); }
    for (const m in s.customModels) {
      if (!(m in o.customModels) && benimModel(m)) say('model', PUAN.model, tx`Yeni silah hazır: ${s.customModels[m].name}`);
      else if (m in o.customModels && benimModel(m) && (o.customModels[m].powerScale ?? 1) < 1 && (s.customModels[m].powerScale ?? 1) >= 1) say('yukselt', YUKSELT_PUAN, tx`Yerli silah tam kapasiteye ulaştı: ${s.customModels[m].name}`);
    }
    const yeniBm = s.un?.past[0];
    if (yeniBm && yeniBm !== o.un?.past[0]) {
      if (yeniBm.by === ben && yeniBm.outcome === 'passed') say('bm', BM_PUAN, tx`BM Güvenlik Konseyi tasarın kabul edildi (${adi(yeniBm.target)}).`, yeniBm.target);
      else if (yeniBm.target === ben || yeniBm.by === ben || yeniBm.victim === ben) { const bmSonuc = yeniBm.outcome === 'passed' ? tx('kabul edildi') : yeniBm.outcome === 'vetoed' ? tx('veto edildi') : tx('reddedildi'); olaylar.push({ tur: yeniBm.target === ben && yeniBm.outcome === 'passed' ? 'kotu' : 'bilgi', metin: tx`BM Konseyi kararı (${adi(yeniBm.target)}): ${bmSonuc}.`, ulke: yeniBm.target }); }
    }
    if (s.un?.draft && s.un.draft !== o.un?.draft && (s.un.draft.target === ben || s.un.draft.victim === ben || s.un.draft.by !== ben)) {
      olaylar.push({ tur: s.un.draft.target === ben ? 'kotu' : 'bilgi', metin: tx`BM Konseyi gündeminde yeni tasarı: hedef ${adi(s.un.draft.target)}.`, ulke: s.un.draft.target });
    }
    for (const p of s.incomingProposals) if (!o.incomingProposals.some((q) => q.id === p.id)) olaylar.push({ tur: p.kind === 'peace' ? 'iyi' : 'bilgi', metin: p.kind === 'peace' ? tx`${adi(p.from)} barış teklifi gönderdi.` : tx`${adi(p.from)} bir teklif gönderdi.`, ulke: p.from });
    if (s.fortune && o.fortune && s.fortune.mood !== o.fortune.mood && !sezon.bekliyor()) { const m = moodOf(s)!; olaylar.push({ tur: m.hate > 1 || m.growth < 0 ? 'kotu' : 'iyi', metin: tx`Dünya değişiyor: ${m.label}. ${m.effects[0]}.` }); }
    const sn = s.fortune?.last; if (sn && sn !== o.fortune?.last && sn.countryId === ben && sn.day === s.day) olaylar.push({ tur: sn.won ? 'iyi' : 'kotu', metin: (sn.won ? tx`${EVENTS[sn.kind].label}: işe yaradı.` : tx`${EVENTS[sn.kind].label}: tutmadı.`) + (sn.text ? ` (${sn.text})` : '') });
    const bosCephe: string[] = [];
    for (const k in s.wars) { const w = s.wars[k]; if ((w.attacker !== ben && w.defender !== ben) || !w.round || !o.wars[k] || w.round.day === o.wars[k].round?.day) continue; const a = w.attacker === ben, d = a ? w.defender : w.attacker; if (!((s.deployments[`${ben}>${d}`] ?? 0) > 0)) { bosCephe.push(d); continue; } const b = emirAd(a ? w.round.a : w.round.d), r = emirAd(a ? w.round.d : w.round.a), z = w.round.win * (a ? 1 : -1), sectim = !!o.wars[k].next?.[a ? 'a' : 'd'] , metin = z > 0 ? tx`${adi(d)} cephesi: ${b} emrin ${r} emrini yendi.` : z < 0 ? tx`${adi(d)} cephesi: ${b} emrin ${r} emrine yenildi.` : tx`${adi(d)} cephesi: ${b} ve ${r} berabere kaldı.`, kh = karsiHucum(s, ben, d, true); if (kh) olaylar.push({ tur: kh.benim ? 'iyi' : 'kotu', metin: kh.benim ? tx`${adi(d)} cephesinde karşı hücum: cephe bugün sana ${num(kh.n)} puan döner.` : tx`${adi(d)} karşı hücuma geçti: cephe bugün ${num(kh.n)} puan geriler.`, ulke: d, konu: 'emir' }); if (sectim && z) say('emir', z > 0 ? emirPuan(PUAN.emir, gucOrani(s, ben, d, w)) : PUAN.emirKayip, metin, d); else olaylar.push({ tur: z > 0 ? 'iyi' : z < 0 ? 'kotu' : 'bilgi', metin, ulke: d, konu: 'emir' }); }
    if (bosCephe.length && s.day - (sayac.bos ?? -99) >= 24) { sayac.bos = s.day; olaylar.push({ tur: 'kotu', metin: tx`Ordun olmayan cephe: ${bosCephe.map(adi).join(', ')}. Emirlerin orada işlemiyor.`, ulke: bosCephe[0], konu: 'emir' }); }
    // Füze vuruşları: benimkiler, bakanın attıkları ve bana atılanlar
    for (const ev of s.logistics?.recentStrikes ?? []) if (ev.id >= (o.logistics?.nextStrikeId ?? 1) && (ev.from === ben || ev.to === ben)) { fuzeKuyruk.push(ev); const r = vurusRaporu(ev, ben, adi); olaylar.push({ tur: r.iyi ? 'iyi' : ev.from === ben ? 'bilgi' : 'kotu', metin: r.metin, ulke: ev.from === ben ? ev.to : ev.from }); }
    // Taraf değiştiren büyük ülkeler
    for (const k in s.treaties) { const t = s.treaties[k]; if (t.type === 'alliance' && !(k in o.treaties) && t.a !== ben && t.b !== ben && PROFILLER[t.a] && PROFILLER[t.b]) olaylar.push({ tur: 'bilgi', metin: tx`${adi(t.a)} ile ${adi(t.b)} ittifak kurdu.`, ulke: t.a }); }
    for (const k in o.treaties) { const t = o.treaties[k]; if (t.type === 'alliance' && !(k in s.treaties) && t.a !== ben && t.b !== ben && PROFILLER[t.a] && PROFILLER[t.b] && s.countries[t.a] && s.countries[t.b]) olaylar.push({ tur: 'bilgi', metin: tx`${adi(t.a)} ile ${adi(t.b)} arasındaki ittifak bozuldu.`, ulke: t.a }); }
    const wp0 = new Set(warPrepsAgainst(o, ben).map((x) => x.by));
    const wp1 = warPrepsAgainst(s, ben);
    const wp1Set = new Set(wp1.map((x) => x.by));
    for (const wp of wp1) if (!wp0.has(wp.by)) olaylar.push({ tur: 'kotu', metin: wp.ilan ? tx`${adi(wp.by)} sana savaş ilan etti. Savaş ${zaman(wp.daysLeft)} sonra başlıyor.` : tx`Sınır alarmı: ${adi(wp.by)} sınırına asker yığıyor!`, ulke: wp.by, konu: 'alarm' });
    for (const by of wp0) if (!wp1Set.has(by) && s.countries[by] && !isAtWar(s, ben, by)) olaylar.push({ tur: 'iyi', metin: tx`${adi(by)} sınırındaki savaş hazırlığını geri çekti.`, ulke: by });
    const b0 = new Set(blocsOf(o, ben).flatMap((b) => b.members)), b1 = new Set(blocsOf(s, ben).flatMap((b) => b.members)); if (!b0.size && b1.size) say('birlik', PUAN.birlik, tx`${blocsOf(s, ben)[0].name} kuruldu.`); for (const m of b1) if (m !== ben && !b0.has(m)) say('birlik', PUAN.uye, tx`${adi(m)} birliğine katıldı.`, m);
    if (b1.size) for (const m of b0) if (m !== ben && !b1.has(m)) say('birlik', -PUAN.uye, tx`${adi(m)} birliğinden çıktı.`, m);
    if (b0.size && !b1.size) say('birlik', -PUAN.birlik - PUAN.uye * (b0.size - 1), tx`${blocsOf(o, ben)[0].name} üyeliğin sona erdi.`);
    if (s.day !== o.day && o.recruitment.some((r) => r.countryId === ben) && !s.recruitment.some((r) => r.countryId === ben)) olaylar.push({ tur: 'iyi', metin: tx('Yeni birlikler hazır, yedeğe katıldı.'), konu: 'birlikHazir' });
    if (s.day !== o.day && s.facilities?.byCountry[ben] && o.facilities?.byCountry[ben]) {
      const f0 = o.facilities.byCountry[ben].counts, f1 = s.facilities.byCountry[ben].counts;
      for (const tid of FACILITY_IDS) {
        if ((f1[tid] ?? 0) > (f0[tid] ?? 0)) olaylar.push({ tur: 'iyi', metin: tx`${FACILITIES[tid].label} inşaatı tamamlandı.`, konu: 'tesisBitti' });
      }
    }
    if (!hafif) hedefKontrol();
  }
  const YOL_AD: Record<ResistKind, string> = { arms: tx('Direnişi silahlandır'), rally: tx('Halkı örgütle'), raid: tx('Garnizonu yıprat'), world: tx('Dünyaya taşı') };
  /** Bağlı yönetimlerin haberi iki tarafa da gider: karşı hamle, teklif, isyan ve sonucu. */
  function yonetimOlay(o: GameState) {
    if (s.provinces === o.provinces) return;
    for (const k in s.provinces ?? {}) { const p = s.provinces![k], q = o.provinces?.[k]; if ((p.from !== ben && p.to !== ben) || !q || p === q) continue; const sahip = p.to === ben, d = sahip ? p.from : p.to;
      if (sahip) for (const y in p.used) if (p.used[y as ResistKind] !== q.used[y as ResistKind]) olaylar.push({ tur: 'kotu', metin: tx`${adi(d)} toprağı için harekete geçti: ${YOL_AD[y as ResistKind]}. Direniş ${Math.round(p.resist)}.`, ulke: d });
      if (p.offer && !q.offer && sahip) olaylar.push({ tur: 'bilgi', metin: tx`${adi(d)} toprağını ${para(p.offer.price)} hazineye geri almak istiyor.`, ulke: d });
      if (!p.offer && q.offer && !sahip && p.share === q.share && !s.landBack) olaylar.push({ tur: 'bilgi', metin: tx`${adi(d)} toprağını satmadı, paran geri döndü.`, ulke: d });
      if (p.revolt && !q.revolt) olaylar.push({ tur: sahip ? 'kotu' : 'iyi', metin: sahip ? tx`${adi(d)} bölgesinde isyan: ${zaman(p.revolt - s.day)} sonra çözülür. Garnizonu tamamla ya da özerklik ver.` : tx`${adi(d)} elindeki toprağında isyan başladı: ${zaman(p.revolt - s.day)} sonra çözülür.`, ulke: d, konu: 'alarm' });
      if (!p.revolt && q.revolt && p.last?.day === q.last?.day) olaylar.push({ tur: sahip ? 'iyi' : 'kotu', metin: tx`${adi(p.from)} bölgesindeki isyan başlamadan yatıştı.`, ulke: d });
      if (p.last?.held && p.last.day !== q.last?.day) { if (!sahip) olaylar.push({ tur: 'kotu', metin: tx`${adi(d)} elindeki toprağındaki isyan bastırıldı.`, ulke: d }); else if (ilk(`isyan:${k}`)) say('savas', PUAN.isyan, tx`${adi(d)} bölgesindeki isyanı bastırdın.`, d); else olaylar.push({ tur: 'iyi', metin: tx`${adi(d)} bölgesindeki isyanı bastırdın.`, ulke: d }); } }
  }
  const gunluk = (x: number) => Math.round(((x * 24) / PARA) * 10) / 10, piyadeGuc = (n: number) => (me() ? Math.round((forcesPower(me(), { ...zeroForces(), infantry: n }, s.customModels) / TEMEL) * 1000) / 10 : 0);
  /** Bağlı yönetimlerin ekran bilgisi: ellerindekiler ve elinden gidenler. */
  function yonetimler() {
    const bak = (p: Province) => { const k = provinceKey(p.from, p.to), gun = resistDaily(s, p), baski = (p.pressed ?? 0) > s.day, d = p.to === ben ? p.from : p.to;
      const pay = p.vassal ? partOf(s, p.from, ben) / 100 : 1, vergi = p.vassal ? ((s.countries[p.from]?.gdp ?? 0) * vassalRate(s, s.countries[p.from]) * (p.to === ben ? pay : 1)) / 365 : provinceTax(s, p), gider = guardPay(s, p) * (p.to === ben ? pay : 1);
      return { k, id: d, kimden: p.from, kime: p.to, ad: adi(d), uydu: p.vassal, pay: p.share, direnis: Math.round(p.resist), riza: Math.round(p.consent), rizaHedef: Math.round(consentGoal(p)), gun: Math.round(gun * 10) / 10, nedenler: resistReasons(s, p).map((r) => ({ ad: r.label, n: Math.round(r.amount * 10) / 10 })),
        isyanKalan: p.revolt ? p.revolt - s.day : 0, isyanTahmin: !p.revolt && gun > 0.05 && s.countries[p.from] ? Math.round(((100 - p.resist) / gun) * 24) : 0, geriDoner: revoltShare(s, p), karsila: Math.round(guardCover(s, p) * 100), garnizon: piyadeGuc(p.garrison), gereken: piyadeGuc(guardNeed(s, p)), duzey: p.guard, vergi: p.tax, asker: p.draft, ozerk: p.autonomy,
        gelir: gunluk(vergi), gider: gunluk(gider), ortaklar: p.vassal ? payDurum(p.from) : null, net: gunluk(vergi - gider - (baski ? worldLoss(s, p) : 0)), baski: baski ? { kayip: gunluk(worldLoss(s, p)), kalan: p.pressed! - s.day } : null, orgut: (p.rally ?? 0) > s.day ? p.rally! - s.day : 0, askerGun: piyadeGuc((draftOf(s, p) * (p.vassal && p.to === ben ? partOf(s, p.from, ben) : 100)) / 100), teklif: p.offer ? { bedel: para(p.offer.price), kalan: p.offer.until - s.day } : null }; };
    return {
      ortak: Object.keys(s.joint ?? {}).sort().filter((v) => s.joint![v].lead !== ben && ben in s.joint![v].shares && s.countries[v]).map((v) => { const j = s.joint![v], p = s.provinces?.[provinceKey(v, j.lead)], n = j.shares[ben] / 100, c = s.countries[v], t = j.bids?.[ben], gelir = (c.gdp * vassalRate(s, c) * n) / 365, gider = p ? guardPay(s, p) * n : 0; return { id: v, ad: adi(v), pay: Math.round(j.shares[ben]), yoneten: adi(j.lead), yonetenId: j.lead, gelir: gunluk(gelir), gider: gunluk(gider), net: gunluk(gelir - gider), direnis: Math.round(p?.resist ?? 0), isyanKalan: p?.revolt ? p.revolt - s.day : 0, k: provinceKey(v, j.lead), kurul: kurul(v), secenek: p ? { vergi: haracSecenek(p), asker: askerSecenek(p) } : null, vergi: p?.tax, asker: p?.draft, ozerk: !!p?.autonomy, ozerklik: { direnis: PROVINCE.autonomy.jump, gelir: Math.round(PROVINCE.autonomy.income * 100) }, ortaklar: payDurum(v), teklif: t ? { bedel: para(t.price), kalan: t.until - s.day } : null }; }),
      elde: provincesOf(s, ben).map((p) => ({ ...bak(p), kurul: p.vassal ? kurul(p.from) : null, secenek: { vergi: (['low', 'mid', 'high'] as const).map((id) => { const q = { ...p, tax: id }, g = p.vassal ? ((s.countries[p.from]?.gdp ?? 0) * PROVINCE.vassalTax[id] * (p.autonomy ? PROVINCE.autonomy.income : 1) * partOf(s, p.from, ben)) / 36500 : provinceTax(s, q); return { id, n: gunluk(g), direnis: PROVINCE.tax[id].resist }; }), asker: (['none', 'open', 'forced'] as const).map((id) => ({ id, n: piyadeGuc(draftOf(s, { ...p, draft: id })), direnis: PROVINCE.draft[id].resist })), garnizon: ([0, 50, 100, 150] as const).map((id) => ({ id, n: piyadeGuc((guardNeed(s, p) * id) / 100), direnis: Math.round((-PROVINCE.guard * Math.min(100, id)) / 100) })) }, ozerklik: { direnis: PROVINCE.autonomy.jump, gelir: Math.round(PROVINCE.autonomy.income * 100) } })),
      giden: lostBy(s, ben).filter((p) => s.countries[p.to]).map((p) => ({ ...bak(p), satar: oyuncuMu(p.to) ? null : wouldSell(p), satEsik: PROVINCE.sellAt, bedel: Math.ceil(landPrice(s, p) / PARA), teklifEngel: offerBlock(s, ben, provinceKey(p.from, p.to)) ?? '', baskiGucu: Math.round(worldBacking(s, p) * 100),
        yollar: (['arms', 'rally', 'raid', 'world'] as const).map((id) => ({ id, ad: YOL_AD[id], hazine: RESIST[id].money, diplomasi: RESIST[id].diplomacy, guc: RESIST[id].infantry ? piyadeGuc(me().forces.infantry * RESIST[id].infantry) : 0, direnis: RESIST[id].resist ?? 0, n: id === 'world' ? gunluk(worldLoss(s, p, worldBacking(s, p))) : RESIST[id].n, gun: RESIST[id].days / 24, engel: resistBlock(s, ben, provinceKey(p.from, p.to), id) ?? '' })) })),
    };
  }
  /** Ortak yönetilen uydunun pay sahipleri; yöneten, ötekilerin payını satın alabilir. */
  function payDurum(v: string) {
    const j = jointOf(s, v); if (!j) return null;
    return Object.entries(j.shares).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([id, n]) => { const hazine = payBedel(v, n), t = j.bids?.[id]; return { id, ad: adi(id), pay: Math.round(n), yonetir: id === j.lead, al: j.lead === ben && id !== ben ? { hazine, engel: t ? tx`Yanıt bekleniyor, ${zaman(t.until - s.day)} kaldı` : odeyebilir(hazine) ? '' : tx`${hazine} hazine gerek`, sorulur: oyuncuMu(id) } : null }; });
  }
  const payAl = (v: string, kim: string) => { const x = payDurum(v)?.find((q) => q.id === kim)?.al; return !!x && !x.engel && yap(() => { s = buyShare(s, v, kim, x.hazine * PARA); }); };
  /** Uydunun günlük haracı ve askeri, `ben`in payı kadar; her kararın karşılığı oy vermeden önce yazar. */
  const haracSecenek = (p: Province) => (['low', 'mid', 'high'] as const).map((id) => ({ id, n: gunluk(((s.countries[p.from]?.gdp ?? 0) * PROVINCE.vassalTax[id] * (p.autonomy ? PROVINCE.autonomy.income : 1) * partOf(s, p.from, ben)) / 36500), direnis: PROVINCE.tax[id].resist }));
  const askerSecenek = (p: Province) => (['none', 'open', 'forced'] as const).map((id) => ({ id, n: piyadeGuc((draftOf(s, { ...p, draft: id }) * partOf(s, p.from, ben)) / 100), direnis: PROVINCE.draft[id].resist }));
  /** Ortak yönetimin oy tablosu: her konuda kim neyi istiyor, hangisi geçerli. */
  function kurul(v: string) {
    const j = jointOf(s, v), p = j && s.provinces?.[provinceKey(v, j.lead)]; if (!j || !p) return null;
    const { result, votes } = councilOf(s, v, { tax: p.tax, draft: p.draft, autonomy: p.autonomy }), sen = votes.find((x) => x.id === ben);
    return { oylar: votes.map((x) => ({ id: x.id, ad: adi(x.id), pay: Math.round(x.share), vergi: x.vote.tax, asker: x.vote.draft, ozerk: x.vote.autonomy })), sonuc: result, sen: sen ? { pay: Math.round(sen.share), ...sen.vote } : null };
  }
  /** Bir uydunun ortak yönetimi: pay sahipleri ve oyuncunun yönetim ekranına bağı; tek sahipli uyduda boş. */
  const ortakYonetim = (v: string) => { const j = jointOf(s, v), L = payDurum(v); return j && L ? { k: provinceKey(v, j.lead), yoneten: adi(j.lead), benim: ben in j.shares, paylar: L.map((x) => ({ id: x.id, ad: x.ad, pay: x.pay, yonetir: x.yonetir })) } : null; };
  // ---- Ortağın barış masası önerisi
  /** Bana gelen ya da benim yaptığım öneri: kim, ne istiyor, kabul edersem ne olur. */
  function masaOneri(d: string) {
    const t = tableOf(s, d); if (!t || (t.to !== ben && t.from !== ben)) return null;
    const m = masa(d).find((x) => x.id === t.mode), o = t.to === ben ? t.from : t.to;
    return { hedef: d, hedefAd: adi(d), kim: o, ad: adi(o), bana: t.to === ben, mod: t.mode, istek: t.mode === 'bolge' ? tx('ülkenin bölgelere ayrılmasını') : tx('ülkenin birlikte yönetilmesini'), sart: m?.ad ?? '', puan: m?.puan ?? 0, paylar: m?.paylar ?? [], olur: !!m?.olur, kalan: Math.max(0, t.until - s.day), insan: !!t.human, evet: TABLE.yes, hayir: TABLE.no, anahtar: `${d}:${t.from}:${t.until}` };
  }
  const masaOneriler = () => Object.keys(s.tables ?? {}).sort().map(masaOneri).filter((x) => !!x && x.bana) as NonNullable<ReturnType<typeof masaOneri>>[];
  function masaYanit(d: string, evet: boolean) {
    const t = masaOneri(d); if (!t?.bana || (evet && !t.olur)) return false;
    const r = yap(() => { s = answerTable(s, d, evet); });
    return evet ? barisYap(d, t.mod) : r;
  }
  /** Savaşı açan başka bir oyuncuysa paylaşımı ortak tek başına imzalamaz, ona önerir. */
  const onayGerek = (d: string) => { const b = baseOf(s, ben, d); return b !== ben && oyuncuMu(b) ? b : ''; };
  const payYanit = (v: string, evet: boolean) => yap(() => { s = answerBid(s, v, ben, evet); });
  /** Ortaklıktaki değişikliklerin haberi. */
  function ortaklikOlay(o: GameState) {
    if (s.tables !== o.tables) for (const d of Object.keys(s.tables ?? {}).sort()) { const t = s.tables![d], q = o.tables?.[d]; if (t === q) continue;
      if (!t.closed && t.to === ben) olaylar.push({ tur: 'bilgi', metin: t.mode === 'bolge' ? tx`${adi(t.from)} barış masası öneriyor: ${adi(d)} bölgelere ayrılsın.` : tx`${adi(t.from)} barış masası öneriyor: ${adi(d)} birlikte yönetilsin.`, ulke: t.from, konu: 'masaOneri' });
      if (t.closed && !q?.closed && t.from === ben) olaylar.push({ tur: 'kotu', metin: tx`${adi(t.to)} masa önerini reddetti, ${adi(d)} savaşı sürüyor.`, ulke: d }); }
    for (const v of Object.keys(s.joint ?? {}).sort()) { const j = s.joint![v], k = provinceKey(v, j.lead), p = s.provinces?.[k], q = o.provinces?.[k]; if (oyum || !(ben in j.shares) || !p || !q || !o.joint?.[v]) continue;
      if (p.tax !== q.tax) olaylar.push({ tur: 'bilgi', metin: tx`${adi(v)} kurulunda haraç değişti: ${{ low: tx('Düşük'), mid: tx('Orta'), high: tx('Yüksek') }[p.tax]}.`, ulke: v });
      if (p.draft !== q.draft) olaylar.push({ tur: 'bilgi', metin: tx`${adi(v)} kurulunda askerlik değişti: ${{ none: tx('Yok'), open: tx('Gönüllü'), forced: tx('Zorunlu') }[p.draft]}.`, ulke: v });
      if (p.autonomy !== q.autonomy) olaylar.push({ tur: 'bilgi', metin: p.autonomy ? tx`${adi(v)} kurulu özerklik verdi.` : tx`${adi(v)} kurulu özerkliği geri aldı.`, ulke: v }); }
    if (s.joint === o.joint) return;
    for (const v of Object.keys(o.joint ?? {}).sort()) { const q = o.joint![v], p = s.joint?.[v]; if (!(ben in q.shares) || p === q || !s.countries[v]) continue;
      const t = p?.bids?.[ben]; if (t && !q.bids?.[ben]) olaylar.push({ tur: 'bilgi', metin: tx`${adi(p!.lead)}, ${adi(v)} payına ${para(t.price)} hazine öneriyor. Topraklar sekmesinden yanıtla.`, ulke: v, konu: 'alarm' });
      for (const k of Object.keys(q.bids ?? {})) if (q.lead === ben && p?.lead === ben && !p.bids?.[k] && k in p.shares) olaylar.push({ tur: 'bilgi', metin: tx`${adi(k)} payını satmadı, paran geri döndü.`, ulke: v });
      const sen = p ? p.shares[ben] ?? 0 : s.countries[v].overlordId === ben ? 100 : 0; if (Math.round(sen) === Math.round(q.shares[ben])) continue;
      olaylar.push(sen ? { tur: sen > q.shares[ben] ? 'iyi' : 'kotu', metin: tx`${adi(v)} yönetiminde payın %${Math.round(sen)} oldu.`, ulke: v } : { tur: 'bilgi', metin: tx`${adi(v)} yönetimindeki ortaklığın bitti.`, ulke: v }); }
  }
  let oyum = false;
  const yonet = (k: string, alan: 'tax' | 'draft' | 'guard' | 'autonomy', x: string | number | boolean) => { oyum = true; try { return yap(() => {
    const D: Record<string, readonly unknown[]> = { tax: ['low', 'mid', 'high'], draft: ['none', 'open', 'forced'], guard: [0, 50, 100, 150], autonomy: [true, false] }; if (!D[alan]?.includes(x)) return;
    const v = s.provinces?.[k]?.vassal ? s.provinces[k].from : '', j = v && alan !== 'guard' ? jointOf(s, v) : undefined;
    s = j && ben in j.shares ? voteJoint(s, v, ben, { [alan]: x } as PolicyVote) : governProvince(s, ben, k, { [alan]: x } as { tax?: TaxLevel; draft?: DraftLevel; guard?: GuardLevel; autonomy?: boolean });
  }); } finally { oyum = false; } };
  const direnis = (k: string, yol: ResistKind) => yap(() => { s = resistAct(s, ben, k, yol); }), geriAl = (k: string) => yap(() => { s = offerFor(s, ben, k); }), satYanit = (k: string, evet: boolean) => yap(() => { s = answerOffer(s, ben, k, evet); });
  let hafif = false; // çevrimiçi saat adımında hedef ve bölge denetimi bütün kabinelerden sonra bir kez yapılır
  const hafifce = <T,>(f: () => T): T => { hafif = true; try { return f(); } finally { hafif = false; } };
  function hedefKontrol() {
    if (!s.countries[ben]) return;
    const h = hedef(); if (!bitti && h.simdi >= h.kac) { bitti = true; say('hedef', h.puan, tx`Büyük hedef tamam: ${h.hedef}`); }
    const im = imza(); if (!imzaBitti && im.simdi >= im.kac) { imzaBitti = true; say('imza', IMZA_PUAN, tx`İmza hedefi tamam: ${im.ad}`); }
    bolgeVeDuzenKontrol();
  }
  /** Ülkenin ordusu savaş dışında küçülünce (silah satışı, darbe) kurulu ordular da yeni mevcuda sığar. */
  const orduSigdir = () => { const c = me(); if (!c) return; const L = groupsOf(s, ben); if (UNIT_TYPES.some((u) => L.reduce((n, g) => n + g.forces[u], 0) > c.forces[u] + 0.5)) s = applyCasualtiesToGroups(s, ben, '', zeroForces()); };
  const yap = (f: () => void) => { const o = s; f(); if (s !== o) { if (s.wars !== o.wars || s.annexed !== o.annexed || s.treaties !== o.treaties) s = settleTies(s); if (s.wars !== o.wars) s = ortakBitir(o, s); orduSigdir(); verilen = null; toprakIsle(o); karsilastir(o); } return s !== o; };
  // ---- Barışta toprak: cephe hattı yeni sınır olur. Kaybeden, toprağını ancak tazminat ya da silahsızlanma karşılığı geri alır.
  const TOPRAK_ALT = 10, kayip: Record<string, Record<string, number>> = cok ? cok.kayip : anlik?.kayip ? structuredClone(anlik.kayip) : {};
  /** Toprak alarak komşu olunan ülkeler: toprak geri dönünce sınır da kalkar. */
  const yeniSinir = cok?.yeniSinir ?? new Set<string>(anlik?.yeniSinir ?? []);
  const sonSahip = (id: string) => { let k = id, n = 0; while (s.annexed[k] && n++ < 9) k = s.annexed[k]; return k; };
  const sinirKur = (a: string, b: string, var_: boolean) => {
    if (!s.countries[a] || !s.countries[b] || (s.neighbors[a] ?? []).includes(b) === var_) return;
    const f = (x: string, y: string) => (var_ ? [...(s.neighbors[x] ?? []), y].sort() : (s.neighbors[x] ?? []).filter((z) => z !== y));
    s = { ...s, neighbors: { ...s.neighbors, [a]: f(a, b), [b]: f(b, a) } };
    if (var_) yeniSinir.add(pairKey(a, b)); else yeniSinir.delete(pairKey(a, b));
  };
  /** İlhak edilen ülkenin elindeki parçalar yeni sahibine geçer; ilhak edenin kendi parçası bütünün içinde erir. Başkasının payı yerinde kalır. */
  function toprakDevret() {
    for (const ver in kayip) {
      for (const al in kayip[ver]) { const y = sonSahip(al); if (y === al) continue; const n = kayip[ver][al]; delete kayip[ver][al]; kayip[ver][y] = (kayip[ver][y] ?? 0) + n; }
      delete kayip[ver][ver]; delete kayip[ver][sonSahip(ver)];
      if (!Object.keys(kayip[ver]).length) delete kayip[ver];
    }
    for (const k of yeniSinir) { const [a, b] = k.split('|'); if (!s.countries[a] || !s.countries[b]) yeniSinir.delete(k); else if (!kayip[a]?.[b] && !kayip[b]?.[a]) { if (!isAtWar(s, a, b)) sinirKur(a, b, false); } }
  }
  if (anlik && !cok) { toprakDevret(); for (const ver in kayip) for (const al in kayip[ver]) sinirKur(al, ver, true); yonetimEsle(); }
  let masaSarti: { id: string; o: PeaceOptionId } | null = null; // oyuncunun masada seçtiği şart; aynı gün silahsızlanmış ülkede süreden anlaşılmaz
  function toprakIsle(o: GameState) {
    if (s.annexed !== o.annexed) toprakDevret();
    for (const k in o.wars) { if (k in s.wars) continue; const w = o.wars[k], v = birakir(w), al = w.control >= 0 ? w.attacker : w.defender, ver = al === w.attacker ? w.defender : w.attacker; if (v < TOPRAK_ALT || !s.countries[al] || !s.countries[ver] || s.countries[ver].overlordId === al) continue;
      { const p = s.spoils?.[ver]; if (p && p !== o.spoils?.[ver] && (al in p.shares || pairKey(al, p.by) in o.wars === false && pairKey(p.by, ver) in o.wars)) continue; if (s.spoils?.[al] && s.spoils[al] !== o.spoils?.[al]) continue; } // paylaşılan ülkenin toprağı paylara göre ayrıca dağılır
      if (w.pact && k === pairKey(w.pact.ally, w.attacker === w.pact.ally ? w.defender : w.attacker)) { const d = w.attacker === w.pact.ally ? w.defender : w.attacker, asil = pairKey(w.pact.lead, d); if (al === w.pact.ally && asil in o.wars && !(asil in s.wars)) continue; } // ortak payını kuranın kazancından alır
      if (w.allyOf && w.allyOf !== ver && pairKey(w.attacker, w.allyOf) in o.wars && !(pairKey(w.attacker, w.allyOf) in s.wars)) continue; // yan savaş, asıl savaşla birlikte bitti
      const taz = (s.reparations ?? []).some((r) => r.payer === ver && r.receiver === al && !(o.reparations ?? []).includes(r)), secilen = masaSarti && (ver === masaSarti.id || al === masaSarti.id) && (ver === ben || al === ben) ? masaSarti.o : null, sil = secilen ? secilen === 'demilitarize' : (s.countries[ver].demilitarizedUntil ?? 0) > (o.countries[ver]?.demilitarizedUntil ?? 0);
      if (taz || sil) { if (al === ben || ver === ben) olaylar.push({ tur: 'bilgi', metin: taz ? tx`${adi(ver)} tazminat ödemeyi kabul etti, toprağı geri verildi.` : tx`${adi(ver)} silahsızlanmayı kabul etti, toprağı geri verildi.`, ulke: al === ben ? ver : al }); continue; }
      const pay = al === w.pact?.lead ? ortakPay(o, w.pact, ver, gecerPay(ver, al, v)) : 0;
      if (pay) toprakVer(ver, w.pact!.ally, pay);
      toprakVer(ver, al, v - pay); }
    if (s.spoils !== o.spoils) for (const d of Object.keys(s.spoils ?? {}).sort()) { const p = s.spoils![d]; if (p !== o.spoils?.[d]) for (const al of Object.keys(p.land).sort()) if (s.countries[al] && s.countries[d]) toprakVer(d, al, p.land[al]); }
    const geri = s.landBack; if (geri?.length) { s = { ...s, landBack: undefined }; for (const g of geri) if (s.countries[g.from] && s.countries[g.to]) toprakVer(g.to, g.from, g.share, g.how); }
    if (yeniSinir.size && (s.wars !== o.wars || geri?.length)) toprakDevret();
    yonetimEsle();
  }
  /** Yönetim kayıtlarını haritadaki toprakla ve uydularla eşitler: yenisini açar, bitenin askerini ve parasını geri verir. */
  function yonetimEsle() {
    const var_ = new Map<string, { from: string; to: string; share: number; vassal: boolean }>();
    for (const from in kayip) for (const to in kayip[from]) if (s.countries[to] && kayip[from][to] >= 1) var_.set(provinceKey(from, to), { from, to, share: Math.round(kayip[from][to]), vassal: false });
    for (const id in s.countries) { const e = s.countries[id].overlordId; if (e && s.countries[e] && !var_.has(provinceKey(id, e))) var_.set(provinceKey(id, e), { from: id, to: e, share: 0, vassal: true }); }
    const P = s.provinces ?? {};
    for (const k in P) { if (var_.has(k) && var_.get(k)!.vassal === P[k].vassal) continue; const p = P[k], sahip = s.countries[p.to] ? p.to : sonSahip(p.to), yeni = s.provinces![provinceKey(p.from, sahip)];
      s = closeProvince(s, k); if (p.gdp <= 0) continue;
      if (yeni && yeni !== p) s = { ...s, provinces: { ...s.provinces, [provinceKey(p.from, sahip)]: { ...yeni, gdp: yeni.gdp + p.gdp, population: yeni.population + p.population } } };
      else if (var_.has(provinceKey(p.from, sahip)) && sahip !== p.to) s = { ...s, provinces: { ...s.provinces, [provinceKey(p.from, sahip)]: { ...p, to: sahip, garrison: 0, offer: undefined } } };
      else { const c = s.countries[sahip]; if (c) s = { ...s, countries: { ...s.countries, [sahip]: { ...c, gdp: c.gdp + p.gdp, population: c.population + p.population } } }; } }
    for (const [k, v] of var_) { const p = s.provinces?.[k]; if (p && p.share === v.share) continue; s = { ...s, provinces: { ...s.provinces, [k]: { ...(p ?? eskiPay(newProvince(v.from, v.to, s.day, v.vassal), v.share)), share: v.share } } }; }
  }
  /** Eski kayıtta toprağın ekonomisi alana karışmıştı: yönetimi ilk açılışta ondan ayrılır. */
  function eskiPay<T extends { to: string; from: string; vassal: boolean; gdp: number; population: number }>(p: T, pay: number): T {
    const a = s.countries[p.to], b = s.countries[p.from]; if (p.vassal || !a) return p;
    const oran = (pay / 100) * 0.7, kaynak = b ?? a, gdp = Math.min(a.gdp * 0.3, (kaynak.gdp * oran) / (1 - oran)), population = Math.min(a.population * 0.3, (kaynak.population * oran) / (1 - oran));
    s = { ...s, countries: { ...s.countries, [p.to]: { ...a, gdp: a.gdp - gdp, population: a.population - population } } };
    return { ...p, gdp, population };
  }
  /** Barışta ya da kuşatmada gerçekten el değiştirecek pay: önce kendi kayıp toprağını geri alır, bir ülke toprağının en çok %80'ini kaybeder. */
  const gecerPay = (ver: string, al: string, v: number) => { const geri = Math.min(v, kayip[al]?.[ver] ?? 0), zaten = Object.values(kayip[ver] ?? {}).reduce((a, b) => a + b, 0); return Math.round(geri + Math.max(0, Math.min(v - geri, 80 - zaten))); };
  /** Kuranın aldığı topraktan ortağa düşen: söz toprak üstüneyse ve ortağın cephesi sürüyorsa yarısı. */
  const ortakPay = (g: GameState, p: Pact | undefined, d: string, v: number) => (p?.pay === 'land' && pairKey(p.ally, d) in g.wars && s.countries[p.ally] ? Math.floor(v / 2) : 0);
  /** Ülkenin `v` yüzdelik toprağı el değiştirir: ekonomisi ve halkı yeni sahibinin bağlı yönetimine geçer. Alan taraf önce kendi kayıp toprağını geri alır. */
  function toprakVer(ver: string, al: string, istenen: number, nasil?: 'freed' | 'sold') {
      const v = gecerPay(ver, al, istenen); if (v <= 0) { if (al === ben || ver === ben) olaylar.push({ tur: 'bilgi', metin: tx`${adi(ver)} ülkesinin verecek toprağı kalmadı.`, ulke: al === ben ? ver : al }); return; }
      let n = v; const eskiP = kayip[al]?.[ver] ?? 0, geri = Math.min(n, eskiP); if (geri) { kayip[al][ver] -= geri; if (kayip[al][ver] < 1) delete kayip[al][ver]; if (!Object.keys(kayip[al]).length) delete kayip[al]; } n -= geri; const zaten = Object.values(kayip[ver] ?? {}).reduce((a, b) => a + b, 0); n = Math.min(n, 80 - zaten); if (n > 0) { (kayip[ver] ??= {})[al] = (kayip[ver][al] ?? 0) + n; sinirKur(al, ver, true); }
      const gk = provinceKey(al, ver), gp = s.provinces?.[gk], go = geri && gp ? (eskiP - geri < 1 ? 1 : geri / eskiP) : 0, gg = (gp?.gdp ?? 0) * go, gn = (gp?.population ?? 0) * go;
      if (gp && go) s = { ...s, provinces: { ...s.provinces, [gk]: { ...gp, gdp: gp.gdp - gg, population: gp.population - gn, share: Math.round(eskiP - geri) } } };
      const f = Math.max(0, n) / 100 * 0.7, a = s.countries[al], b = s.countries[ver]; s = { ...s, countries: { ...s.countries, [al]: { ...a, gdp: a.gdp + gg, population: a.population + gn, threat: Math.min(100, (a.threat ?? 0) + (nasil ? 0 : Math.round(v * 0.3))) }, [ver]: { ...b, gdp: b.gdp * (1 - f), population: b.population * (1 - f) } } };
      if (n > 0) { const k = provinceKey(ver, al), p = s.provinces?.[k] ?? newProvince(ver, al, s.day); s = { ...s, provinces: { ...s.provinces, [k]: { ...p, share: Math.round(kayip[ver][al]), gdp: p.gdp + b.gdp * f, population: p.population + b.population * f } } }; }
      yonetimEsle();
      if (cok) for (const m of cok.oteki()) m.toprakOldu(ver, al, v, nasil);
      toprakOldu(ver, al, v, nasil);
  }
  function toprakOldu(ver: string, al: string, v: number, nasil?: 'freed' | 'sold') {
      if (nasil) { if (al === ben) say('toprakAl', v, nasil === 'freed' ? tx`İsyan kazandı: toprağının %${v} kadarı ${adi(ver)} elinden sana döndü.` : tx`${adi(ver)} toprağının %${v} kadarını sana geri sattı.`, ver); else if (ver === ben) say('toprakAl', -v, nasil === 'freed' ? tx`${adi(al)} bölgesinde isyan kazandı: %${v} toprak eski sahibine döndü.` : tx`${adi(al)} toprağının %${v} kadarını geri satın aldı.`, al); return; }
      if (al === ben) say('toprakAl', v, tx`${adi(ver)} topraklarının %${v} kadarı sana geçti.`, ver); else if (ver === ben) verilen = { id: al, v, puan: say('toprakAl', -v, tx`Topraklarının %${v} kadarı ${adi(al)} ülkesine geçti.`, al) }; else olaylar.push({ tur: 'bilgi', metin: tx`${adi(ver)}, topraklarının %${v} kadarını ${adi(al)} ülkesine bıraktı.`, ulke: ver });
  }
  const topraklar = () => Object.entries(kayip).flatMap(([kimden, L]) => Object.entries(L).filter(([kime, pay]) => s.countries[kime] && pay >= 0.5).map(([kime, pay]) => ({ kimden, kime, pay: Math.round(pay) })));
  /** Sezon başından beri başka ülkeye bağlı bölge (Grönland gibi): fethedilmiş sayılmaz. */
  const bagliMi = (id: string) => id in cihan.bagli;
  /** Barış masası: önde olan şart koyar, geride olan toprağını bırakır ya da şartı kabul eder. */
  /** Toprak sözü verilen ortağın bu şartta alacağı: toprakta yarısı, başka şartta hazine (uydu ve ilhakta iki katı). */
  function ortakBorc(id: string, o: string) {
    const w = s.wars[pairKey(ben, id)], p = w?.pact; if (!w || p?.lead !== ben || p.pay !== 'land' || bizimPay(w) < TOPRAK_ALT || !(pairKey(p.ally, id) in s.wars)) return null;
    const v = o === 'whitePeace' ? ortakPay(s, p, id, gecerPay(id, ben, birakir(w))) : 0, hazine = o === 'whitePeace' ? 0 : ortakHazine(s, p.ally, id, PARA) * (o === 'annex' || o === 'vassal' ? 2 : 1);
    return v || hazine ? { id: p.ally, ad: adi(p.ally), toprak: v, hazine, metin: v ? tx`%${v} ${adi(p.ally)} payı` : tx`${adi(p.ally)} ortaklık payı: ${hazine} hazine` } : null;
  }
  /** Toprak payının neden o yüzde olduğu; cephe kadarsa boş. */
  function payNeden(id: string): string {
    const w = s.wars[pairKey(ben, id)], y = w ? Math.round(bizimPay(w)) : 0, v0 = w ? birakir(w) : 0, v = y > 0 ? gecerPay(id, ben, v0) : gecerPay(ben, id, v0);
    if (!w || v0 < TOPRAK_ALT) return '';
    return v < v0 ? tx`Bir ülke toprağının en çok %${80} kadarını kaybeder, kalan bu kadar` : v0 < Math.abs(y) ? tx`Cephe %${Math.abs(y)}, bırakılacak toprak savaş iradesi kırıldıkça büyür, en çok %${TOPRAK_EN}` : '';
  }
  function masa(id: string) {
    return paylasSart(id).map((x) => {
      const pay = x.ver || x.paylar ? null : ortakBorc(id, x.id), yetmez = !!pay?.hazine && !odeyebilir(pay.hazine);
      const yan = yanSavaslar(id), alt = [x.alt, x.id === 'whitePeace' ? payNeden(id) : '', pay?.metin ?? '', ...yan.map((q) => (q.puan ? tx`${q.ad} savaşı da biter: ${isaretli(q.puan)} puan` : tx`${q.ad} savaşı da biter`))].filter(Boolean).join('. ');
      return { ...x, alt, yan, paylar: x.paylar, ...(yetmez && x.olur ? { olur: false, neden: tx`Ortağının payı için ${pay!.hazine} hazine gerek` } : {}), pay, puan: barisPuan(id, x.id) };
    });
  }
  /** Ülke birlikte yenildiyse uydu şartı üçe ayrılır: ortak yönetim, bölgeler, tek uydu. Payı ve puanı herkes için aynı tablo söyler. */
  type Paylar = { id: string; ad: string; pay: number; puan: number; toprak: number; hazine: number; yonetir: boolean }[];
  function paylasSart(id: string): (ReturnType<typeof masaSart>[number] & { paylar?: Paylar })[] {
    const M = masaSart(id), u = M.find((x) => x.id === 'vassal'), L = u && !u.ver ? contributions(s, ben, id).filter((x) => x.share) : []; if (!u || L.length < 2) return M;
    const base = baseOf(s, ben, id), havuz = zonePool(s, id), yurut = managerOf(L, base), T = havuz ? apportion(L.map((x) => x.share), havuz) : [], c = s.countries[id], gun = (n: number) => num(gunluk((c.gdp * PROVINCE.vassalTax.mid * n) / 100 / 365)), ben_ = L.find((x) => x.id === ben)!, tehdit = Math.round((evaluatePeaceOption(s, ben, id, 'vassal').threatGain * ben_.share) / 100);
    /** Herkesin kendi cephesindeki zafer puanı ve uydu puanından payı; karakter çarpanı her ülkenin kendisininkidir. */
    const sonucPuani = (x: string, n: number, v: number) => {
      const w = s.wars[pairKey(x, id)], y = w.attacker === x ? w.control : -w.control, kar = (ad: string, q: number) => { const k = karakterCarpan(x === ben ? benimKarakter : PROFILLER[x] ?? 'fatih', ad, q); return k > 1 ? Math.floor(q * k) : q; }, u = kar('uydu', Math.max(0, payPuani(s, id, base, n) - v));
      return (y >= 35 ? kar('savas', kazanHam(gucOrani(s, x, id, w), y)) : 0) + (x === ben ? odulKalan('u:' + id, u) : u) + (v ? kar('toprakAl', v) : 0);
    };
    const kur = (sart: 'ortak' | 'bolge' | 'vassal'): Paylar => L.map((x, i) => ({ id: x.id, ad: adi(x.id), pay: x.share, puan: sonucPuani(x.id, x.share, sart === 'bolge' ? T[i] ?? 0 : 0), toprak: sart === 'bolge' ? T[i] ?? 0 : 0, hazine: sart === 'vassal' && x.id !== ben ? payBedel(id, x.share) : 0, yonetir: sart !== 'bolge' && x.id === (sart === 'vassal' ? ben : yurut) }));
    const top = L.reduce((n, x) => n + (x.id === ben ? 0 : payBedel(id, x.share)), 0), insan = L.filter((x) => x.id !== ben && oyuncuMu(x.id)).map((x) => adi(x.id)), kuran = base === ben;
    const onay = onayGerek(id), bekler = onay ? tableOf(s, id)?.from === ben : false;
    const sart = (k: 'ortak' | 'bolge' | 'vassal', ad: string, alt: string, engel = '', neden = engel || (bekler && k !== 'vassal' ? tx('Önerin yanıt bekliyor') : '')) => ({ ...u, id: k as string, ad, alt: `${alt}, ${tx`tehdit algın +${tehdit}`}${onay && k !== 'vassal' ? `. ${tx`Savaşı açan ${adi(onay)} oyuncusuna önerilir, 24 saatte yanıt vermezse kabul sayılır`}` : ''}`, paylar: kur(k), ...(neden && u.olur ? { olur: false, neden } : {}) });
    return [...M.filter((x) => x !== u), sart('ortak', tx('Ortak yönet'), tx`haraç, asker ve garnizon gideri paylara bölünür, sana günde ${gun(ben_.share)} hazine gelir`),
      sart('bolge', tx('Bölgelere ayır'), tx`toprağının %${havuz} kadarı dağıtılır, her ülke kendi bölgesini yönetir, kalanı bağımsız kalır`, havuz ? '' : tx('Bölünecek kadar toprağı kalmadı')),
      sart('vassal', tx('Tek başına al'), [tx`ortakların payına ${top} hazine ödersin, günde ${gun(100)} hazine haracın tamamı senin olur`, insan.length ? tx`${insan.join(', ')} 24 saat içinde kabul etmezse payı onda kalır` : ''].filter(Boolean).join('. '), !kuran ? tx`Bunu yalnız ortaklığı kuran seçebilir: ${adi(base)}` : odeyebilir(top) ? '' : tx`${top} hazine gerek`)];
  }
  /** Bir payın satın alma bedeli, hazine. */
  const payBedel = (id: string, n: number) => { const c = s.countries[id]; return Math.ceil(sharePrice(c.gdp, c.overlordId ? vassalRate(s, c) : PROVINCE.vassalTax.mid, n) / PARA); };
  /** Savaş sürerken katkı tablosu; tek başına savaşılıyorsa boş. */
  const katkilar = (id: string) => { const L = contributions(s, ben, id); return L.length < 2 ? null : L.map((x) => ({ id: x.id, ad: adi(x.id), pay: x.share, kayip: x.loss, cephe: x.front, guc: x.power })); };
  function masaSart(id: string) {
    const w = s.wars[pairKey(ben, id)]; if (!w) return []; const y = Math.round(bizimPay(w)), v = y < 0 ? gecerPay(ben, id, birakir(w)) : gecerPay(id, ben, birakir(w));
    if (y <= -TOPRAK_ALT) { const P = (o: PeaceOptionId) => evaluatePeaceOption(s, id, ben, o, true), alir = birakir(w) >= TOPRAK_ALT, son = '', dur = alir || evaluatePeace(s, ben, id).accepted, r = P('reparations'), x = P('demilitarize'); return [
      { id: 'whitePeace', ver: true, ad: alir ? tx('İşgal edilen toprağı bırak') : tx('Ateşkes: sınırlar eski yerinde'), alt: alir ? tx`ülkenin %${v} kadarı gider, savaş biter` : tx('halkın direndiği için toprak vermeden çıkarsın'), olur: dur, neden: dur ? '' : tx('Önde ve savaşı sürdürmeye kararlı') }, { id: 'reparations', ver: true, ad: tx('Tazminat öde, toprağını geri al'), alt: tx('hazinenin dörtte biri ve gelirinden pay gider'), olur: !son && r.available, neden: son || tx('Bunun için toprağı tercih ediyor') }, { id: 'demilitarize', ver: true, ad: tx('Silahsızlan, toprağını geri al'), alt: tx('ağır silahlarının yarısından fazlası gider'), olur: !son && x.available, neden: son || tx('Bunun için toprağı tercih ediyor') }]; }
    return PEACE_OPTION_IDS.map((o) => { const e = evaluatePeaceOption(s, ben, id, o), top = y > 0 && birakir(w) >= TOPRAK_ALT; return { id: o as string, ver: false, ad: o === 'whitePeace' ? (top ? tx`Toprağı al: %${v}` : tx('Beyaz barış')) : PEACE_OPTIONS[o].label, alt: ({ whitePeace: top ? tx`işgal ettiğin yer senin olur, tehdit algın +${Math.round(v * 0.3)}` : y >= TOPRAK_ALT ? tx`iradesi ${Math.round(willOf(w, willSide(w, id)))}, toprak bırakmaz: sınırlar aynı kalır` : tx('kimse toprak almadı, sınırlar aynı kalır'), reparations: top ? tx`toprağı geri verirsin, hazinesinden ve gelirinden pay alırsın, tehdit algın +${e.threatGain}` : tx`hazinesinden ve gelirinden pay alırsın, tehdit algın +${e.threatGain}`, demilitarize: top ? tx`toprağı geri verirsin, ağır silahlarının çoğu gider, tehdit algın +${e.threatGain}` : tx`ağır silahlarının çoğu gider, tehdit algın +${e.threatGain}`, vassal: tx`sana bağlanır, tehdit algın +${e.threatGain}`, annex: tx`bütün ülke senin olur, tehdit algın +${e.threatGain}` } as Record<string, string>)[o], olur: e.available, neden: e.reason }; });
  }
  const YARDIM = 10;
  /** Asıl savaş bitince müttefikleriyle süren yan savaşlar da biter: onların puanı da barışın puanına girer. */
  const yanSavaslar = (id: string) => (s.wars[pairKey(ben, id)]?.attacker !== ben ? [] : Object.values(s.wars).filter((w) => w.allyOf === id && w.attacker === ben).map((w) => { const oran = gucOrani(s, ben, w.defender, w); return { id: w.defender, ad: adi(w.defender), puan: w.control >= 35 ? carpili('savas', kazanHam(oran, w.control)) : w.control <= -35 ? kayipPuan(PUAN.savasKayip, oran) : 0 }; }));
  const yanSavasPuan = (id: string) => yanSavaslar(id).reduce((n, x) => n + x.puan, 0);
  /** Bu şartla barış yapılırsa yazılacak puan; puan eksiye inmediği için kayıp eldeki puanı aşmaz. */
  const barisPuan = (id: string, o: string): number => {
    const yan = yanSavaslar(id), asil = barisHam(id, o) - yan.reduce((n, x) => n + x.puan, 0); let p = puan;
    // Savaşlar kayıttaki sırayla kapanır; önce gelen kayıp eldeki puanla sınırlanır, sonraki kazanç tam yazılır
    for (const k in s.wars) { const x = k === pairKey(ben, id) ? asil : yan.find((y) => k === pairKey(ben, y.id))?.puan ?? 0; p = Math.max(0, p + x); }
    return p - puan;
  };
  function barisHam(id: string, o: string): number {
    const w = s.wars[pairKey(ben, id)]; if (!w) return 0;
    const y = bizimPay(w), v0 = birakir(w), oran = gucOrani(s, ben, id, w);
    if (o === 'annex') return ilhakPuan(oran) + yanSavasPuan(id);
    if (o === 'vassal' || o === 'ortak' || o === 'bolge') { const p = paylasSart(id).find((x) => x.id === o)?.paylar?.find((x) => x.id === ben); if (p) return p.puan + yanSavasPuan(id); }
    if (o === 'vassal') return (y >= 35 ? carpili('savas', kazanHam(oran, y)) : 0) + odulKalan('u:' + id, carpili('uydu', zaferPuan(PUAN.uydu, oran))) + yanSavasPuan(id);
    const v = o !== 'whitePeace' || v0 < TOPRAK_ALT ? 0 : y > 0 ? carpili('toprakAl', gecerPay(id, ben, v0) - (w.pact?.lead === ben ? ortakPay(s, w.pact, id, gecerPay(id, ben, v0)) : 0)) : -gecerPay(ben, id, v0);
    return (y >= 35 ? carpili('savas', kazanHam(oran, y)) : y <= -35 ? kayipPuan(PUAN.savasKayip, oran) : 0) + v + yanSavasPuan(id);
  }
  /** Sezon biterken ordusu çökmüş rakiplerle masa açık kaldıysa en çok puan veren şartla kapanır; ödül yanmaz. */
  function masaKapat() {
    for (const w of warsOf(s, ben)) { const id = w.attacker === ben ? w.defender : w.attacker; if (bizimPay(w) < 100 || !s.wars[pairKey(ben, id)]) continue;
      const m = masa(id).filter((x) => x.olur && !x.ver).sort((a, b) => b.puan - a.puan)[0]; if (!m) continue;
      olaylar.push({ tur: 'bilgi', metin: tx`Sezon bitti, ${adi(id)} ile masa en çok puan veren şartla kapandı: ${m.ad}.`, ulke: id });
      barisYap(id, m.id as PeaceOptionId | 'ortak' | 'bolge', true); }
  }
  /** Gelen teklifin metni; barışta oyuncu neyi kabul ettiğini görür (cephe hattı yeni sınır olur). */
  function teklifMetni(p: { kind: string; from: string; summary: string }, kisa: boolean) {
    const metin = kisa ? kisalt(p.summary) : p.summary, w = p.kind === 'peace' ? s.wars[pairKey(ben, p.from)] : undefined;
    if (!w) return metin;
    const y = Math.round(bizimPay(w)), v = y < 0 ? gecerPay(ben, p.from, birakir(w)) : gecerPay(p.from, ben, birakir(w));
    return `${metin}. ${y > 0 && birakir(w) >= TOPRAK_ALT ? tx`Kabul edersen işgal ettiğin toprak (%${v}) sana geçer.` : y < 0 && birakir(w) >= TOPRAK_ALT ? tx`Kabul edersen topraklarının %${v} kadarı ona geçer.` : tx('Kabul edersen kimse toprak vermez.')}`;
  }
  let onizK = '', onizV: ReturnType<typeof ekonomiOnizleme> = null;
  let hesapKimin: GameState | null = null; // savaş hesabı durum değişmedikçe yeniden oynatılmaz
  const hesaplar = new Map<string, ReturnType<typeof savasHesap>>();
  /** Teklifi kabul etmenin getirisi: kesin puan ve anlaşmanın etkisi, karar verilmeden önce ekranda yazar. */
  function teklifKazanc(p: { kind: string; from: string; treatyType?: TreatyType }): { puan: number; kazanc: string } {
    if (p.kind === 'peace') return { puan: barisPuan(p.from, 'whitePeace'), kazanc: '' };
    if (p.kind === 'protect') return { puan: odulKalan('g:' + p.from, carpili('garanti', PUAN.garanti)), kazanc: tx('Saldırıya uğrarsa yanında olup olmayacağın sana sorulur.') };
    if (!p.treatyType) return { puan: 0, kazanc: '' };
    const k = anlasmaDegeri(s, ben, p.from, p.treatyType, PARA);
    return { puan: imzaPuan(p.from, p.treatyType), kazanc: `${k >= 0.1 ? tx`Sana günde +${num(k)} hazine` + '. ' : ''}${TREATY_SPECS[p.treatyType].summary}.` };
  }
  const hazineAktar = (id: string, n: number) => { const a = me(), b = s.countries[id]; s = { ...s, countries: { ...s.countries, [ben]: { ...a, treasury: a.treasury - PARA * n }, [id]: { ...b, treasury: b.treasury + PARA * n } } }; };
  const benimle_ = (f: () => void) => { kendiBarisim = true; try { return yap(f); } finally { kendiBarisim = false; } }; // oyuncunun kendi imzası
  const barisYap = (id: string, secim: PeaceOptionId | 'ortak' | 'bolge', hemen = false) => { const o = secim as PeaceOptionId; const m = masa(id).find((x) => x.id === o); if (!m?.olur) return false; const bol = m.paylar; if (bol && (secim === 'ortak' || secim === 'bolge') && !hemen && onayGerek(id)) return yap(() => { s = callTable(s, ben, id, secim); }); masaSarti = { id, o }; try { return benimle_(() => { if (m.pay?.hazine) hazineAktar(m.pay.id, m.pay.hazine); s = m.ver ? settlePeace(s, id, ben, o, true).state : bol ? settlePeace(s, ben, id, 'vassal', false, o === 'vassal' ? 'single' : secim === 'bolge' ? 'zones' : 'joint').state : settlePeace(s, ben, id, o).state; if (bol && o === 'vassal') for (const x of bol) if (x.id !== ben) s = buyShare(s, id, x.id, x.hazine * PARA); }); } finally { masaSarti = null; } };
  function hedef() { const t = PROFILLER[ben] ?? 'fatih', k = KARAKTER[t]; const simdi = { fatih: () => sayac.taviz ?? 0, kale: () => sayac.savunma + (sayac.caydirma ?? 0), tuccar: () => benimAnlasma(s, 'trade').length + benimAnlasma(s, 'investment').length, sanayici: () => guc(ben), mucit: () => sayac.teknoloji, diplomat: () => benimAnlasma(s, 'alliance').length, enerji: () => enerjiOrtakSayisi(s, ben), kurtarici: () => garantiler(s).length }[t](); return { ...k, tur: t, simdi: Math.min(k.kac, simdi), carpanAd: KARAKTER_CARPAN_AD[t] }; }
  const bolgeler = () => bolgelerDurum(s, ben);
  const duzen = () => duzenDurum(s, ben, bolgeler().hakimSayisi, duzenIlanGun, duzenZafer);
  function imza() {
    const c = me(), tanim = imzaHedefAl(ben), bg = bolgeler(), b = blocsOf(s, ben)[0];
    const simdi = c ? tanim.olc({
      s, ben, guc: guc(ben), ekonomi: Math.round((c.gdp / GSYIH) * 100), teknoloji: c.techs.length,
      hakimBolge: bg.hakimSayisi, gecitSayisi: denetlenenGecitler(s, ben).length, tavizSayisi: sayac.taviz ?? 0,
      uyduSayisi: uydular(s).length, ittifakSayisi: benimAnlasma(s, 'alliance').length, ticaretSayisi: benimAnlasma(s, 'trade').length,
      garantiSayisi: garantiler(s).length, yerliModelSayisi: Object.keys(s.customModels).filter(benimModel).length,
      enerjiOrtak: enerjiOrtakSayisi(s, ben), birlikUyeSayisi: b ? b.members.filter((m) => s.countries[m]).length : 0,
      istikrar: Math.round(c.stability), savunmaZaferi: sayac.savunma,
    }) : 0;
    return { ad: tanim.ad, hedef: tanim.hedef, kac: tanim.kac, simdi: Math.min(tanim.kac, Math.max(0, Math.round(simdi))), bitti: imzaBitti, puan: IMZA_PUAN };
  }
  const zirveUc = { ben, olay: (metin: string) => { olaylar.push({ tur: 'bilgi', metin, konu: 'zirve' }); }, odul: (n: number, metin: string) => { say('bolge', n, metin); } };
  const bolgeAdim = () => { if (!cok || cok.ev()) zirveAdim(s, ben, sezonD, { adi, koy: (x) => { s = x; }, olay: (metin) => olaylar.push({ tur: 'bilgi', metin, konu: 'zirve' }), odul: (n, metin) => say('bolge', n, metin) }, cok ? [zirveUc, ...cok.oteki().map((m) => m.zirveUc)] : undefined); };
  const zirve = () => zirveGorunum(s, ben, sezonD.zirve, adi, (n) => carpili('bolge', n));
  const bolge = (id: string) => bolgeSayfa({ s, ben, adi, carpili: (n) => carpili('bolge', n), ilkAlindi: oduller.has('b:' + id), zirve: zirve(), tesis: tesisBag, puan: bagPuan }, id);
  /** Bağ kurulunca hemen yazılacak puan. */
  const bagPuan = (u: string, tur: BagTur): number => (tur === 'elci' ? hakimEk(u, tur) : tur === 'garanti' ? odulKalan('g:' + u, carpili('garanti', PUAN.garanti)) + hakimEk(u, tur) : tur === 'tesis' ? odulKalan('f:' + u, carpili('tesis', TESIS_PUAN)) + hakimEk(u, tur) : tur === 'davet' ? carpili('birlik', PUAN.uye) + hakimEk(u, tur) : imzaPuan(u, tur as TreatyType));
  const tesisBag = (id: string) => ulkeFinansBag(s, ben, id, PARA)?.ortakTesis ?? null;
  if (anlik && !anlik.nufuz) { hakimBolgeler.clear(); for (const id of bolgeler().hakimIds) { hakimBolgeler.add(id); oduller.add('b:' + id); } }
  function bolgeVeDuzenKontrol() {
    if (!me()) return;
    const bg = bolgeler();
    const guncel = new Set(bg.hakimIds);
    for (const b of bg.liste) {
      if (b.hakim && !hakimBolgeler.has(b.id)) {
        if (!hakimBolgeler.size) sonBolgeGun = s.day; // günlük gelir ilk hâkimiyetten bir gün sonra başlar
        hakimBolgeler.add(b.id);
        if (oduller.has('b:' + b.id)) olaylar.push({ tur: 'iyi', metin: tx`${b.ad} bölgesinde hâkimiyeti geri aldın.` });
        else { oduller.add('b:' + b.id); say('bolge', b.yildiz * BOLGE_ILK, tx`${b.ad} bölgesinde hâkimiyet kurdun!`); }
      }
    }
    for (const eski of [...hakimBolgeler]) {
      if (!guncel.has(eski)) {
        hakimBolgeler.delete(eski);
        const ad = bg.liste.find((x) => x.id === eski)?.ad ?? eski;
        olaylar.push({ tur: 'kotu', metin: tx`${ad} bölgesindeki hâkimiyetin sona erdi.` });
      }
    }
    if (bg.toplamYildiz > 0 && s.day - sonBolgeGun >= BOLGE_GUN_PERİYOT) {
      sonBolgeGun = s.day;
      say('bolge', bg.toplamYildiz * BOLGE_GUNLUK, tx`Bölge hâkimiyeti geliri (${bg.hakimSayisi} bölge, ${bg.toplamYildiz} yıldız).`);
    }
    if (duzenIlanGun !== null && !duzenZafer) {
      const dz = duzenDurum(s, ben, bg.hakimSayisi, duzenIlanGun, duzenZafer);
      if (!dz.hazir) {
        duzenIlanGun = null;
        olaylar.push({ tur: 'kotu', metin: tx('Yeni Dünya Düzeni şartlarından biri bozuldu; ilan düştü.') });
      } else if (s.day - duzenIlanGun >= DUZEN_SURE) {
        duzenZafer = true;
        say('duzen', 600, tx('Yeni Dünya Düzeni kuruldu! Sezon zaferi senindir.'));
      }
    }
  }
  function duzenIlan() {
    const dz = duzen();
    if (!dz.hazir || duzenIlanGun !== null || duzenZafer || !me()) return false;
    duzenIlanGun = s.day;
    const c = me();
    s = { ...s, countries: { ...s.countries, [ben]: { ...c, threat: Math.min(100, (c.threat ?? 0) + 15) } } };
    olaylar.push({ tur: 'iyi', metin: tx`Yeni Dünya Düzeni ilan edildi! ${zaman(DUZEN_SURE)} boyunca şartları koru.` });
    return true;
  }

  // ---- Sıralama: bütün ülkeler, başlangıçta bir oyuncu ülkesi = 100
  let tabloG: GameState | null = null, tabloV: { id: string; ad: string; genel: number; ekonomi: number; askeri: number; teknoloji: number; diplomasi: number; istikrar: number; iliski: number; profil: boolean; sahip: number }[] = [];
  function tablo() {
    if (tabloG === s) return tabloV; tabloG = s; const say: Record<string, number> = {}, uy: Record<string, number> = {}, yap: Record<string, number> = {}, al: Record<string, number> = {};
    for (const k in s.treaties) { const t = s.treaties[k], n = t.type === 'alliance' ? 8 : 3; say[t.a] = (say[t.a] ?? 0) + n; say[t.b] = (say[t.b] ?? 0) + n; } for (const c of Object.values(s.countries)) if (c.overlordId) uy[c.overlordId] = (uy[c.overlordId] ?? 0) + 1; for (const k in s.sanctions) yap[s.sanctions[k].target] = (yap[s.sanctions[k].target] ?? 0) + 1; for (const k in s.annexed) if (!cihan.bagli[k]) al[s.annexed[k]] = (al[s.annexed[k]] ?? 0) + 1;
    return tabloV = Object.values(s.countries).map((c) => { const ekonomi = Math.round(c.gdp / GSYIH * 100), askeri = guc(c.id), teknoloji = 100 + 10 * c.techs.length, diplomasi = Math.max(0, Math.round(25 + (c.credibility ?? 75) + (say[c.id] ?? 0) + 10 * (uy[c.id] ?? 0) - 6 * (yap[c.id] ?? 0) - (c.threat ?? 0) / 2)); return { id: c.id, ad: adi(c.id), genel: Math.round((ekonomi + askeri + teknoloji + diplomasi) / 4), ekonomi, askeri, teknoloji, diplomasi, istikrar: Math.round(c.stability), iliski: c.id === ben ? 100 : Math.round(getRelation(s, ben, c.id)), profil: !!PROFILLER[c.id], sahip: (al[c.id] ?? 0) + (uy[c.id] ?? 0) }; });
  }
  const ALANLAR = ['genel', 'ekonomi', 'askeri', 'teknoloji', 'diplomasi', 'istikrar'] as const;
  function karne(id: string) { const T = tablo(), b = T.find((x) => x.id === id), n = T.find((x) => x.id === ben); return b ? ALANLAR.map((a) => ({ id: a, n: b[a], ben: n?.[a] ?? 0, sira: 1 + T.filter((x) => x[a] > b[a]).length })) : []; }

  // ---- Diplomasi: karşılıklı stratejik teklifler, savaşın yankısı, birlik
  type Istek = { id: string; kim: string; tur: 'satis' | 'takas' | 'ortak' | 'yaptirim' | 'koruma' | 'yardim' | 'silah' | 'ortakSaldiri' | 'kredi' | 'tedarik'; kol?: UnitType; adet?: number; hedef?: string; metin: string; karsilik: string; bedel: number; gelir?: number; neden?: string; son: number };
  let istekler: Istek[] = anlik?.istekler ? structuredClone(anlik.istekler) : [], istekNo = anlik?.istekNo ?? 0, zar = anlik?.zar ?? (tohum * 7919 + 17); const rast = () => { zar = (Math.imul(zar, 1664525) + 1013904223) >>> 0; return zar / 4294967296; };
  const sonIstek: Record<string, number> = anlik?.sonIstek ? { ...anlik.sonIstek } : {}, diplo = (n: number) => { const c = me(); if (c) s = { ...s, countries: { ...s.countries, [ben]: { ...c, diplomaticCapital: Math.max(0, Math.min(100, (c.diplomaticCapital ?? 0) + n)) } } }; };
  const gecerli = (i: Istek) => !!s.countries[i.kim] && !isAtWar(s, ben, i.kim) && (!i.hedef || (!!s.countries[i.hedef] && isAtWar(s, ben, i.hedef) === (i.tur === 'tedarik'))) && !((i.tur === 'silah' || i.tur === 'satis') && !warsOf(s, i.kim).length) && !(i.tur === 'satis' && s.countries[i.kim].treasury < PARA * (i.gelir ?? 0)) && !(i.tur === 'yaptirim' && isSanctioning(s, ben, i.hedef!)) && !(i.tur === 'koruma' && isGuaranteeing(s, ben, i.kim)) && !(i.tur === 'tedarik' && (!warsOf(s, ben).length || s.countries[i.kim].forces[i.kol!] < 3 * i.adet!)) && !(i.tur === 'kredi' && s.countries[i.kim].treasury < PARA * 2 * (i.gelir ?? 0)) && !(i.tur === 'ortakSaldiri' && (!!canDeclareWar(s, i.kim, i.hedef!) || !!canDeclareWar(s, ben, i.hedef!)));
  const KREDI = 'kredi', TAKAS = 'takas', ORTAK_YATIRIM = 'ortak', KREDI_PARA = 25, KREDI_TAKSIT = 2, KREDI_GUN = 360, TAKAS_GUNLUK = 1, TAKAS_GUN = 288, ORTAK_BEDEL = 8, ORTAK_GUNLUK = 1.5, TEDARIK_BEDEL = 12;
  function istekGun() {
    const cBen = me(); if (!cBen) return;
    // Süresi dolan rutin teklifler ilişki cezası kesmeden sessizce gündemden kalkar
    for (const i of [...istekler]) {
      if (!gecerli(i) || s.day >= i.son) istekler = istekler.filter((x) => x !== i);
    }
    if (s.day < 20 || s.day % 45 !== 0 || istekler.length >= 1) return;
    const ticOrtak = new Set(benimAnlasma(s).map((t) => (t.a === ben ? t.b : t.a)));
    const K = [...new Set([...(s.neighbors[ben] ?? []), ...ticOrtak, ...Object.keys(PROFILLER)])].filter(
      (x) => x !== ben && s.countries[x] && !isAtWar(s, ben, x) && !isSanctioning(s, ben, x) && !isSanctioning(s, x, ben) && getRelation(s, ben, x) >= 5 && s.countries[x].overlordId !== ben && (sonIstek[x] ?? -999) < s.day - 180,
    );
    if (!K.length) return;
    // Her teklifin bir ağırlığı var: önce senin derdine, sonra karşı ülkenin ihtiyacına bakılır. Kasan, savaşın ya da istikrarın kaldırmıyorsa teklif gelmez
    const L: (Omit<Istek, 'id' | 'son'> & { onem: number })[] = [];
    const kasa = Math.round(cBen.treasury / PARA), savasim = warsOf(s, ben), rahat = savasim.length < 2 && cBen.stability >= 35, krediVar = s.activeEvents.some((e) => e.countryId === ben && e.label === KREDI && e.end > s.day);
    const karsi = savasim.map((w) => (w.attacker === ben ? w.defender : w.attacker)).filter((d) => s.countries[d]).sort((a, b) => cepheGuc(a) - guc(a) - cepheGuc(b) + guc(b));
    for (const k of K) {
      const ck = s.countries[k], rel = getRelation(s, ben, k), kKasa = ck.treasury / PARA;
      // Savaştayken: düşmanınla arası kötü olan ülke, kendi ordusundan birlik satar
      const d0 = karsi.find((d) => d !== k && !hasTreaty(s, k, d, 'alliance') && getRelation(s, k, d) < -15 && getRelation(s, k, d) < rel);
      if (d0 && !isAtWar(s, k, d0) && kasa >= TEDARIK_BEDEL) {
        const b = { ben, birimGuc: gucBirim, gucu: (y: GameState) => gucOf(y, ben) }, q = enIyiKol(s, b, k, 9);
        if (q.g >= 3) L.push({ kim: k, tur: 'tedarik', hedef: d0, bedel: TEDARIK_BEDEL, kol: q.u, adet: q.adet, onem: 70 + (cepheGuc(d0) < guc(d0) ? 20 : 0), neden: tx`${adi(d0)} cephesinde gücün ${cepheGuc(d0)}, onun toplam gücü ${guc(d0)}`, metin: tx`${adi(d0)} ile arası kötü. Sana kendi ordusundan hazır birlik satmayı öneriyor.`, karsilik: '' });
      }
      // Kasa boşken: parası olan dost ülke borç verir, günlük taksitle geri alır
      if (!krediVar && kasa < 15 && rel >= 15 && kKasa >= 3 * KREDI_PARA) L.push({ kim: k, tur: 'kredi', bedel: 0, gelir: KREDI_PARA, onem: 75 + Math.min(10, rel / 10), neden: tx`Kasanda ${kasa} hazine kaldı`, metin: tx('Kasanı rahatlatacak bir kredi öneriyor. Parayı hemen verir, günlük taksitle geri alır.'), karsilik: '' });
      const w = warsOf(s, k)[0];
      if (w && kKasa >= 24 && (hasResource(cBen, 'industry') || hasResource(cBen, 'tech') || guc(ben) >= 75)) {
        const d = w.attacker === k ? w.defender : w.attacker;
        if (!hasTreaty(s, ben, d, 'alliance') && !isAtWar(s, ben, d)) L.push({ kim: k, tur: 'satis', hedef: d, bedel: 0, gelir: Math.min(22, Math.max(12, Math.round(14 + Math.min(8, ck.gdp / Math.max(1, GSYIH) * 4)))), onem: 35 + (kasa < 30 ? 25 : 0), neden: tx`${adi(d)} ile savaşta, güç ${guc(k)} karşı ${guc(d)}`, metin: tx`${adi(d)} cephesi için senden ücretli savunma paketi satın almak istiyor.`, karsilik: '' });
      }
      const benAl = s.trade ? supplyRows(s, ben).some((r) => r.suppliers.some((x) => x.id === k && x.need >= 0.08)) : false;
      const oAl = s.trade ? supplyRows(s, k).some((r) => r.suppliers.some((x) => x.id === ben && x.need >= 0.08)) : false;
      if ((benAl || oAl || hasTreaty(s, ben, k, 'trade')) && rel >= 12) L.push({ kim: k, tur: 'takas', bedel: 0, onem: 30 + (kasa < 40 ? 15 : 0) + (benAl && oAl ? 5 : 0), neden: benAl && oAl ? tx('Birbirinizden mal alıyorsunuz') : oAl ? tx('Ülkenden yüksek hacimli alım yapıyor') : benAl ? tx('Kritik tedarik ortağın') : tx('Ticaret anlaşmanız var'), metin: tx('Karşılıklı gümrük kolaylığı öneriyor. İki ülke de kazanır.'), karsilik: '' });
      if (rel >= 22 && kasa >= 3 * ORTAK_BEDEL && savasim.length < 2 && (hasResource(ck, 'tech') || hasResource(ck, 'industry'))) {
        const ar = cBen.research[0];
        L.push({ kim: k, tur: 'ortak', bedel: ORTAK_BEDEL, onem: 30 + (ar ? 10 : 0), neden: ar ? tx`${TECHS[ar.techId].name} araştırman sürüyor` : tx('Ortak sanayi ve teknoloji kapasitesi'), metin: ar ? tx`${TECHS[ar.techId].name} alanında ortak Ar-Ge fonu kurmayı teklif ediyor.` : tx('Ortak sanayi ve üretim hattı yatırımı öneriyor.'), karsilik: '' });
      }
      const dus = [...(s.neighbors[k] ?? [])]
        .filter((d) => d !== ben && d !== 'CYN' && s.countries[d] && getRelation(s, k, d) < -40 && (getRelation(s, ben, d) < 0 || (s.countries[d].threat ?? 0) >= 35) && !isSanctioning(s, ben, d) && !hasTreaty(s, ben, d, 'alliance') && !isAtWar(s, ben, d))
        .sort((a, b) => getRelation(s, k, a) - getRelation(s, k, b))[0];
      if (dus && rel >= 15 && rahat) L.push({ kim: k, tur: 'yaptirim', hedef: dus, bedel: 0, onem: 25 + ((s.countries[dus].threat ?? 0) >= 35 ? 15 : 0), neden: tx`${adi(dus)} ile ilişkin ${Math.round(getRelation(s, ben, dus))}, onun ${Math.round(getRelation(s, k, dus))}`, metin: tx`Ortak risk oluşturan ${adi(dus)} ülkesine karşı koordineli yaptırım çağrısı yapıyor.`, karsilik: '' });
      const buyuk = [...(s.neighbors[k] ?? [])].filter((d) => d !== ben && s.countries[d] && getRelation(s, k, d) < -35 && guc(d) > guc(k) * 1.4)[0];
      if (buyuk && rel >= 15 && rahat && !savasim.length && guc(ben) >= guc(k) * 1.15 && !isGuaranteeing(s, ben, k)) L.push({ kim: k, tur: 'koruma', bedel: 0, onem: 30, neden: tx`${adi(buyuk)} gücü ${guc(buyuk)}, onunki ${guc(k)}`, metin: tx`${adi(buyuk)} baskısına karşı güvenlik güvenceni talep ediyor.`, karsilik: '' });
    }
    // Aynı tür teklif beş gün içinde yinelenirse geriye düşer; eşitlikte tohumlu çekiliş
    const P = L.map((x) => ({ x, n: x.onem - ((sonIstek['#' + x.tur] ?? -999) > s.day - 120 ? 30 : 0) + rast() * 12 })).sort((a, b) => b.n - a.n)[0];
    if (!P || P.n < 20) return;
    const { onem: _, ...i } = P.x; sonIstek[i.kim] = s.day; sonIstek['#' + i.tur] = s.day;
    istekler.push({ ...i, id: 'i' + ++istekNo, son: s.day + 35 });
    olaylar.push({ tur: 'bilgi', metin: tx`${adi(i.kim)} stratejik bir teklif iletti.`, ulke: i.kim });
  }
  const isaretli = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
  const odeyebilir = (n: number) => armsMoney(me()) >= PARA * n && me().treasury >= PARA * n;
  /** Süren bir anlaşmanın günlük hazine payı (günde `n` hazine, `gun` adım). */
  const akis = (x: GameState, id: string, n: number, gun: number, label: string): GameState => (x.countries[id] ? { ...x, activeEvents: [...x.activeEvents, { kind: 'diplomaticSummit', countryId: id, start: x.day, end: x.day + gun, growth: 0, stability: 0, income: (n * PARA) / 24, label }] } : x);
  const kasaEkle = (x: GameState, id: string, n: number): GameState => { const c = x.countries[id]; return { ...x, countries: { ...x.countries, [id]: { ...c, treasury: Math.max(0, c.treasury + n * PARA) } } }; };
  const ISTEK_REL: Record<Istek['tur'], number> = { satis: 12, takas: 10, ortak: 14, yaptirim: 16, koruma: 15, yardim: 12, silah: 14, ortakSaldiri: 5, kredi: 6, tedarik: 8 };
  const ISTEK_DIP: Record<Istek['tur'], number> = { satis: 4, takas: 6, ortak: 8, yaptirim: 10, koruma: 12, yardim: 4, silah: 4, ortakSaldiri: 0, kredi: 0, tedarik: 0 };
  /** Teklifin dünyadaki sonucu. Pencere de kabul de bunu işletir: yazan neyse olan odur. */
  function istekUygula(x: GameState, i: Istek, evet: boolean): GameState {
    // Rutin teklifleri reddetmek ilişkiyi bozmaz; yalnızca müttefikin koruma talebi hafif soğutur
    if (!evet) return i.tur === 'koruma' && hasTreaty(x, ben, i.kim, 'alliance') ? adjustRelation(x, ben, i.kim, -3) : x;
    if (i.bedel) x = kasaEkle(kasaEkle(x, ben, -i.bedel), i.kim, i.bedel);
    if (i.gelir) x = kasaEkle(kasaEkle(x, ben, i.gelir), i.kim, -i.gelir); // para karşı ülkenin kasasından çıkar
    if (i.tur === 'kredi') x = akis(akis(x, ben, -KREDI_TAKSIT, KREDI_GUN, KREDI), i.kim, KREDI_TAKSIT, KREDI_GUN, KREDI);
    if (i.tur === 'tedarik') { x = birlikVer(x, i.kim, ben, i.kol!, i.adet!); x = adjustRelation(x, i.kim, i.hedef!, -10); }
    if (i.tur === 'takas') x = akis(akis(x, ben, TAKAS_GUNLUK, TAKAS_GUN, TAKAS), i.kim, TAKAS_GUNLUK, TAKAS_GUN, TAKAS);
    if (i.tur === 'ortak') {
      const a = x.countries[ben], r0 = a.research[0];
      x = r0 ? { ...x, countries: { ...x.countries, [ben]: { ...a, research: [{ ...r0, progress: Math.min(r0.cost, r0.progress + r0.cost * 0.2) }, ...a.research.slice(1)] } } } : akis(x, ben, ORTAK_GUNLUK, TAKAS_GUN, ORTAK_YATIRIM);
    }
    if (i.tur === 'satis' || i.tur === 'silah') x = recordTrade(x, { buyer: i.kim, seller: ben, kind: 'supply', price: PARA * (i.gelir ?? 0) });
    if (i.tur === 'yaptirim') x = imposeSanction(x, ben, i.hedef!);
    if (i.tur === 'ortakSaldiri') { x = declareWar(x, i.kim, i.hedef!, false, true); if (isAtWar(x, i.kim, i.hedef!)) x = joinAttack(x, i.kim, ben, i.hedef!, 'land'); }
    if (i.tur === 'koruma') x = grantGuarantee(x, ben, i.kim); // istenen koruma diplomasi harcatmaz
    if (i.hedef && (i.tur === 'satis' || i.tur === 'silah')) x = adjustRelation(x, ben, i.hedef, i.tur === 'satis' ? -8 : -10);
    x = adjustRelation(x, ben, i.kim, ISTEK_REL[i.tur]);
    const c = x.countries[ben]; return { ...x, countries: { ...x.countries, [ben]: { ...c, diplomaticCapital: Math.max(0, Math.min(100, (c.diplomaticCapital ?? 0) + ISTEK_DIP[i.tur])) } } };
  }
  const gucOf = (x: GameState, id: string) => Math.round((strength(x.countries[id], x.customModels) / TEMEL) * 100);
  const oku = (o: GameState, y: GameState): Sonuc => sonucOku(o, y, ben, adi, gucOf);
  let istekOnG: GameState | null = null; const istekOnV = new Map<string, Sonuc>();
  /** Kabulün önceden yazılan sonucu; sayılarla anlatılamayan kazanç ek satırdadır. */
  function istekOn(i: Istek): Sonuc & { ek: string } {
    if (istekOnG !== s) { istekOnG = s; istekOnV.clear(); }
    if (!istekOnV.has(i.id)) istekOnV.set(i.id, gecerli(i) ? oku(s, istekUygula(s, i, true)) : { etki: [], suren: [], sonra: [], savas: [] });
    const r0 = i.tur === 'ortak' ? me()?.research[0] : undefined;
    return { ...istekOnV.get(i.id)!, ek: r0 ? tx`${TECHS[r0.techId].name} araştırması %20 ilerler` : i.tur === 'yaptirim' ? tx`${adi(i.hedef!)} ülkesine yaptırım uygularsın` : i.tur === 'koruma' ? tx`${adi(i.kim)} saldırıya uğrarsa seni savunmaya çağırır` : i.tur === 'tedarik' ? i.kol === 'infantry' ? tx`${num(i.adet!)} asker orduna katılır` : i.kol === 'armor' ? tx`${num(i.adet!)} zırhlı araç orduna katılır` : tx`${num(i.adet!)} insansız sistem orduna katılır` : '' };
  }
  // ---- Karar kaydı: verilen her kararın öncesi, sonrası, süren etkisi ve sonradan gelen sonucu
  let kararlar: KararKaydi[] = anlik?.kararlar ? structuredClone(anlik.kararlar) : [];
  const kararYaz = (o: GameState, ad: string, secim: string, ulke: string, n: number): Sonuc | null => {
    const x = oku(o, s); if (!x.etki.length && !x.suren.length && !x.sonra.length && !x.savas.length) return null;
    kararlar = [{ ...x, id: (kararlar[0]?.id ?? 0) + 1, gun: s.day, ad, secim, ulke, puan: n }, ...kararlar].slice(0, KAYIT_EN); return x;
  };
  /** Günü gelen sonuç, hangi karardan doğduğuyla duyurulur. */
  function kararGun() {
    for (const k of kararlar) for (const b of k.sonra) if (!b.oldu && b.gun <= s.day) { b.oldu = true; olaylar.push({ tur: 'kotu', metin: tx`${k.ad} kararının sonucu geldi. ${b.ad}: ${b.metin}`, konu: 'karar' }); }
  }
  const kararKaydi = () => kararlar.map((k) => ({ ...k, yeni: k.gun === s.day, gunNo: gunNo(k.gun), suren: k.suren.map((x) => ({ ...x, kalan: Math.max(0, Math.min(SEZON_ADIM, x.son) - s.day) })), sonra: k.sonra.map((x) => ({ ...x, kalan: Math.max(0, x.gun - s.day) })) }));
  function istekYanit(id: string, evet: boolean) {
    const i = istekler.find((x) => x.id === id); if (!i || !gecerli(i) || (evet && i.bedel && !odeyebilir(i.bedel))) return false;
    const o = s; istekler = istekler.filter((x) => x !== i); yap(() => { s = istekUygula(s, i, evet); });
    if (evet) { const x = kararYaz(o, tx`${adi(i.kim)} teklifi`, tx('Kabul ettin'), i.kim, carpili('istek', PUAN.istek)); say('istek', PUAN.istek, tx`${adi(i.kim)} teklifini kabul ettin. ${x ? sonucKisa(x) : ''}`, i.kim); }
    return true;
  }
  /** Bir ülkeye saldırınca düşmanları sana yaklaşır; dostlarının tepkisi ayrıca hesaplanır (dunyatepki). */
  const yanki = (id: string) => Object.keys(s.countries).filter((x) => x !== ben && x !== id && !isAtWar(s, ben, x) && getRelation(s, id, x) <= -45).map((x) => ({ id: x, ad: adi(x), n: 8 })).sort((a, b) => guc(b.id) - guc(a.id));
  const savasBasla = (id: string) => { const Y = yanki(id), k = pairKey(ben, id); if (s.wars[k]) return; const n = declareWar(s, ben, id); if (!n.wars[k]) { if (cok && n.warNotices !== s.warNotices) { s = n; olaylar.push({ tur: 'bilgi', metin: tx`${adi(id)} ülkesine savaş duyurusu yaptın: ${zaman(NOTICE_DAYS)} sonra başlar.`, ulke: id }); } return; } s = n; for (const y of Y) s = adjustRelation(s, ben, y.id, y.n); tepkiBaski(id, 'savas'); };
  function savasAc(id: string) { return yap(() => savasBasla(id)); }
  // ---- Müttefikleri savaşa çağırma: kimin geleceği, ne istediği ve sonuç baştan yazılıdır; gelen, savaşla aynı anda girer
  const CAGRI = ORTAK_DIPLO, ORTAKLAR = () => sezonD.ortaklar ?? [];
  const muttefiklerim = () => [...new Set([...benimAnlasma(s, 'alliance').map((t) => (t.a === ben ? t.b : t.a)), ...blocsOf(s, ben).flatMap((b) => b.members)])].filter((m) => m !== ben && s.countries[m]);
  const cagriBekler = (m: string, d: string) => { const k = s.seats?.[m]; return !!k && [k.pendingWarCall, ...(k.warCallQueue ?? [])].some((c) => c?.offensive && c.allyId === ben && c.attackerId === d); };
  function cagirDurum(m: string, d: string, savunan = savunanGuc(s, guc, ben, d)) {
    const e = canDeclareWar(s, m, d), eo = e ? original(e) : '', insan = isHuman(s, m);
    const engel = isAtWar(s, m, d) ? tx('zaten savaşta') : cagriBekler(m, d) ? tx('yanıtı bekleniyor') : sozu(s, m, d) ? tx('onunla da anlaşması var') : !e ? '' : /sınır/i.test(eo) ? tx('oraya ulaşamıyor') : /ateşkes/i.test(eo) ? tx('ateşkesi var') : tx('savaş açamıyor');
    const L = engel ? null : secenekler(s, guc, ben, m, d, PARA, savunan, ORTAKLAR(), odeyebilir);
    // Oyuncunun kararını kural vermez: kendisine sorulur, karşılığı da kendi değerlendirir
    const secenek = !L ? [] : insan ? L.secenek.filter((x) => x.bedel === 'yok').map((x) => ({ ...x, olur: true, eksik: 0, engel: '' })) : L.secenek;
    return { insan, engel, secenek, oneri: insan ? ('yok' as const) : (L?.oneri ?? '') };
  }
  /** Savaş açmadan önceki (ya da süren savaştaki) hesap: güçler, puan ve çağrılabilecek müttefikler. */
  function savasHazirlik(d: string) {
    if (!me() || !s.countries[d] || d === ben) return null;
    const w = s.wars[pairKey(ben, d)], e = w ? null : canDeclareWar(s, ben, d), bekler = !w && !!s.warNotices?.some((n) => n.attacker === ben && n.defender === d), savunan = savunanGuc(s, guc, ben, d), oz = (id: string) => strength(s.countries[id], s.customModels);
    const st = w ? (w.attacker === ben ? w.stake : w.stake && { a: w.stake.d, d: w.stake.a }) ?? { a: oz(ben), d: oz(d) } : { a: oz(ben), d: defenceStake(s, d, joinersOf(s, ben, d).joins) };
    const biten = w || e ? 0 : kopan(settleTies(declareWar(s, ben, d, false, true))).puan, L = muttefiklerim().filter((m) => m !== d), yaninda = L.filter((m) => isAtWar(s, m, d));
    const hesap = (ids: readonly string[]) => { const oran = st.d / Math.max(1, st.a + ids.reduce((n, m) => n + oz(m), 0)); return { saldiran: guc(ben) + [...yaninda, ...ids].reduce((n, m) => n + guc(m), 0), zafer: carpili('savas', kazanHam(oran, 35)), kayip: -Math.min(puan, Math.abs(kayipPuan(PUAN.savasKayip, oran))) }; };
    return { hedef: d, ad: adi(d), savasta: !!w, engel: e ?? (bekler ? tx('Savaş duyurun yapıldı, günü gelince başlar') : ''), duyuru: !w && needsConsent(s, ben, d) ? NOTICE_DAYS : 0, savunan, biten, bedel: CAGRI, diplomasi: Math.floor(me().diplomaticCapital ?? 0), toprakVerildi: w?.pact?.lead === ben && w.pact.pay === 'land', hesap,
      yaninda: yaninda.map((m) => ({ id: m, ad: adi(m), guc: guc(m) })), muttefikler: L.filter((m) => !yaninda.includes(m)).map((m) => ({ id: m, ad: adi(m), guc: guc(m), ...cagirDurum(m, d, savunan) })).sort((x, y) => +!!x.engel - +!!y.engel || y.guc - x.guc || (x.id < y.id ? -1 : 1)) };
  }
  /** Savaşı açar ve seçilen müttefikleri aynı anda yanına alır; savaş sürüyorsa yalnız çağırır. `L`: "ülke:bedel". */
  function savasCagir(d: string, L: readonly string[] = []) {
    const H = savasHazirlik(d), hata = (neden: string) => ({ ok: false, neden, metin: '' });
    if (!H || H.engel) return hata(H?.engel || tx('Bu ülke haritada değil'));
    const C = [...new Map(L.map((x) => x.split(':') as [string, Bedel])).entries()].map(([id, bedel]) => ({ id, bedel, m: H.muttefikler.find((x) => x.id === id), x: H.muttefikler.find((x) => x.id === id)?.secenek.find((x) => x.bedel === bedel) }));
    for (const c of C) if (!c.m || c.m.engel || !c.x || !c.x.olur || c.x.engel) return hata(tx`${adi(c.id)} şu an çağrılamaz`);
    if (H.savasta && !C.length) return hata(tx('Çağıracak ülke seç'));
    const dip = C.length * CAGRI, hz = C.reduce((n, c) => n + c.x!.hazine, 0);
    if (dip > H.diplomasi) return hata(tx`${dip} diplomasi gerek`);
    if (hz && !odeyebilir(hz)) return hata(tx`${hz} hazine gerek`);
    if (C.filter((c) => c.bedel === 'toprak').length + Number(H.toprakVerildi) > 1) return hata(tx('Toprak sözü tek ülkeye verilir'));
    const o = s; yap(() => {
      if (!H.savasta) savasBasla(d); const acik = isAtWar(s, ben, d); if (!C.length || (!acik && s === o)) return;
      diplo(-dip); for (const c of C) { if (c.x!.hazine) hazineAktar(c.id, c.x!.hazine); (sezonD.ortaklar ??= []).push(c.id); }
      if (acik) for (const c of C) s = bringAlly(s, ben, c.id, d, bedelPay(c.bedel));
      else s = { ...s, warNotices: s.warNotices!.map((n) => (n.attacker === ben && n.defender === d ? { ...n, calls: C.map((c) => ({ id: c.id, pay: bedelPay(c.bedel) })) } : n)) };
    });
    if (s === o) return hata(tx('Savaş açılamadı'));
    const gelen = C.filter((c) => !c.m!.insan).map((c) => adi(c.id)), sorulan = C.filter((c) => c.m!.insan).map((c) => adi(c.id));
    return { ok: true, neden: '', metin: [gelen.length ? (H.duyuru ? tx`${gelen.join(', ')} savaş başlayınca yanında olacak.` : tx`${gelen.join(', ')} yanında savaşa girdi.`) : '', sorulan.length ? tx`${sorulan.join(', ')} oyuncusuna çağrın gitti.` : ''].filter(Boolean).join(' ') };
  }
  // ---- İşgal altındaki ülke: ne olacağı, ne zaman olacağı ve çıkış yolları açıkça yazar
  function zorDurum() {
    if (!me()) return null;
    const L = warsOf(s, ben).filter((w) => bizimPay(w) <= -SURRENDER_FRONT).map((w) => {
      const id = w.attacker === ben ? w.defender : w.attacker, side = willSide(w, ben), n = willOf(w, side), gun = willDaily(s, w, side), M = masa(id).filter((x) => x.ver && x.olur), H = savasHazirlik(id);
      return { id, ad: adi(id), savunan: w.defender === ben && !w.allyOf, pay: Math.round(-bizimPay(w)), irade: Math.round(n), dayatma: n <= WILL_GATE.reparations ? 0 : gun < -0.05 ? Math.ceil(((n - WILL_GATE.reparations) / -gun) * 24) : null, esik: WILL_GATE.reparations, bm: ceasefireCall(s, ben, id) > 0, dunya: !!w.world, sart: M.map((x) => ({ ad: x.ad, puan: x.puan })), cagri: H?.muttefikler.filter((m) => !m.engel && m.secenek.some((x) => x.olur && !x.engel)).length ?? 0, gelecek: w.defender === ben && !w.allyOf ? joinersOf(s, id, ben, false, true).joins.filter((m) => !w.rescue?.includes(m)).map(adi) : [], yardim: Object.values(s.wars).filter((x) => x.attacker === id && x.allyOf === ben).map((x) => adi(x.defender)) };
    }).sort((a, b) => b.pay - a.pay || (a.id < b.id ? -1 : 1));
    return L.length ? { cephe: L, kalan: Math.max(0, SEZON_ADIM - s.day), kurtarma: RESCUE_FRONT, dunyaEsik: WORLD_FRONT } : null;
  }
  const banaPlan = () => (s.plannedAttacks ?? []).filter((p) => p.pact && !p.pact.split && p.target === ben);
  const ayirDurum = (p: PlannedAttack) => { const a = ayirSonuc(s, guc, p, PARA), id = p.pact!.ally; return { id, ad: adi(id), hazine: a.hazine, diplomasi: a.diplomasi, olur: a.olur, engel: !a.olur ? tx`Ayrılmaz: ${a.direnir} puan fazlası var` : (me()?.diplomaticCapital ?? 0) < a.diplomasi ? tx`${a.diplomasi} diplomasi gerek` : !odeyebilir(a.hazine) ? tx`${a.hazine} hazine gerek` : '' }; };
  const ortakTehdit = () => banaPlan().map((p) => ({ by: p.by.map((x) => ({ id: x, ad: adi(x), guc: guc(x) })), kalan: Math.max(0, p.day - s.day), saldiran: p.by.reduce((n, x) => n + guc(x), 0), savunan: savunanGuc(s, guc, p.by[0], ben), gereken: vazgecme(p.by.reduce((n, x) => n + guc(x), 0)) + 1, caydirPuan: carpili('caydir', 60), ayir: [ayirDurum(p)] }));
  function ortakAyir(m: string) {
    const p = banaPlan().find((x) => x.pact!.ally === m), a = p && ayirDurum(p); if (!p || !a || a.engel) return { ok: false, neden: a?.engel ?? tx('Bu plan artık yok'), metin: '' };
    yap(() => { diplo(-a.diplomasi); hazineAktar(m, a.hazine); s = ayir(s, p); });
    return { ok: true, neden: '', metin: tx`${adi(m)} saldırıdan çekildi. ${adi(p.pact!.lead)} yalnız kaldı.` };
  }
  const planlar = () => (s.plannedAttacks ?? []).filter((p) => p.by.length && s.countries[p.target]).map((p) => ({ by: [...p.by], hedef: p.target, kalan: Math.max(0, p.day - s.day), benim: p.by.includes(ben), bana: p.target === ben, ortak: !!p.pact && !p.pact.split }));
  const kiskac = () => [...pincers(s)].map(([hedef, by]) => ({ hedef, by, benim: by.includes(ben), bana: hedef === ben, kayip: Math.round((1 - PINCER_MULT) * 100) }));
  const birligim = () => blocsOf(s, ben)[0] ?? null;
  /** Bugün kabul edilecek ekonomik anlaşmalar; hesap günde bir kez yapılır. */
  let firsat: { iz: string; L: ReturnType<typeof hazirAnlasmalar> } = { iz: '', L: [] };
  const firsatlar = () => {
    const iz = `${s.day}|${Object.keys(s.treaties).length}|${Math.floor(me()?.diplomaticCapital ?? 0)}`;
    if (firsat.iz !== iz) firsat = { iz, L: hazirAnlasmalar(s, ben, new Set([...(s.neighbors[ben] ?? []), ...Object.keys(PROFILLER)]), PARA) };
    return firsat.L.map((f) => ({ ...f, ad: adi(f.id), turAd: TREATY_NAMES[f.tur] }));
  };
  function diplomasi() {
    const c = me(), A = benimAnlasma(s).map((t) => ({ ulke: t.a === ben ? t.b : t.a, ad: TREATY_NAMES[t.type], tur: t.type })), gr: Record<string, { id: string; ad: string; tur: string[] }> = {}; for (const a of A) (gr[a.ulke] ??= { id: a.ulke, ad: adi(a.ulke), tur: [] }).tur.push(a.ad); const b = birligim(), diger = Object.keys(s.countries).filter((x) => x !== ben), sav = warsOf(s, ben).map((w) => (w.attacker === ben ? w.defender : w.attacker));
    const benimle = (id: string) => ({ id, ad: adi(id), n: Math.round(getRelation(s, ben, id)), guc: guc(id) }), yakin = new Set([...(s.neighbors[ben] ?? []), ...Object.keys(PROFILLER), ...A.map((a) => a.ulke)]);
    return { diplomasi: Math.floor(c?.diplomaticCapital ?? 0), itibar: Math.round(c?.credibility ?? 75), tehdit: Math.round(c?.threat ?? 0), elciler: envoysOf(s, ben).map((e) => ({ ...benimle(e.to), gun: s.day - e.since })), elciYuva: MAX_ENVOYS, firsatlar: firsatlar(), istekler: istekler.map((i) => ({ ...i, ...istekEk(i), ad: adi(i.kim), n: Math.round(getRelation(s, ben, i.kim)), guc: guc(i.kim), kalan: Math.max(1, i.son - s.day), engel: i.bedel && !odeyebilir(i.bedel) ? tx`${i.bedel} hazine gerek` : '' })), teklifler: s.incomingProposals.map((p) => ({ id: p.id, kim: p.from, tur: p.kind, anlasma: p.treatyType ?? null, ad: adi(p.from), n: Math.round(getRelation(s, ben, p.from)), guc: guc(p.from), kalan: Math.max(1, p.expiresDay - s.day), metin: teklifMetni(p, true), ...teklifKazanc(p) })), anlasmalar: Object.values(gr).sort((x, y) => y.tur.length - x.tur.length),
      iliskiler: diger.filter((x) => yakin.has(x) || Math.abs(getRelation(s, ben, x)) >= 40).map(benimle).sort((x, y) => x.n - y.n), birlik: b ? { id: b.id, ad: b.name, tur: b.kind, lider: b.leaderId === ben, uyeler: b.members.filter((m) => m !== ben && s.countries[m]).map(benimle), aday: b.leaderId === ben ? diger.filter((x) => !b.members.includes(x) && yakin.has(x) && evaluateInviteToBloc(s, ben, x, b.id).accepted).map(benimle).sort((x, y) => y.guc - x.guc).slice(0, 5) : [], davetBedel: capitalCostFor(s, 'inviteBloc') } : null, birlikEngel: b ? '' : canCreateBloc(s, ben) ?? '', birlikBedel: capitalCostFor(s, 'createBloc'),
      cagri: sav.map((d) => { const H = savasHazirlik(d)!; return { dusman: d, ad: adi(d), yaninda: H.yaninda.length, hazir: H.muttefikler.filter((m) => !m.engel && m.secenek.some((x) => x.olur)).length, muttefik: H.muttefikler.length }; }), cagriBedel: CAGRI };
  }

  /** Barışta gerçekten bırakılacak toprak: cephe kadar, ama yalnız yitiren tarafın iradesi kırıldıkça. */
  const birakir = (w: War): number => Math.round(Math.min(TOPRAK_EN, Math.abs(w.control)) * yields(willOf(w, w.control >= 0 ? 'd' : 'a')));
  const bizimPay = (w: { attacker: string; control: number }) => (w.attacker === ben ? 1 : -1) * w.control;
  function savaslar() { return Object.entries(s.wars).map(([k, w]) => { const b = w.lastBreakdown, a = groupsOf(s, ben).filter((g) => g.assignedTo === (w.attacker === ben ? w.defender : w.attacker)); const T = TEMEL / 100; const kapi = (marchRoute(s, w.attacker, w.defender) ?? []).at(-1) ?? ''; return { k, a: w.attacker, b: w.defender, kapi, kontrol: w.control, deniz: w.kind === 'naval', benim: w.attacker === ben || w.defender === ben, ag: b ? Math.round(b.attackerPower / T) : 0, bg: b ? Math.round(b.defenderPower / T) : 0, gunluk: b?.dailyDelta ?? 0, ordu: a.length, hedefler: hedefIsaret(s, w) }; }); }
  const cepheGuc = (id: string) => Math.round(groupsOf(s, ben).filter((g) => g.assignedTo === id).reduce((n, g) => n + groupPower(me(), g, s.customModels), 0) / TEMEL * 100);
  /** Benim cephelerim, en zor durumdaki önce. o: düşmanın cephedeki gücü; ilk gün henüz çarpışma yoksa toplam gücü (tahmin). */
  function cepheler() {
    return !me() ? [] : warsOf(s, ben).map((w) => {
      const a = w.attacker === ben, id = a ? w.defender : w.attacker, b = w.lastBreakdown, L = groupsOf(s, ben).filter((g) => g.assignedTo === id);
      const o = b ? Math.round((a ? b.defenderPower : b.attackerPower) / TEMEL * 100) : guc(id);
      return { id, ad: adi(id), savas: true, saldiran: !a, ben: cepheGuc(id), o, tahmin: !b, pay: Math.round(bizimPay(w)), gunluk: b ? Math.round((a ? 1 : -1) * b.dailyDelta * 10) / 10 : 0, ordu: L.length };
    }).sort((x, y) => Number(x.ordu > 0) - Number(y.ordu > 0) || (x.ben - x.o) - (y.ben - y.o));
  }
  /** Bütün orduları cephelere, düşmanın gücüne ve geri çekilmeye göre paylaştırır; yeri değişen ordu sayısını döndürür. */
  const elYaz = (g: string) => { (kabineDurum.elEmir ??= {})[g] = s.day; };
  function cepheDagit() {
    let n = 0; const pay = (c: { o: number; pay: number }) => Math.max(1, c.o) * (1 + Math.max(0, -c.pay) / 100);
    const C = cepheler().sort((x, y) => pay(y) - pay(x) || (x.id < y.id ? -1 : 1)); if (!C.length) return 0; // sıra o anki dağılıma bağlı olmasın: ikinci dokunuş orduları boşuna gezdirmesin
    yap(() => {
      const ihtiyac = C.map(pay), var_ = C.map(() => 0);
      const L = groupsOf(s, ben).map((g) => ({ g, p: groupPower(me(), g, s.customModels) / TEMEL * 100 })).sort((x, y) => y.p - x.p || (x.g.id < y.g.id ? -1 : 1));
      for (const { g, p } of L) {
        let en = 0; for (let i = 1; i < C.length; i++) if (var_[i] / ihtiyac[i] < var_[en] / ihtiyac[en]) en = i;
        var_[en] += p; if (g.assignedTo === C[en].id) continue;
        s = updateArmyGroup(s, ben, g.id, { assignedTo: C[en].id }); elYaz(g.id); n++;
      }
      tepkiIsle();
    });
    return n;
  }
  const ordular = () => {
    const c = me(); if (!c) return []; // ülke düştüyse harita ve panel boş liste görür
    const topP = Math.max(1, forcesPower(c, c.forces, s.customModels));
    return groupsOf(s, ben).map((g) => {
      const gP = groupPower(c, g, s.customModels);
      const kollar = UNIT_TYPES
        .filter((u) => g.forces[u] > 0.4)
        .map((u) => {
          const f = { infantry: 0, armor: 0, air: 0, navy: 0, drones: 0, [u]: g.forces[u] };
          const uP = forcesPower(c, f, s.customModels);
          return { id: u, guc: Math.round(uP / TEMEL * 100), pay: Math.max(1, Math.round(uP / Math.max(1, gP) * 100)), adet: Math.round(g.forces[u]) };
        })
        .sort((a, b) => b.pay - a.pay);
      return { id: g.id, ad: g.name, rol: g.role, hedef: g.assignedTo, guc: Math.round(gP / TEMEL * 100), pay: Math.min(100, Math.round(gP / topP * 100)), kollar,
        ilk: g.from === undefined ? 0 : Math.round(g.from / TEMEL * 100), bugun: g.dawn === undefined ? 0 : Math.round((gP - g.dawn) / TEMEL * 100), yorgun: Math.round((g.wear ?? 0) * 100), dinlen: restHours(g.wear ?? 0) };
    });
  };
  const yedek = () => !me() ? 0 : Math.round(forcesPower(me(), freeReserveForces(s, ben), s.customModels) * (1 - (me().idle ?? 0)) / TEMEL * 100);

  /** Yedekten bugün kurulacak ordunun türüne göre gücü; 0 ise o türe uygun birlik yok. */
  const kurGor = (): Record<ArmyRole, number> => { const c = me(), bos = c ? freeReserveForces(s, ben) : zeroForces(); return Object.fromEntries((Object.keys(ARMY_ROLES) as ArmyRole[]).map((r) => { const f = buildTemplateForces(bos, r, !!c?.coastal); return [r, c && manpowerTotal(f) > 0 ? Math.max(1, Math.round(forcesPower(c, f, s.customModels) / TEMEL * 100)) : 0]; })) as Record<ArmyRole, number>; };

  /** Savaş açınca tehdit algısının varacağı yer. */
  const savunanlar = (id: string) => {
    const t = me()?.threat ?? 0;
    return {
      tehditYol: { simdi: Math.round(t), sonra: Math.min(100, Math.round(t + estimateWarThreat(s, ben, id).declareThreat)), kurulur: COALITION_FORMS, dagilir: COALITION_BREAKS } };
  };
  /** Ordunun o ülkeye yolu: sınır, izinli ülkeler üzerinden kara, deniz ya da yok; kara için kimden izin gerektiği. */
  function yolu(id: string) {
    const L = s.countries[id] ? landRoute(s, ben, id) : null, ad = (x: string[]) => x.map((k) => ({ id: k, ad: adi(k), izin: (() => { const e = evaluateProposal(s, ben, k, 'militaryAccess'); return !e.blocked && e.score >= e.threshold; })() }));
    const C = L || !s.countries[id] ? null : landingRoute(s, ben, id), biri = L || C || !s.countries[id] ? [] : gateways(s, ben, id);
    return { tur: L ? (L.length ? 'kara' : 'sinir') : C ? 'cikarma' : me()?.coastal && s.countries[id]?.coastal ? 'deniz' : 'yok', uzerinden: (L ?? C ?? []).map(adi), biri: biri.length > 1, gerek: L || C ? [] : ad(biri.length ? biri : missingPasses(s, ben, id) ?? []).sort((a, b) => +b.izin - +a.izin || getRelation(s, ben, b.id) - getRelation(s, ben, a.id)).slice(0, biri.length ? 6 : 12) };
  }
  const ANLASMALAR: TreatyType[] = ['trade', 'nonAggression', 'energyPact', 'researchPact', 'alliance', 'militaryAccess', 'investment'];
  function ulke(id: string) {
    const c = s.countries[id]; if (!c) { const sah = s.annexed[id]; return { id, ad: adi(id), yok: true as const, bagli: bagliMi(id), sahip: sah, sahipAd: sah ? adi(sah) : '' }; }
    const iliskiD = Math.round(getRelation(s, ben, id)), w = s.wars[pairKey(ben, id)], sup = s.trade ? supplyRows(s, ben) : [], alis = sup.flatMap((r) => r.suppliers.filter((x) => x.id === id).map((x) => ({ mal: r.good, ad: r.label, pay: Math.round(x.need * 100) }))), satis = s.trade ? supplyRows(s, id).flatMap((r) => r.suppliers.filter((x) => x.id === ben).map((x) => ({ mal: r.good, ad: r.label, pay: Math.round(x.need * 100) }))) : [];
    return {
      id, ad: adi(id), yok: false as const, guc: guc(id), profil: PROFILLER[id] ? KARAKTER[PROFILLER[id]].ad : null, huy: s.personalities?.[id] ? PERSONALITIES[personalityOf(s, id)].name : '', arazi: TERRAIN_DEFS[c.terrain].label, araziBonus: Math.round(TERRAIN_DEFS[c.terrain].defenseBonus * 100),
      iliski: iliskiD, iliskiAd: relationLabel(iliskiD), uydu: c.overlordId === ben, efendi: c.overlordId ? adi(c.overlordId) : '', efendiId: c.overlordId ?? '', tehdit: Math.round(c.threat), komsu: (s.neighbors[ben] ?? []).includes(id), istikrar: Math.round(c.stability),
      tepki: w || c.overlordId === ben ? null : tepkiOnizle(s, ben, id, adi, guc), suren: w ? tepkiSuren(s, ben, id, adi, guc) : null, ...savunanlar(id), savasEngel: canDeclareWar(s, ben, id), yol: yolu(id), ortakYonetim: ortakYonetim(id), masaOneri: masaOneri(id), ateskes: Math.max(0, truceUntil(s, ben, id) - s.day),
      savas: w ? { ben: Math.round(bizimPay(w)), skor: Math.round(warScoreFor(s, w, ben)), kayipBen: Math.round((w.attacker === ben ? w.attackerCasualties : w.defenderCasualties) / 4200), kayipO: Math.round((w.attacker === ben ? w.defenderCasualties : w.attackerCasualties) / 4200), dokum: (w.attacker === ben ? [w.toll?.a, w.toll?.d] : [w.toll?.d, w.toll?.a]).map((t) => t && { catisma: Math.round(t.fight), hava: Math.round(t.air), fuze: Math.round(t.missile) }), yorgun: [Math.round(frontWear(s, ben, id) * 100), Math.round(frontWear(s, id, ben) * 100)], gunKayip: (w.attacker === ben ? [w.lastBreakdown?.attackerLoss, w.lastBreakdown?.defenderLoss] : [w.lastBreakdown?.defenderLoss, w.lastBreakdown?.attackerLoss]).map((x) => Math.round(((x ?? 0) * 24) / 420) / 10), irade: (['ben', 'o'] as const).map((k) => { const side = willSide(w, k === 'ben' ? ben : id), gun = willDaily(s, w, side); return { kim: k, n: Math.round(willOf(w, side)), gun: Math.round(gun * 10) / 10, neden: willReasons(s, w, side).sort((x, z) => Math.abs(z.amount) - Math.abs(x.amount)).slice(0, 5).map((r) => ({ ad: r.label, n: Math.round(r.amount * 10) / 10 })) }; }), isgal: Math.round((OCCUPY_COST * Math.max(0, bizimPay(w))) / 100 / PARA * 10) / 10, zincir: { ben: chain(s, ben, w), o: chain(s, id, w) }, katki: katkilar(id), baris: masa(id), teklif: evaluatePeace(s, ben, id).accepted, analiz: cepheAnaliz(s, ben, id), fuze: fuzeGorunum(s, ben, id, adi) } : null,
      destek: w ? null : destekGorunum(s, ben, id, PARA, tekPaylasSon),
      finans: w ? null : { ...ulkeFinansBag(s, ben, id, PARA), tesisPuan: odulKalan('f:' + id, carpili('tesis', TESIS_PUAN)) }, eko: ekonomiBag(s, ben, id, PARA),
      bm: bmHedefSecenekleri(s, ben, id),
      kusatma: c.overlordId === ben ? null : hamleEk(id, kusatmaGorunum(s, ben, id, adi, PARA)), ...(w || c.overlordId === ben || isSanctioning(s, ben, id) ? { yaptirimPuan: 0, yaptirimUyari: '' } : (({ puan: yaptirimPuan, uyari: yaptirimUyari }) => ({ yaptirimPuan, yaptirimUyari }))(baskiSonuc(id, (x) => imposeSanction(x, ben, id)))), seviye: seviyeler(s, id).map((x) => ({ id: x.id, ad: KOL[x.id], o: x.sv, ben: levelOf(me(), x.id, s.customModels) })),
      bolge: ulkeBolgesi(id)?.ad ?? '',
      anlasmalar: ANLASMALAR.map((t) => { const var_ = hasTreaty(s, ben, id, t), e = var_ ? null : evaluateProposal(s, ben, id, t); const yapi = (e?.blocked ? e.reasons : []).filter((r) => r.amount === 0 && !/^Yetersiz/.test(original(r.label))); return { id: t, ad: TREATY_NAMES[t], var: var_, olur: !!e && !yapi.length && e.score >= e.threshold, puan: e?.score ?? 0, esik: e?.threshold ?? 0, bedel: capitalCostFor(s, t), kazanc: var_ ? 0 : anlasmaDegeri(s, ben, id, t, PARA), imzaPuan: var_ ? 0 : imzaPuan(id, t), bozPuan: var_ ? Math.min(puan, anlasmaPuan[treatyKey(t, ben, id)] ?? 0) : 0, engel: yapi[0]?.label ?? '', nedenler: (e?.reasons ?? []).filter((r) => r.amount !== 0).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 3).map((r) => ({ ad: r.label, n: Math.round(r.amount) })), tepki: e && !e.blocked ? analyzeDiplomaticAction(s, ben, id, t).reactions.slice(0, 2).map((r) => ({ id: r.countryId, ad: adi(r.countryId), n: r.relationDelta })) : [] }; }),
      savasYardimi: !w && Object.values(s.wars).some((x) => x.attacker === id || x.defender === id) ? { bedel: AID_COST / PARA, gun: AID_DAYS / 24, irade: AID_WILL * TEMPO, engel: aidBlock(s, ben, id) ?? '', kimler: [...new Set(Object.values(s.wars).flatMap((x) => (x.attacker === id ? helpers(s, x, 'a') : x.defender === id ? helpers(s, x, 'd') : [])))].map(adi) } : null,
      alis, satis, yaptirim: isSanctioning(s, ben, id), yaptirimO: isSanctioning(s, id, ben), kaldirt: yaptirimDetay(s, ben, id), garanti: isGuaranteeing(s, ben, id), elci: envoysOf(s, ben).some((e) => e.to === id), elciBedel: capitalCostFor(s, 'envoy'), yardimEngel: me().treasury < YARDIM * PARA ? tx`${YARDIM} hazine gerek` : '', elciEngel: envoysOf(s, ben).some((e) => e.to === id) ? '' : envoysOf(s, ben).length >= MAX_ENVOYS ? tx('Elçi yuvaların dolu') : (me().diplomaticCapital ?? 0) < capitalCostFor(s, 'envoy') ? tx`${capitalCostFor(s, 'envoy')} gerek` : '', garantiBedel: capitalCostFor(s, 'guarantee'), garantiPuan: bagPuan(id, 'garanti'), sartPuan: { bag: odulKalan('k:' + id, carpili('kusatma', PUAN.kusatma)), toprakPay: gecerPay(id, ben, KUSATMA_TOPRAK), toprak: odulKalan('k:' + id, carpili('kusatma', PUAN.kusatma)) + carpili('toprakAl', gecerPay(id, ben, KUSATMA_TOPRAK)) },
      savasta: warsOf(s, id).map((x) => adi(x.attacker === id ? x.defender : x.attacker)), savastaIds: warsOf(s, id).map((x) => (x.attacker === id ? x.defender : x.attacker)), cephe: cepheGuc(id), abluka: w && s.trade ? { var: !!s.trade.blockades?.[`${ben}>${id}`], engel: blockadeBlock(s, ben, id) } : null,
      toprak: topraklar().filter((x) => x.kimden === id || x.kime === id).map((x) => { const dId = x.kimden === id ? x.kime : x.kimden; return { id: dId, ad: adi(dId), pay: x.pay, verdi: x.kimden === id }; }), karne: karne(id), yanki: w ? [] : yanki(id), istek: istekler.filter((i) => i.kim === id).map((i) => ({ ...i, ...istekEk(i), ad: adi(i.kim), n: iliskiD, guc: guc(id), engel: i.bedel && !odeyebilir(i.bedel) ? tx`${i.bedel} hazine gerek` : '', kalan: Math.max(1, i.son - s.day) })), nota: { bedel: capitalCostFor(s, 'note'), bekle: Math.max(0, (s.cooldowns[`note:${ben}>${id}`] ?? -1) - s.day) }, ultimatomBedel: isBroken(s, ben, id) ? 0 : capitalCostFor(s, 'ultimatum'),
      ultimatom: w || c.overlordId === ben ? [] : ULTIMATUM_DEMANDS.map((t) => { const e = evaluateUltimatum(s, ben, id, t); const raw = e.blocked ? e.reasons.filter((r) => r.amount === 0).at(-1)?.label ?? '' : ''; const rawO = raw ? original(raw) : ''; const engel = !e.blocked ? '' : !raw ? tx('olmaz') : /^Yetersiz/.test(rawO) ? tx`${capitalCostFor(s, 'ultimatum')} diplomasi gerek` : raw.replace(/^Ültimatom soğuması/, tx('Bekleme süresi')); return { id: t, ad: ({ liftSanctions: tx('Yaptırımı kaldırt'), openTrade: tx('Ticarete zorla'), reparations: tx('Haraç iste'), vassalize: tx('Boyun eğdir') } as Record<string, string>)[t], olur: e.accepted, eksik: Math.max(0, Math.ceil(e.threshold - e.score)), tehdit: ULTIMATUM_SPECS[t].threatCost, engel }; }).filter((u) => u.id !== 'liftSanctions' || !u.engel),
      birlik: (() => { const b = birligim(); if (!b) return null; const e = evaluateInviteToBloc(s, ben, id, b.id); const raw = e.blocked ? e.reasons[0]?.label ?? '' : ''; const rawO = raw ? original(raw) : ''; return { ad: b.name, uye: b.members.includes(id), lider: b.leaderId === ben, olur: e.accepted, eksik: Math.max(0, Math.ceil(e.threshold - e.score)), engel: !e.blocked ? '' : /^Yetersiz/.test(rawO) ? tx`${capitalCostFor(s, 'inviteBloc')} diplomasi gerek` : raw, bedel: capitalCostFor(s, 'inviteBloc') }; })(),
      teklif: s.incomingProposals.filter((p) => p.from === id).map((p) => ({ id: p.id, kim: p.from, tur: p.kind, anlasma: p.treatyType ?? null, ad: adi(p.from), n: iliskiD, guc: guc(id), kalan: Math.max(1, p.expiresDay - s.day), metin: teklifMetni(p, false), ...teklifKazanc(p) })),
      yiginakBana: Math.round((s.deployments[`${id}>${ben}`] ?? 0) / Math.max(1, c.troops) * guc(id)),
      hazirlik: (() => { const wp = warPrepsAgainst(s, ben).find((x) => x.by === id); return wp ? { kalan: wp.daysLeft, plan: sezon.plan(id) } : null; })(),
    };
  }
  let kaynakS: GameState | null = null, kaynakV: ReturnType<typeof kaynakHesap> = []; // durum değişmedikçe yeniden hesaplanmaz
  const kaynak = () => { if (kaynakS !== s) { kaynakV = kaynakHesap(); kaynakS = s; } return kaynakV; };
  function kaynakHesap() {
    const satir = s.trade ? supplyRows(s, ben) : [], alici = s.trade ? dependentRows(s, ben, 200) : [];
    return satir.map((r) => { const g = r.good, d = domesticView(s, ben, g); return { id: g, ad: r.label, yerli: Math.round((1 - r.need) * 100), karsilanan: Math.round((1 - r.shortage) * 100), kesik: Math.round(r.cutNeed * 100), stok: Math.round(r.stock), hedefStok: Math.round(r.target), saticilar: r.suppliers.map((x) => ({ id: x.id, ad: adi(x.id), pay: Math.round(x.need * 100), durum: x.status, not: x.note, yildiz: !!x.preferred, yol: x.route })), secenek: sellerChoices(s, ben, g, 6).filter((x) => !r.suppliers.some((y) => y.id === x.id)).slice(0, 3).map((x) => ({ id: x.id, ad: adi(x.id), sonra: Math.round(x.then * 100), yildiz: x.preferred })), uretim: { bedel: para(d.cost), kazanc: Math.round(d.gain * 100), engel: d.block, surer: d.running?.good === g ? d.running.daysLeft : 0 }, bagimli: alici.filter((x) => x.good === g).length }; });
  }
  const gecitler = () => (s.trade ? straitRows(s, ben).map((r) => ({ id: r.strait, ad: r.name, durum: r.status, benimKapali: r.shut, benim: r.mine, engel: r.closeBlock, ihtiyac: Math.round(r.need * 100), not: r.note })) : []);

  const KOL: Record<UnitType, string> = { infantry: tx('Piyade'), armor: tx('Zırhlı'), air: tx('Uçak'), navy: tx('Donanma'), drones: tx('İHA ve füze') };
  /** Sipariş teslim alınınca toplam gücün gerçekte kaç puan artacağı; asker başına bütçe bölündüğü için birimin ham gücünden azdır. */
  function eklenmis(c: Country, u: UnitType, model: string | null, adet: number): Country {
    const forces = { ...c.forces, [u]: c.forces[u] + adet };
    return model ? addToInventory(c, model, adet, s.customModels) : { ...c, forces, troops: manpowerTotal(forces), elite: diluted(c, adet) };
  }
  function gucArtisi(c: Country, u: UnitType, model: string | null, adet: number): number {
    const y = eklenmis(c, u, model, adet);
    return Math.max(0, Math.round(((strength(y, s.customModels) - strength(c, s.customModels)) / TEMEL) * 100));
  }
  /** Ordunun bir sezon gününde hazineye maliyeti; verilen ülke hâli için de ölçülür. */
  const gunGider = (c: Country) => { const g = armyCost(c, warsOf(s, ben).length > 0, s.customModels), k = 24 / 365 / PARA; return { maas: g.pay * k, bakim: g.upkeep * k, butce: g.cover * k }; };
  const bir = (n: number) => Math.round(n * 10) / 10;
  function orduGider() {
    const c = me(); if (!c) return null; const g = gunGider(c), t = g.maas + g.bakim;
    return { toplam: bir(t), maas: bir(g.maas), bakim: bir(g.bakim), butce: bir(g.butce), asan: bir(Math.max(0, t - g.butce)), kat: bir(c.troops / Math.max(1, c.armyBase ?? c.troops)) };
  }
  /** Alımın günlük gidere ekleyeceği. */
  const ekGider = (c: Country, y: Country) => { const a = gunGider(c), b = gunGider(y); return bir(b.maas + b.bakim - a.maas - a.bakim); };
  function kollar() {
    const c = me(); if (!c) return [];
    const topP = Math.max(1, forcesPower(c, c.forces, s.customModels)), SV = seviyeler(s, ben);
    return UNIT_TYPES.filter((u) => u !== 'navy' || c.coastal).map((u) => {
      const f = { infantry: 0, armor: 0, air: 0, navy: 0, drones: 0, [u]: c.forces[u] }, rawP = forcesPower(c, f, s.customModels), g = rawP / TEMEL * 100;
      const mid = u === 'infantry' ? null : bestProducible(s, ben, u as ModelBranch), tam = Math.max(1, Math.round(({ infantry: 25_000, armor: 400, air: 60, navy: 12, drones: 200 } as Record<UnitType, number>)[u])), bedel1 = mid ? productionCost(s, ben, mid) : unitCost(c, u), adet = recruitableCount(s, ben, tam, u), m = Object.entries(c.inventory).filter(([k, n]) => n > 0.5 && modelDef(k, s.customModels)?.branch === u).sort((a, b) => b[1] - a[1]), nesil = u === 'infantry' ? 0 : m.reduce((t, [k, n]) => t + n * (modelDef(k, s.customModels)!.generation + (c.modernized?.[k] ? 0.5 * Math.min(1, c.modernized[k] / n) : 0)), 0) / Math.max(1, m.reduce((t, [, n]) => t + n, 0));
      const mod = m.map(([k]) => ({ k, tek: modernizeTechs(s, ben, k)[0] ?? '', engel: modernizeBlock(s, ben, k), bedel: para(modernizeCost(s, ben, k)), ad: modelDef(k, s.customModels)!.name }))[0], b = u as ModelBranch; let prog = null;
      if (u !== 'infantry') {
        const sonraki = Math.min(4, Math.max(2, ...m.map(([k]) => modelDef(k, s.customModels)!).filter((d) => !d.generic).map((d) => d.generation + 1))) as 2 | 3 | 4;
        const tr = BRANCH_TRAITS[b][0], pd = programCostAndDays(c, sonraki), sur = c.programs.find((p) => p.branch === b);
        const yuk = upgradeableModels(c, s.customModels).find((x) => x.branch === b);
        const upd = yuk ? programCostAndDays(c, yuk.generation as 2 | 3 | 4, 'upgrade') : null;
        prog = {
          nesil: sonraki,
          engel: canStartProgram(c, b, sonraki, tr, s.customModels),
          tek: (sonraki === 4 && !hasOwnGen3Model(c, b, s.customModels) ? undefined : modelTekleri(c, b, sonraki).find((t) => !c.techs.includes(t))) ?? '',
          bedel: para(pd.totalCost),
          gun: pd.totalDays,
          surer: sur ? Math.round(sur.progress / sur.totalDays * 100) : -1,
          ozellikler: BRANCH_TRAITS[b].map((t) => ({ id: t, ad: TRAIT_LABELS[t] })),
          yukselt: yuk && upd ? { id: yuk.id, ad: yuk.name, bedel: para(upd.totalCost), gun: upd.totalDays, engel: canStartUpgradeProgram(c, yuk.id, s.customModels) ?? '' } : null,
        };
      }
      return { siniflar: classesOf(u).map((k) => ({ id: k, ad: CLASS_NAMES[k], pay: Math.round(classShare(c, k) * 100), sayi: Math.round(c.forces[u] * classShare(c, k)), yolda: Math.round(s.recruitment.reduce((n, x) => n + (x.countryId === ben && x.cls === k ? x.count : 0), 0)), guclu: strongAgainst(k).map((x) => CLASS_NAMES[x]), zayif: weakAgainst(k).map((x) => CLASS_NAMES[x]), gucluId: strongAgainst(k), zayifId: weakAgainst(k) })), id: u, ad: KOL[u], guc: Math.round(g), pay: Math.min(100, Math.round(rawP / topP * 100)), mevcut: Math.round(c.forces[u]), seviye: SV.find((x) => x.id === u)!, nesil: Math.round(nesil * 10) / 10, model: mid ? modelDef(mid, s.customModels)!.name : '', uret: { engel: u !== 'infantry' && (c.demilitarizedUntil ?? 0) > s.day ? tx`silahsızlandırıldın, ${zaman(c.demilitarizedUntil - s.day)} sonra` : u !== 'infantry' && crewRoom(s, ben) < 1 ? tx('mürettebat yok, önce piyade üret') : '', tam, adet, bedel: para(bedel1 * (adet || tam)), gun: mid ? productionDays(s, ben, mid) : unitBuildDays(c, u), ek: gucArtisi(c, u, mid, adet || tam), gider: ekGider(c, eklenmis(c, u, mid, adet || tam)) }, sirada: s.recruitment.filter((r) => r.countryId === ben && r.unitType === u && !r.elite).map((r) => Math.max(0, Math.ceil(r.arrives - s.day))), seckin: u === 'infantry' ? ELITE_IDS.map((e) => { const engel = trainBlock(s, ben, e), n = trainCount(c, e); return { id: e, pay: Math.round(eliteShare(c, e) * 100), en: Math.round(ELITES[e].max * 100), kat: ELITES[e].power, gider: ekGider(c, graduate(c, e, n)), adet: n, bedel: para(trainCost(c, e, n)), gun: trainDays(c, e), ek: Math.max(0, Math.round(((strength(graduate(c, e, n), s.customModels) - strength(c, s.customModels)) / TEMEL) * 100)), tek: engel?.kind === 'tech' ? ELITES[e].tech : '', engel: engel ? (engel.kind === 'tech' ? tx`${TECHS[ELITES[e].tech].name} gerekir` : engel.text) : '' }; }) : null, terhis: (() => { const esya = u === 'infantry' ? 'infantry' : m[0]?.[0]; if (!esya) return null; const n = retireCount(c, esya), f = { ...c.forces, [u]: Math.max(0, c.forces[u] - n) }; return { esya, adet: Math.round(n), kazanc: -ekGider(c, u === 'infantry' ? { ...c, forces: f, troops: manpowerTotal(f) } : { ...c, forces: f, troops: manpowerTotal(f), inventory: { ...c.inventory, [esya]: c.inventory[esya] - n } }), engel: retireBlock(s, ben, esya) ?? '' }; })(), mod: mod ?? null, modSurer: (c.modernizing ?? []).filter((j) => modelDef(j.model, s.customModels)?.branch === u).map((j) => Math.ceil(j.until - s.day))[0] ?? 0, prog };
    });
  }
  function arastirma() { const c = me(), hiz = dailyResearchPoints(c, diplomaticResearchBonus(s, ben)) * chipSpeed(s, ben), her = hiz / Math.max(1, c.research.length); return { hiz: Math.round(hiz * 10) / 10, yuva: maxResearchSlots(c), hedef: tekHedefGorunum(s, ben), suren: c.research.map((r) => ({ id: r.techId, ad: TECHS[r.techId].name, yuzde: Math.round(r.progress / r.cost * 100), gun: Math.ceil((r.cost - r.progress) / her) })), oneri: arastirmaOneri(s, ben).slice(0, 3), dallar: TECH_BRANCHES.map((d) => ({ id: d.id, ad: d.label, tek: TECH_IDS.filter((t) => TECHS[t].branch === d.id).map((t) => { const e = canStartResearch(c, t); return { id: t, ad: TECHS[t].name, kisa: TECHS[t].short, tier: TECHS[t].tier, onceId: [...(TECHS[t].prereq ? [TECHS[t].prereq as TechId] : []), ...(TECHS[t].anyOf ?? [])], ozet: TECHS[t].summary, var: c.techs.includes(t), engel: e, yol: c.techs.includes(t) ? null : zincirGorunum(s, ben, t), gun: Math.ceil(techCost(c, t) / hiz), once: TECHS[t].prereq ? TECHS[TECHS[t].prereq as TechId].name : '', seviye: TEK_SEVIYE(t).map((x) => ({ ad: KOL[x.u], n: x.n })), rakip: TECHS[t].rival ? TECHS[TECHS[t].rival as TechId].name : '' }; }) })) }; }

  /** Günün üç işi: en acil olandan başlayarak, neden, puan ve satır içi hızlı aksiyonla. */
  function isler() {
    const L: { id: string; ad: string; neden: string; puan: string; ulke?: string; ac: string; acil: number; bolge?: string; ortakGuc?: number; hizli?: { tur: 'teklif' | 'istek'; id: string; engel?: string } }[] = [], c = me(); if (!c) return L;
    const dz = duzen(); if (dz.hazir && dz.ilanGunu === null && !dz.zafer) L.push({ id: 'duzen', ad: tx('Yeni Dünya Düzeni ilan et'), neden: tx('Üç küresel şart da hazır. 3 gün koruyup zaferi al.'), puan: '+600', ac: 'sezon', acil: 105 });
    if (recoveryBlock(s, ben) === null) L.push({ id: 'toparla', ad: tx('Toparlanma planı başlat'), neden: tx`Ordun dağıldı. ${RECOVERY.days / 24} gün boyunca gideri yarıya iner, borcun durur, yedekler döner. Bu sürede savaş açamazsın.`, puan: tx('onarım'), ac: 'ordu', acil: 97 });
    for (const p of yonetimler().elde) {
      if (p.isyanKalan) L.push({ id: 'isyan' + p.k, ad: tx`${p.ad} bölgesinde isyan`, neden: p.geriDoner ? p.uydu ? tx`${zaman(p.isyanKalan)} sonra çözülür. Bu garnizonla uydun elinden çıkar.` : tx`${zaman(p.isyanKalan)} sonra çözülür. Bu garnizonla %${p.geriDoner} toprak gider.` : tx`${zaman(p.isyanKalan)} sonra çözülür. Garnizonun yetiyor, isyan bastırılır.`, puan: p.geriDoner ? `−${p.uydu ? PUAN.uydu : p.geriDoner}` : '', ac: 'yonetim', ulke: p.id, acil: p.geriDoner ? 98 : 70 });
      else if (p.teklif) L.push({ id: 'satis' + p.k, ad: tx`${p.ad} toprağını geri almak istiyor`, neden: tx`${p.teklif.bedel} hazine öneriyor. Yanıt için ${zaman(p.teklif.kalan)} var.`, puan: p.uydu ? '' : `−${p.pay}`, ac: 'yonetim', ulke: p.id, acil: 84 });
      else if (p.isyanTahmin && p.isyanTahmin < 96) L.push({ id: 'direnis' + p.k, ad: tx`${p.ad} bölgesi kaynıyor`, neden: tx`Direniş ${p.direnis}. Bu gidişle ${zaman(p.isyanTahmin)} sonra isyan çıkar.`, puan: tx('yönet'), ac: 'yonetim', ulke: p.id, acil: 82 });
    }
    for (const p of yonetimler().giden) if (p.yollar.some((y) => !y.engel) && !isAtWar(s, ben, p.id)) { L.push({ id: 'geri' + p.k, ad: tx`${p.ad} elindeki toprağını geri al`, neden: p.isyanKalan ? tx`İsyan ${zaman(p.isyanKalan)} sonra çözülür. Garnizonu ne kadar zayıfsa o kadar toprak döner.` : tx`Direniş ${p.direnis}. 100 olunca isyan çıkar. Büyütmek için bir yol seç.`, puan: p.uydu ? '' : tx`en çok +${p.pay}`, ac: 'yonetim', ulke: p.id, acil: p.isyanKalan ? 86 : 66 }); }
    const ortakVar = new Set<string>();
    for (const wp of warPrepsAgainst(s, ben)) {
      const plan = sezon.plan(wp.by); if (plan && plan.by.length > 1) { // birlikte saldıranlar tek karttır: güç ve ödül ortaktır
        const k = plan.by.join(); if (ortakVar.has(k)) continue; ortakVar.add(k); const caydi = plan.savunan > plan.saldiran, adlar = plan.by.map(adi).join(', ');
        L.push({ id: 'yiginak' + wp.by, ad: caydi ? tx`${adlar} caydırıldı` : tx`${adlar} birlikte saldıracak`, neden: tx`Kalan süre ${zaman(wp.daysLeft)}. Birlikte güçleri ${plan.saldiran}, seninki ${plan.savunan}.` + ' ' + (caydi ? tx('Böyle kalırsa vazgeçerler.') : tx('Onları geçersen vazgeçerler.')), puan: `+${plan.puan}`, ulke: wp.by, ac: 'ordu', acil: caydi ? 58 : 98, ortakGuc: plan.saldiran }); continue; }
      if (plan) { L.push({ id: 'yiginak' + wp.by, ad: plan.savunan > plan.saldiran ? tx`${adi(wp.by)} caydırıldı` : tx`${adi(wp.by)} saldıracak`, neden: tx`Kalan süre ${zaman(wp.daysLeft)}. Gücü ${plan.saldiran}, seninki ${plan.savunan}.` + ' ' + (plan.savunan > plan.saldiran ? tx('Böyle kalırsa vazgeçer.') : tx('Onu geçersen vazgeçer.')), puan: `+${plan.puan}`, ulke: wp.by, ac: 'ordu', acil: plan.savunan > plan.saldiran ? 58 : 98 }); continue; }
      const yg = Math.round((s.deployments[`${wp.by}>${ben}`] ?? 0) / Math.max(1, s.countries[wp.by]?.troops ?? 1) * guc(wp.by));
      L.push({ id: 'yiginak' + wp.by, ad: tx`${adi(wp.by)} sınır yığınağı!`, neden: wp.daysLeft > 0 ? tx`Sınırında ${yg || guc(wp.by)} güç topluyor. Yaklaşık ${zaman(wp.daysLeft)} içinde saldırabilir.` : tx`Sınırında ${yg || guc(wp.by)} güç topluyor. Her an saldırabilir!`, puan: tx('alarm'), ulke: wp.by, ac: 'cephe', acil: 98 });
    }
    { const K = kusatmaOzet(s, ben, adi), g = K.gelen.sort((a, b) => b.n - a.n)[0]; if (g) L.push({ id: 'kusatma' + g.kim, ad: tx`Kuşatma: ${g.ad}`, neden: tx`${g.hamle}, göstergen ${K.v}. ${g.dayanak}.`, puan: `${PUAN.kusatmaKayip}`, ulke: g.kim, ac: 'ulke', acil: K.hedef >= 60 ? 93 : 66 });
      for (const h of K.hedefler) if (h.v >= 100 && h.benim) L.push({ id: 'cokus' + h.id, ad: tx`${h.ad} boyun eğiyor`, neden: tx('Köşeye sıkıştı. Haraç, toprak ya da bağlılık: şartını seç.'), puan: `+${odulKalan('k:' + h.id, carpili('kusatma', PUAN.kusatma))}`, ulke: h.id, ac: 'ulke', acil: 97 }); }
    { const k = sezon.gorunum().koalisyon; if (k?.bana && k.uyeler[0]) L.push({ id: 'koalisyon', ad: tx('Koalisyonu dağıt'), neden: tx`${k.uyeler.length} ülke sana karşı. En yakını ${k.uyeler[0].ad}, ilişkisi ${k.uyeler[0].n}; ${k.esik} olursa ayrılır.`, puan: `+${k.puan}`, ulke: k.uyeler[0].id, ac: 'ulke', acil: 87 }); }
    { const z = zorDurum()?.cephe[0]; if (z) L.push({ id: 'zor:' + z.id, ad: tx`Ülken işgal altında: %${z.pay}`, neden: tx('Sezonun sürüyor. Çıkış yollarını gör.'), puan: tx('alarm'), ulke: z.id, ac: 'zor', acil: 99 }); }
    for (const w of warsOf(s, ben)) { const d = w.attacker === ben ? w.defender : w.attacker, H = savasHazirlik(d), hz = H?.muttefikler.filter((m) => !m.engel && m.secenek.some((x) => x.bedel === 'yok' && x.olur)) ?? []; if (H && hz.length && H.diplomasi >= H.bedel && H.hesap([]).saldiran < H.savunan * 1.3) L.push({ id: 'cagir:' + d, ad: tx`${adi(d)} savaşına müttefik çağır`, neden: tx`${hz.map((m) => m.ad).join(', ')} gelmeye hazır.`, puan: '', ulke: d, ac: 'ortakPlan', acil: 72 }); }
    { const z = zirve(); if (z) L.push({ id: 'zirve', ad: z.basladi ? tx`Zirve sürüyor: ${z.ad}` : tx`Zirve yaklaşıyor: ${z.ad}`, neden: z.metin, puan: `+${z.odul[0]}`, ac: 'sezon', bolge: z.bolge, acil: z.basladi ? 71 : 58 }); }
    const bmt = bmDurum(s, ben, adi).tasari; if (bmt && bmt.oyHakki && !bmt.benimOy) L.push({ id: 'bmOy', ad: tx`BM oylaması: ${bmt.hedefAd}`, neden: tx`${bmt.turAd} tasarısı için ${zaman(bmt.kalanGun)} kaldı. Oyunu kullan.`, puan: tx('BM'), ac: 'diplomasi', acil: 92 });
    for (const w of savaslar().filter((x) => x.benim)) { const d = w.a === ben ? w.b : w.a, y = Math.round(w.a === ben ? w.kontrol : -w.kontrol), bg = w.a === ben ? w.ag : w.bg, dg = w.a === ben ? w.bg : w.ag; if (y >= 35 && evaluatePeaceOption(s, ben, d, 'reparations').available) L.push({ id: 'baris' + d, ad: tx`${adi(d)} ile masaya otur`, neden: y >= 95 ? tx('Ordusu çöktü, şartı sen koyarsın. Seçmezsen sezon biterken en çok puan veren şart uygulanır.') : tx('Şimdi şart koyabilirsin ya da ilerlemeye devam et.'), puan: isaretli(Math.max(...masa(d).filter((x) => x.olur).map((x) => x.puan))), ulke: d, ac: 'ulke', acil: y >= 95 ? 100 : 60 }); else if (!s.wars[pairKey(ben, d)]?.next?.[w.a === ben ? 'a' : 'd'] && (bg >= dg * 0.8 || groupsOf(s, ben).some((x) => x.assignedTo === d))) { const e = emirGorunum(s, ben, d)!; L.push({ id: 'emir' + d, ad: tx`${adi(d)} cephesine emir ver`, neden: e.bugun ? tx`Bugün ${emirAd(e.bugun.ben)} emrin ${emirAd(e.bugun.o)} ile karşılaştı. Sonraki emri seç, yoksa kurmayın seçer.` : tx('İlk emri seç, yoksa kurmayın seçer.'), puan: `+${carpili('emir', PUAN.emir)}`, ulke: d, ac: 'cephe', acil: 93 }); } else L.push({ id: 'cephe' + d, ad: bg >= dg ? tx`${adi(d)} cephesini zorla` : tx`${adi(d)} cephesine destek gönder`, neden: y < 0 ? tx`Cephede ${bg} güce karşı ${dg}. Topraklarının %${-y} kadarı elden çıktı.` : tx`Cephede ${bg} güce karşı ${dg}. İlerleme %${y}.`, puan: y < 0 ? tx`${PUAN.toprak} riski` : `+${carpili('savas', kazanHam(gucOrani(s, ben, d, s.wars[pairKey(ben, d)]), 35))}`, ulke: d, ac: 'cephe', acil: bg < dg ? 95 : 55 }); }
    // Yorulan ordunun yerine dinlenmiş ordu varsa nöbet değişimi önerilir
    { const O = ordular(), yorgun = O.filter((a) => a.hedef && isAtWar(s, ben, a.hedef) && a.yorgun >= 20).sort((a, b) => b.yorgun - a.yorgun)[0], taze = O.find((a) => a.yorgun <= 5 && a.rol !== 'fleet' && !(a.hedef && isAtWar(s, ben, a.hedef))); if (yorgun && taze) L.push({ id: 'nobet' + yorgun.id, ad: tx`${yorgun.ad} yoruldu`, neden: tx`Gücünün %${yorgun.yorgun} kadarını kullanamıyor. ${taze.ad} dinlenmiş, yerini alabilir.`, puan: tx('güç'), ac: 'ordu', acil: 86 }); }
    const lojBen = countryLogistics(s, ben);
    if (lojBen.ammoDays < 38 || lojBen.fuelDays < 38) {
      L.push({ id: 'ikmal', ad: tx('Acil cephane ve yakıt ikmali'), neden: tx`Cephane %${Math.round(lojBen.ammoDays)}, yakıt %${Math.round(lojBen.fuelDays)}. Cephe ateş gücü düşüyor.`, puan: tx('lojistik'), ac: 'ordu', acil: 91 });
    }
    const agir = hasarlar(s, ben, para).filter((h) => h.hasar >= 45).sort((a, b) => b.hasar - a.hasar)[0];
    if (agir) L.push({ id: 'hasar', ad: tx('Füze hasarını onar'), neden: tx`${agir.ad} %${agir.hasar} hasarlı. Kendi haline bırakırsan ${zaman(agir.gun)} sürer.`, puan: tx('savunma'), ac: 'ordu', acil: 89 });
    const ay = icYonetimOzet(s, ben, PARA), gec = unpaidOf(c); if (gec >= 0.1 || (ay && ay.gunNet < 0 && armsMoney(c) < -2 * ay.gunNet * PARA)) L.push({ id: 'kasa', ad: tx('Kasa boşalıyor'), neden: gec >= 0.1 ? tx`Ödemeler gecikiyor, cephe gücün %${Math.round(25 * gec)} düştü. Tahvil çıkar, vergiyi ayarla ya da anlaşma imzala.` : tx`Bu gidişle iki gün içinde ödemeler gecikir (günde ${num(ay!.gunNet)}). Tahvil çıkar, vergiyi ayarla ya da anlaşma imzala.`, puan: tx('ekonomi'), ac: 'kaynak', acil: 88 });
    for (const r of kaynak()) if (r.kesik >= 5) L.push({ id: 'mal' + r.id, ad: tx`${r.ad} için yeni satıcı bul`, neden: tx`İhtiyacının %${r.kesik} kadarı kesik, stok ${zaman(r.stok)} yeter.`, puan: tx('ekonomi'), ac: 'kaynak', acil: 90 });
    for (const p of s.incomingProposals) L.push({ id: 'teklif' + p.id, ad: p.kind === 'peace' ? tx`${adi(p.from)} barış teklifi` : tx`${adi(p.from)} teklifini yanıtla`, neden: teklifMetni(p, true), puan: p.kind === 'peace' ? tx('barış') : `+${teklifKazanc(p).puan}`, ulke: p.from, ac: 'ulke', acil: p.kind === 'peace' ? 88 : 80, hizli: { tur: 'teklif', id: p.id } });
    for (const i of istekler) if (gecerli(i)) L.push({ id: 'istek' + i.id, ad: tx`${adi(i.kim)} stratejik teklif`, neden: i.metin, puan: i.gelir ? tx`+${i.gelir} haz` : isaretli(istekEk(i).puan), ulke: i.kim, ac: 'ulke', acil: 72, hizli: { tur: 'istek', id: i.id, engel: i.bedel && !odeyebilir(i.bedel) ? tx`${i.bedel} hazine gerek` : '' } });
    if (!c.research.length && arastirmaOneri(s, ben)[0]) { const t = TECHS[arastirmaOneri(s, ben)[0]]; L.push({ id: 'ar', ad: tx('Araştırma başlat'), neden: tx`Laboratuvar boş. Öneri: ${t.name}.`, puan: `+${carpili('teknoloji', PUAN.teknoloji)}`, ac: 'arastirma', acil: 70 }); }
    if (YERLI_SILAH.has(ben) && !imza().bitti && !c.programs?.length) { const k = kollar().filter((x) => x.prog && !x.prog.engel && x.prog.bedel <= para(armsMoney(c)) * 0.8).sort((a, b) => a.prog!.bedel - b.prog!.bedel)[0]; if (k) L.push({ id: 'program', ad: tx('Kendi silahını geliştir'), neden: tx`${k.ad} programı ${zaman(k.prog!.gun)} sürer. ${k.prog!.bedel} hazine tutar, imza hedefine sayılır.`, puan: `+${carpili('model', PUAN.model)}`, ac: 'ordu', acil: 68 }); }
    const tehdit = (s.neighbors[ben] ?? []).filter((n) => s.countries[n] && !isAtWar(s, ben, n) && getRelation(s, ben, n) < -30 && guc(n) > cepheGuc(n)).sort((a, b) => getRelation(s, ben, a) - getRelation(s, ben, b))[0]; if (tehdit && cepheGuc(tehdit) < guc(tehdit) * 0.4) L.push({ id: 'sinir' + tehdit, ad: tx`${adi(tehdit)} sınırını tut`, neden: tx`İlişki ${Math.round(getRelation(s, ben, tehdit))}, gücü ${guc(tehdit)}. Sınırda ordun ${cepheGuc(tehdit) || tx('yok')}.`, puan: tx('savunma'), ulke: tehdit, ac: 'cephe', acil: 65 });
    if (yedek() >= 25) L.push({ id: 'yedek', ad: tx('Yedekten yeni ordu kur'), neden: tx`${yedek()} güç yedekte boş duruyor.`, puan: tx('güç'), ac: 'ordu', acil: 50 }); else if (!s.recruitment.some((r) => r.countryId === ben) && armsMoney(c) > PARA * 60) L.push({ id: 'uret', ad: tx('Yeni birlik üret'), neden: tx`Hazinede ${para(armsMoney(c))} kaynak var.`, puan: tx('güç'), ac: 'ordu', acil: 40 });
    if ((c.diplomaticCapital ?? 0) >= capitalCostFor(s, 'trade')) { let en: { id: string; t: TreatyType; p: number } | null = null; for (const id of new Set([...(s.neighbors[ben] ?? []), ...Object.keys(PROFILLER)])) { if (!s.countries[id] || id === ben) continue; for (const t of ['alliance', 'trade', 'researchPact', 'energyPact'] as TreatyType[]) { if (hasTreaty(s, ben, id, t) || (c.diplomaticCapital ?? 0) < capitalCostFor(s, t)) continue; const e = evaluateProposal(s, ben, id, t); const p = (e.score - e.threshold) + (t === 'alliance' ? 40 : 0) + ((PROFILLER[ben] === 'tuccar' && t === 'trade') || (PROFILLER[ben] === 'diplomat' && t === 'alliance') || (PROFILLER[ben] === 'enerji' && t === 'energyPact') ? 80 : 0); if (e.accepted && (!en || p > en.p)) en = { id, t, p }; } } if (en) L.push({ id: 'an' + en.id + en.t, ad: tx`${adi(en.id)} ile anlaş`, neden: tx`${TREATY_NAMES[en.t]} teklifini kabul eder.`, puan: `+${imzaPuan(en.id, en.t)}`, ulke: en.id, ac: 'ulke', acil: 45 }); }
    return L.sort((a, b) => b.acil - a.acil).slice(0, 3);
  }
  /** Sınır olayında sert karşılığın savaş çıkarıp çıkarmadığı: aynı kural kopyada işletilir, sonuç kesindir. */
  const kararSavas = (p: NonNullable<GameState['pendingDecision']>) => { if (p.kind !== 'border' || !p.otherId) return ''; const k = pairKey(ben, p.otherId), w = applyEvent({ ...s, pendingDecision: null }, 'border', ben, p.otherId, 0).wars[k]; return w && !s.wars[k] ? w.attacker : ''; };
  const kararPuan = (p: NonNullable<GameState['pendingDecision']>) => optionPoints(s, p.kind, ben, p.otherId, !!kararSavas(p));
  let kararOnG: GameState | null = null, kararOnV: (Sonuc & { sart: string; ad: string })[] = [];
  const karar = () => {
    const p = s.pendingDecision; if (!p) return null;
    const sv = kararSavas(p), secenek = optionLabels(s, p.kind, ben, p.otherId).map((x, i) => (p.kind === 'border' && !i ? x.replace(/\)$/, `; ${sv ? tx`${adi(sv)} savaş ilan eder` : tx('savaş çıkmaz')})`) : x));
    if (kararOnG !== s) { kararOnG = s; kararOnV = secenek.map((_, i) => ({ ...oku(s, resolveDecision(s, i)), sart: optionNeed(s, p.kind, ben, p.otherId, i), ad: EVENTS[p.kind].options[i].base ?? secenek[i].replace(/ \(.*\)$/, '') })); }
    return { ayrinti: kararOnV, neden: fitOf(s, ben, p.kind, p.otherId).why, ad: EVENTS[p.kind].label, metin: EVENTS[p.kind].description, secenek, puanlar: kararPuan(p).map((n) => carpili('karar', n)), ulke: p.otherId ? adi(p.otherId) : '', ulkeId: p.otherId ?? '' };
  };
  /** Sezon sonu tablosu: ilk beş, benim sıram ve çevresi, puanımın dökümü. */
  const sonuc = () => {
    const T = [...tablo()].sort((a, b) => b.genel - a.genel).map((x, i) => ({ id: x.id, ad: adi(x.id), genel: x.genel, sira: i + 1 })), n = T.findIndex((x) => x.id === ben);
    return { kimlik: `${ben}-${tohum}`, ben, puan, gun: Math.min(30, gunNo(s.day)), yasiyor: !!me(), sira: n + 1, toplam: T.length, satirlar: T.filter((_, i) => i < 5 || (n >= 0 && Math.abs(i - n) < 2)), dokum: Object.entries(dokum).filter(([, x]) => x).sort((a, b) => b[1] - a[1]) };
  };
  const cagri = () => (s.pendingWarCall ? { muttefik: adi(s.pendingWarCall.allyId), muttefikId: s.pendingWarCall.allyId, saldiran: adi(s.pendingWarCall.attackerId), guc: guc(s.pendingWarCall.attackerId), id: s.pendingWarCall.attackerId, saldiri: !!s.pendingWarCall.offensive, secenek: cagriPuanli() } : null);
  /** Çağrıya verilen yanıtı işler. */
  const cagriUygula = (x: CagriSecenek) => (x.id === 'join' || x.id === 'refuse' ? respondToWarCall(s, x.id === 'join') : respondToWarCall(s, { level: x.id, strait: x.bogaz }));
  /** Dünya `s`den `y`ye geçerse biten anlaşmalar ve düşen birlik yüzünden geri alınacak puan (eksi) ile biten bağlar. */
  function kopan(y: GameState) {
    const eski = blocsOf(s, ben), b0 = new Set(eski.flatMap((b) => b.members)), b1 = new Set(blocsOf(y, ben).flatMap((b) => b.members)), birlik = (n: number) => carpili('birlik', n), liste: { id: string; ad: string; tur: string; puan: number }[] = [];
    for (const k in s.treaties) if (!(k in y.treaties)) { const t = s.treaties[k]; if (t.a !== ben && t.b !== ben) continue; const d = t.a === ben ? t.b : t.a; liste.push({ id: d, ad: adi(d), tur: TREATY_NAMES[t.type], puan: isAtWar(y, t.a, t.b) ? 0 : -(anlasmaPuan[k] ?? 0) }); }
    let n = liste.reduce((m, x) => m + x.puan, 0);
    if (b0.size && !b1.size) n -= birlik(PUAN.birlik + PUAN.uye * (b0.size - 1)); else for (const m of b0) if (m !== ben && !b1.has(m)) n -= birlik(PUAN.uye);
    return { puan: n, liste };
  }
  /** Yaptırım ya da kuşatma hamlesinin ardından hedefin karşılığı ve biten anlaşmalar; hamle kopyada işletilir. */
  function baskiSonuc(id: string, uygula: (x: GameState) => GameState, tepki = true) {
    const y0 = uygula(s); if (y0 === s) return { puan: 0, liste: [] as ReturnType<typeof kopan>['liste'], uyari: '' };
    const y = settleTies(tepki ? baskiTepkisi({ s: y0, ben, profiller: PROFILLER, cepheGuc, adi, durum: structuredClone(tepkiDurum) }, id, 'yaptirim').s : y0), b = kopan(y), n = Math.max(-puan, b.puan);
    const L = [...(isSanctioning(y, id, ben) && !isSanctioning(s, id, ben) ? [tx`${adi(id)} karşı yaptırım uygular`] : []), ...(Object.keys(y.trade?.restrictions ?? {}).length > Object.keys(s.trade?.restrictions ?? {}).length ? [tx`${adi(id)} sana ihracatı kısıtlar`] : []), ...b.liste.map((x) => tx`${x.ad}: ${x.tur} biter`)];
    return { puan: n, liste: b.liste, uyari: L.length ? L.join(', ') + (n ? `: ${tx`−${-n} puan`}` : '') : '' };
  }
  /** Kuşatma hamlelerine karşılığını ve bozacağı anlaşmaları ekler. */
  const hamleEk = (id: string, K: ReturnType<typeof kusatmaGorunum>) => ({ ...K, hamle: K.hamle.map((h) => { const b = h.var || h.engel || isAtWar(s, ben, id) ? { puan: 0, liste: [], uyari: '' } : baskiSonuc(id, (x) => startMove(x, ben, id, h.id)); return { ...h, puan: b.puan, uyari: b.uyari, biten: { puan: b.puan, liste: b.liste } }; }) });
  /** İsteği kabul etmenin toplam puanı ve bozacağı bağlar. */
  function istekEk(i: Istek) {
    const b = i.tur === 'yaptirim' ? baskiSonuc(i.hedef!, (x) => imposeSanction(x, ben, i.hedef!), false) : null;
    return { puan: Math.max(-puan, carpili('istek', PUAN.istek) + (b?.puan ?? 0)), biten: { puan: b?.puan ?? 0, liste: b?.liste ?? [] }, uyari: b?.uyari ?? '', on: istekOn(i), red: i.tur === 'koruma' && hasTreaty(s, ben, i.kim, 'alliance') ? tx('Reddedersen ilişki 3 düşer.') : tx('Reddedersen bir şey değişmez.') };
  }
  /** Çağrının yanıtları. Puan, yanıtın kopyada işletilmesiyle bulunur: biten anlaşmaların ve düşen birliğin geri aldığı puan da yazar. */
  function cagriPuanli(): CagriSecenek[] {
    const c = s.pendingWarCall!, sozlu = isGuaranteeing(s, ben, c.allyId) && !hasTreaty(s, ben, c.allyId, 'alliance');
    return cagriSecenek(s, ben).map((x) => {
      const y = settleTies(cagriUygula(x)); let n = x.id === 'refuse' ? (sozlu && !c.offensive ? -PUAN.garanti : 0) : carpili('soz', SOZ_PUAN[x.id]);
      n = Math.max(-puan, n + kopan(y).puan); return { ...x, puan: n, alt: n ? `${x.alt} ${n > 0 ? tx`+${n} puan` : tx`−${-n} puan`}` : x.alt };
    });
  }
  /** Dünyanın hali: adı, etkileri ve kaç gün daha süreceği. */
  const hava = () => { const m = moodOf(s), f = s.fortune; return m && f ? { id: f.mood, ad: m.label, metin: m.description, etkiler: m.effects, kalan: Math.max(0, f.until - s.day) } : null; };
  const ozet = () => {
    const c = me();
    const loj = c ? countryLogistics(s, ben) : null;
    return {
      gun: s.day, puan, dokum, yasiyor: !!c, ad: adi(ben), para: c ? para(armsMoney(c)) : 0, guc: c ? guc(ben) : 0, silahsiz: Math.max(0, (c?.demilitarizedUntil ?? 0) - s.day), yedek: c ? yedek() : 0,
      istikrar: Math.round(c?.stability ?? 0), destek: Math.round(c?.support ?? 55), diplomasi: Math.floor(c?.diplomaticCapital ?? 0),
      tehdit: Math.round(c?.threat ?? 0), tehditSinir: { kurulur: COALITION_FORMS, dagilir: COALITION_BREAKS, gunluk: THREAT_DECAY * 24, kurulu: (s.coalitions?.[ben]?.members ?? []).filter((x) => s.countries[x]).length }, yorgunluk: Math.round(c?.warExhaustion ?? 0), ekonomi: c ? Math.round(c.gdp / GSYIH * 100) : 0,
      ikmalSkor: c ? supplyHealthScore(s, ben) : 0, cephane: loj ? Math.round(loj.ammoDays) : 0, yakit: loj ? Math.round(loj.fuelDays) : 0, fuze: loj ? loj.missiles : 0,
      kabineAktif: BAKAN_IDS.filter((id) => kabineDurum.bakanlar[id].otonom).length,
      doktrin: c ? { id: c.doctrine, ad: DOCTRINES[c.doctrine].label, bekle: canChangeDoctrine(s, ben) } : null,
      savas: c ? warsOf(s, ben).map((w) => (w.attacker === ben ? w.defender : w.attacker)) : [], alinan: alinan(s), uydular: uydular(s), duzenZafer,
      karakterAd: KARAKTER[benimKarakter].ad, karakterCarpanAd: KARAKTER_CARPAN_AD[benimKarakter],
    };
  };

  function tesisler() {
    const cf = countryFacilities(s, ben);
    return {
      enflasyonIsisi: Math.round(cf.inflationHeat * 100) / 100,
      bakim: para(facilityDailyUpkeep(s, ben) * 24),
      yuva: cf.building.length,
      azamiYuva: MAX_CONCURRENT_BUILDS,
      hasarGun: hasarlar(s, ben, para).find((h) => h.id === 'facility')?.gun ?? 0,
      insaatlar: cf.building.map((b) => ({
        id: b.type,
        ad: FACILITIES[b.type].label,
        kisa: FACILITIES[b.type].short,
        kalan: Math.max(1, b.untilDay - s.day),
        yuzde: Math.min(100, Math.max(4, Math.round(((s.day - b.startedDay) / Math.max(1, b.totalDays)) * 100))),
      })),
      liste: FACILITY_IDS.map((id) => {
        const sp = FACILITIES[id];
        const adet = cf.counts[id] ?? 0;
        const suren = cf.building.find((b) => b.type === id);
        return {
          id,
          ad: sp.label,
          kisa: sp.short,
          ozet: sp.summary,
          kazanc: tesisKazanc(s, ben, id, PARA),
          bakim: id === 'energyPlant' || !me() ? 0 : Math.round(((facilityUpkeep(me(), id) * 24) / PARA) * 10) / 10,
          adet,
          azami: sp.maxCount,
          bedel: para(facilityCost(s, ben, id)),
          gun: sp.buildDays,
          engel: canBuildFacility(s, ben, id) ?? '',
          surer: suren ? Math.max(1, suren.untilDay - s.day) : 0,
        };
      }),
    };
  }
  function tesisKurUlusal(type: FacilityId) {
    const engel = canBuildFacility(s, ben, type);
    if (engel) return { ok: false, neden: engel };
    const ok = yap(() => { s = startFacilityBuild(s, ben, type); });
    if (ok) olaylar.push({ tur: 'bilgi', metin: tx`${FACILITIES[type].label} inşaatı başlatıldı (${zaman(FACILITIES[type].buildDays)}).` });
    return { ok, neden: ok ? '' : tx('Başlatılamadı') };
  }
  function piyasa() {
    return GOOD_IDS.map((g) => {
      const q = spotQuote(s, ben, g);
      return {
        id: q.good,
        ad: q.label,
        fiyat: q.price,
        fark: q.changePct,
        egilim: q.trend,
        gecmis: q.history,
        stok: q.stockDays,
        denge: q.dailyBalance,
        alBedel: para(q.buyCost),
        satGelir: para(q.sellRevenue),
        alEngel: q.buyBlock ?? '',
        satEngel: q.sellBlock ?? '',
      };
    });
  }
  function spotIslem(good: GoodId, yon: 'buy' | 'sell') {
    let res = { ok: false, mesaj: '' };
    yap(() => {
      const r = executeSpotTrade(s, ben, good, yon);
      if (r.ok) {
        s = r.state; (kabineDurum.spot ??= {})[good] = { yon, gun: s.day, el: true };
        olaylar.push({ tur: yon === 'sell' ? 'iyi' : 'bilgi', metin: r.message });
      }
      res = { ok: r.ok, mesaj: r.message };
    });
    return res;
  }
  function lojistik() {
    const log = countryLogistics(s, ben);
    const cf = countryFacilities(s, ben);
    const cap = maxMissileCap(s, ben);
    const maxStok = reserveCap(s, ben);
    return {
      skor: supplyHealthScore(s, ben),
      cephane: Math.round(log.ammoDays),
      yakit: Math.round(log.fuelDays),
      maxStok,
      cephaneNet: Math.round(log.ammoNet * 10) / 10,
      yakitNet: Math.round(log.fuelNet * 10) / 10,
      fuze: log.missiles,
      fuzeKapasite: cap,
      fuzeIlerleme: Math.round(log.missileProgress * 100),
      kalkan: Math.round(missileDefenseRate(s, ben) * 100),
      depoSayi: cf.counts.supplyDepot,
      siloSayi: cf.counts.missileSilo,
      acilBedel: para(resupplyCost(s, ben)),
      acilEngel: log.ammoDays >= maxStok - 3 && log.fuelDays >= maxStok - 3 ? tx('Depolar dolu') : armsMoney(me()) < resupplyCost(s, ben) ? tx('Hazine yetersiz') : '',
      acilGun: resupplyDays(s, ben),
      hasarlar: hasarlar(s, ben, para),
      cepheKaybi: cepheKaybi(s, ben),
      vuruslar: sonVuruslar(s, ben, adi),
      bekleme: Math.max(0, log.lastStrikeDay + MISSILE_COOLDOWN_DAYS - s.day),
    };
  }
  function acilIkmal() {
    let res = { ok: false, mesaj: '' };
    yap(() => {
      const r = emergencyResupply(s, ben);
      if (r.ok) {
        s = r.state;
        olaylar.push({ tur: 'iyi', metin: r.message });
      }
      res = { ok: r.ok, mesaj: r.message };
    });
    return res;
  }
  /** Toparlanma planı: ordusu dağılan ülkenin beş günlük onarımı. */
  function toparlaGor() {
    const c = me(), r = c?.recovery; if (!c) return null;
    return { suren: !!r?.on, kalan: r?.on ? r.until - s.day : 0, hak: RECOVERY.uses - (r?.used ?? 0), mevcut: Math.round((c.troops / Math.max(1, c.armyBase ?? c.troops)) * 100), esik: RECOVERY.below * 100, engel: recoveryBlock(s, ben) ?? '', gun: RECOVERY.days / 24, donecek: Math.round((r?.on ? r.callup * (r.until - s.day) : Math.max(0, (c.armyBase ?? c.troops) - c.troops) * RECOVERY.callup)), hiz: RECOVERY.pace, gider: Math.round((1 - RECOVERY.upkeep) * 100) };
  }
  const toparla = () => yap(() => { s = startRecovery(s, ben); });
  /**
   * Jetonla alınan günlük kaynak desteği. Yalnız kaynak doldurur ya da süren araştırmayı hızlandırır; asker, silah ve puan vermez.
   * Kimin kaç kez alabileceğini sunucu belirler, hamle deftere yalnız jeton düşülünce yazılır.
   */
  function destekGor() {
    const c = me(), log = c && countryLogistics(s, ben), cap = c ? reserveCap(s, ben) : 0;
    return (Object.keys(DESTEK) as DestekTur[]).map((id) => ({ id, n: DESTEK[id], engel: !c ? tx('olmaz') : id === 'ikmal' ? (log!.ammoDays >= cap - 1 && log!.fuelDays >= cap - 1 ? tx('Depolar dolu') : '') : id === 'diplomasi' ? ((c.diplomaticCapital ?? 0) > 95 ? tx('Diplomasi dolu') : '') : id === 'arastirma' ? (c.research.length ? '' : tx('Süren araştırman yok')) : '' }));
  }
  function destek(tur: DestekTur): boolean {
    if (!Object.hasOwn(DESTEK, tur) || destekGor().find((x) => x.id === tur)!.engel) return false;
    yap(() => {
      const n = DESTEK[tur], c = me();
      if (tur === 'ikmal') { const L = ensureLogistics(s), log = countryLogistics(L, ben), cap = reserveCap(L, ben); s = { ...L, logistics: { ...L.logistics!, byCountry: { ...L.logistics!.byCountry, [ben]: { ...log, ammoDays: Math.max(log.ammoDays, Math.min(cap, log.ammoDays + n)), fuelDays: Math.max(log.fuelDays, Math.min(cap, log.fuelDays + n)) } } } }; return; }
      const her = tur === 'arastirma' ? (dailyResearchPoints(c, diplomaticResearchBonus(s, ben)) * chipSpeed(s, ben)) / Math.max(1, c.research.length) : 0;
      s = { ...s, countries: { ...s.countries, [ben]: tur === 'hazine' ? { ...c, treasury: c.treasury + n * PARA } : tur === 'diplomasi' ? { ...c, diplomaticCapital: Math.min(100, (c.diplomaticCapital ?? 0) + n) } : { ...c, research: c.research.map((r) => ({ ...r, progress: Math.max(r.progress, Math.min(r.cost, r.progress + her * n)) })) } } };
    });
    return true;
  }
  function fuzeAt(id: string, hedef: MissileTargetKind, adet: number) {
    let res = { ok: false, isabet: 0, mesaj: '' };
    yap(() => {
      const r = launchStrike(s, ben, id, hedef, adet);
      if (r.ok) s = r.state;
      res = { ok: r.ok, isabet: r.event?.hits ?? 0, mesaj: r.event ? vurusRaporu(r.event, ben, adi).metin : r.reason };
    });
    const o = olaylar.find((x) => x.metin === res.mesaj); if (o) o.sessiz = true; // sonucu panel zaten gösterdi
    return res;
  }
  function onar(hedef: MissileTargetKind) {
    let res = { ok: false, mesaj: '' };
    yap(() => { const r = repairSite(s, ben, hedef); if (r.ok) s = r.state; res = { ok: r.ok, mesaj: r.message }; });
    return res;
  }

  /** O koldan bir birliğin orduna katacağı güç. */
  const gucBirim = (u: UnitType) => { const c = me(); if (!c) return 1; const f = { ...c.forces, [u]: c.forces[u] + 100 }; return (strength({ ...c, forces: f, troops: manpowerTotal(f) }, s.customModels) - strength(c, s.customModels)) / TEMEL; };
  const sezon = sezonKur({
    ...(cok ? { cok: { ev: cok.ev, kime: (id: string) => cok.motor(id)?.sezonUc.baglam ?? null, oteki: () => cok.oteki().map((m) => m.sezonUc.uc) } } : {}),
    al: () => s, koy: (x) => { s = x; }, ben, tohum, durum: sezonD, profil: (id) => !!PROFILLER[id], adi, guc, tablo, hakimBolge: () => bolgeler().hakimSayisi, odul: oduller, say: (ad, n, metin, ulke) => { if (ad === 'caydir' || (ad === 'koalisyon' && n === DAGITMA_PUAN)) sayac.caydirma = (sayac.caydirma ?? 0) + 1; say(ad, n, metin, ulke); }, carpili, garantiPuan: PUAN.garanti,
    ikili: { ben, tohum, para: PARA, adi, birimGuc: (u) => Math.max(0.01, gucBirim(u)), gucu: (y) => Math.round((strength(y.countries[ben], y.customModels) / TEMEL) * 100), imzaPuan, kararPuan: (n) => carpili('karar', n), kopan },
    davet: (kim, hedef) => { istekler.push({ id: 'i' + ++istekNo, kim, hedef, tur: 'ortakSaldiri', bedel: 0, son: s.day + 24, metin: tx`${adi(hedef)} ülkesine birlikte saldırmayı öneriyor. Güçleriniz ${guc(ben) + guc(kim)}, onunki ${savunanGuc(s, guc, kim, hedef)}.`, karsilik: tx('alınan toprağın yarısı; kabul edersen savaş hemen başlar') }); olaylar.push({ tur: 'bilgi', metin: tx`${adi(kim)} seni ${adi(hedef)} ülkesine ortak saldırıya çağırıyor.`, ulke: kim, konu: 'ortakPlan' }); },
    olay: (tur, metin, ulke, konu) => olaylar.push({ tur, metin, ulke, konu }), para: PARA, hazine: () => (me() ? Math.min(armsMoney(me()), me().treasury) / PARA : 0), yap,
  });
  const tepkiIsle = () => { const r = tepkiAdim({ s, ben, profiller: PROFILLER, cepheGuc, adi, durum: tepkiDurum }); s = r.s; for (const o of r.olaylar) olaylar.push(o); };
  const tepkiBaski = (id: string, tur: 'yaptirim' | 'ultimatom' | 'savas') => { const r = baskiTepkisi({ s, ben, profiller: PROFILLER, cepheGuc, adi, durum: tepkiDurum }, id, tur); s = r.s; for (const o of r.olaylar) olaylar.push(o); };
  const kabineIsle = (elle = false) => {
    const r = kabineCalistir({ s, ben, karakter: benimKarakter, profiller: PROFILLER, paraBirim: PARA, adi, durum: kabineDurum, once: sezonD.zirve?.taban ? Object.keys(s.countries).filter((x) => sezonD.zirve!.bolgeler.includes(ulkeBolgesi(x)?.id ?? '')) : [] }, elle);
    s = r.s;
    for (const k of r.alinan) olaylar.push({ tur: 'bilgi', metin: tx`${BAKAN_TANIM[k.bakan].kisa}: ${k.baslik}.` });
    return r.alinan.length;
  };
  const kabine = () => ({
    ton: kabineDurum.ton,
    tonlar: tonlar(),
    tonBekle: me() ? courseWait(me(), s.day) : 0,
    otoFuze: kabineDurum.otoFuze,
    tabanKoruma: kabineDurum.tabanKoruma,
    aktifSayi: BAKAN_IDS.filter((id) => kabineDurum.bakanlar[id].otonom).length,
    bakanlar: BAKAN_IDS.map((id) => ({
      ...BAKAN_TANIM[id],
      ...kabineDurum.bakanlar[id],
    })),
    rapor: [...kabineDurum.rapor].reverse(),
  });
  const danismanIsle = (elle = false) => { const r = danismanCalistir({ s, ben, karakter: benimKarakter, profiller: PROFILLER, paraBirim: PARA, adi, durum: danismanDurum }, elle); s = r.s; for (const k of r.alinan) olaylar.push({ tur: 'bilgi', metin: tx`Danışman: ${k.baslik}.` }); return r.alinan.length; };
  const danisman = () => ({ mod: danismanDurum.mod, modlar: DANISMAN_MODLARI, karakter: benimKarakter, karakterAd: KARAKTER[benimKarakter].ad, oncelik: KARAKTER_ONCELIK[benimKarakter], sonGun: danismanDurum.sonGun, rapor: [...danismanDurum.rapor].reverse() });
  /** Başka bir oyuncu mu? Ona yapılan teklifi kendisi yanıtlar. */
  const oyuncuMu = (id: string) => !!cok && needsConsent(s, ben, id);
  const gonderildi = (x: { state: GameState; error: string | null }, id: string) => { s = x.state; olaylar.push({ tur: x.error ? 'kotu' : 'bilgi', metin: x.error ?? tx`Teklifin ${adi(id)} ülkesine iletildi. Yanıtı oyuncu verecek.`, ulke: id }); };
  /** Çevrimiçi: dünyanın yeni hali başka bir motordan geldi; yalnız puan ve haber çıkar. */
  const izle = (yeni: GameState) => { const o = s; if (yeni === o) return; s = yeni; hafifce(() => karsilastir(o)); verilen = null; };
  /** Çevrimiçi: bu saatte dünyanın ilerlemesini işler (ev sahibi) ve oyuncunun kendi işlerini yürütür. */
  const dunyaIsle = (yeni: GameState) => hafifce(() => yap(() => { s = yeni; }));
  const saatIsi = () => { if (!me()) return; const son = s.day >= SEZON_ADIM; if (son) masaKapat(); hafifce(() => yap(() => { if (son) { sezon.gun(); return; } s = hedefYurut(s, ben); istekGun(); kararGun(); tepkiIsle(); kabineIsle(false); sezon.gun(); bolgeAdim(); })); if (olaylar.length > OLAY_EN_COK) olaylar.splice(0, olaylar.length - OLAY_EN_COK); };
  const disaAktar = (): MotorAnlik => ({ nufuz: true, ben, tohum, zorluk, s: cok ? (null as unknown as GameState) : structuredClone(s), puan, bitti, ilkBagimli, sayac: { ...sayac }, dokum: { ...dokum }, kayip: cok ? {} : structuredClone(kayip), yeniSinir: cok ? [] : [...yeniSinir], istekler: structuredClone(istekler), istekNo, zar, sonIstek: { ...sonIstek }, tepki: structuredClone(tepkiDurum), danisman: structuredClone(danismanDurum), kabine: structuredClone(kabineDurum), sezon: cok ? sezonAyir(sezonD) : structuredClone(sezonD), imzaBitti, hakimBolgeler: [...hakimBolgeler], sonBolgeGun, duzenIlanGun, duzenZafer, oduller: [...oduller], tekPaylasSon: { ...tekPaylasSon }, anlasmaPuan: { ...anlasmaPuan }, kararlar: structuredClone(kararlar) });

  return {
    izle, hedefKontrol, dunyaIsle, saatIsi, toprakOldu, zirveUc, sezonUc: { uc: sezon.uc, baglam: sezon.baglam }, puanVer: () => ({ puan, dokum }), olayGor: () => olaylar,
    ben, get s() { return s; }, set s(x: GameState) { s = x; }, adi, guc, ozet, hava, hedef, imza, bolgeler, duzen, duzenIlan, isler, savaslar, cepheler, cepheDagit, ordular, yedek, kurGor, ulke, tablo, karne, diplomasi, istekYanit, savasAc, zorDurum, masaOneriler, masaYanit, savasHazirlik, savasCagir, kaynak, gecitler, kollar, arastirma, karar, cagri, danisman, kabine, tesisler, tesisKurUlusal, piyasa, spotIslem, lojistik, acilIkmal, toparla, toparlaGor, yonetimler, yonet, direnis, geriAl, satYanit, destek, destekGor, fuzeAt, onar, fuzeEfektleri: () => fuzeKuyruk.splice(0), disaAktar,
    kabineTon(ton: SiyasiTon) { if (!me() || ton === kabineDurum.ton || courseWait(me(), s.day)) return false; tonUygula(kabineDurum, ton); return yap(() => yonYaz(s.day)); },
    kabineBakanOtonom(id: BakanId, ac: boolean) { if (kabineDurum.bakanlar[id]) kabineDurum.bakanlar[id].otonom = ac; return true; },
    kabineBakanOncelik(id: BakanId, sev: OncelikSeviye) { if (kabineDurum.bakanlar[id]) kabineDurum.bakanlar[id].oncelik = sev; return true; },
    kabineOtoFuze(ac: boolean) { kabineDurum.otoFuze = ac; return true; },
    kabineTaban(ac: boolean) { kabineDurum.tabanKoruma = ac; return true; },
    kabineCalistir() { let n = 0; yap(() => { n = kabineIsle(true); }); return n; },
    /** Sezon günü ya da ayar değişmedikçe yeniden hesaplanmaz. */
    onizleme: () => { const c = me(), k = c ? [Math.floor(s.day / 24), c.taxRate, ...Object.values(c.spending), c.course, c.techs.length, s.finance?.books[ben]?.stance].join() : ''; if (onizK !== k) { onizK = k; onizV = ekonomiOnizleme(s, ben, GSYIH, PARA); } return onizV; },
    icYonetim: () => icYonetimOzet(s, ben, PARA), ekonomi: () => ekonomiOzet(s, ben),
    vergi: (k: VergiKademe) => yap(() => { s = vergiAyarla(s, ben, k); }),
    butce: (a: SpendingKey, k: ButceKademe) => yap(() => { s = butceAyarla(s, ben, a, k); }),
    finans: () => finansOzet(s, ben, PARA, adi),
    paraPol: (st: MoneyStance) => yap(() => { s = paraPolAyarla(s, ben, st); }),
    tahvil: () => yap(() => { s = tahvilSat(s, ben); }),
    borcOde: () => yap(() => { s = borcOdeYap(s, ben); }),
    paraBas: () => yap(() => { s = paraBasYap(s, ben); }),
    imf: () => yap(() => { s = imfBaslat(s, ben); }),
    krediVer: (id: string) => yap(() => { s = krediVerYap(s, id); }),
    krediIste: (id: string) => yap(() => { s = krediIsteYap(s, id); }),
    krediAffet: (loanId: number) => yap(() => { s = krediAffetYap(s, loanId); }),
    krediKapat: (loanId: number) => yap(() => { s = krediKapatYap(s, loanId); }),
    tesisKur(id: string) { const ok = yap(() => { s = tesisKurYap(s, id); }); const metin = tx`${adi(id)} ülkesinde ortak üretim tesisi kuruldu.`; if (ok) { if (ilk('f:' + id)) say('tesis', TESIS_PUAN, metin, id); else olaylar.push({ tur: 'iyi', metin, ulke: id }); } return ok; },
    bm: () => bmDurum(s, ben, adi),
    bmAday() { let r = { ok: false, neden: '' as string | undefined }; yap(() => { const x = bmAdayOl(s, ben); s = x.s; r = { ok: x.ok, neden: x.neden }; }); return r; },
    bmOy(oy: UnVote) { let r = { ok: false, neden: '' as string | undefined }; yap(() => { const x = bmOyVer(s, ben, oy); s = x.s; r = { ok: x.ok, neden: x.neden }; }); return r; },
    bmKulis(uyeId: string, yon: 1 | -1) { let r = { ok: false, neden: '' as string | undefined }; yap(() => { const x = bmKulisYap(s, ben, uyeId, yon); s = x.s; r = { ok: x.ok, neden: x.neden }; }); return r; },
    bmTasari(hedefId: string, tur: UnKind) { let r = { ok: false, neden: '' as string | undefined }; yap(() => { const x = bmTasariGetir(s, ben, hedefId, tur); s = x.s; r = { ok: x.ok, neden: x.neden }; }); return r; },
    yillikKarne: () => karneOzet(s, ben, adi),
    yillikOkundu: () => yap(() => { s = karneOkundu(s); }),
    katmanRenk(katman: 'siyasi' | 'iliski' | 'guc' | 'bolge' | 'ikmal', ulkeId: string): string | null {
      if (katman === 'siyasi') return null;
      const sahipId = (() => { let k = ulkeId, n = 0; while (s.annexed[k] && n++ < 6) k = s.annexed[k]; return s.countries[k]?.overlordId ?? k; })();
      if (katman === 'iliski') {
        if (sahipId === ben) return '#3f7cf0';
        if (!s.countries[sahipId]) return '#4b5a61';
        if (isAtWar(s, ben, sahipId)) return '#d8322a';
        const r = getRelation(s, ben, sahipId);
        return r >= 55 ? '#2eb872' : r >= 25 ? '#72c98d' : r <= -55 ? '#df4b39' : r <= -25 ? '#e08944' : '#5e7680';
      }
      if (katman === 'guc') {
        if (!s.countries[sahipId]) return '#4b5a61';
        const p = guc(sahipId);
        return p >= 180 ? '#b23ec9' : p >= 125 ? '#e03e2d' : p >= 85 ? '#e08c34' : p >= 50 ? '#d8c04a' : '#58897a';
      }
      if (katman === 'ikmal') {
        if (!s.countries[sahipId]) return '#4b5a61';
        const sc = supplyHealthScore(s, sahipId);
        return sc >= 75 ? '#2eb872' : sc >= 55 ? '#5bc49f' : sc >= 35 ? '#e0a23b' : '#d8322a';
      }
      const b = ulkeBolgesi(ulkeId);
      if (!b) return sahipId === ben ? '#e0382c' : '#52656e';
      return hakimBolgeler.has(b.id) ? '#ffd76a' : (BOLGE_RENK[b.id] ?? '#6e8c8a');
    },
    silahTicaret: (id?: string) => silahTicaret(s, ben, PARA, id), silahBagi: (id: string) => silahBagi(s, id), silahDunya: () => silahDunya(s, PARA), silahFirsat: () => silahFirsat(s, ben, PARA),
    silahAl(id: string, tip: TradableUnit) { let r = { ok: false, neden: '' as string | undefined }; yap(() => { const x = silahSatinAl(s, ben, id, tip); s = x.s; r = { ok: x.ok, neden: x.neden }; }); return r; },
    silahSat(id: string, tip: TradableUnit) { let r = { ok: false, neden: '' as string | undefined }; yap(() => { const x = silahIhracEt(s, ben, id, tip); s = x.s; r = { ok: x.ok, neden: x.neden }; if (x.ok) say('silah', SILAH_PUAN, tx`${adi(id)} ülkesine silah sattın.`, id); }); return r; },
    yardimGonder(id: string) { const engel = aidBlock(s, ben, id) ?? ''; if (!engel) yap(() => { s = sendWarAid(s, ben, id); }); return { ok: !engel, neden: engel }; },
    tekAl(id: string, tek: TechId) { const engel = techBuyBlock(s, ben, id, tek) ?? ''; if (!engel) yap(() => { s = buyTech(s, ben, id, tek); }); return { ok: !engel, ad: TECHS[tek]?.name ?? '', neden: engel }; },
    lisansAl(id: string, model: ModelId) { let r = { ok: false, ad: '' as string | undefined, neden: '' as string | undefined }; yap(() => { const x = uretimLisansiAl(s, ben, id, model); s = x.s; r = { ok: x.ok, ad: x.ad, neden: x.neden }; if (x.ok) say('silah', SILAH_PUAN, tx`${adi(id)} ülkesinden ${x.ad} üretim lisansı alındı.`, id); }); return r; },
    tekPaylas(id: string, techId: TechId) { let r = { ok: false, ad: '' as string | undefined, neden: '' as string | undefined }; yap(() => { const x = teknolojiPaylas(s, ben, id, techId, tekPaylasSon); s = x.s; r = { ok: x.ok, ad: x.ad, neden: x.neden }; if (x.ok) say('tekPaylas', tekPuan(), tx`${adi(id)} ile ${x.ad} teknolojisi paylaşıldı.`, id); }); return r; },
    danismanMod(m: DanismanMod) { danismanDurum.mod = m; if (m !== 'kapali') danismanDurum.sonGun = Math.min(danismanDurum.sonGun, s.day - 4); return true; },
    danismanCalistir() { let n = 0; yap(() => { n = danismanIsle(true); }); return n; },
    olaylar: () => olaylar.splice(0), yollar: () => (s.trade && me() ? tradeLines(s, ben, 10) : []), sahip: () => s.annexed, uydu: (id: string) => s.countries[id]?.overlordId ?? null, iliski: (id: string) => (s.countries[id] ? getRelation(s, ben, id) : 0), gecer: (id: string) => mayPass(s, ben, id), sinirda: (id: string) => canDeployTo(s, ben, id), cepheGuc,
    /** Bir ülkenin bir sınırdaki asker gücü (yığınak görüntüsü için). */
    yigin: (kim: string, kime: string) => Math.round((s.deployments[`${kim}>${kime}`] ?? 0) / Math.max(1, s.countries[kim]?.troops ?? 1) * (s.countries[kim] ? guc(kim) : 0)),
    ilerle() { if (s.pendingDecision || s.pendingWarCall || sezon.bekliyor() || !me()) return false; const son = s.day === SEZON_ADIM - 1, r = yap(() => { s = tick(s); s = hedefYurut(s, ben); istekGun(); tepkiIsle(); kabineIsle(false); kararGun(); if (!son) { sezon.gun(); bolgeAdim(); } }); if (son) { masaKapat(); yap(() => sezon.gun()); } return r; },
    ortakTehdit, ortakAyir, planlar, kiskac,
    bolge, zirve, bolgeHarita: () => bolgeHarita(s, ben, sezonD.zirve),
    /** Bölge sayfasındaki bağı kurar; bedeli, puanı ve kabul kuralı o bağın kendi düğmesiyle aynıdır. */
    nufuzHamle(id: string, tur: BagTur) {
      const h = bagHamleleri(s, ben, id, tesisBag(id)).find((x) => x.tur === tur); if (!h || h.engel) return { ok: false, neden: h?.engel ?? tx('Bu bağ artık kurulamaz') };
      const ok = tur === 'elci' ? (this.elci(id), envoysOf(s, ben).some((e) => e.to === id)) : tur === 'garanti' ? (this.garanti(id), isGuaranteeing(s, ben, id)) : tur === 'davet' ? this.davet(id) : tur === 'tesis' ? !!this.tesisKur(id) : this.anlas(id, tur);
      return { ok, neden: ok ? '' : tx('Teklifini reddetti.') };
    },
    perde: sezon.gorunum, sezonPencere: sezon.pencere, sezonSec: (i: number) => { const p = sezon.pencere(), o = s, r = sezon.sec(i); if (r && p && p.tur !== 'perde' && p.secenek[i]) kararYaz(o, p.ad, p.secenek[i].ad, p.ulke, 0); return r; },
    kararVer: (i: number) => { const k = karar(), p = s.pendingDecision, o = s; if (!k || !p) return false; const n = kararPuan(p)[i]; if (!yap(() => { s = resolveDecision(s, i); })) return false; const x = kararYaz(o, k.ad, k.ayrinti[i].ad, k.ulkeId, k.puanlar[i]); if (n) say('karar', n, `${k.ad}: ${k.ayrinti[i].ad}. ${x ? sonucKisa(x) : ''}`); return true; }, kararKaydi,
    sonuc, 
    /** Müttefik çağrısına yanıt: true/'join' savaşa girer, false/'refuse' uzak durur, ötekiler önlemle yetinir. */
    cagriYanit: (e: boolean | string) => yap(() => {
      const c = s.pendingWarCall; if (!c) return;
      const id = e === true ? 'join' : e === false ? 'refuse' : e, o = cagriSecenek(s, ben).find((x) => x.id === id);
      if (o?.engel) return;
      const garantili = !c.offensive && isGuaranteeing(s, ben, c.allyId) && !hasTreaty(s, ben, c.allyId, 'alliance');
      if (id === 'join' || id === 'refuse' || !o) {
        s = o ? cagriUygula(o) : respondToWarCall(s, false);
        if (id === 'join' && isAtWar(s, ben, c.attackerId)) say('soz', SOZ_PUAN.join, tx`${adi(c.allyId)} için savaşa girdin.`, c.allyId);
        else if (id !== 'join' && garantili) say('soz', -PUAN.garanti, tx`${adi(c.allyId)} için verdiğin koruma sözünden döndün.`, c.allyId);
        return;
      }
      s = cagriUygula(o); const soz = SOZ_PUAN[id as keyof typeof SOZ_PUAN];
      if (soz) say('soz', soz, tx`${adi(c.allyId)} ülkesine destek verdin.`, c.allyId); else olaylar.push({ tur: 'bilgi', metin: tx`${adi(c.attackerId)} saldırısını kınadın.`, ulke: c.attackerId });
    }),
    gonder: (g: string, id: string | null) => yap(() => { elYaz(g); s = updateArmyGroup(s, ben, g, { assignedTo: id }); if (id) tepkiIsle(); }),
    /** Kaç ordunun yeri değişti, onu döndürür. */
    hepsiniGonder: (id: string | null, ids?: string[]) => { let n = 0; yap(() => {
      const L = groupsOf(s, ben).filter((g) => !ids || ids.includes(g.id));
      for (const g of L) {
        if (id && g.assignedTo === id) continue;
        if (!id && !g.assignedTo) continue;
        s = updateArmyGroup(s, ben, g.id, { assignedTo: id }); elYaz(g.id);
        if ((groupsOf(s, ben).find((x) => x.id === g.id)?.assignedTo ?? null) === id) n++;
      }
      if (id) tepkiIsle();
    }); return n; },
    emirVer: (id: string, e: FrontOrder | null) => yap(() => { s = emirVer(s, ben, id, e); }),
    /** Diplomasi ödeyip rakibin sonraki emrini öğrenir; bedel aynı savaşta her seferinde artar. */
    casus(id: string) { if (oyuncuMu(id)) { olaylar.push({ tur: 'bilgi', metin: tx('Bir oyuncunun emri casuslukla öğrenilmez.'), ulke: id }); return false; } const w = s.wars[pairKey(ben, id)], b = casusBedel(s, w, ben); if (!w || w.spied?.by === ben || (me().diplomaticCapital ?? 0) < b) return false; return yap(() => { diplo(-b); s = casusluk(s, ben, id); }); },
    /** Düğmelerde yazan kesin puanlar. */
    kesinPuan: { kiskac: carpili('savas', PUAN.kiskac), emir: carpili('emir', PUAN.emir), emirKayip: PUAN.emirKayip, istek: carpili('istek', PUAN.istek), garanti: carpili('garanti', PUAN.garanti), uye: carpili('birlik', PUAN.uye), birlik: carpili('birlik', PUAN.birlik), silah: carpili('silah', SILAH_PUAN), get tekPaylas() { return carpili('tekPaylas', tekPuan(false)); }, // her paylaşımda azalır
      tesis: carpili('tesis', TESIS_PUAN), model: carpili('model', PUAN.model), yukselt: carpili('yukselt', YUKSELT_PUAN), teknoloji: carpili('teknoloji', PUAN.teknoloji), yildiz: carpili('bolge', BOLGE_GUNLUK), kusatma: carpili('kusatma', PUAN.kusatma), kusatmaToprak: carpili('kusatma', PUAN.kusatma) + carpili('toprakAl', KUSATMA_TOPRAK), toprakPay: KUSATMA_TOPRAK },
    savasHesap: (id: string) => { if (hesapKimin !== s) { hesapKimin = s; hesaplar.clear(); } const h = hesaplar.has(id) ? hesaplar.get(id)! : savasHesap(s, ben, id, { butce: kabineDurum.bakanlar.maliye.otonom, yedek: kabineDurum.bakanlar.harekat.otonom }), w = s.wars[pairKey(ben, id)]; hesaplar.set(id, h); return h && { ...h, ben: Math.round((h.ben / TEMEL) * 100), o: Math.round((h.o / TEMEL) * 100), puan: { kazan: carpili('savas', kazanHam(h.guc, 35)), kazanEn: carpili('savas', kazanHam(h.guc, 100)), uydu: carpili('savas', kazanHam(h.guc, 100)) + odulKalan('u:' + id, carpili('uydu', zaferPuan(PUAN.uydu, h.guc))), ilhak: ilhakPuan(h.guc), kayip: kayipPuan(PUAN.savasKayip, h.guc) }, dokum: { ben: gucDokum(s, ben, TEMEL), o: gucDokum(s, id, TEMEL) }, savas: !!w }; },
    emirler: (id: string) => { const e = emirGorunum(s, ben, id); const bos = !((s.deployments[`${ben}>${id}`] ?? 0) > 0); return e && { ...e, bos, puan: bos || e.bitti ? 0 : carpili('emir', emirPuan(PUAN.emir, gucOrani(s, ben, id, s.wars[pairKey(ben, id)]))), puanKayip: bos || e.bitti ? 0 : PUAN.emirKayip, hedef: hedefGorunum(s, ben, id, PARA, carpili('emir', PUAN.cepheHedef)) }; },
    hedefSec(id: string, goal: AimGoal) { const k = pairKey(ben, id), neden = aimBlock(s, k, ben, goal) ?? ''; if (!neden) yap(() => { s = chooseAim(s, k, ben, goal); }); return { ok: !neden, neden }; },
    hedefTahkim(id: string, goal: AimGoal) { const k = pairKey(ben, id), neden = fortBlock(s, k, ben, goal) ?? ''; if (!neden) yap(() => { s = fortify(s, k, ben, goal); }); return { ok: !neden, neden }; },
    yiginakUyari: () => warPrepsAgainst(s, ben).map((w) => ({ id: w.by, ad: adi(w.by), kalan: w.daysLeft, ilan: !!w.ilan, guc: Math.round((s.deployments[`${w.by}>${ben}`] ?? 0) / Math.max(1, s.countries[w.by]?.troops ?? 1) * guc(w.by)) })),
    takviye: (g: string) => yap(() => { const o = groupsOf(s, ben).find((x) => x.id === g); if (!o) return; const y = freeReserveForces(s, ben), f = { ...o.forces }; for (const u of UNIT_TYPES) if (ARMY_ROLES[o.role].templateShares[u] > 0) f[u] += y[u]; s = updateArmyGroup(s, ben, g, { forces: f }); }),
    takviyeTum() {
      let n = 0;
      yap(() => {
        const L = groupsOf(s, ben).slice().sort((a, b) => {
          const wa = a.assignedTo && isAtWar(s, ben, a.assignedTo) ? 0 : a.assignedTo ? 1 : 2;
          const wb = b.assignedTo && isAtWar(s, ben, b.assignedTo) ? 0 : b.assignedTo ? 1 : 2;
          return wa - wb || groupPower(me(), a, s.customModels) - groupPower(me(), b, s.customModels);
        });
        if (!L.length) return;
        const y = freeReserveForces(s, ben);
        const ek = new Map<string, typeof y>();
        for (const o of L) ek.set(o.id, { infantry: 0, armor: 0, air: 0, navy: 0, drones: 0 });
        for (const u of UNIT_TYPES) {
          const top = Math.floor(y[u]);
          if (top <= 0) continue;
          const uygun = L.filter((o) => ARMY_ROLES[o.role].templateShares[u] > 0);
          if (!uygun.length) continue;
          const payTop = uygun.reduce((t, o) => t + ARMY_ROLES[o.role].templateShares[u], 0) || 1;
          let kalan = top;
          uygun.forEach((o, i) => {
            const pay = i === uygun.length - 1 ? kalan : Math.min(kalan, Math.floor((top * ARMY_ROLES[o.role].templateShares[u]) / payTop));
            if (pay > 0) {
              ek.get(o.id)![u] += pay;
              kalan -= pay;
            }
          });
          if (kalan > 0) ek.get(uygun[0].id)![u] += kalan;
        }
        for (const o of L) {
          const d = ek.get(o.id)!;
          if (UNIT_TYPES.every((u) => d[u] <= 0)) continue;
          const f = { ...o.forces };
          for (const u of UNIT_TYPES) f[u] += d[u];
          s = updateArmyGroup(s, ben, o.id, { forces: f });
          n++;
        }
      });
      return n;
    },
    orduKur: (r: ArmyRole) => { let ok = false; yap(() => { ok = orduKur(r); }); return ok; }, dagit: (g: string) => yap(() => { s = dissolveArmyGroup(s, ben, g); }),
    /** Seçilen orduları tek orduda toplar; ad ve görev en güçlüsünden gelir. */
    birlestir(ids: string[]) { const L = groupsOf(s, ben).filter((x) => ids.includes(x.id)).sort((a, b) => groupPower(me(), b, s.customModels) - groupPower(me(), a, s.customModels)); if (L.length < 2) return null; const d = L.some((x) => x.role === 'fleet'); if (d && L.some((x) => x.role !== 'fleet')) return null; const f = { ...L[0].forces }; for (const x of L.slice(1)) for (const u of UNIT_TYPES) f[u] += x.forces[u]; yap(() => { for (const x of L.slice(1)) s = dissolveArmyGroup(s, ben, x.id); s = updateArmyGroup(s, ben, L[0].id, { forces: f }); }); return L[0].id; },
    bol(id: string) { const x = groupsOf(s, ben).find((g) => g.id === id); if (!x) return false; const y = { ...x.forces }, k = { ...x.forces }; for (const u of UNIT_TYPES) { y[u] = Math.floor(x.forces[u] / 2); k[u] = x.forces[u] - y[u]; } if (Object.values(y).every((n) => !n)) return false; const n = s.armyGroups.length; yap(() => { s = updateArmyGroup(s, ben, id, { forces: k }); s = createArmyGroup(s, ben, { name: kurAd(x.role), role: x.role, forces: y, assignedTo: x.assignedTo, stance: x.stance }); }); return s.armyGroups.length > n; },
    nota(id: string) { let m = ''; yap(() => { const x = sendDiplomaticNote(s, ben, id); s = x.state; m = x.message; }); return m; }, ultimatom(id: string, t: UltimatumDemand) { let ok = false; if (oyuncuMu(id)) { olaylar.push({ tur: 'bilgi', metin: tx('Oyuncuya ültimatom verilmez: anlaş ya da savaş aç.'), ulke: id }); return false; } yap(() => { const x = sendUltimatum(s, ben, id, t); s = x.state; ok = x.result.accepted; if (!ok && !x.result.blocked) tepkiBaski(id, 'ultimatom'); }); return ok; }, elciGeri: (id: string) => yap(() => { s = recallEnvoy(s, ben, id); }),
    birlikKur: (k: 'defense' | 'economic') => yap(() => { s = createBloc(s, ben, birlikAd(ben, k), k).state; }), davet(id: string) { let ok = false; yap(() => { const b = birligim(); if (!b) return; if (oyuncuMu(id)) { gonderildi(offerBloc(s, ben, id, b.id), id); return; } const x = inviteToBloc(s, ben, id, b.id); s = x.state; ok = x.result.accepted; }); return ok; }, birlikCik: () => yap(() => { const b = birligim(); if (b) s = leaveBloc(s, ben, b.id); }),
    orduGider,
    terhis: (esya: string, oran = 10) => yap(() => { s = retire(s, ben, esya, oran / 100); }),
    araconar: (m: string) => yap(() => { s = repair(s, ben, m); }), hat: () => (me() ? hatGorunum(s, ben, { temel: TEMEL, para: (x) => Math.round(x / PARA * 10) / 10, gider: ekGider }) : null),
    seckinEgit: (e: EliteId) => yap(() => { s = trainElite(s, ben, e); }),
    envanter: (id: string) => envanter(s, ben, id), odakSec: (id: string, k: ClassId | null) => yap(() => { s = odakSec(s, ben, id, k); }), uret: (u: UnitType, n: number, k?: ClassId) => yap(() => { s = orderUnits(s, ben, u, n, k); }), modernize: (m: string) => yap(() => { s = modernize(s, ben, m); }), program: (b: ModelBranch, n: 2 | 3 | 4, ozellik?: TraitId) => yap(() => { s = startProgram(s, ben, { branch: b, generation: n, trait: ozellik && BRANCH_TRAITS[b].includes(ozellik) ? ozellik : BRANCH_TRAITS[b][0] }); }), modelYukselt: (m: ModelId) => yap(() => { s = startUpgradeProgram(s, ben, m); }),
    doktrin: (d: keyof typeof DOCTRINES) => yap(() => { s = setDoctrine(s, ben, d); }), doktrinler: () => Object.values(DOCTRINES).map((d) => ({ id: d.id, ad: d.label, kisa: d.short, ozet: d.summary, saldiri: Math.round(d.attackBonus * 100), deniz: Math.round((d.navalBonus ?? 0) * 100), savunma: Math.round(d.defenseBonus * 100), hiz: Math.round((d.advanceSpeed - 1) * 100), kayip: Math.round((d.casualtyFactor - 1) * 100), ikmal: Math.round((d.supplyFactor - 1) * 100), birimler: Object.entries(d.unitBonus).map(([k, v]) => ({ id: k, ad: KOL[k as UnitType] ?? k, deger: Math.round((v ?? 0) * 100) })) })), arastir: (t: TechId) => yap(() => { s = startResearch(s, ben, t); }), tekHedef: (t: TechId | '') => yap(() => { s = hedefKoy(s, ben, t || null); }), yukseltmeler: () => yukseltmeler(s, ben, para),
    anlas(id: string, t: TreatyType) { let r = { accepted: false } as ReturnType<typeof proposeTreaty>['result']; yap(() => { if (oyuncuMu(id)) { gonderildi(offerTreaty(s, ben, id, t), id); return; } const x = proposeTreaty(s, ben, id, t); s = x.state; r = x.result; }); return r.accepted; }, bozAnlasma: (id: string, t: TreatyType) => yap(() => { s = cancelTreaty(s, ben, id, t); }),
    elci(id: string) { let m = ''; yap(() => { const x = sendEnvoy(s, ben, id); s = x.state; m = x.message; }); return m; }, garanti: (id: string) => yap(() => { s = guaranteeIndependence(s, ben, id); }), yaptirimKaldirt: (id: string) => { const o = s; yap(() => { s = askRelief(s, ben, id); }); return s === o ? '' : isSanctioning(s, id, ben) ? tx`${adi(id)} yaptırımı kaldırmayı reddetti.` : tx`${adi(id)} yaptırımı kaldırdı.`; }, yaptirim: (id: string, ac: boolean) => yap(() => { const o = s; s = ac ? imposeSanction(s, ben, id) : endSanction(s, ben, id); if (ac && s !== o) tepkiBaski(id, 'yaptirim'); }), yardim: (id: string) => yap(() => { if (me().treasury >= YARDIM * PARA) s = sendAid(s, ben, id, PARA * YARDIM); }),
    teklifYanit: (p: string, e: boolean) => benimle_(() => { const t = s.incomingProposals.find((x) => x.id === p); if (e && t && !proposalStillValid(s, t)) olaylar.push({ tur: 'kotu', metin: tx`${adi(t.from)} teklifi artık geçerli değil.`, ulke: t.from }); const o = s; s = respondToProposal(s, p, e); if (e && t && s !== o) kararYaz(o, teklifMetni(t, false), tx('Kabul ettin'), t.from, 0); }), baris: barisYap, payAl, payYanit, ortakUydu: () => Object.keys(s.joint ?? {}).sort().filter((v) => s.countries[v]?.overlordId).map((v) => ({ id: v, pay: payDurum(v)!.map((x) => ({ id: x.id, n: x.pay })) })), topraklar, bagliMi, barisIste(id: string) { let ok = false; yap(() => { if (oyuncuMu(id)) { gonderildi(offerPeace(s, ben, id), id); return; } const x = proposePeace(s, ben, id); s = x.state; ok = x.result.accepted; }); return ok; },
    kusatmam: () => kusatmaOzet(s, ben, adi), kusatmaHarita: () => [...Object.values(s.siege?.moves ?? {}).map((m) => ({ by: m.by, target: m.target, aktif: m.start <= s.day, abluka: m.kind === 'blockade' && m.start <= s.day })), ...Object.values(s.trade?.blockades ?? {}).filter((b) => !b.peace).map((b) => ({ by: b.by, target: b.target, aktif: true, abluka: true }))],
    hamle: (tur: PressureKind, id: string, ac: boolean) => yap(() => { if (tur === 'blockade' && isAtWar(s, ben, id)) { s = moveKey(tur, ben, id) in (s.siege?.moves ?? {}) && !ac ? stopMove(s, ben, id, tur) : setBlockade(s, ben, id, ac); return; } const o = s; s = ac ? startMove(s, ben, id, tur) : stopMove(s, ben, id, tur); if (ac && s !== o) tepkiBaski(id, 'yaptirim'); }),
    kopar: (id: string) => yap(() => { s = turnAlly(s, ben, id); }),
    /** Köşeye sıkışan ülkeye konan şart; gösterge 100 iken hepsi kabul edilir. */
    kusatmaSonuc(id: string, tur: 'reparations' | 'vassalize' | 'toprak') {
      if (!isBroken(s, ben, id)) return false; let ok = false;
      yap(() => {
        if (tur === 'toprak') { toprakVer(id, ben, KUSATMA_TOPRAK); s = endSiege(adjustRelation(s, ben, id, -18), id); ok = true; }
        else { const x = sendUltimatum(s, ben, id, tur); s = x.state; ok = x.result.accepted; }
        if (ok && ilk('k:' + id)) say('kusatma', PUAN.kusatma, tx`${adi(id)} savaşsız boyun eğdi.`, id);
      });
      return ok;
    },
    abluka: (id: string, ac: boolean) => yap(() => { s = setBlockade(s, ben, id, ac); }), gecit: (g: Parameters<typeof closeStrait>[1], kapat: boolean) => yap(() => { s = kapat ? closeStrait(s, g, ben, null) : openStrait(s, g, ben); }),
    yildiz: (g: GoodId, id: string, ac: boolean) => yap(() => { s = setPreferred(s, ben, g, id, ac); }), stok: (g: GoodId, n: number) => yap(() => { s = setStockTarget(s, ben, g, n); }), yerli: (g: GoodId) => yap(() => { s = startDomestic(s, ben, g); }),
    tedarikDuzelt() {
      let n = 0;
      yap(() => {
        for (const k of kaynak()) {
          if (k.kesik < 5 && k.karsilanan >= 95) continue;
          const aday = k.secenek.find((x) => !x.yildiz) ?? k.saticilar.find((x) => x.durum === 'open' && !x.yildiz);
          if (!aday) continue;
          s = setPreferred(s, ben, k.id, aday.id, true);
          n++;
        }
      });
      return n;
    },
    stokDoldur() {
      let n = 0;
      yap(() => {
        const L = kaynak();
        const hedef = L.some((k) => k.hedefStok < 90) ? 90 : 120;
        for (const k of L) {
          if (k.hedefStok >= hedef) continue;
          s = setStockTarget(s, ben, k.id, hedef);
          n++;
        }
      });
      return n;
    },
  };
}
export type DestekTur = 'hazine' | 'ikmal' | 'diplomasi' | 'arastirma';
/** Bir desteğin (100 jeton) verdiği: hazine, depo günü, diplomasi, araştırma saati. */
export const DESTEK: Record<DestekTur, number> = { hazine: 6, ikmal: 4, diplomasi: 12, arastirma: 24 };
export function dunyaYukle(anlik: MotorAnlik) { return dunyaKur(anlik.ben, anlik.tohum, anlik.zorluk, anlik); }
export const BASKENT = { ...CAPITALS, ...EK_BASKENT }; export const MALLAR = GOOD_IDS; export const MODGUN = MODERNIZE_DAYS; export const BIRIMLER = UNITS;
