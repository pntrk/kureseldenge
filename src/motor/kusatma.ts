/** Kuşatma ve birlik seviyelerinin ekrandaki görünümü. Kurallar src/sim/siege.ts ve src/sim/military/levels.ts içinde. */
import { num, tx } from '../i18n';
import { PLANT_ARMY, plantsOf } from '../sim/course';
import { alliesIndex } from '../sim/diplomacy/effects';
import { capitalCostFor } from '../sim/diplomacy/geopolitics';
import { branchPower, quality, strength } from '../sim/military/forces';
import { LEVEL_PLANT, LEVEL_POWER, LEVEL_SKILLS, LEVEL_TECHS, levelMult, levelsOf, MAX_LEVEL } from '../sim/military/levels';
import { isAtWar } from '../sim/military/war';
import { allyToTurn, cornered, isBroken, mainPresser, moveBlock, moveKey, movesOn, NEED_PLANTS, PREP_STEPS, PRESSURE_IDS, PRESSURE_NAMES, provokes, siegeOf, siegeParts, siegeTarget, turnBlock, turnPrice, unlockOf, upkeepOf, weightOf, type SiegePart } from '../sim/siege';
import { CUT_AIR, CUT_BUILD, CUT_ENERGY, CUT_FUEL, CUT_HOARD, CUT_RESEARCH } from '../sim/squeeze';
import { TECHS } from '../sim/tech/catalog';
import { blockadeBlock } from '../sim/trade/straits';
import { UNIT_TYPES, type GameState, type PressureKind, type TechId, type UnitType } from '../sim/types';

const yz = (n: number) => Math.round(n * 100);
const ETKI: Record<PressureKind, string> = {
  blockade: tx('deniz ticareti ve ikmali kesilir'),
  energy: tx`üretimi −${CUT_ENERGY}, yakıt ve cephanesi −%${yz(CUT_FUEL)}`,
  cyber: tx`hava gücü −%${yz(CUT_AIR)}, araştırması −%${yz(CUT_RESEARCH)}`,
  airspace: tx`yeni birlikleri %${yz(CUT_BUILD)} yavaş gelir`,
  hoard: tx`malları pahalanır, üretimi −${CUT_HOARD}`,
};
/** Hamleyi açan yatırım. */
const ACAN: Record<PressureKind, string> = {
  blockade: tx('Donanmanı 3. seviyeye çıkar'),
  energy: tx`Bu sezon ${NEED_PLANTS.energy} enerji santrali kur`,
  cyber: tx('Bu sezon bir çip tesisi kur ve bir siber teknoloji al'),
  airspace: tx('Uçaklarını 3. seviyeye çıkar'),
  hoard: tx`Bu sezon ${NEED_PLANTS.hoard} ağır sanayi kur`,
};
/** Hedefin dayanağı: hamleye karşı ne kurmalı. */
export const DAYANAK: Record<PressureKind, string> = {
  blockade: tx('Tarım kompleksi kur: her biri baskıyı %15 keser'),
  energy: tx('Enerji santrali kur: her biri baskıyı %20 keser'),
  cyber: tx('Siber savunma araştır, çip tesisi kur'),
  airspace: tx('Uçaklarının seviyesini onunkine yetiştir'),
  hoard: tx('Ağır sanayi kur: her biri baskıyı %15 keser'),
};
const PARCA: Record<Exclude<SiegePart['kind'], PressureKind>, string> = { sanction: tx('Yaptırım'), strait: tx('Kapalı boğaz'), war: tx('İşgal'), unrest: tx('İç huzursuzluk'), allies: tx('Müttefikleri') };

/** Kolların seviyesi, bir sonrakine kalan ve oraya götüren yatırımlar. */
export function seviyeler(s: GameState, id: string) {
  const c = s.countries[id], L = levelsOf(c, s.customModels);
  return UNIT_TYPES.filter((u) => u !== 'navy' || c.coastal).map((u) => {
    const p = L[u], yol: string[] = [];
    if (p.level < MAX_LEVEL) {
      for (const [t, n] of LEVEL_TECHS[u]) if (!c.techs.includes(t)) yol.push(`${TECHS[t].name} +${num(n)}`);
      if (u !== 'infantry' && p.gen < 2) yol.push(tx`yeni nesil silah +${num(Math.min(1, 2 - p.gen))}`);
      yol.push(tx`askerî üretim tesisi +${num(LEVEL_PLANT)}`);
      if (p.xp < 1) yol.push(tx`beş gün cephe +${num(Math.round((1 - p.xp) * 10) / 10)}`);
      if (p.drill < 0.5) yol.push(tx`yüksek savunma bütçesi +${num(Math.round((0.5 - p.drill) * 10) / 10)}`);
    }
    return { id: u, sv: p.level, ilerleme: p.level >= MAX_LEVEL ? 100 : yz(p.score - p.level), ek: yz(LEVEL_POWER * (p.level - 1)), yol: yol.slice(0, 3), uc: LEVEL_SKILLS[u][3], bes: LEVEL_SKILLS[u][5] };
  });
}
/** Teknolojinin yükselttiği kollar: araştırma ekranında görünür. */
export const TEK_SEVIYE = (t: TechId): { u: UnitType; n: number }[] => UNIT_TYPES.flatMap((u) => LEVEL_TECHS[u].filter(([x]) => x === t).map(([, n]) => ({ u, n })));

/** Ordunun gücünde yatırımların payı, güç puanı olarak. */
export function gucDokum(s: GameState, id: string, temel: number) {
  const c = s.countries[id]; if (!c) return null;
  const q = quality(c), yalin = (x: typeof c) => UNIT_TYPES.reduce((n, u) => n + branchPower(x, u, s.customModels) / levelMult(x, u, s.customModels), 0);
  const top = strength(c, s.customModels), tesis = 1 + PLANT_ARMY * plantsOf(c, 'armsFactory'), duz = yalin(c), p = (n: number) => Math.round((n / temel) * 100);
  return { toplam: p(top), seviye: p(top - duz * q), teknoloji: p((duz - yalin({ ...c, techs: [] })) * q), tesis: p((top * (tesis - 1)) / tesis) };
}

const parcalar = (s: GameState, id: string, adi: (x: string) => string) => siegeParts(s, id).filter((p) => Math.abs(p.n) >= 0.5).map((p) => ({ ad: p.kind in PARCA ? PARCA[p.kind as keyof typeof PARCA] : PRESSURE_NAMES[p.kind as PressureKind], kim: p.by ? adi(p.by) : '', kimId: p.by ?? '', n: Math.round(p.n) })).sort((a, b) => b.n - a.n);

/** Bir ülkeyi köşeye sıkıştırma ekranı. */
export function kusatmaGorunum(s: GameState, ben: string, id: string, adi: (x: string) => string, PARA: number) {
  const savas = isAtWar(s, ben, id), v = siegeOf(s, id), M = s.siege?.moves ?? {}, a = allyToTurn(s, ben, id), kim = mainPresser(s, id);
  return {
    v: Math.round(v), hedef: Math.round(siegeTarget(s, id)), parca: parcalar(s, id, adi), kim: kim ? adi(kim) : '', kimId: kim ?? '', benim: kim === ben, coktu: isBroken(s, ben, id),
    savasAcar: provokes(s, ben, id), sikisinca: cornered(s, ben, id),
    hamle: PRESSURE_IDS.map((k) => {
      const m = M[moveKey(k, ben, id)], cephede = savas && k === 'blockade', ab = cephede && !!s.trade?.blockades?.[`${ben}>${id}`], un = unlockOf(s, ben, k), acik = cephede || un.ok;
      return { id: k, ad: PRESSURE_NAMES[k], etki: ETKI[k], acan: ACAN[k], acik, var: !!m || ab, kalan: m ? Math.max(0, m.start - s.day) : 0, katki: Math.round(weightOf(s, ben, id, k)), engel: m || ab ? '' : cephede ? blockadeBlock(s, ben, id) ?? '' : !acik ? tx('kilitli') : moveBlock(s, ben, id, k), bedel: cephede ? 0 : Math.round((upkeepOf(s.countries[ben], k) / PARA) * 10) / 10, dip: cephede ? 0 : capitalCostFor(s, 'pressure'), hazirlik: cephede ? 0 : PREP_STEPS };
    }),
    muttefik: (alliesIndex(s)[id] ?? []).length ? { ad: a ? adi(a.id) : '', id: a?.id ?? '', engel: turnBlock(s, ben, id), dip: capitalCostFor(s, 'turnAlly'), bedel: Math.round(turnPrice(s.countries[ben]) / PARA) } : null,
  };
}

/** Benim üstümdeki kuşatma ve benim başkalarına yaptıklarım. */
export function kusatmaOzet(s: GameState, ben: string, adi: (x: string) => string) {
  const L = movesOn(s, ben).map((m) => ({ kim: m.by, ad: adi(m.by), tur: m.kind, hamle: PRESSURE_NAMES[m.kind], etki: ETKI[m.kind], kalan: Math.max(0, m.start - s.day), n: Math.round(weightOf(s, m.by, ben, m.kind)), dayanak: DAYANAK[m.kind] }));
  const hedefler = [...new Set(Object.values(s.siege?.moves ?? {}).filter((m) => m.by === ben).map((m) => m.target))].filter((id) => s.countries[id]).map((id) => ({ id, ad: adi(id), v: Math.round(siegeOf(s, id)), hedef: Math.round(siegeTarget(s, id)), benim: mainPresser(s, id) === ben }));
  return { v: Math.round(siegeOf(s, ben)), hedef: Math.round(siegeTarget(s, ben)), parca: parcalar(s, ben, adi), gelen: L, hedefler };
}
