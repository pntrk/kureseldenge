import { setSpending } from '../actions';
import { enqueueIncomingProposal, guaranteeIndependence, MAX_INCOMING_PROPOSALS, PROPOSAL_TTL_DAYS } from '../diplomacy/actions';
import { canOffer } from '../diplomacy/offerPace';
import { adjustRelation, getRelation, hasTreaty, isGuaranteeing } from '../diplomacy/relations';
import { strength } from '../military/forces';
import { armyShortfall, coverOf } from '../military/armyBudget';
import { isAtWar, PLAYER_GRACE_DAYS, warsOf } from '../military/war';
import type { Ambition, GameState } from '../types';
import { ambitionOf } from './engine';
import { containers, isExposed, protection } from './measure';
import { asSeat, inSeat, isHuman } from '../seats';
import { tx } from '../../i18n';

const PRESSURE = -5; // boyun eğdirmek isteyenin her turda tırmandırdığı gerilim; ilişkinin olağan yerine dönüşünü yener
const PRESSURE_FLOOR = -90;
const WARM_ENOUGH = 5; // çevreleyen gücün garanti vereceği ülkeyle ilişkisi
const HOPELESS = -25; // bundan soğuk komşuya yanaşmaz
const COURTING = 3; // yanaştığı ülkeyle ilişkinin tur başına ısınması
const RIVALS_FRIEND = 15; // rakiple ilişkisi bunun üstündeki komşu ona karşı kazanılmaz
const TRUST = 20; // koruyucu olacak ülkeyle ilişki
const THREATS_FRIEND = 30;
const MAX_WARDS = 3; // bir yapay zekâ ülkesinin garanti verdiği en çok ülke
const GUARANTEE_COOLDOWN = 180;
const MAX_STRAIN = 0.1;
const SHIFT = 0.005; // askerîden altyapıya tur başına kaydırılan pay
const MIN_MILITARY = 0.015;
const MAX_INFRASTRUCTURE = 0.05;
const FIRST_OFFER_DAY = 20;

const round = (x: number) => Math.round(x * 1e4) / 1e4;
const powerOf = (state: GameState, id: string) => strength(state.countries[id], state.customModels);

function wardsOf(state: GameState, guarantor: string): number {
  let n = 0;
  for (const key in state.guarantees) if (state.guarantees[key].guarantor === guarantor) n++;
  return n;
}

const free = (state: GameState, key: string) => (state.cooldowns[key] ?? -1) <= state.day;
const cool = (state: GameState, key: string): GameState => ({ ...state, cooldowns: { ...state.cooldowns, [key]: state.day + GUARANTEE_COOLDOWN } });

/** Rakibin, ona yakın olmayan komşularından en sıcağına yanaşır; arası yeterince ısınınca garanti verir. */
function winNeighbor(state: GameState, id: string, rival: string): GameState {
  if (isExposed(state, state.ambitions!.active[id])) return state; // oyunu açığa çıktı: kimse yanaşmaz
  const key = `ambition:${id}`;
  if (!free(state, key) || wardsOf(state, id) >= MAX_WARDS) return state;
  const won = new Set(containers(state, id, rival));
  const [best] = (state.neighbors[rival] ?? [])
    .filter((n) => n !== id && !isHuman(state, n) && state.countries[n] && !state.countries[n].overlordId && !won.has(n) && !isAtWar(state, id, n))
    .filter((n) => getRelation(state, id, n) >= HOPELESS && getRelation(state, n, rival) < RIVALS_FRIEND && !hasTreaty(state, n, rival, 'alliance'))
    .sort((a, b) => getRelation(state, id, b) - getRelation(state, id, a) || (a < b ? -1 : 1));
  if (!best) return state;
  return getRelation(state, id, best) >= WARM_ENOUGH ? cool(guaranteeIndependence(state, id, best), key) : adjustRelation(state, id, best, COURTING);
}

/** Tehdide karşı yanında duracak güçlü ülke, en iyi ilişkiden başlayarak. Şimdi sorulamayan oyuncu beklenmez, başkası aranır. */
function protectorFor(state: GameState, id: string, threat: string): string | null {
  const canAsk = (player: string) => state.day < FIRST_OFFER_DAY || inSeat(state, player, (s) => canOffer(s, { from: id, kind: 'protect' }));
  const need = powerOf(state, threat) * 0.5;
  let best: string | null = null;
  for (const other in state.countries) {
    if (other === id || other === threat || state.countries[other].overlordId || (isHuman(state, other) && !canAsk(other))) continue;
    const relation = getRelation(state, id, other);
    if (relation < TRUST || (best !== null && relation <= getRelation(state, id, best))) continue;
    if (isGuaranteeing(state, other, id) || hasTreaty(state, other, id, 'alliance')) continue;
    if (getRelation(state, other, threat) >= THREATS_FRIEND || hasTreaty(state, other, threat, 'alliance') || isAtWar(state, other, id)) continue;
    if (!isHuman(state, other) && wardsOf(state, other) >= MAX_WARDS) continue;
    if (powerOf(state, other) >= need) best = other;
  }
  return best;
}

function seekProtector(state: GameState, id: string, threat: string): GameState {
  const key = `ambition:${id}`;
  if (!free(state, key) || protection(state, id, threat) >= 1) return state;
  const protector = protectorFor(state, id, threat);
  if (!protector) return state;
  if (!isHuman(state, protector)) return cool(guaranteeIndependence(state, protector, id), key);
  if (state.day < FIRST_OFFER_DAY || inSeat(state, protector, (s) => s.incomingProposals?.length ?? 0) >= MAX_INCOMING_PROPOSALS) return state;
  const asked = asSeat(state, protector, (s) => enqueueIncomingProposal(s, { id: `prop:${id}:protect:${state.day}`, from: id, kind: 'protect', createdDay: state.day, expiresDay: state.day + PROPOSAL_TTL_DAYS, summary: tx('Koruma isteği') }));
  return asked === state ? state : cool(asked, key);
}

/** Barıştaki ülke, askerî harcamanın bir bölümünü altyapıya kaydırır. */
function investInGrowth(state: GameState, id: string): GameState {
  const { military, infrastructure } = state.countries[id].spending;
  const shift = Math.min(SHIFT, military - MIN_MILITARY, MAX_INFRASTRUCTURE - infrastructure);
  if (shift <= 1e-6 || warsOf(state, id).length > 0) return state;
  const cut = setSpending(state, id, 'military', round(military - shift));
  if (armyShortfall(cut.countries[id]) > MAX_STRAIN * coverOf(cut.countries[id])) return state; // ordusunu parasız bırakmaz
  return setSpending(cut, id, 'infrastructure', round(infrastructure + shift));
}

/** Hedefin bu turdaki kendi hamlesi. Savaş, anlaşma ve yerli üretim eşikleri ise ilgili kararların içinde değişir. */
export function pursueAmbition(state: GameState, id: string): GameState {
  const a: Ambition | null = ambitionOf(state, id);
  if (!a) return state;
  switch (a.kind) {
    case 'dominate':
      if (isHuman(state, a.target) && state.day < PLAYER_GRACE_DAYS) return state;
      return getRelation(state, id, a.target!) > PRESSURE_FLOOR ? adjustRelation(state, id, a.target!, PRESSURE) : state;
    case 'contain':
      return winNeighbor(state, id, a.target!);
    case 'shelter':
      return seekProtector(state, id, a.target!);
    case 'surpass':
      return investInGrowth(state, id);
    case 'selfRely':
    case 'circle':
      return state;
  }
}
