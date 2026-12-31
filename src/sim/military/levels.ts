import { tx } from '../../i18n';
import { clamp, UNIT_TYPES, type Country, type TechId, type UnitType } from '../types';
import { plantsOf } from '../course';
import { drillOf } from './forces';
import { modelDef, type CustomModels } from './models';

/**
 * Birlik seviyeleri: her kol teknoloji, yeni nesil silah, savunma bütçesi ve cephe deneyimiyle 1'den 5'e çıkar. Her seviye
 * kola güç katar; 3 ve 5. seviye yeni yetenek açar. Kurallar bütün ülkeler için aynıdır.
 */
export const LEVEL_POWER = 0.15; // seviye başına kolun gücüne eklenen pay
export const MAX_LEVEL = 5;
export const LEVEL_PLANT = 0.25; // sezonda kurulan her askerî üretim tesisi bütün kolları bu kadar yükseltir
export const XP_STEPS = 120; // beş gün cephede kalan kol bir seviyelik deneyim kazanır
/** Kolu geliştiren teknolojiler ve verdikleri seviye payı. */
export const LEVEL_TECHS: Record<UnitType, readonly (readonly [TechId, number])[]> = {
  infantry: [['mil_infantry', 1.5], ['def_munitions', 0.75], ['cyb_satellites', 0.75], ['ind_logistics', 0.75], ['soc_health', 0.75]],
  armor: [['mil_armor', 1.5], ['def_engine', 0.75], ['cyb_satellites', 0.75], ['def_munitions', 0.75]],
  air: [['mil_air', 1.5], ['def_aesa', 0.75], ['def_composite', 0.75], ['def_turbofan', 0.75], ['cyb_ew', 0.75]],
  navy: [['ind_ports', 1.5], ['mil_fleet', 1.5], ['mil_air', 0.75], ['def_guidance', 0.75]],
  drones: [['mil_hypersonic', 1.5], ['cyb_satellites', 0.75], ['cyb_ew', 0.75], ['def_guidance', 0.75], ['mil_airdefense', 0.75]],
};
/** 3 ve 5. seviyenin açtığı yetenekler; sayıların uygulandığı yer combat.ts ve siege.ts. */
export const LEVEL_SKILLS: Record<UnitType, { 3: string; 5: string }> = {
  infantry: { 3: tx('Mevzi: kendi toprağında gücü +%8'), 5: tx('Çelik mevzi: kendi toprağında gücü +%16') },
  armor: { 3: tx('Yarma: ilerleme +%15'), 5: tx('Derin yarma: ilerleme +%30') },
  air: { 3: tx('Düşmanın hava sahasını kapatabilir'), 5: tx('Hava üstünlüğünün etkisi 1,5 kat') },
  navy: { 3: tx('Barışta da abluka kurabilir'), 5: tx('Ablukanın baskısı 1,5 kat') },
  drones: { 3: tx('Keşif: casusluk yarı fiyatına'), 5: tx('Kendi kaybın −%15') },
};

export interface LevelParts { tech: number; plant: number; gen: number; drill: number; xp: number; score: number; level: number }

function partsOf(c: Country, u: UnitType, custom?: CustomModels): LevelParts {
  let tech = 0;
  for (const [t, n] of LEVEL_TECHS[u]) if (c.techs.includes(t)) tech += n;
  let gen = 0;
  if (u !== 'infantry') {
    let all = 0, sum = 0;
    for (const m in c.inventory) {
      const n = c.inventory[m], d = n > 0.5 ? modelDef(m, custom) : undefined;
      if (d?.branch !== u) continue;
      all += n;
      sum += n * (d.generation + (c.modernized?.[m] ? 0.5 * Math.min(1, c.modernized[m] / n) : 0));
    }
    gen = all > 0 ? Math.max(0, sum / all - 2) : 0;
  }
  const plant = LEVEL_PLANT * plantsOf(c, 'armsFactory');
  const drill = clamp((drillOf(c) - 0.03) / 0.04, 0, 0.5), xp = clamp(c.xp?.[u] ?? 0, 0, 1);
  const score = clamp(1 + tech + plant + gen + drill + xp, 1, MAX_LEVEL);
  return { tech, plant, gen, drill, xp, score, level: Math.floor(score + 1e-6) };
}

const cache = new WeakMap<Country, Record<UnitType, LevelParts>>();
export function levelsOf(c: Country, custom?: CustomModels): Record<UnitType, LevelParts> {
  let hit = cache.get(c);
  if (!hit) cache.set(c, (hit = Object.fromEntries(UNIT_TYPES.map((u) => [u, partsOf(c, u, custom)])) as Record<UnitType, LevelParts>));
  return hit;
}
export const levelOf = (c: Country, u: UnitType, custom?: CustomModels): number => levelsOf(c, custom)[u].level;
/** Seviyenin kolun gücüne çarpanı. */
export const levelMult = (c: Country, u: UnitType, custom?: CustomModels): number => 1 + LEVEL_POWER * (levelsOf(c, custom)[u].level - 1);
/** 3. seviyede 1, 5. seviyede 2, altında 0. */
export const skillOf = (c: Country, u: UnitType, custom?: CustomModels): 0 | 1 | 2 => { const l = levelOf(c, u, custom); return l >= 5 ? 2 : l >= 3 ? 1 : 0; };
