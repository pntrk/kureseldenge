import { isSanctioning } from '../diplomacy/relations';
import { isAtWar } from '../military/war';
import type { ExportRestriction, GameState, GoodId, Sanction, StraitId, War } from '../types';
import { barriersOf, closedStraits } from './barriers';
import { restrictionKey, STRAIT_NAMES } from './goods';
import { routeBetween } from './routes';
import { tx } from '../../i18n';

export type CutCause = 'war' | 'sanction' | 'restriction' | 'strait' | 'blockade' | 'route';

export const CUT_CAUSE_NAMES: Record<CutCause, string> = {
  war: tx('savaş'),
  sanction: tx('yaptırım'),
  restriction: tx('ihracat kısıtlaması'),
  strait: tx('geçit kapalı'),
  blockade: tx('abluka'),
  route: tx('yol kapalı'),
};

/** Satıcıdan alıcıya bu malın akışını bugün kesen neden; akış açıksa null. */
export function cutCause(state: GameState, seller: string, buyer: string, good: GoodId): CutCause | null {
  if (isAtWar(state, seller, buyer)) return 'war';
  if (isSanctioning(state, seller, buyer) || isSanctioning(state, buyer, seller)) return 'sanction';
  if (state.trade && restrictionKey(seller, buyer, good) in state.trade.restrictions) return 'restriction';
  if (routeBetween(state, buyer, seller, good)) return null;
  const open = routeBetween(state, buyer, seller, 'chips'); // engeller olmasa kullanılacak yol
  const barriers = barriersOf(state);
  if (!open || !barriers) return 'route';
  return [buyer, seller, ...open.transits].some((id) => barriers.sealed.has(id)) ? 'blockade' : 'strait';
}

/** Bu akışın yolundaki ilk kapalı geçit; yolunda kapalı geçit yoksa null. */
export function closedOnWay(state: GameState, seller: string, buyer: string): StraitId | null {
  const barriers = barriersOf(state);
  if (!barriers) return null;
  const closed = closedStraits(barriers, buyer, seller);
  return routeBetween(state, buyer, seller, 'chips')?.straits.find((s) => closed.includes(s)) ?? null;
}

/** Kesintinin ekrandaki nedeni (ör. "savaş", "Hürmüz kapalı"); akış açıksa null. */
export function cutNote(state: GameState, seller: string, buyer: string, good: GoodId): string | null {
  const cause = cutCause(state, seller, buyer, good);
  const strait = cause === 'strait' ? closedOnWay(state, seller, buyer) : null;
  return strait ? tx`${STRAIT_NAMES[strait]} kapalı` : cause && CUT_CAUSE_NAMES[cause];
}

/** Ülke → ilişkili ülkeler. Günlük adım her çifti tek tek sorgulamak yerine bu dizinlere bakar. */
export type Partners = Map<string, Set<string>>;

export function link(map: Partners, a: string, b: string): void {
  const set = map.get(a);
  if (set) set.add(b);
  else map.set(a, new Set([b]));
}

/** İçeriği değişmeyen kümeler önceki dizinden alınır: bir ülkenin kümesi ancak kendi ilişkisi değişince başka nesne olur. */
function reuse(now: Partners, before: Partners | null): Partners {
  if (before) {
    for (const [id, set] of now) {
      const old = before.get(id);
      if (old && old.size === set.size && [...set].every((x) => old.has(x))) now.set(id, old);
    }
  }
  return now;
}

const sanctionCache = new WeakMap<Record<string, Sanction>, Partners>();
let latestSanctions: Partners | null = null;

/** Aralarında (hangi yönde olursa olsun) yaptırım olan çiftler. */
export function sanctionPartners(state: GameState): Partners {
  let out = sanctionCache.get(state.sanctions);
  if (!out) {
    out = new Map();
    for (const s of Object.values(state.sanctions)) {
      link(out, s.by, s.target);
      link(out, s.target, s.by);
    }
    latestSanctions = reuse(out, latestSanctions);
    sanctionCache.set(state.sanctions, out);
  }
  return out;
}

const warCache = new WeakMap<Record<string, War>, Partners>();
let latestWars: { key: string; partners: Partners } | null = null; // `wars` nesnesi her gün yenilenir; savaşanlar aynıysa kümeler de aynı nesne kalır

/** Savaşan çiftler; anahtarlar bir savaşın tarafı olan ülkelerdir. */
export function warPartners(state: GameState): Partners {
  let out = warCache.get(state.wars);
  if (!out) {
    const key = Object.values(state.wars).map((w) => `${w.attacker}>${w.defender}`).join(' ');
    if (latestWars?.key === key) out = latestWars.partners;
    else {
      out = new Map();
      for (const w of Object.values(state.wars)) {
        link(out, w.attacker, w.defender);
        link(out, w.defender, w.attacker);
      }
      latestWars = { key, partners: reuse(out, latestWars?.partners ?? null) };
    }
    warCache.set(state.wars, out);
  }
  return out;
}

const NO_LIMITS: Map<string, Partners> = new Map();
const restrictedCache = new WeakMap<Record<string, ExportRestriction>, Map<string, Partners>>();

/** Alıcı → mal → o malı alıcıya satmayı kısıtlayan ülkeler. */
export function restrictedSellers(state: GameState): Map<string, Partners> {
  const restrictions = state.trade?.restrictions;
  if (!restrictions) return NO_LIMITS;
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
