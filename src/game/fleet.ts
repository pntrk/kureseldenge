import { modelDef, modelPowerFactor } from '../sim/military/models';
import { PART_NAMES } from '../sim/military/parts';
import { FALL, MODERNIZE_DAYS, modernizeBlock, modernizeCost, plainCount, readinessOf, readyTarget } from '../sim/military/upkeep';
import { isSanctioning } from '../sim/diplomacy/relations';
import { isAtWar } from '../sim/military/war';
import type { Country, GameState, ModelBranch, ModelId } from '../sim/types';

const BRANCHES: readonly ModelBranch[] = ['armor', 'air', 'navy', 'drones'];
const LOW = 0.9;
const BAD = 0.7;
const MAX_NAMES = 3;

export interface FleetRow {
  id: ModelId;
  name: string;
  branch: ModelBranch;
  generation: number;
  count: number;
  ready: number; // yüzde
  tone: 'good' | 'warn' | 'bad';
  why: string; // hazırlık tamsa boş
  upgrade: { state: 'ready' | 'locked' | 'running' | 'done'; note: string; cost: number };
}

const playerOf = (state: GameState): Country | undefined => state.countries[state.playerId ?? ''];
const nameOf = (state: GameState, model: ModelId): string => modelDef(model, state.customModels)?.name ?? model;
export const listNames = (names: string[]): string => (names.length > MAX_NAMES ? `${names.slice(0, MAX_NAMES).join(', ')} ve ${names.length - MAX_NAMES} model daha` : names.join(', '));

/** Hazırlığın düşme ya da düşük kalma nedeni. */
function whyOf(state: GameState, me: Country, model: ModelId, now: number): string {
  const { target, seller, part, lean } = readyTarget(state, me.id, model);
  if (target >= 1) return now < 1 ? 'Yedek parça yeniden geliyor, toparlanıyor' : '';
  const end = `%${Math.round(target * 100)}`;
  const tail = now > target ? `, ${end} düzeyine inecek` : '';
  if (part) return `${PART_NAMES[part]} satan ülke yok${lean ? ', bakım da kısık' : ''}${tail}`;
  if (!seller) return `Bakım kısık${tail}`;
  const bond = isAtWar(state, me.id, seller!) ? 'savaş' : isSanctioning(state, me.id, seller!) || isSanctioning(state, seller!, me.id) ? 'yaptırım' : 'soğuk ilişki';
  return `${state.countries[seller!].name} yedek parça vermiyor (${bond})${lean ? ', bakım da kısık' : ''}${tail}`;
}

function upgradeOf(state: GameState, me: Country, model: ModelId): FleetRow['upgrade'] {
  const job = me.modernizing?.find((j) => j.model === model);
  if (job) return { state: 'running', note: `${Math.max(1, job.until - state.day)} gün kaldı`, cost: 0 };
  const cost = modernizeCost(state, me.id, model);
  const block = modernizeBlock(state, me.id, model);
  if (block === null) return { state: 'ready', note: `${MODERNIZE_DAYS} günde güç +%15`, cost };
  return block === 'Modernize edildi' ? { state: 'done', note: 'Modernize edildi: güç +%15', cost: 0 } : { state: 'locked', note: block, cost };
}

/** Oyuncunun elindeki modeller: kol sırasıyla, güçlüsü önde. */
export function fleetRows(state: GameState): FleetRow[] {
  const me = playerOf(state);
  if (!me) return [];
  return Object.entries(me.inventory)
    .flatMap(([id, n]) => {
      const def = modelDef(id, state.customModels);
      return def && n >= 1 ? [{ def, count: Math.floor(n) }] : [];
    })
    .sort((a, b) => BRANCHES.indexOf(a.def.branch) - BRANCHES.indexOf(b.def.branch) || modelPowerFactor(b.def) - modelPowerFactor(a.def) || b.count - a.count)
    .map(({ def, count }) => {
      const now = readinessOf(me, def.id);
      return { id: def.id, name: def.name, branch: def.branch, generation: def.generation, count, ready: Math.round(now * 100), tone: now >= LOW ? 'good' : now >= BAD ? 'warn' : 'bad', why: whyOf(state, me, def.id, now), upgrade: upgradeOf(state, me, def.id) };
    });
}

/** En yıpranmış model; hepsi %90'ın üstündeyse `null`. */
export function worstModel(state: GameState): { name: string; ready: number; why: string } | null {
  const me = playerOf(state);
  const worst = Object.entries(me?.readiness ?? {})
    .filter(([m, r]) => r < LOW && (me!.inventory[m] ?? 0) >= 1)
    .sort((a, b) => a[1] - b[1])[0];
  return worst ? { name: nameOf(state, worst[0]), ready: Math.round(worst[1] * 100), why: whyOf(state, me!, worst[0], worst[1]) } : null;
}

/** Ordu panelindeki "Filo" karosunun notu. */
export function fleetNote(state: GameState): string {
  const me = playerOf(state);
  if (!me) return '';
  const worst = worstModel(state);
  if (worst) return `${worst.name} hazırlığı %${worst.ready}`;
  if (me.modernizing?.length) return `${nameOf(state, me.modernizing[0].model)} yenileniyor`;
  const open = Object.keys(me.inventory).filter((m) => plainCount(me, m) >= 1 && modernizeBlock(state, me.id, m) === null).length;
  return open > 0 ? `${open} model yenilenebilir` : 'hazırlık tam';
}

/** Yedek parçası bu ülkeden gelen modeller. */
export function sparesFrom(state: GameState, seller: string): string[] {
  const me = playerOf(state);
  if (!me || seller === me.id) return [];
  return Object.keys(me.inventory)
    .filter((m) => {
      const origins = modelDef(m, state.customModels)?.origins ?? [];
      return me.inventory[m] >= 1 && origins.includes(seller) && !origins.includes(me.id) && !me.licenses?.includes(m);
    })
    .map((m) => nameOf(state, m));
}

/** Kararın filoya etkisi: hazırlığı düşecek modeller. */
export function spareNotes(before: GameState, after: GameState): string[] {
  const me = playerOf(before);
  if (!me || !after.countries[me.id]) return [];
  let floor = 1;
  let days = 0;
  const hit = Object.keys(me.inventory).filter((m) => {
    if (me.inventory[m] < 1) return false;
    const is = readyTarget(after, me.id, m).target;
    if (is >= readyTarget(before, me.id, m).target) return false;
    floor = Math.min(floor, is);
    days = Math.max(days, (readinessOf(me, m) - is) / FALL);
    return true;
  });
  return hit.length > 0 ? [`${listNames(hit.map((m) => nameOf(before, m)))} yedek parçasız kalır: hazırlık ${Math.max(1, Math.round(days / 30))} ayda %${Math.round(floor * 100)} düzeyine iner`] : [];
}

/** İki gün arasında hazırlığı eşiğin altına inen ve modernize olan modeller. */
export function fleetChanges(prev: GameState, next: GameState): { fell: { names: string[]; ready: number; why: string; ownPart: boolean; lean: boolean } | null; done: string[] } {
  const [was, is] = [playerOf(prev), playerOf(next)];
  if (!was || !is || was.id !== is.id) return { fell: null, done: [] };
  const crossed = was.readiness === is.readiness ? [] : Object.entries(is.readiness ?? {}).filter(([m, r]) => (is.inventory[m] ?? 0) >= 1 && [LOW, BAD].some((edge) => r < edge && readinessOf(was, m) >= edge));
  crossed.sort((a, b) => a[1] - b[1]);
  const done = was.modernizing === is.modernizing ? [] : (was.modernizing ?? []).filter((j) => !is.modernizing?.some((x) => x.model === j.model)).map((j) => nameOf(next, j.model));
  const cause = crossed.length > 0 ? readyTarget(next, is.id, crossed[0][0]) : null;
  return { fell: crossed.length > 0 ? { names: crossed.map(([m]) => nameOf(next, m)), ready: Math.round(crossed[0][1] * 100), why: whyOf(next, is, crossed[0][0], crossed[0][1]), ownPart: cause!.part !== undefined, lean: Boolean(cause!.lean) && !cause!.part && !cause!.seller } : null, done };
}
