import { LEVEL_PLANT } from '../sim/military/levels';
// Kararın sezon sonu karşılığı: ülkenin kendi ekonomisi, karar verilmiş ve verilmemiş hâliyle sezon sonuna kadar oynatılır.
import { SEASON_STEPS, zaman } from '../sim/clock';
import { COURSES, PLANT_GDP, PLANT_RESEARCH, PLANT_STABILITY, PLANT_SUPPLY, PLANT_ARMY, PLANT_UNIT_COST, PLANT_UNIT_DAYS } from '../sim/course';
import { diplomaticFiscalMods } from '../sim/diplomacy/effects';
import { stepEconomy } from '../sim/economy';
import { homeOutput, near, OUTPUT_LIMITS, outputOf, outputTarget } from '../sim/output';
import { STANCES, withFinance } from '../sim/finance/books';
import { homeSupport, SUPPORT_ADJUST, supportStability, supportTarget } from '../sim/politics';
import { armyShortfall } from '../sim/military/armyBudget';
import { drillDays, strength } from '../sim/military/forces';
import { energyIncome, FACILITIES, facilityUpkeep } from '../sim/sru/facilities';
import { dailyResearchPoints } from '../sim/tech/engine';
import { num, tx } from '../i18n';
import type { Country, CourseId, FacilityId, GameState, MoneyStance, SpendingKey } from '../sim/types';
import { SIYASI_TONLAR, TON_YON, type SiyasiTon } from './kabine';
import { BUTCE_ALANLAR, BUTCE_KADEME_AD, enYakinButce, enYakinVergi, VERGI_SECENEK } from './taktik';

const SEZON = SEASON_STEPS;
const isaret = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + num(Math.abs(n));
const yuzde = (n: number) => (n > 0 ? tx`+%${n}` : tx`−%${-n}`);
export interface Etki { ad: string; n: string; iyi: boolean }
/** Bir düğmenin sezon sonu karşılığı. */
export interface Onizleme { id: string; ad: string; etki: Etki[] }

const yonetim = (c: Country): number => { const y = homeOutput(c); return (y.stability + y.tax + y.infrastructure) / 100; };
function sonu(s: GameState, ben: string, c: Country, buyume: number, kalan: number): Country {
  const mods = { ...withFinance(s, ben, diplomaticFiscalMods(s, ben)), army: armyShortfall(c) }, ek = buyume ? [{ label: '', amount: buyume }] : [];
  // Üretim de oynar: dünyadan gelen payı bugünkü gibi kalır, istikrar, vergi ve altyapıdan gelen payı kararla değişir; halk desteği de öyle
  const dis = outputTarget(s, ben) - yonetim(s.countries[ben]);
  const halk = supportTarget(s, ben) - homeSupport(s.countries[ben]);
  let x: Country = { ...c, output: s.countries[ben].output };
  for (let i = 0; i < kalan; i++) {
    x = stepEconomy(x, ek, supportStability(x), false, mods).next;
    x = { ...x, output: near(outputOf(x), Math.min(OUTPUT_LIMITS[1], Math.max(OUTPUT_LIMITS[0], dis + yonetim(x))), 1), support: x.support + SUPPORT_ADJUST * (halk + homeSupport(x) - x.support) };
  }
  return x;
}

function fark(s: GameState, ben: string, gsyih: number, para: number, taban: Country, yeni: Country, ordu = false): Etki[] {
  const L: Etki[] = [], ek = (ad: string, d: number, iyi = d > 0) => { if (d) L.push({ ad, n: isaret(d), iyi }); };
  const eko = ((yeni.gdp - taban.gdp) / gsyih) * 100, net = (yeni.treasury - yeni.debt - taban.treasury + taban.debt) / para;
  if (Math.abs(eko) >= 0.3) ek(tx('ekonomi'), Math.abs(eko) >= 1 ? Math.round(eko) : Math.round(eko * 10) / 10);
  if (Math.abs(net) >= 2) ek(tx('hazine'), Math.abs(net) >= 20 ? 5 * Math.round(net / 5) : Math.round(net));
  ek(tx('istikrar'), Math.round(yeni.stability - taban.stability));
  if (ordu) ek(tx('ordu gücü'), Math.round((strength(yeni, s.customModels) / strength(taban, s.customModels) - 1) * 100));
  return L;
}

/** Vergi, bütçe ve para politikası düğmelerinin sezon sonu karşılığı. `gsyih`: 100 ekonomi puanı, `para`: 1 hazine. */
export function ekonomiOnizleme(s: GameState, ben: string, gsyih: number, para: number): { vergi: Onizleme[]; butce: Record<string, Onizleme[]>; paraPol: Onizleme[] } | null {
  const c = s.countries[ben], defter = s.finance?.books[ben];
  if (!c || !defter) return null;
  const kalan = Math.max(1, SEZON - s.day), taban = sonu(s, ben, c, 0, kalan);
  const dene = (y: Country, buyume = 0, ordu = false) => fark(s, ben, gsyih, para, taban, sonu(s, ben, y, buyume, kalan), ordu);
  const simdiVergi = enYakinVergi(c.taxRate);
  const vergi = VERGI_SECENEK.filter((v) => v.id !== simdiVergi).map((v) => ({ id: v.id, ad: v.ad, etki: dene({ ...c, taxRate: v.oran }) }));
  const butce: Record<string, Onizleme[]> = {};
  for (const a of BUTCE_ALANLAR) {
    const n = BUTCE_KADEME_AD.findIndex((k) => k.id === enYakinButce(a.id, c.spending[a.id]));
    butce[a.id] = [1, -1].flatMap((yon) => {
      const k = BUTCE_KADEME_AD[n + yon];
      if (!k) return [];
      const y: Country = { ...c, spending: { ...c.spending, [a.id as SpendingKey]: a.oranlar[k.id] } }, etki = dene(y, 0, a.id === 'military');
      if (a.id === 'education') { const d = Math.round((dailyResearchPoints(y) / dailyResearchPoints(c) - 1) * 100); if (d) etki.push({ ad: tx('araştırma hızı'), n: yuzde(d), iyi: d > 0 }); }
      if (a.id === 'military') etki.push({ ad: tx('orduya yansıması'), n: zaman(Math.max(1, drillDays(y))), iyi: true });
      return [{ id: k.id, ad: yon > 0 ? tx('Artırırsan') : tx('Azaltırsan'), etki }];
    });
  }
  const paraPol = (['loose', 'neutral', 'tight'] as MoneyStance[]).filter((p) => p !== defter.stance).map((p) => {
    const e = STANCES[p], b = STANCES[defter.stance], enf = e.inflation - b.inflation;
    return { id: p, ad: e.name, etki: [...dene({ ...c }, e.growth - b.growth), { ad: tx('enflasyon'), n: isaret(enf), iyi: enf < 0 }] };
  });
  return { vergi, butce, paraPol };
}

/** Kurulacak bir sonraki tesisin kesin kazancı. */
export function tesisKazanc(s: GameState, ben: string, id: FacilityId, para: number): string {
  const c = s.countries[ben], cf = s.facilities?.byCountry[ben];
  if (!c || !cf) return '';
  const kurulu = cf.counts[id] - (cf.start?.[id] ?? cf.counts[id]) + cf.building.filter((b) => b.type === id).length;
  if (id !== 'heavyIndustry' && id !== 'missileSilo' && kurulu >= 6) return tx('Bu türden altısı kuruldu, yenisi ek kazanç vermez');
  const gun = Math.max(0, SEZON - s.day - FACILITIES[id].buildDays), net = ((energyIncome(c) - facilityUpkeep(c, id)) * 24) / para;
  switch (id) {
    case 'energyPlant': return tx('İkincisi enerjisini kesme hamlesini açar. Her biri sana yapılanı %20 keser') + '. ' + tx`Bakım düşüldükten sonra her gün +${num(Math.round(net * 10) / 10)} hazine, sezon sonuna kadar +${Math.round((net * gun) / 24)}`;
    case 'agriComplex': return tx`İstikrar +${num(PLANT_STABILITY)}` + '. ' + tx('Sana kurulan ablukanın baskısını %15 keser');
    case 'heavyIndustry': return tx`Ekonomi +${num(Math.round(PLANT_GDP * 1000 * (c.gdp / 3e11)) / 10)}` + '. ' + tx('İkincisi piyasadan mal toplama hamlesini açar');
    case 'chipFab': return tx`Araştırma hızı +%${Math.round(PLANT_RESEARCH * 100)}` + '. ' + tx('Siber teknolojiyle birlikte siber saldırıyı açar');
    case 'armsFactory': return tx`Ordunun gücü +%${Math.round(PLANT_ARMY * 100)}, her kola +${num(LEVEL_PLANT)} seviye` + '. ' + tx`Birlik bedeli −%${Math.round(PLANT_UNIT_COST * 100)}, üretim süresi −%${Math.round(PLANT_UNIT_DAYS * 100)}`;
    case 'supplyDepot': return tx`Cephede ikmal +%${Math.round(PLANT_SUPPLY * 100)}`;
    case 'missileSilo': return tx('Füze önleme +%14, daha çok füze');
  }
}

/** Kabine tonlarının kazancı ve bedeli. */
export function tonEtki(ton: SiyasiTon): Etki[] {
  const y = COURSES[TON_YON[ton] as CourseId], L: Etki[] = [];
  const ek = (ad: string, oran: number, yz = true, iyi = oran > 0) => { const n = Math.round(oran); if (n) L.push({ ad, n: yz ? yuzde(n) : isaret(n), iyi }); };
  ek(tx('ekonomi'), y.growth * (SEZON / 365) * 100, false);
  ek(tx('vergi geliri'), y.tax * 100);
  ek(tx('istikrar'), y.stability, false);
  ek(tx('diplomasi kazancı'), (y.capital - 1) * 100);
  ek(tx('birlik bedeli'), (y.unitCost - 1) * 100, true, y.unitCost < 1);
  ek(tx('üretim süresi'), (y.unitDays - 1) * 100, true, y.unitDays < 1);
  ek(tx('saldırı gücü'), (y.attack - 1) * 100);
  ek(tx('savunma gücü'), (y.defense - 1) * 100);
  return L;
}
export const tonlar = () => SIYASI_TONLAR.map((t) => ({ ...t, etki: tonEtki(t.id) }));
