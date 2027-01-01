// Birlik karnesi: bir araç sınıfının özellikleri 0–100 puanla. Her puan savaş hesabının kendi tablosundan ve çarpanlarından
// çıkar (arsenal.ts, models.ts, levels.ts); burası yalnız okur, oyunu değiştirmez.
import { tx } from '../i18n';
import { CLASS_BRANCH, CLASS_IDS, CLASS_NAMES, classShare, effectOf, strongAgainst, traitMult, weakAgainst } from '../sim/military/arsenal';
import { eliteMult } from '../sim/military/elite';
import { LEVEL_POWER, LEVEL_SKILLS, LEVEL_TECHS, levelsOf } from '../sim/military/levels';
import { branchCondition, branchMult, branchProfile, combatTraitShares, GEN_POWER, modelDef, modelUnitCost, type CustomModels } from '../sim/military/models';
import { bestProducible } from '../sim/military/parts';
import { unitCost } from '../sim/military/recruit';
import { DOCTRINES, UNITS } from '../sim/military/units';
import { TECH_IDS, TECHS } from '../sim/tech/catalog';
import { aggregateTechEffects } from '../sim/tech/engine';
import type { ClassId, Country, GameState, ModelBranch, TechId, TraitId, UnitType } from '../sim/types';

export type Ozellik = 'tank' | 'piyade' | 'hava' | 'deniz' | 'dayanik' | 'deger';
export const OZELLIK: readonly Ozellik[] = ['piyade', 'tank', 'hava', 'deniz', 'dayanik', 'deger'];
const HEDEF: Partial<Record<Ozellik, readonly ClassId[]>> = { piyade: ['infantry'], tank: ['tank'], hava: ['fighter', 'helicopter', 'drone'], deniz: ['warship', 'submarine'] };
const HAVADA: readonly ClassId[] = ['fighter', 'helicopter', 'drone'];
const YARI = 2, YARI_BEDEL = 1.1; // bu değerde puan 50 olur, 100'e ulaşılmaz
const puan = (v: number, yari = YARI) => (v <= 0 ? 0 : (100 * v) / (v + yari));
/** Aynı sayıda personelin taşıdığı güç: 25 asker ile 25 kişilik bir tank takımı kıyaslanır. */
const kisi = (k: ClassId) => UNITS[CLASS_BRANCH[k]].powerPerUnit / UNITS[CLASS_BRANCH[k]].manpowerPerUnit;
const ort = (L: readonly number[]) => L.reduce((a, b) => a + b, 0) / L.length;
type Puanlar = Record<Ozellik, number>;
type Traits = Partial<Record<TraitId, number>>;

const tekBonus = (c: Country, u: UnitType): number => { const t = aggregateTechEffects(c.techs); return { infantry: t.infantryBonus, armor: t.armorBonus, air: t.airBonus, navy: t.navyBonus, drones: t.dronesBonus }[u]; };
const doktrin = (c: Country, u: UnitType): number => DOCTRINES[c.doctrine]?.unitBonus[u] ?? 0;
const carpan = (c: Country, u: UnitType, cm?: CustomModels): number => (1 + tekBonus(c, u)) * (1 + doktrin(c, u)) * branchMult(c, u, cm);

function puanla(k: ClassId, kat: number, t: Traits, fiyat: number): Puanlar {
  const kk = kat * kisi(k), vur = (o: Ozellik) => puan(kk * ort(HEDEF[o]!.map((j) => effectOf(k, j) * traitMult(j, t, {}))));
  const gelen = ort(CLASS_IDS.map((x) => effectOf(x, k))) * (HAVADA.includes(k) ? 1 - 0.4 * (t.stealth ?? 0) : 1);
  return { piyade: vur('piyade'), tank: vur('tank'), hava: vur('hava'), deniz: vur('deniz'), dayanik: puan(kk / gelen), deger: puan(kat / fiyat, YARI_BEDEL) };
}
/** Bir piyadeninkine göre birim gücün bedeli. Yeni nesil daha pahalıdır, üretim teknolojisi ucuzlatır. */
function fiyatOran(s: GameState, c: Country, u: UnitType): number {
  const taban = unitCost({ ...c, techs: [] }) / UNITS.infantry.powerPerUnit, m = u === 'infantry' ? null : bestProducible(s, c.id, u as ModelBranch);
  const f = m ? modelUnitCost(c, m, s.customModels) : unitCost(c, u);
  return f / UNITS[u].powerPerUnit / taban;
}
const hesap = (s: GameState, c: Country, k: ClassId): Puanlar => { const u = CLASS_BRANCH[k]; return puanla(k, carpan(c, u, s.customModels), combatTraitShares(c, c.forces, s.customModels), fiyatOran(s, c, u)); };
const yuvarla = (p: Puanlar): Puanlar => Object.fromEntries(OZELLIK.map((o) => [o, Math.round(p[o])])) as Puanlar;
const fark = (a: Puanlar, b: Puanlar) => { const A = yuvarla(a), B = yuvarla(b); return OZELLIK.map((o) => ({ id: o, n: A[o] - B[o] })).filter((x) => x.n !== 0); };

/** Ülkenin bütün sınıflarının puanı. */
export const karnePuan = (s: GameState, id: string): Record<ClassId, Puanlar> => Object.fromEntries(CLASS_IDS.map((k) => [k, yuvarla(hesap(s, s.countries[id], k))])) as Record<ClassId, Puanlar>;

export function karne(s: GameState, id: string, k: ClassId) {
  const c = s.countries[id], cm = s.customModels, u = CLASS_BRANCH[k], simdi = hesap(s, c, k), P = karnePuan(s, id), sv = levelsOf(c, cm)[u], yz = (n: number) => Math.round(n * 100);
  const ham = yuvarla(hesap(s, { ...c, techs: [] }, k)); // hiç teknolojisi olmasaydı
  const puanlar = OZELLIK.map((o) => { const sira = CLASS_IDS.filter((x) => P[x][o] > P[k][o]).length + 1, enIyi = CLASS_IDS.slice().sort((a, b) => P[b][o] - P[a][o])[0]; return { id: o, n: P[k][o], ham: ham[o], sira, enIyi, enIyiAd: CLASS_NAMES[enIyi], enIyiN: P[enIyi][o] }; });
  // Her teknoloji tek tek: varsa çıkarınca ne eksilir, yoksa ekleyince ne artar
  const seviyeTek = new Map(LEVEL_TECHS[u]);
  const tek = TECH_IDS.map((t: TechId) => { const v = c.techs.includes(t), y = { ...c, techs: v ? c.techs.filter((x) => x !== t) : [...c.techs, t] }, h = hesap(s, y, k); return { id: t, ad: TECHS[t].name, var: v, seviye: seviyeTek.get(t) ?? 0, fark: v ? fark(simdi, h) : fark(h, simdi) }; })
    .filter((t) => t.fark.length || t.seviye).sort((a, b) => b.fark.reduce((n, x) => n + x.n, 0) - a.fark.reduce((n, x) => n + x.n, 0) || b.seviye - a.seviye);
  // Yeni nesil: kolun bütün araçları bir üst nesilden olsaydı
  let nesil = null as null | { n: number; fark: ReturnType<typeof fark> };
  const M = Object.entries(c.inventory ?? {}).filter(([m, n]) => n >= 1 && modelDef(m, cm)?.branch === u).sort((a, b) => b[1] - a[1]);
  if (M.length) { const g = Math.max(...M.map(([m]) => modelDef(m, cm)!.generation)); if (g < 4) { const n = (g + 1) as 2 | 3 | 4, kat = carpan(c, u, cm) / branchProfile(c, u, cm).powerMult * GEN_POWER[n]; nesil = { n, fark: fark({ ...puanla(k, kat, combatTraitShares(c, c.forces, cm), fiyatOran(s, c, u)), deger: simdi.deger }, simdi) }; } }
  const pay = [
    { id: 'tek', ad: tx('Teknoloji'), n: yz(tekBonus(c, u)) }, { id: 'sv', ad: tx`Seviye ${sv.level}`, n: yz(LEVEL_POWER * (sv.level - 1)) },
    ...(u === 'infantry' ? [{ id: 'seckin', ad: tx('Seçkin birlikler'), n: yz(eliteMult(c) - 1) }] : [{ id: 'nesil', ad: tx('Model nesli'), n: yz(branchProfile(c, u, cm).powerMult - 1) }, { id: 'bakim', ad: tx('Bakım ve yenileme'), n: yz(branchCondition(c, u, cm) - 1) }]),
    { id: 'doktrin', ad: tx('Doktrin'), n: yz(doktrin(c, u)) },
  ].filter((x) => x.n);
  return {
    id: k, ad: CLASS_NAMES[k], kol: u, sayi: Math.round((c.forces[u] ?? 0) * classShare(c, k)), sv: sv.level, yetenek: ([3, 5] as const).map((n) => ({ sv: n, ad: LEVEL_SKILLS[u][n], var: sv.level >= n })),
    model: M.slice(0, 3).map(([m]) => { const d = modelDef(m, cm)!; return { ad: d.name, nesil: d.generation }; }), puanlar, tek, nesil, pay, toplam: yz(carpan(c, u, cm) - 1),
    guclu: strongAgainst(k).map((x) => ({ id: x, ad: CLASS_NAMES[x] })), zayif: weakAgainst(k).map((x) => ({ id: x, ad: CLASS_NAMES[x] })), siniflar: CLASS_IDS.map((x) => ({ id: x, ad: CLASS_NAMES[x] })),
  };
}
export type Karne = ReturnType<typeof karne>;
