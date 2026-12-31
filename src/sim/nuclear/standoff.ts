import { adjustRelation } from '../diplomacy/relations';
import { appendLog } from '../log';
import { applyCasualtiesToGroups, zeroForces } from '../military/groups';
import { addThreat } from '../military/strategy';
import { syncInventory } from '../military/models';
import { manpowerTotal } from '../military/units';
import { warKey } from '../military/war';
import { nextRandom } from '../rng';
import { clamp, UNIT_TYPES, type Country, type GameState, type Reason, type Standoff, type War } from '../types';
import { isArmed, RED_LINES } from './shield';
import { asSeat, inSeat, isHuman } from '../seats';
import { tx } from '../../i18n';

const RISKS = [0.12, 0.25, 0.4];
export const PRESS_THREAT = 8; // krizi tırmandıran oyuncunun tehdidi
const FALLOUT_DAYS = 730;
const LOSS = { gdp: 0.45, stability: 45, support: 40, forces: 0.5, relation: 40, credibility: 30 };

/** Bekleyen kriz; savaş başka yoldan bittiyse ya da karşı taraf silahını yitirdiyse yoktur. */
export function standoffOf(state: GameState): Standoff | null {
  const s = state.nuclear?.standoff;
  if (!s || !state.playerId || !isArmed(state, s.enemy)) return null;
  return state.wars[warKey(state.playerId, s.enemy)]?.since === s.since ? s : null;
}

/** `armed` ülkesinin bu savaştaki bir sonraki kırmızı çizgisi (cephe yüzdesi); hepsi aşıldıysa ya da silahsızsa yok. */
export function nextRedLine(state: GameState, war: War, armed: string): number | null {
  return isArmed(state, armed) ? (RED_LINES[war.redLine ?? 0] ?? null) : null;
}

/**
 * Cephe kırmızı çizgiyi geçtiyse sonucu: yapay zekâ barışa razı olur (`peace`), oyuncu için kriz açılır.
 * Geçilmediyse null. `peace` çağırandan gelir: bu modül savaş çözümüne bağlanmaz.
 */
export function checkRedLine(state: GameState, war: War, peace: (state: GameState, winner: string, enemy: string) => GameState): GameState | null {
  const [winner, enemy, front] = war.control >= 0 ? [war.attacker, war.defender, war.control] : [war.defender, war.attacker, -war.control];
  if (front < RED_LINES[0] || !isArmed(state, enemy)) return null;
  if (!isHuman(state, winner)) {
    const text = tx`${state.countries[winner].name}, ${state.countries[enemy].name} ülkesinin nükleer eşiğinde durdu`;
    return appendLog(peace(state, winner, enemy), [{ day: state.day, countryId: winner, text }]);
  }
  if (inSeat(state, winner, standoffOf)) return state;
  const line = RED_LINES.filter((x) => x <= front).length - 1;
  if (line < (war.redLine ?? 0)) return null;
  return asSeat(state, winner, (s) => openStandoff(s, enemy, line, war.since));
}

function openStandoff(state: GameState, enemy: string, line: number, since: number): GameState {
  return { ...state, nuclear: { ...state.nuclear!, standoff: { enemy, line, day: state.day, since } } };
}

/** Riskin nedenleri; toplamı olasılıktır (0–1). */
export function standoffReasons(state: GameState, enemy: string): Reason[] {
  const me = state.playerId!;
  const war = state.wars[warKey(me, enemy)];
  const line = standoffOf(state)?.line ?? war?.redLine ?? 0;
  const at = Math.min(line, RISKS.length - 1);
  const out: Reason[] = [{ label: tx`Cephe %${RED_LINES[at]} çizgisinde`, amount: RISKS[at] }];
  if (state.countries[enemy].regime === 'authoritarian') out.push({ label: tx('Otoriter yönetim'), amount: 0.05 });
  if (war?.attacker === enemy) out.push({ label: tx('Savaşı o başlattı'), amount: -0.04 });
  if (isArmed(state, me)) out.push({ label: tx('Senin de nükleer silahın var'), amount: -out.reduce((sum, r) => sum + r.amount, 0) / 3 });
  return out;
}

/** Oyuncu direnirse nükleer felaket olasılığı (0–1). */
export const standoffRisk = (state: GameState, enemy: string): number => standoffReasons(state, enemy).reduce((sum, r) => sum + r.amount, 0);

/** Oyuncunun kriz kararı: durursa tazminatla barış (`peace`), direnirse zar atılır. */
export function resolveStandoff(state: GameState, press: boolean, peace: (state: GameState, enemy: string, option: 'reparations' | 'whitePeace') => GameState): GameState {
  const s = standoffOf(state);
  if (!s) return state;
  const me = state.playerId!;
  const { standoff: _, ...nuclear } = state.nuclear!;
  const open: GameState = { ...state, nuclear };
  if (!press) return peace(open, s.enemy, 'reparations');
  const roll = nextRandom(state.rng);
  const rolled = { ...open, rng: roll.rng };
  if (roll.value < standoffRisk(state, s.enemy)) return catastrophe(peace(rolled, s.enemy, 'whitePeace'), s.enemy, me);
  const key = warKey(me, s.enemy);
  const next = addThreat({ ...rolled, wars: { ...rolled.wars, [key]: { ...rolled.wars[key], redLine: s.line + 1 } } }, me, PRESS_THREAT, true);
  return appendLog(next, [{ day: state.day, countryId: me, text: tx`Nükleer kriz atlatıldı: ${state.countries[s.enemy].name} geri adım attı, savaş sürüyor` }]);
}

function ruined(state: GameState, c: Country): Country {
  const forces = { ...c.forces };
  for (const u of UNIT_TYPES) forces[u] = Math.floor(forces[u] * LOSS.forces);
  return syncInventory(
    {
      ...c,
      gdp: Math.max(1, c.gdp * (1 - LOSS.gdp)),
      stability: clamp(c.stability - LOSS.stability, 0, 100),
      support: clamp(c.support - LOSS.support, 0, 100),
      forces,
      troops: manpowerTotal(forces),
    },
    state.customModels,
  );
}

/** Nükleer silah kullanıldı: kazananı yok. Savaş çağırandan önce bitmiştir. */
function catastrophe(state: GameState, user: string, other: string): GameState {
  const countries = { ...state.countries, [user]: { ...ruined(state, state.countries[user]), threat: 100 }, [other]: ruined(state, state.countries[other]) };
  countries[other] = { ...countries[other], credibility: Math.max(0, (countries[other].credibility ?? 75) - LOSS.credibility) };
  let next: GameState = { ...state, countries, nuclear: { ...state.nuclear!, fallout: state.day + FALLOUT_DAYS } };
  for (const id in countries) if (id !== user) next = adjustRelation(next, user, id, -LOSS.relation);
  next = applyCasualtiesToGroups(next, other, '', zeroForces()); // ordu grupları yeni mevcuda sığar
  const text = tx`${countries[user].name} nükleer silah kullandı. İki ülke de ağır yıkıma uğradı, savaş durdu`;
  return appendLog(next, [{ day: state.day, countryId: user, text }]);
}
