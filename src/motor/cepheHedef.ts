// Cephe hedeflerinin ekrana verilen hâli: sayılar motorun kullandığı eşik ve çarpanların kendisidir.
import { AIM_GOALS, AIM_NAMES, AIM_WAIT, MAX_HELD, aimBlock, aimDepth, aimOf, advance, FORT, FORT_COST, fortBlock, HELD_DAMAGE, LOOT_REPARATION, lootOf, MAX_FORTS, sideOf } from '../sim/military/aim';
import { pairKey } from '../sim/diplomacy/relations';
import { siteCombatMult } from '../sim/sru/strikes';
import { num, tx } from '../i18n';
import type { AimGoal, GameState, War } from '../sim/types';

const yz = (n: number) => Math.round(n * 100);
const etki = (s: GameState, foe: string, g: AimGoal, para: number): string =>
  g === 'supply' ? tx`rakibin cephe gücü −%${yz(1 - siteCombatMult('supply', HELD_DAMAGE.supply, 0))}` : g === 'airbase' ? tx`rakibin hava gücü −%${yz(1 - siteCombatMult('airbase', HELD_DAMAGE.airbase, 1))}` : tx`günde ${num(Math.round(lootOf(s, foe) / para * 10) / 10)} hazine, tazminat ${num(LOOT_REPARATION)} kat`;

/** Eşik geçildiği hâlde hedefin elde sayılmasına kalan adım; seçili değilse, eşik geçilmediyse ya da ele geçtiyse 0. */
const bekle = (s: GameState, w: War, yan: 'a' | 'd', g: AimGoal): number => { const x = aimOf(s, w, yan); return g !== x.goal || x.held.includes(g) || x.held.length >= MAX_HELD || advance(w, yan) < aimDepth(s, w, yan, g) ? 0 : Math.max(1, x.since + AIM_WAIT - s.day); };

export function hedefGorunum(s: GameState, ben: string, id: string, para: number, puan: number) {
  const k = pairKey(ben, id), w = s.wars[k]; if (!w) return null;
  const yan = sideOf(w, ben), o = sideOf(w, id), x = aimOf(s, w, yan), y = aimOf(s, w, o), adv = Math.round(advance(w, yan) * 10) / 10, kalan = (g: AimGoal, side: 'a' | 'd') => Math.max(0, Math.ceil(aimDepth(s, w, side, g) - advance(w, side)));
  return {
    secili: x.goal, bekle: bekle(s, w, yan, x.goal), alinan: x.held.length, enCok: MAX_HELD, dolu: x.held.length >= MAX_HELD, kalan: kalan(x.goal, yan), degisir: adv >= aimDepth(s, w, yan, x.goal) ? Math.max(0, x.since + AIM_WAIT - s.day) : 0,
    liste: AIM_GOALS.map((g) => ({ id: g, ad: AIM_NAMES[g], esik: aimDepth(s, w, yan, g), etki: etki(s, id, g, para), tahkimli: y.forts.includes(g), durum: x.held.includes(g) ? 'elde' as const : g === x.goal ? 'secili' as const : 'acik' as const, engel: aimBlock(s, k, ben, g) ?? '', bekle: bekle(s, w, yan, g), puan: x.held.includes(g) || x.held.length < MAX_HELD ? puan : 0 })),
    tahkim: { artis: FORT, bedel: Math.round(FORT_COST / para), kalan: MAX_FORTS - x.forts.length, liste: AIM_GOALS.map((g) => ({ id: g, ad: AIM_NAMES[g], esik: aimDepth(s, w, o, g), tahkimli: x.forts.includes(g), elde: y.held.includes(g), engel: fortBlock(s, k, ben, g) ?? '' })) },
    rakip: { id: y.goal, ad: AIM_NAMES[y.goal], kalan: kalan(y.goal, o) },
  };
}
/** Haritadaki işaretler: iki tarafın seçtiği ve elinde tuttuğu hedefler. */
export function hedefIsaret(s: GameState, w: War) {
  return (['a', 'd'] as const).flatMap((yan) => {
    const x = aimOf(s, w, yan), o = aimOf(s, w, yan === 'a' ? 'd' : 'a'), alan = yan === 'a' ? w.attacker : w.defender, taraf = yan === 'a' ? w.defender : w.attacker;
    return AIM_GOALS.map((g) => ({ tur: g, bekle: bekle(s, w, yan, g), ad: AIM_NAMES[g], taraf, alan, esik: aimDepth(s, w, yan, g), tahkim: o.forts.includes(g), durum: x.held.includes(g) ? 'elde' as const : g === x.goal ? 'secili' as const : 'acik' as const }));
  });
}
