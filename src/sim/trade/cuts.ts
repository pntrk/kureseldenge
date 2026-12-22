import { isSanctioning } from '../diplomacy/relations';
import { isAtWar } from '../military/war';
import type { ExportRestriction, GameState, GoodId, Sanction, War } from '../types';
import { restrictionKey } from './goods';
import { routeBetween } from './routes';

export type CutCause = 'war' | 'sanction' | 'restriction' | 'route';

export const CUT_CAUSE_NAMES: Record<CutCause, string> = {
  war: 'savaş',
  sanction: 'yaptırım',
  restriction: 'ihracat kısıtlaması',
  route: 'yol kapalı',
};

/** Satıcıdan alıcıya bu malın akışını bugün kesen neden; akış açıksa null. */
export function cutCause(state: GameState, seller: string, buyer: string, good: GoodId): CutCause | null {
  if (isAtWar(state, seller, buyer)) return 'war';
  if (isSanctioning(state, seller, buyer) || isSanctioning(state, buyer, seller)) return 'sanction';
  if (state.trade && restrictionKey(seller, buyer, good) in state.trade.restrictions) return 'restriction';
  return routeBetween(state, buyer, seller) ? null : 'route';
}

/** Ülke → ilişkili ülkeler. Günlük adım her çifti tek tek sorgulamak yerine bu dizinlere bakar. */
export type Partners = Map<string, Set<string>>;

export function link(map: Partners, a: string, b: string): void {
  const set = map.get(a);
  if (set) set.add(b);
  else map.set(a, new Set([b]));
}

const sanctionCache = new WeakMap<Record<string, Sanction>, Partners>();

/** Aralarında (hangi yönde olursa olsun) yaptırım olan çiftler. */
export function sanctionPartners(state: GameState): Partners {
  let out = sanctionCache.get(state.sanctions);
  if (!out) {
    out = new Map();
    for (const s of Object.values(state.sanctions)) {
      link(out, s.by, s.target);
      link(out, s.target, s.by);
    }
    sanctionCache.set(state.sanctions, out);
  }
  return out;
}

const warCache = new WeakMap<Record<string, War>, Partners>();

/** Savaşan çiftler; anahtarlar bir savaşın tarafı olan ülkelerdir. */
export function warPartners(state: GameState): Partners {
  let out = warCache.get(state.wars);
  if (!out) {
    out = new Map();
    for (const w of Object.values(state.wars)) {
      link(out, w.attacker, w.defender);
      link(out, w.defender, w.attacker);
    }
    warCache.set(state.wars, out);
  }
  return out;
}

const restrictedCache = new WeakMap<Record<string, ExportRestriction>, Map<string, Partners>>();

/** Alıcı → mal → o malı alıcıya satmayı kısıtlayan ülkeler. */
export function restrictedSellers(state: GameState): Map<string, Partners> {
  const restrictions = state.trade?.restrictions;
  if (!restrictions) return new Map();
  let out = restrictedCache.get(restrictions);
  if (!out) {
    out = new Map();
    for (const r of Object.values(restrictions)) {
      let goods = out.get(r.target);
      if (!goods) out.set(r.target, (goods = new Map()));
      link(goods, r.good, r.by);
    }
    restrictedCache.set(restrictions, out);
  }
  return out;
}
