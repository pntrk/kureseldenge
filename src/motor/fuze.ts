// Füze savaşının oyuncuya anlatımı: hedefin bugünkü hali, beklenen sonuç, vuruş raporu ve onarım.
import { forcesPower } from '../sim/military/groups';
import { armsMoney } from '../sim/military/fund';
import { missileDefenseRate, siteDamage } from '../sim/sru/facilities';
import { countryLogistics, maxMissileCap, MISSILE_COOLDOWN_DAYS } from '../sim/sru/logistics';
import { damageAfter, rankTargets, repairCost, repairDays, SALVOS, siteReading, STRIKE_TARGET_IDS, STRIKE_TARGETS, strikeBlock, strikeCombatMult, strikeHits } from '../sim/sru/strikes';
import { pairKey } from '../sim/diplomacy/relations';
import { clamp, type GameState, type MissileStrikeEvent, type MissileTargetKind } from '../sim/types';
import { tx } from '../i18n';

/** Hedefin ölçüsü: vurulmadan önceki ve sonraki değeri. */
export function olcu(hedef: MissileTargetKind, a: number, b: number): string {
  switch (hedef) {
    case 'defense': return tx`Kalkan %${a} → %${b}`;
    case 'silo': return tx`Hazır füze ${a} → ${b}`;
    case 'airbase': return tx`Hava gücü %${a} → %${b}`;
    case 'supply': return tx`Cephane %${a} → %${b}`;
    case 'facility': return tx`Üretim %${a} → %${b}`;
    case 'front': return tx`Cephe ${a} → ${b}`;
  }
}

/** Hasarın cephedeki toplam bedeli (yüzde): ikmal, mevzi ve hava üssü birlikte. */
export function cepheKaybi(s: GameState, id: string): number {
  const c = s.countries[id];
  if (!c) return 0;
  const hep = forcesPower(c, c.forces, s.customModels);
  const hava = forcesPower(c, { infantry: 0, armor: 0, navy: 0, air: c.forces.air, drones: c.forces.drones }, s.customModels);
  return Math.round((1 - strikeCombatMult(s, id, hep > 0 ? clamp(hava / hep, 0, 1) : 0)) * 100);
}

/** `isabet` füze hedefi bulursa ölçünün alacağı değer. */
function sonra(s: GameState, ben: string, id: string, hedef: MissileTargetKind, isabet: number): number {
  const simdi = siteReading(s, ben, id, hedef), once = siteDamage(s, id, hedef), d = damageAfter(hedef, once * 100, isabet) / 100;
  switch (hedef) {
    case 'defense': return Math.round(clamp((missileDefenseRate(s, id) / (1 - 0.8 * once)) * (1 - 0.8 * d), 0.05, 0.75) * 100);
    case 'silo': return Math.max(0, simdi - isabet);
    case 'airbase': return Math.round((1 - 0.6 * d) * 100);
    case 'supply': return Math.max(0, simdi - 7 * isabet);
    case 'facility': return Math.round((1 - 0.5 * d) * 100);
    case 'front': return Math.max(simdi, Math.min(95, Math.round(simdi + 1.1 * isabet)));
  }
}

const isabet = (s: GameState, ben: string, id: string, k: MissileTargetKind, n: number) => strikeHits(s, ben, id, k, n).hits;

const hasarliMi = (s: GameState, id: string, k: MissileTargetKind) => {
  const h = siteDamage(s, id, k) * 100;
  return { hasar: Math.round(h), gun: h > 0 ? repairDays(s, id, k, h) : 0 };
};

export function fuzeGorunum(s: GameState, ben: string, id: string, adi: (id: string) => string) {
  const log = countryLogistics(s, ben), war = s.wars[pairKey(ben, id)];
  const oneri = war ? rankTargets(s, ben, id, war)[0].id : 'defense';
  const salvolar = SALVOS.map((n) => ({ n, engel: strikeBlock(s, ben, id, n) }));
  return {
    fuze: log.missiles,
    kapasite: maxMissileCap(s, ben),
    bekleme: Math.max(0, log.lastStrikeDay + MISSILE_COOLDOWN_DAYS - s.day),
    kalkan: Math.round(missileDefenseRate(s, id) * 100),
    onunFuzesi: countryLogistics(s, id).missiles,
    cepheKaybi: cepheKaybi(s, id),
    oneri,
    salvolar,
    hedefler: STRIKE_TARGET_IDS.map((k) => ({
      id: k,
      ad: STRIKE_TARGETS[k].label,
      ozet: STRIKE_TARGETS[k].summary,
      ...hasarliMi(s, id, k),
      tehdit: SALVOS.map((n) => Math.round(STRIKE_TARGETS[k].threat * n)),
      isabet: SALVOS.map((n) => isabet(s, ben, id, k, n)),
      once: siteReading(s, ben, id, k), sonra: SALVOS.map((n) => sonra(s, ben, id, k, isabet(s, ben, id, k, n))), enb: k === 'silo' ? Math.max(maxMissileCap(s, id), siteReading(s, ben, id, k)) : 100,
      beklenen: SALVOS.map((n) => olcu(k, siteReading(s, ben, id, k), sonra(s, ben, id, k, isabet(s, ben, id, k, n)))),
    })),
    vuruslar: sonVuruslar(s, ben, adi, id),
  };
}

/** Oyuncunun ülkesindeki hasar ve onarım seçenekleri. */
export function hasarlar(s: GameState, ben: string, para: (n: number) => number) {
  const c = s.countries[ben];
  if (!c) return [];
  return STRIKE_TARGET_IDS.filter((k) => siteDamage(s, ben, k) > 0).map((k) => {
    const bedel = repairCost(s, ben, k);
    return { id: k, ad: STRIKE_TARGETS[k].label, ...hasarliMi(s, ben, k), bedel: para(bedel), engel: armsMoney(c) < bedel ? tx('Hazine yetersiz') : '' };
  });
}

/** Tek bir vuruşun raporu, `ben` ülkesinin gözünden. */
export function vurusRaporu(e: MissileStrikeEvent, ben: string, adi: (id: string) => string): { metin: string; iyi: boolean } {
  const n = e.fired ?? 2, isabet = e.hits ?? (e.intercepted ? 0 : n), benim = e.from === ben, d = adi(benim ? e.to : e.from), h = STRIKE_TARGETS[e.target].label;
  if (!isabet) return benim ? { metin: tx`${d} hava savunması ${n} füzenin hepsini düşürdü.`, iyi: false } : { metin: tx`Hava savunman, ${d} ülkesinin attığı ${n} füzenin hepsini düşürdü.`, iyi: true };
  const bas = benim ? tx`${d}, ${h}: ${n} füzeden ${isabet} isabet.` : tx`${d} füze attı, hedef ${h}: ${n} füzeden ${isabet} isabet.`;
  // Cephe ölçüsü vuranın gözündendir; vurulan taraf kendi işaretiyle görür
  const yon = e.target === 'front' && !benim ? -1 : 1;
  return { metin: e.before === undefined || e.after === undefined || e.before === e.after ? bas : `${bas} ${olcu(e.target, yon * e.before, yon * e.after)}.`, iyi: benim };
}

const vuruslar = (s: GameState, ben: string, id?: string) =>
  (s.logistics?.recentStrikes ?? []).filter((e) => (e.from === ben && (!id || e.to === id)) || (e.to === ben && (!id || e.from === id))).slice(-4).reverse();
export const sonVuruslar = (s: GameState, ben: string, adi: (id: string) => string, id?: string) => vuruslar(s, ben, id).map((e) => ({ gun: s.day - e.day, ...vurusRaporu(e, ben, adi) }));
