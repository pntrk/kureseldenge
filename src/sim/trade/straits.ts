import { zaman } from '../clock';
import { STRAITS } from '../../data/trade';
import { adjustCredibility, canAffordCapital, spendCapital } from '../diplomacy/geopolitics';
import { adjustRelation } from '../diplomacy/relations';
import { appendLog, logForPlayer, publicText } from '../log';
import { MIN_NAVY_FOR_OVERSEAS, navalPower } from '../military/forces';
import { addThreat } from '../military/strategy';
import { isAtWar, warsOf } from '../military/war';
import type { Blockade, GameState, GoodId, StraitClosure, StraitId } from '../types';
import { blockadeKey, closureKey, GOOD_IDS, STRAIT_NAMES } from './goods';
import { needFrom } from './network';
import { peaceRoute } from './routes';
import { isHuman } from '../seats';
import { tx } from '../../i18n';

/** Yolu geçitten geçen ihtiyacı bundan az olan ülke, tam kapatmayı sorun etmez. */
export const DEPENDENT_NEED = 0.05;

const HOLD_DAYS = 30; // oyuncu, geçidi kapalı tutmanın sermayesini bu aralıkla öder
export const RELATION_ON_NAMED = -25;
export const CREDIBILITY_ON_NAMED = -5;
const MAX_RELATION_LOSS = 25;
const CREDIBILITY_ON_CLOSE = -15;
const CREDIBILITY_ON_TREATY_BREACH = -30; // Montrö: Türk Boğazları barışta kapatılamaz
export const THREAT_ON_CLOSE = 15;
const FORCE_RATIO = 1.5;
const RELATION_ON_FORCE = -40;
export const FORCED_DAYS = 90;
const AI_CLOSURE_DAYS = 180; // yapay zekâ geçidi en çok bu kadar kapalı tutar
export const BLOCKADE_RATIO = 1.5; // kurmak için
export const HOLD_RATIO = 1.2; // sürdürmek için

const nameOf = (state: GameState, id: string) => state.countries[id]?.name ?? id;
/** Oran aşağı yuvarlanır: yetmeyen güç, gerekenle aynı görünmesin. */
export const ratioText = (ratio: number) => `×${(Math.floor(ratio * 10 + 1e-6) / 10).toFixed(1).replace('.0', '').replace('.', ',')}`;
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
  if (!state.trade || !canControl(state, strait, by)) return tx('Bu geçidi sen denetlemiyorsun');
  if (target !== null && (target === by || !state.countries[target])) return tx('Geçersiz hedef');
  const forced = state.trade.forced?.[strait];
  if (forced && forced.until > state.day) return tx`Geçidi ${nameOf(state, forced.by)} açık tutuyor (${zaman(forced.until - state.day)})`;
  const mine = state.trade.closures?.[closureKey(strait, by)];
  if (mine?.targets === null) return tx('Geçit zaten kapalı');
  if (target !== null) return mine?.targets && target in mine.targets ? tx('Geçit bu ülkeye zaten kapalı') : null;
  const capital = canAffordCapital(state, by, 'closeStrait');
  return capital.ok ? null : tx`Diplomatik sermaye yetersiz (${capital.have}/${capital.cost})`;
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
    const text = (me: string | null) =>
      by === me
        ? tx`${STRAIT_NAMES[strait]} geçidini ${nameOf(state, target)} gemilerine kapattın`
        : tx`${nameOf(state, by)} ${STRAIT_NAMES[strait]} geçidini ${target === me ? tx('sana') : tx`${nameOf(state, target)} gemilerine`} kapattı`;
    return logForPlayer(next, [by, target], text);
  }
  let next = withClosures(state, { ...closures, [key]: { strait, by, targets: null, since: state.day } });
  for (const id in state.countries) {
    const loss = id === by ? 0 : closureRelationLoss(straitNeed(state, id, strait).need);
    if (loss > 0) next = adjustRelation(next, by, id, -loss);
  }
  next = adjustCredibility(next, by, closureCredibility(state, strait, by));
  next = spendCapital(addThreat(next, by, THREAT_ON_CLOSE, false), by, 'closeStrait');
  const text = publicText(state, (me) => (by === me ? tx`${STRAIT_NAMES[strait]} geçidini herkese kapattın` : tx`${nameOf(state, by)} ${STRAIT_NAMES[strait]} geçidini herkese kapattı`));
  return announce(next, by, text);
}

/** Geçidi (`targets` verilirse o ülkelerden birine) kapalı tutmayı sürdüren öteki denetleyiciler; kimse yoksa boş. */
function stillShut(state: GameState, strait: StraitId, by: string, targets: string[] | null = null): string {
  const others = rivalClosers(state, strait, by).filter((c) => c.targets === null || targets?.some((id) => id !== c.by && id in c.targets!));
  return others.length > 0 ? tx`; ${others.map((c) => nameOf(state, c.by)).join(', ')} hâlâ kapalı tutuyor` : '';
}

/** Kapatmayı kaldırır; `target` verilirse yalnız o ülkeye açar. */
export function openStrait(state: GameState, strait: StraitId, by: string, target?: string): GameState {
  const key = closureKey(strait, by);
  const mine = state.trade?.closures?.[key];
  if (!mine) return state;
  const rest = stillShut(state, strait, by, target !== undefined ? [target] : mine.targets && Object.keys(mine.targets));
  const own = by === state.playerId && !state.seats;
  const name = STRAIT_NAMES[strait];
  const done = rest ? (own ? tx`${name} geçidindeki kapatmanı kaldırdın` : tx`${nameOf(state, by)} ${name} geçidindeki kapatmasını kaldırdı`) : own ? tx`${name} geçidini açtın` : tx`${nameOf(state, by)} ${name} geçidini açtı`;
  const who = done + rest;
  if (!mine.targets) return target === undefined ? announce(withoutClosure(state, key), by, who) : state;
  if (target === undefined) return logForPlayer(withoutClosure(state, key), [by, ...Object.keys(mine.targets)], who);
  if (!(target in mine.targets)) return state;
  const { [target]: _free, ...targets } = mine.targets;
  const next = Object.keys(targets).length > 0 ? withClosures(state, { ...state.trade!.closures, [key]: { ...mine, targets } }) : withoutClosure(state, key);
  return logForPlayer(next, [by, target], `${done} (${nameOf(state, target)})${rest}`);
}

/** Bu ülkenin gemilerini durduran kapatmalar: herkese kapatanlar ve onu adıyla kapatanlar. */
export function closuresAgainst(state: GameState, strait: StraitId, id: string): StraitClosure[] {
  return Object.values(state.trade?.closures ?? {}).filter((c) => c.strait === strait && c.by !== id && (c.targets === null || id in c.targets));
}

/** Geçidi (kendisi dışında) kime olursa olsun kapatanlar; zorla açma hepsinin kapatmasını kaldırır. */
function rivalClosers(state: GameState, strait: StraitId, by: string): StraitClosure[] {
  return Object.values(state.trade?.closures ?? {}).filter((c) => c.strait === strait && c.by !== by);
}

function strongestCloser(state: GameState, closures: readonly StraitClosure[]): string {
  return closures.map((c) => c.by).reduce((best, id) => (seaPower(state, id) > seaPower(state, best) ? id : best));
}

/** Geçidin neden zorla açılamayacağı; açılabiliyorsa null. */
export function forceBlock(state: GameState, strait: StraitId, by: string): string | null {
  if (closuresAgainst(state, strait, by).length === 0) return closureKey(strait, by) in (state.trade?.closures ?? {}) ? tx('Bu geçidi sen kapattın') : tx('Geçit sana açık');
  const ratio = seaPower(state, by) / Math.max(1, seaPower(state, strongestCloser(state, rivalClosers(state, strait, by))));
  return ratio >= FORCE_RATIO ? null : tx`Donanman yetersiz (${ratioText(ratio)} · gereken ${ratioText(FORCE_RATIO)})`;
}

/** Geçidi donanmayla herkese açar: bütün kapatmalar kalkar, kapatanlarla ilişki bozulur, 90 gün yeniden kapatılamaz. */
export function forceOpen(state: GameState, strait: StraitId, by: string): GameState {
  if (forceBlock(state, strait, by)) return state;
  const rivals = rivalClosers(state, strait, by);
  const strongest = strongestCloser(state, rivals);
  let next = withClosures(state, Object.fromEntries(Object.entries(state.trade!.closures!).filter(([, c]) => c.strait !== strait)));
  for (const { by: closer } of rivals) next = adjustRelation(next, by, closer, RELATION_ON_FORCE);
  next = { ...next, trade: { ...next.trade!, forced: { ...next.trade!.forced, [strait]: { by, against: strongest, until: state.day + FORCED_DAYS } } } };
  const text = publicText(state, (me) =>
    by === me
      ? tx`${STRAIT_NAMES[strait]} geçidini donanmanla açtın: ${zaman(FORCED_DAYS)} kapatılamaz`
      : tx`${nameOf(state, by)} ${STRAIT_NAMES[strait]} geçidini donanmasıyla açtı (kapatan: ${nameOf(state, strongest)})`);
  return announce(next, by, text);
}

const blockadesBy = (state: GameState, by: string): Blockade[] => Object.values(state.trade?.blockades ?? {}).filter((b) => b.by === by);

/** Bu hedefe düşen donanma gücünün hedefinkine oranı: güç, `by`'ın (bu hedefle birlikte) bütün ablukalarına eşit bölünür. */
export function blockadeRatio(state: GameState, by: string, target: string): number {
  const fronts = 1 + blockadesBy(state, by).filter((b) => b.target !== target).length;
  return seaPower(state, by) / fronts / Math.max(1, seaPower(state, target));
}

/** Ablukanın neden kurulamayacağı; kurulabiliyorsa null. */
export function blockadeBlock(state: GameState, by: string, target: string, peace = false): string | null {
  if (!state.trade || (!peace && !isAtWar(state, by, target))) return tx('Savaşta değilsiniz');
  if (blockadeKey(by, target) in (state.trade.blockades ?? {})) return tx('Abluka sürüyor');
  if (!state.countries[by].coastal) return tx('Kıyın yok');
  if (!state.countries[target].coastal) return tx('Hedefin kıyısı yok');
  if ((state.countries[by].forces.navy ?? 0) < MIN_NAVY_FOR_OVERSEAS) return tx`En az ${MIN_NAVY_FOR_OVERSEAS} savaş gemisi gerekir`;
  const ratio = blockadeRatio(state, by, target);
  return ratio >= BLOCKADE_RATIO ? null : tx`Donanman yetersiz (${ratioText(ratio)} · gereken ${ratioText(BLOCKADE_RATIO)})`;
}

function withoutBlockade(state: GameState, { by, target }: Blockade): GameState {
  const { [blockadeKey(by, target)]: _over, ...blockades } = state.trade!.blockades!;
  return logForPlayer({ ...state, trade: { ...state.trade!, blockades } }, [by, target], tx`${nameOf(state, by)} → ${nameOf(state, target)}: abluka kalktı`);
}

/** Savaştaki düşmanın kıyılarını ablukaya alır (`on`) ya da ablukayı kaldırır. Engel varsa durum değişmez. */
export function setBlockade(state: GameState, by: string, target: string, on: boolean): GameState {
  const key = blockadeKey(by, target);
  const current = state.trade?.blockades?.[key];
  if (!on) return current ? withoutBlockade(state, current) : state;
  if (blockadeBlock(state, by, target)) return state;
  const next: GameState = { ...state, trade: { ...state.trade!, blockades: { ...state.trade!.blockades, [key]: { by, target, since: state.day } } } };
  return logForPlayer(next, [by, target], (me) => by === me ? tx`${nameOf(state, target)} kıyılarını ablukaya aldın` : tx`${nameOf(state, by)} sana deniz ablukası kurdu`);
}

/** Savaşı biten ablukalar kalkar; gücü yetmeyen ülke önce en zor tuttuğunu bırakır, kalanlar için güç yeniden bölünür. */
export function stepBlockades(state: GameState): GameState {
  const blockades = Object.values(state.trade?.blockades ?? {});
  let next = state;
  for (const b of blockades) if (!b.peace && !isAtWar(next, b.by, b.target)) next = withoutBlockade(next, b);
  for (const by of new Set(blockades.map((b) => b.by))) {
    for (;;) {
      const held = blockadesBy(next, by).map((b) => ({ b, ratio: blockadeRatio(next, by, b.target) }));
      if (held.length === 0) break;
      const weakest = held.reduce((low, x) => (x.ratio < low.ratio ? x : low));
      if (weakest.ratio >= HOLD_RATIO) break;
      next = withoutBlockade(next, weakest.b);
    }
  }
  return next;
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

/** Günlük adım: süresi dolan, sahibi ya da nedeni kalmayan kapatma ve ablukalar kalkar; oyuncu 30 günde bir bedel öder, yapay zekâ 180 günde ya da savaşı bitince açar. */
export function stepStraits(state: GameState): GameState {
  const closures = Object.entries(state.trade?.closures ?? {});
  let next = stepBlockades(expireForced(state));
  for (const [key, closure] of closures) {
    const { strait, by, targets, since, until } = closure;
    if (!canControl(next, strait, by)) {
      const rest = stillShut(next, strait, by);
      next = withoutClosure(next, key);
      if (!targets) next = announce(next, by, rest ? tx`${STRAIT_NAMES[strait]} geçidindeki bir kapatma kalktı${rest}` : tx`${STRAIT_NAMES[strait]} geçidi yeniden açıldı`);
      continue;
    }
    if (targets) {
      next = dropTargets(next, key, closure);
      continue;
    }
    if (until !== undefined && next.day < until) continue;
    if (!isHuman(next, by)) {
      if (next.day - since >= AI_CLOSURE_DAYS || warsOf(next, by).length === 0) next = openStrait(next, strait, by);
      continue;
    }
    if (next.day <= since || (next.day - since) % HOLD_DAYS !== 0) continue;
    const rest = stillShut(next, strait, by);
    next = canAffordCapital(next, by, 'holdStrait').ok
      ? spendCapital(next, by, 'holdStrait')
      : announce(withoutClosure(next, key), by, tx`Diplomatik sermaye bitti: ${STRAIT_NAMES[strait]} ${rest ? tx`geçidindeki kapatman kalktı${rest}` : tx('yeniden açıldı')}`);
  }
  return next;
}
