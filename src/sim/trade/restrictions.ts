import { canAffordCapital, spendCapital } from '../diplomacy/geopolitics';
import { adjustRelation, treatyKey } from '../diplomacy/relations';
import { logForPlayer } from '../log';
import type { GameState, GoodId } from '../types';
import { CUT_CAUSE_NAMES, cutCause } from './cuts';
import { GOOD_IDS, GOODS, restrictionKey, sellerWeight } from './goods';
import { dependency, importValue } from './network';

export { restrictionKey } from './goods';

const RELATION_ON_RESTRICT = -15;
const RELATION_ON_LIFT = 5;
const MIN_LEVERAGE = 0.15; // yapay zekâ, ihtiyacının bu kadarından fazlasını kesemeyeceği ülkeyle uğraşmaz

/** İthalatı tümüyle kesilen alıcının yaklaşık yıllık büyüme kaybı (yapay zekânın hesabı). */
const BUYER_WEIGHT: Record<GoodId, number> = { energy: 0.1, food: 0.06, industry: 0.04, chips: 0.03 };

const nameOf = (state: GameState, id: string) => state.countries[id]?.name ?? id;
const goodName = (good: GoodId) => GOODS[good].label.toLocaleLowerCase('tr');

/** Kısıtlamanın neden konamayacağı; konabiliyorsa null. */
export function restrictionBlock(state: GameState, by: string, target: string, good: GoodId): string | null {
  const trade = state.trade;
  if (!trade || !state.countries[by] || !state.countries[target] || !trade.supply[target]?.[good].shares[by]) {
    return `${nameOf(state, target)} bu malı senden almıyor`;
  }
  if (restrictionKey(by, target, good) in trade.restrictions) return 'Bu mal zaten kısıtlı';
  const cause = cutCause(state, by, target, good);
  if (cause) return `Akış zaten kesik (${CUT_CAUSE_NAMES[cause]})`;
  const capital = canAffordCapital(state, by, 'exportRestriction');
  return capital.ok ? null : `Diplomatik sermaye yetersiz (${capital.have}/${capital.cost})`;
}

/** Hedefe bu malın satışını durdurur; `until` verilmezse kaldırılana dek sürer. Engel varsa durum değişmez. */
export function restrictExport(state: GameState, by: string, target: string, good: GoodId, until: number | null = null): GameState {
  if (restrictionBlock(state, by, target, good)) return state;
  const restrictions = { ...state.trade!.restrictions, [restrictionKey(by, target, good)]: { by, target, good, since: state.day, until } };
  let next: GameState = { ...spendCapital(state, by, 'exportRestriction'), trade: { ...state.trade!, restrictions } };
  next = adjustRelation(next, by, target, RELATION_ON_RESTRICT);
  next = logForPlayer(
    next,
    [by, target],
    by === state.playerId ? `${nameOf(state, target)} ülkesine ${goodName(good)} ihracatını kısıtladın` : `${nameOf(state, by)} sana ${goodName(good)} satışını kısıtladı`,
  );
  const pact = treatyKey('energyPact', by, target);
  if (good === 'energy' && pact in next.treaties) {
    const { [pact]: _ended, ...treaties } = next.treaties;
    next = logForPlayer({ ...next, treaties }, [by, target], `${nameOf(state, by === state.playerId ? target : by)} ile enerji paktı kısıtlama nedeniyle sona erdi`);
  }
  return next;
}

export function liftRestriction(state: GameState, by: string, target: string, good: GoodId): GameState {
  const key = restrictionKey(by, target, good);
  if (!state.trade || !(key in state.trade.restrictions)) return state;
  const { [key]: _lifted, ...restrictions } = state.trade.restrictions;
  const next = adjustRelation({ ...state, trade: { ...state.trade, restrictions } }, by, target, RELATION_ON_LIFT);
  return logForPlayer(
    next,
    [by, target],
    by === state.playerId ? `${nameOf(state, target)} ülkesine ${goodName(good)} kısıtlamasını kaldırdın` : `${nameOf(state, by)} ${goodName(good)} kısıtlamasını kaldırdı`,
  );
}

/** Alıcının ihtiyacı içinde bu mal için bu satıcının payı. */
function needShare(state: GameState, buyer: string, seller: string, good: GoodId): number {
  const share = state.trade?.supply[buyer]?.[good].shares[seller];
  return share ? dependency(state, buyer, good) * share : 0;
}

/** Alıcının bu satıcıya en bağımlı olduğu malda, ihtiyacının ondan gelen payı (0–1). */
export function relianceOn(state: GameState, buyer: string, seller: string): number {
  let most = 0;
  for (const good of GOOD_IDS) most = Math.max(most, needShare(state, buyer, seller, good));
  return most;
}

/** Kısıtlama kimi ne kadar vurur: satıcının (`own`) ve alıcının (`theirs`) yıllık büyüme eşdeğeri kaybı. */
export function restrictionBalance(state: GameState, by: string, target: string, good: GoodId): { own: number; theirs: number } {
  const need = needShare(state, target, by, good);
  const total = state.trade?.exports[good][by] ?? 0;
  if (need <= 0 || total <= 0) return { own: 0, theirs: BUYER_WEIGHT[good] * need };
  const sold = importValue(state, target, good) * state.trade!.supply[target][good].shares[by];
  return { own: sellerWeight(state.countries[by], good) * Math.min(1, sold / total), theirs: BUYER_WEIGHT[good] * need };
}

/** Bu ülkeye karşı en ağır basan kısıtlama; ihtiyaç payı MIN_LEVERAGE'ı aşmalı ve kendi kaybı karşınınkinin yarısından az olmalı. */
export function bestRestriction(state: GameState, by: string, target: string): GoodId | null {
  let best: GoodId | null = null;
  let most = 0;
  for (const good of GOOD_IDS) {
    if (needShare(state, target, by, good) <= MIN_LEVERAGE) continue;
    const { own, theirs } = restrictionBalance(state, by, target, good);
    if (own >= theirs / 2 || theirs <= most || restrictionBlock(state, by, target, good)) continue;
    best = good;
    most = theirs;
  }
  return best;
}

/** Günü gelen kısıtlamalar kendiliğinden kalkar. */
export function expireRestrictions(state: GameState): GameState {
  if (!state.trade) return state;
  let next = state;
  for (const [key, r] of Object.entries(state.trade.restrictions)) {
    if (r.until === null || r.until > state.day) continue;
    const { [key]: _over, ...restrictions } = next.trade!.restrictions;
    next = logForPlayer(
      { ...next, trade: { ...next.trade!, restrictions } },
      [r.by, r.target],
      `${nameOf(state, r.by)} → ${nameOf(state, r.target)}: ${goodName(r.good)} kısıtlamasının süresi doldu`,
    );
  }
  return next;
}
