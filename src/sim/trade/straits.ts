import { STRAITS } from '../../data/trade';
import { adjustCredibility, canAffordCapital, spendCapital } from '../diplomacy/geopolitics';
import { adjustRelation } from '../diplomacy/relations';
import { appendLog, logForPlayer } from '../log';
import { navalPower } from '../military/forces';
import { addThreat } from '../military/strategy';
import { isAtWar, warsOf } from '../military/war';
import type { GameState, GoodId, StraitClosure, StraitId } from '../types';
import { closureKey, GOOD_IDS, STRAIT_NAMES } from './goods';
import { needFrom } from './network';
import { peaceRoute } from './routes';

/** Yolu geçitten geçen ihtiyacı bundan az olan ülke, tam kapatmayı sorun etmez. */
export const DEPENDENT_NEED = 0.05;

const HOLD_DAYS = 30; // oyuncu, geçidi kapalı tutmanın sermayesini bu aralıkla öder
const RELATION_ON_NAMED = -25;
const CREDIBILITY_ON_NAMED = -5;
const MAX_RELATION_LOSS = 25;
const CREDIBILITY_ON_CLOSE = -15;
const CREDIBILITY_ON_TREATY_BREACH = -30; // Montrö: Türk Boğazları barışta kapatılamaz
const THREAT_ON_CLOSE = 15;
const FORCE_RATIO = 1.5;
const RELATION_ON_FORCE = -40;
export const FORCED_DAYS = 90;

const nameOf = (state: GameState, id: string) => state.countries[id]?.name ?? id;
const ratioText = (ratio: number) => `×${ratio.toFixed(1).replace('.', ',')}`;
/** Herkesi ilgilendiren geçit olayı: kimin yaptığına bakılmadan günlüğe yazılır. */
const announce = (state: GameState, by: string, text: string) => appendLog(state, [{ day: state.day, countryId: by, text }]);

/** Geçidin kıyıdaşları; ilhak edilenin yerine ilhak eden geçer. */
export function controllersOf(state: GameState, strait: StraitId): string[] {
  const owners = STRAITS[strait].controllers.map((id) => (state.countries[id] ? id : state.annexed[id]));
  return [...new Set(owners)].filter((id) => state.countries[id] !== undefined);
}

/** Geçidi kıyıdaşı ya da kıyıdaşın bağlı olduğu güç kapatabilir. */
export function canControl(state: GameState, strait: StraitId, id: string): boolean {
  if (!state.countries[id]) return false;
  return controllersOf(state, strait).some((c) => c === id || state.countries[c].overlordId === id);
}

/** Ülkenin barış yolu geçitten geçen ihtiyacı: en çok etkilenen mal ve ihtiyacın bu kadarı (0–1). Çip havadan gelir. */
export function straitNeed(state: GameState, id: string, strait: StraitId): { need: number; good: GoodId | null } {
  const goods = state.trade?.supply[id];
  let most: { need: number; good: GoodId | null } = { need: 0, good: null };
  if (!goods) return most;
  for (const good of GOOD_IDS) {
    if (good === 'chips') continue;
    let need = 0;
    for (const seller in goods[good].shares) if (peaceRoute(state, id, seller)?.straits.includes(strait)) need += needFrom(state, id, seller, good);
    if (need > most.need) most = { need, good };
  }
  return most;
}

export function seaPower(state: GameState, id: string): number {
  const c = state.countries[id];
  return c ? navalPower(c, state.customModels) : 0;
}

/** Tam kapatmanın bu ülkeyle ilişkiye bedeli (0–25); muhtaç değilse 0. */
export function closureRelationLoss(need: number): number {
  return need > DEPENDENT_NEED ? Math.min(MAX_RELATION_LOSS, Math.round(need * 100)) : 0;
}

/** Tam kapatmanın itibara bedeli (eksi sayı). */
export function closureCredibility(state: GameState, strait: StraitId, by: string): number {
  return strait === 'bosphorus' && warsOf(state, by).length === 0 ? CREDIBILITY_ON_TREATY_BREACH : CREDIBILITY_ON_CLOSE;
}

function withClosures(state: GameState, closures: Record<string, StraitClosure>): GameState {
  return { ...state, trade: { ...state.trade!, closures } };
}

function withoutClosure(state: GameState, key: string): GameState {
  const { [key]: _open, ...rest } = state.trade!.closures!;
  return withClosures(state, rest);
}

/** Geçidin bu ülkeye (`target` null ise herkese) neden kapatılamayacağı; kapatılabiliyorsa null. */
export function closeBlock(state: GameState, strait: StraitId, by: string, target: string | null): string | null {
  if (!state.trade || !canControl(state, strait, by)) return 'Bu geçidi sen denetlemiyorsun';
  if (target !== null && (target === by || !state.countries[target])) return 'Geçersiz hedef';
  const forced = state.trade.forced?.[strait];
  if (forced && forced.until > state.day) return `Geçidi ${nameOf(state, forced.by)} açık tutuyor (${forced.until - state.day} gün)`;
  const mine = state.trade.closures?.[closureKey(strait, by)];
  if (mine?.targets === null) return 'Geçit zaten kapalı';
  if (target !== null) return mine?.targets && target in mine.targets ? 'Geçit bu ülkeye zaten kapalı' : null;
  const capital = canAffordCapital(state, by, 'closeStrait');
  return capital.ok ? null : `Diplomatik sermaye yetersiz (${capital.have}/${capital.cost})`;
}

/** Geçidi bir ülkeye ya da (`target` null) herkese kapatır. Engel varsa durum değişmez. */
export function closeStrait(state: GameState, strait: StraitId, by: string, target: string | null): GameState {
  if (closeBlock(state, strait, by, target)) return state;
  const key = closureKey(strait, by);
  const closures = state.trade!.closures ?? {};
  if (target !== null) {
    const kind = isAtWar(state, by, target) ? 'war' : 'peace';
    const mine = closures[key];
    const closure: StraitClosure = { strait, by, targets: { ...mine?.targets, [target]: kind }, since: mine?.since ?? state.day };
    let next = withClosures(state, { ...closures, [key]: closure });
    if (kind === 'peace') next = adjustCredibility(adjustRelation(next, by, target, RELATION_ON_NAMED), by, CREDIBILITY_ON_NAMED);
    const text =
      by === state.playerId
        ? `${STRAIT_NAMES[strait]} geçidini ${nameOf(state, target)} gemilerine kapattın`
        : `${nameOf(state, by)} ${STRAIT_NAMES[strait]} geçidini ${target === state.playerId ? 'sana' : `${nameOf(state, target)} gemilerine`} kapattı`;
    return logForPlayer(next, [by, target], text);
  }
  let next = withClosures(state, { ...closures, [key]: { strait, by, targets: null, since: state.day } });
  for (const id in state.countries) {
    const loss = id === by ? 0 : closureRelationLoss(straitNeed(state, id, strait).need);
    if (loss > 0) next = adjustRelation(next, by, id, -loss);
  }
  next = adjustCredibility(next, by, closureCredibility(state, strait, by));
  next = spendCapital(addThreat(next, by, THREAT_ON_CLOSE, false), by, 'closeStrait');
  const text = by === state.playerId ? `${STRAIT_NAMES[strait]} geçidini herkese kapattın` : `${nameOf(state, by)} ${STRAIT_NAMES[strait]} geçidini herkese kapattı`;
  return announce(next, by, text);
}

/** Kapatmayı kaldırır; `target` verilirse yalnız o ülkeye açar. */
export function openStrait(state: GameState, strait: StraitId, by: string, target?: string): GameState {
  const key = closureKey(strait, by);
  const mine = state.trade?.closures?.[key];
  if (!mine) return state;
  const who = by === state.playerId ? `${STRAIT_NAMES[strait]} geçidini açtın` : `${nameOf(state, by)} ${STRAIT_NAMES[strait]} geçidini açtı`;
  if (!mine.targets) return target === undefined ? announce(withoutClosure(state, key), by, who) : state;
  if (target === undefined) return logForPlayer(withoutClosure(state, key), [by, ...Object.keys(mine.targets)], who);
  if (!(target in mine.targets)) return state;
  const { [target]: _free, ...targets } = mine.targets;
  const next = Object.keys(targets).length > 0 ? withClosures(state, { ...state.trade!.closures, [key]: { ...mine, targets } }) : withoutClosure(state, key);
  return logForPlayer(next, [by, target], `${who} (${nameOf(state, target)})`);
}

/** Bu ülkenin gemilerini durduran kapatmalar: herkese kapatanlar ve onu adıyla kapatanlar. */
export function closuresAgainst(state: GameState, strait: StraitId, id: string): StraitClosure[] {
  return Object.values(state.trade?.closures ?? {}).filter((c) => c.strait === strait && c.by !== id && (c.targets === null || id in c.targets));
}

function strongestCloser(state: GameState, closures: readonly StraitClosure[]): string {
  return closures.map((c) => c.by).reduce((best, id) => (seaPower(state, id) > seaPower(state, best) ? id : best));
}

/** Geçidin neden zorla açılamayacağı; açılabiliyorsa null. */
export function forceBlock(state: GameState, strait: StraitId, by: string): string | null {
  const against = closuresAgainst(state, strait, by);
  if (against.length === 0) return closureKey(strait, by) in (state.trade?.closures ?? {}) ? 'Bu geçidi sen kapattın' : 'Geçit sana açık';
  const ratio = seaPower(state, by) / Math.max(1, seaPower(state, strongestCloser(state, against)));
  return ratio >= FORCE_RATIO ? null : `Donanman yetersiz (${ratioText(ratio)} · gereken ${ratioText(FORCE_RATIO)})`;
}

/** Geçidi donanmayla açar: kapatanlarla ilişki bozulur, geçit 90 gün yeniden kapatılamaz. */
export function forceOpen(state: GameState, strait: StraitId, by: string): GameState {
  if (forceBlock(state, strait, by)) return state;
  const against = closuresAgainst(state, strait, by);
  const strongest = strongestCloser(state, against);
  let next = state;
  for (const { by: closer, targets } of against) {
    const key = closureKey(strait, closer);
    const { [by]: _free, ...rest } = targets ?? {};
    next = Object.keys(rest).length > 0 ? withClosures(next, { ...next.trade!.closures, [key]: { ...next.trade!.closures![key], targets: rest } }) : withoutClosure(next, key);
    next = adjustRelation(next, by, closer, RELATION_ON_FORCE);
  }
  next = { ...next, trade: { ...next.trade!, forced: { ...next.trade!.forced, [strait]: { by, against: strongest, until: state.day + FORCED_DAYS } } } };
  const text =
    by === state.playerId
      ? `${STRAIT_NAMES[strait]} geçidini donanmanla açtın: ${FORCED_DAYS} gün kapatılamaz`
      : `${nameOf(state, by)} ${STRAIT_NAMES[strait]} geçidini donanmasıyla açtı (kapatan: ${nameOf(state, strongest)})`;
  return announce(next, by, text);
}

/** Süresi dolan zorla açmaları siler. */
function expireForced(state: GameState): GameState {
  const forced = Object.entries(state.trade?.forced ?? {});
  const live = forced.filter(([, f]) => f.until > state.day);
  return live.length === forced.length ? state : { ...state, trade: { ...state.trade!, forced: Object.fromEntries(live) } };
}

/** Savaşı biten ve haritadan silinen hedefleri çıkarır; hedef kalmazsa kapatma kalkar. */
function dropTargets(state: GameState, key: string, closure: StraitClosure): GameState {
  const { by, targets } = closure;
  const kept = Object.entries(targets!).filter(([id, kind]) => state.countries[id] && (kind === 'peace' || isAtWar(state, by, id)));
  if (kept.length === Object.keys(targets!).length) return state;
  return kept.length > 0 ? withClosures(state, { ...state.trade!.closures, [key]: { ...closure, targets: Object.fromEntries(kept) } }) : withoutClosure(state, key);
}

/** Günlük adım: süresi dolan, sahibi ya da nedeni kalmayan kapatmalar kalkar; oyuncu 30 günde bir bedel öder. */
export function stepStraits(state: GameState): GameState {
  const closures = Object.entries(state.trade?.closures ?? {});
  let next = expireForced(state);
  for (const [key, closure] of closures) {
    const { strait, by, targets, since } = closure;
    if (!canControl(next, strait, by)) {
      next = withoutClosure(next, key);
      if (!targets) next = announce(next, by, `${STRAIT_NAMES[strait]} geçidi yeniden açıldı`);
      continue;
    }
    if (targets) {
      next = dropTargets(next, key, closure);
      continue;
    }
    if (by !== next.playerId || next.day <= since || (next.day - since) % HOLD_DAYS !== 0) continue;
    next = canAffordCapital(next, by, 'holdStrait').ok
      ? spendCapital(next, by, 'holdStrait')
      : announce(withoutClosure(next, key), by, `Diplomatik sermaye bitti: ${STRAIT_NAMES[strait]} yeniden açıldı`);
  }
  return next;
}
