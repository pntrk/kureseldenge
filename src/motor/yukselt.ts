/**
 * Birlik geliştirme rehberi: bir kolun seviyesi neden oluşur, bir sonrakine en kısa yol hangi adımlardan geçer, her adımın
 * önkoşulu nedir. Kuralı src/sim/military/levels.ts koyar; burası yalnız okur ve oyuncunun basacağı adımları sıralar.
 */
import { diplomaticResearchBonus } from '../sim/diplomacy/effects';
import { plantsOf } from '../sim/course';
import { armsMoney } from '../sim/military/fund';
import { drillDays, drillOf } from '../sim/military/forces';
import { LEVEL_PLANT, LEVEL_POWER, LEVEL_SKILLS, LEVEL_TECHS, levelsOf, MAX_LEVEL, XP_STEPS } from '../sim/military/levels';
import { modelDef } from '../sim/military/models';
import { canStartProgram, GEN3_BRANCH_TECH, hasOwnGen3Model, programCostAndDays } from '../sim/military/programs';
import { modernizeBlock, modernizeCost, modernizeTechs, MODERNIZE_DAYS } from '../sim/military/upkeep';
import { countryFacilities, FACILITIES, canBuildFacility, facilityCost } from '../sim/sru/facilities';
import { techCost, TECHS } from '../sim/tech/catalog';
import { canStartResearch, dailyResearchPoints, maxResearchSlots, startResearch } from '../sim/tech/engine';
import { chipSpeed } from '../sim/trade/effects';
import { UNIT_TYPES, type Country, type GameState, type ModelBranch, type ProgramGeneration, type TechId, type UnitType } from '../sim/types';
import { tx } from '../i18n';
import { BUTCE_ALANLAR } from './taktik';

const TAM_TESIS = 6; // bundan sonraki tesis seviyeye eklenmez (course.ts FULL)
const on = (n: number) => Math.round(n * 100) / 100;

export const arastirmaHizi = (s: GameState, ben: string): number => dailyResearchPoints(s.countries[ben], diplomaticResearchBonus(s, ben)) * chipSpeed(s, ben);
const kalanIs = (c: Country, t: TechId) => { const r = c.research.find((x) => x.techId === t); return r ? Math.max(0, r.cost - r.progress) : techCost(c, t); };
const kapali = (c: Country, t: TechId) => { const r = TECHS[t].rival; return !!r && (c.techs.includes(r) || c.research.some((x) => x.techId === r)); };

/** `t` için araştırılacak konular, sırasıyla ve kendisi dahil. Seçilen yolun karşıtıysa `null`. */
export function onkosulZinciri(c: Country, t: TechId): TechId[] | null {
  if (c.techs.includes(t)) return [];
  if (kapali(c, t)) return null;
  const d = TECHS[t], out: TechId[] = [], kat = (z: TechId[]) => { for (const x of z) if (!out.includes(x)) out.push(x); };
  if (d.prereq) { const z = onkosulZinciri(c, d.prereq as TechId); if (!z) return null; kat(z); }
  if (d.anyOf && !d.anyOf.some((x) => c.techs.includes(x))) {
    const Z = d.anyOf.map((x) => onkosulZinciri(c, x)).filter((z): z is TechId[] => !!z), is = (z: TechId[]) => z.reduce((n, x) => n + (out.includes(x) ? 0 : kalanIs(c, x)), 0);
    if (!Z.length) return null;
    kat(Z.sort((a, b) => is(a) - is(b))[0]);
  }
  return [...out, t];
}
/** Zincirlerin araştırma süresi, adım olarak. Yuva başka konuyla doluysa önce o biter. */
function arastirmaSuresi(s: GameState, ben: string, L: TechId[]): number {
  if (!L.length) return 0;
  const c = s.countries[ben], hiz = arastirmaHizi(s, ben), dolu = c.research.length >= maxResearchSlots(c) && !c.research.some((r) => L.includes(r.techId));
  return Math.ceil((L.reduce((n, t) => n + kalanIs(c, t), 0) + (dolu ? Math.min(...c.research.map((r) => r.cost - r.progress)) : 0)) / hiz);
}
export type Halka = { id: TechId; ad: string; kisa: string; durum: 'surer' | 'acik' | 'bekler' | 'sonra'; gun: number; yuzde: number };
export function halkalar(s: GameState, ben: string, L: TechId[]): Halka[] {
  const c = s.countries[ben], hiz = arastirmaHizi(s, ben), bos = c.research.length < maxResearchSlots(c);
  return L.map((t) => {
    const r = c.research.find((x) => x.techId === t), d = TECHS[t], acik = (!d.prereq || c.techs.includes(d.prereq as TechId)) && (!d.anyOf || d.anyOf.some((x) => c.techs.includes(x)));
    return { id: t, ad: d.name, kisa: d.short, durum: r ? 'surer' as const : !acik ? 'sonra' as const : bos ? 'acik' as const : 'bekler' as const, gun: Math.ceil(kalanIs(c, t) / hiz), yuzde: r ? Math.round((r.progress / r.cost) * 100) : 0 };
  });
}

/** Araştırma hedefi: önkoşullarıyla birlikte sırayla araştırılır. */
export function hedefAdimi(s: GameState, ben: string): TechId | null {
  const c = s.countries[ben], h = c?.techGoal; if (!h) return null;
  return onkosulZinciri(c, h)?.find((t) => !canStartResearch(c, t)) ?? null;
}
export function hedefKoy(s: GameState, ben: string, t: TechId | null): GameState {
  const c = s.countries[ben]; if (!c) return s;
  if (!t || c.techGoal === t) { if (!c.techGoal) return s; const { techGoal: _, ...y } = c; return { ...s, countries: { ...s.countries, [ben]: y as Country } }; }
  if (!onkosulZinciri(c, t)?.length) return s;
  return hedefYurut({ ...s, countries: { ...s.countries, [ben]: { ...c, techGoal: t } } }, ben);
}
/** Yuva boşaldıkça hedefin sıradaki konusunu başlatır; hedef bitince ya da yolu kapanınca siler. */
export function hedefYurut(s: GameState, ben: string): GameState {
  const c = s.countries[ben]; if (!c?.techGoal) return s;
  if (!onkosulZinciri(c, c.techGoal)?.length) return hedefKoy(s, ben, null);
  const t = hedefAdimi(s, ben); return t ? startResearch(s, ben, t) : s;
}
export function tekHedefGorunum(s: GameState, ben: string) {
  const c = s.countries[ben], t = c?.techGoal, L = t ? onkosulZinciri(c, t) : null;
  return t && L?.length ? { id: t, ad: TECHS[t].name, gun: arastirmaSuresi(s, ben, L), zincir: halkalar(s, ben, L) } : null;
}
export function zincirGorunum(s: GameState, ben: string, t: TechId) {
  const L = onkosulZinciri(s.countries[ben], t);
  return L ? { gun: arastirmaSuresi(s, ben, L), zincir: halkalar(s, ben, L) } : null;
}

type Tur = 'tek' | 'tesis' | 'butce' | 'yenile' | 'model' | 'cephe';
export interface YukseltAdim {
  tur: Tur; id: string; ad: string; n: number; gun: number; bedel: number; engel: string;
  durum: 'acik' | 'surer' | 'kilit' | 'kapali'; zincir: Halka[];
}

/** Yeni nesil modelin eksik teknolojileri. */
export function modelTekleri(c: Country, b: ModelBranch, nesil: number): TechId[] {
  if (nesil === 2) return ['ind_modular'];
  if (nesil === 3) return ['ind_automation', GEN3_BRANCH_TECH[b]];
  return c.techs.includes('ind_logistics') || c.techs.includes('mil_hypersonic') ? [] : ['ind_logistics'];
}
const birlesik = (c: Country, L: TechId[]): TechId[] | null => {
  const out: TechId[] = [];
  for (const t of L) { const z = onkosulZinciri(c, t); if (!z) return null; for (const x of z) if (!out.includes(x)) out.push(x); }
  return out;
};

export function yukseltme(s: GameState, ben: string, u: UnitType, para: (n: number) => number) {
  const c = s.countries[ben], p = levelsOf(c, s.customModels)[u], hedef = Math.min(MAX_LEVEL, p.level + 1), kalan = p.level >= MAX_LEVEL ? 0 : on(hedef - p.score);
  const A: (YukseltAdim & { tekler: TechId[]; plan: boolean })[] = [], ekle = (x: Partial<YukseltAdim> & { tur: Tur; id: string; ad: string; n: number }, tekler: TechId[] = [], plan = true) => A.push({ gun: 0, bedel: 0, engel: '', durum: 'acik', zincir: [], ...x, n: on(x.n), tekler, plan });

  for (const [t, n] of LEVEL_TECHS[u]) {
    if (c.techs.includes(t)) continue;
    const z = onkosulZinciri(c, t);
    if (!z) { ekle({ tur: 'tek', id: t, ad: TECHS[t].name, n, durum: 'kapali', engel: tx`Yol seçildi: ${TECHS[TECHS[t].rival as TechId].short}` }, [], false); continue; }
    const H = halkalar(s, ben, z), son = H[H.length - 1];
    ekle({ tur: 'tek', id: t, ad: TECHS[t].name, n, gun: arastirmaSuresi(s, ben, z), zincir: H, durum: son.durum === 'surer' ? 'surer' : z.length === 1 && son.durum !== 'sonra' ? 'acik' : 'kilit' }, z);
  }

  // Askerî üretim tesisi: sezonda kurulan her biri bütün kolları yükseltir
  const cf = countryFacilities(s, ben), suren = cf.building.filter((b) => b.type === 'armsFactory'), var_ = plantsOf(c, 'armsFactory');
  for (const b of suren) if (var_ < TAM_TESIS) ekle({ tur: 'tesis', id: 'armsFactory', ad: FACILITIES.armsFactory.label, n: LEVEL_PLANT, gun: Math.max(1, b.untilDay - s.day), durum: 'surer' });
  if (var_ + suren.length < TAM_TESIS) ekle({ tur: 'tesis', id: 'armsFactory', ad: FACILITIES.armsFactory.label, n: LEVEL_PLANT, gun: FACILITIES.armsFactory.buildDays, bedel: para(facilityCost(s, ben, 'armsFactory')), engel: canBuildFacility(s, ben, 'armsFactory') ?? '' });

  // Savunma bütçesi: yansıması günler alır
  const yuksek = BUTCE_ALANLAR.find((x) => x.id === 'military')!.oranlar.yuksek, pay = (x: number) => Math.min(0.5, Math.max(0, (x - 0.03) / 0.04));
  if (c.fighting) { if (p.drill < 0.5) ekle({ tur: 'butce', id: 'military', ad: tx('Savunma bütçesi'), n: 0.5 - p.drill, gun: drillDays(c, yuksek), engel: tx('Savaşta bütçe orduyu büyütmez, ayakta tutar') }); }
  else if (c.spending.military > drillOf(c) + 1e-6 && pay(c.spending.military) > p.drill + 0.005) ekle({ tur: 'butce', id: 'military', ad: tx('Savunma bütçesi'), n: pay(c.spending.military) - p.drill, gun: drillDays(c), durum: 'surer' });
  else if (c.spending.military < yuksek && pay(yuksek) > p.drill + 0.005) ekle({ tur: 'butce', id: 'military', ad: tx('Savunma bütçesini yükselt'), n: pay(yuksek) - p.drill, gun: drillDays(c, yuksek) });

  if (u !== 'infantry') {
    const b = u as ModelBranch, M = Object.entries(c.inventory).filter(([k, n]) => n > 0.5 && modelDef(k, s.customModels)?.branch === b).sort((x, y) => y[1] - x[1]);
    // Eldekini yenileme: yarım nesil
    const nesil = (modernized: Country['modernized']) => levelsOf({ ...c, modernized }, s.customModels)[u].gen - p.gen;
    const isler = (c.modernizing ?? []).filter((j) => modelDef(j.model, s.customModels)?.branch === b);
    for (const j of isler) { const n = nesil({ ...c.modernized, [j.model]: (c.modernized?.[j.model] ?? 0) + j.count }); if (n > 0.005) ekle({ tur: 'yenile', id: j.model, ad: tx('Eldekini yenile'), n, gun: Math.max(1, Math.ceil(j.until - s.day)), durum: 'surer' }); }
    const m = M.map(([k]) => k).find((k) => !isler.some((j) => j.model === k) && nesil({ ...c.modernized, [k]: c.inventory[k] }) > 0.005 && (!modernizeBlock(s, ben, k) || modernizeTechs(s, ben, k).length || armsMoney(c) < modernizeCost(s, ben, k)));
    if (m) {
      const engel = modernizeBlock(s, ben, m) ?? '', z = birlesik(c, modernizeTechs(s, ben, m));
      if (z) ekle({ tur: 'yenile', id: m, ad: tx('Eldekini yenile'), n: nesil({ ...c.modernized, [m]: c.inventory[m] }), gun: arastirmaSuresi(s, ben, z) + MODERNIZE_DAYS, bedel: para(modernizeCost(s, ben, m)), engel, durum: z.length ? 'kilit' : 'acik', zincir: halkalar(s, ben, z) }, z);
    }
    // Yeni nesil model: seviye, yeni model üretildikçe artar; en kısa yola katılmaz
    const g = Math.min(4, Math.max(2, ...M.map(([k]) => modelDef(k, s.customModels)!).filter((d) => !d.generic).map((d) => d.generation + 1))) as ProgramGeneration, enCok = g - 2 - p.gen, sur = c.programs.find((x) => x.branch === b), pd = programCostAndDays(c, g);
    if (sur) ekle({ tur: 'model', id: b, ad: tx('Yeni nesil model'), n: Math.max(0, (sur.generation ?? g) - 2 - p.gen), gun: Math.max(1, Math.ceil(sur.totalDays - sur.progress)), durum: 'surer' }, [], false);
    else {
      const uc = g === 4 && !hasOwnGen3Model(c, b, s.customModels), z = uc ? [] : birlesik(c, modelTekleri(c, b, g));
      if (z) ekle({ tur: 'model', id: `${b}|${g}`, ad: tx`${g}. nesil model geliştir`, n: Math.max(0, enCok), gun: arastirmaSuresi(s, ben, z) + pd.totalDays, bedel: para(pd.totalCost), engel: canStartProgram(c, b, g, undefined, s.customModels) ?? '', durum: z.length || uc ? 'kilit' : 'acik', zincir: halkalar(s, ben, z) }, z, false);
    }
  }
  if (p.xp < 1) ekle({ tur: 'cephe', id: '', ad: tx('Cephe deneyimi'), n: 1 - p.xp, gun: Math.ceil((1 - p.xp) * XP_STEPS), durum: Object.values(s.wars).some((w) => w.attacker === ben || w.defender === ben) ? 'surer' : 'acik' }, [], false);

  // En kısa yol: açığı kapatan adım kümelerinden en çabuk biteni; paran yetmiyorsa ucuz olan öne geçer
  const P = A.filter((x) => x.plan), yeni = P.find((x) => x.tur === 'tesis' && x.durum === 'acik');
  // Aynı anda iki inşaat sürer: birkaç tesis birlikte kurulunca teknoloji beklemeden de seviye atlanır
  const fiyat = (i: number) => { const b = { ...cf, counts: { ...cf.counts, armsFactory: (cf.counts.armsFactory ?? 0) + i } }; return para(facilityCost({ ...s, facilities: { ...s.facilities, byCountry: { ...s.facilities?.byCountry, [ben]: b } } }, ben, 'armsFactory')); };
  for (let i = 1; yeni && i < 4 && var_ + suren.length + i < TAM_TESIS; i++) P.push({ ...yeni, bedel: fiyat(i), gun: Math.ceil((cf.building.length + i + 1) / 2) * yeni.gun });
  const para0 = para(Math.min(c.treasury, armsMoney(c))); let en: { L: typeof P; tek: TechId[]; gun: number; bedel: number; fazla: number } | null = null;
  if (kalan > 0) for (let k = 1; k < 1 << P.length; k++) {
    const L = P.filter((_, i) => k & (1 << i)), tek: TechId[] = []; let n = 0, bedel = 0, yan = 0;
    for (const x of L) for (const t of x.tekler) if (!tek.includes(t)) tek.push(t);
    for (const [t, d] of LEVEL_TECHS[u]) if (tek.includes(t)) n += d;
    for (const x of L) if (x.tur !== 'tek') { n += x.n; bedel += x.bedel; yan = Math.max(yan, x.gun); }
    if (n < kalan - 1e-6) continue;
    const gun = Math.max(yan, arastirmaSuresi(s, ben, tek)), fazla = bedel > para0 ? 1 : 0;
    if (!en || fazla < en.fazla || (fazla === en.fazla && (gun < en.gun || (gun === en.gun && (bedel < en.bedel || (bedel === en.bedel && L.length < en.L.length)))))) en = { L, tek, gun, bedel, fazla };
  }
  const yalin = ({ tekler: _t, plan: _p, ...x }: (typeof A)[number]): YukseltAdim => x;
  const H = en ? halkalar(s, ben, en.tek) : [], kat = (t: TechId) => LEVEL_TECHS[u].find(([x]) => x === t)?.[1] ?? 0;
  return {
    id: u, sv: p.level, hedef, kalan, puan: on(p.score), en: MAX_LEVEL,
    guc: { simdi: Math.round(LEVEL_POWER * (p.level - 1) * 100), sonra: Math.round(LEVEL_POWER * (hedef - 1) * 100) },
    yetenek: LEVEL_SKILLS[u], parca: [
      { id: 'tek', ad: tx('Teknoloji'), n: on(p.tech) }, { id: 'nesil', ad: tx('Yeni silah'), n: on(p.gen) }, { id: 'tesis', ad: tx('Askerî tesis'), n: on(p.plant) },
      { id: 'butce', ad: tx('Savunma bütçesi'), n: on(p.drill) }, { id: 'cephe', ad: tx('Cephe deneyimi'), n: on(p.xp) },
    ].filter((x) => x.id !== 'nesil' || u !== 'infantry'),
    yol: en ? { gun: en.gun, bedel: en.bedel, adim: [...H.map((h) => ({ tur: 'tek' as const, n: kat(h.id), halka: h })), ...en.L.filter((x) => x.tur !== 'tek' && (x.tur !== 'tesis' || x === yeni || x.durum === 'surer')).map((x) => { const adet = x === yeni ? en!.L.filter((y) => y.tur === 'tesis' && y.durum === 'acik').length : 1; return { tur: x.tur, n: on(x.n * adet), adet, is: { ...yalin(x), gun: x === yeni ? Math.max(...en!.L.filter((y) => y.tur === 'tesis' && y.durum === 'acik').map((y) => y.gun)) : x.gun, zincir: [] } }; })] } : null,
    hepsi: A.map(yalin),
  };
}
export const yukseltmeler = (s: GameState, ben: string, para: (n: number) => number) => (s.countries[ben] ? UNIT_TYPES.filter((u) => u !== 'navy' || s.countries[ben].coastal).map((u) => yukseltme(s, ben, u, para)) : []);
