import { measure } from '../ambition/measure';
import { envoysOf } from '../diplomacy/actions';
import { adjustCredibility, canAffordCapital, spendCapital } from '../diplomacy/geopolitics';
import { adjustRelation, getRelation, hasTreaty, isSanctioning } from '../diplomacy/relations';
import { imposeSanction } from '../diplomacy/treaties';
import { appendLog, logForPlayer } from '../log';
import { airPower } from '../military/forces';
import { addThreat } from '../military/strategy';
import { PLAYER_GRACE_DAYS } from '../military/war';
import { hash01, personalityOf } from '../personality';
import { techScore } from '../tech/engine';
import { clamp, type Country, type GameState, type NuclearProgram } from '../types';
import { FIRST_WARHEADS } from './catalog';
import { isArmed, shieldOf } from './shield';
import { isHuman } from '../seats';
import { tx } from '../../i18n';

export const PROGRAM_SHARE = 0.004; // yıllık bedel, GSYİH payı
const MIN_GDP = 2e11;
const AI_POPULATION = 2e7; // yapay zekâda küçük ülke program başlatmaz
export const SANCTIONED = 0.6; // silahlı bir ülkenin yaptırımı altında programın hızı
const QUIT_DAYS = 5 * 365; // bırakılan program bu kadar gün yeniden başlamaz
const STRIKE_DAYS = 365;
const REVEAL = { relation: -12, threat: 12, sanction: -25 };
const QUIT = { credibility: 6, relation: 8 };
export const STRIKE = { relation: -35, threat: 10, setback: 0.5 };
const FINISH_THREAT = 10;
const MAX_AI_PROGRAMS = 2;
const FEAR = -50; // silahlı komşusuna bundan soğuk olan program başlatır, bilinen tesisi bundan soğuk olan vurur
const STRIKE_WORTH = 0.5; // yapay zekâ ancak bitmeye bu kadar yaklaşmış programı, iki yılda bir vurur
const SHELTER_WAIT = 730; // korunma isteği bu kadar gün karşılanmazsa program başlar

const restKey = (id: string) => `nuclear:${id}`;
const nameOf = (state: GameState, id: string) => state.countries[id].name;

const withProgram = (state: GameState, id: string, p: NuclearProgram): GameState => ({ ...state, nuclear: { ...state.nuclear!, programs: { ...state.nuclear!.programs, [id]: p } } });
function withoutProgram(state: GameState, id: string): GameState {
  const { [id]: _, ...programs } = state.nuclear!.programs;
  return { ...state, nuclear: { ...state.nuclear!, programs } };
}

/** Programın süresi (yıl): gelişmiş teknoloji kısaltır. */
export const programYears = (c: Country): number => clamp(4 - techScore(c) / 40, 2.5, 4);

/** Silahlı bir ülkenin yaptırımı programı yavaşlatır. */
export const isSlowed = (state: GameState, id: string): boolean => Object.keys(state.nuclear?.arms ?? {}).some((a) => isSanctioning(state, a, id));

/** Programın ortaya çıkacağı ilerleme (0,25–0,75): ülkeye ve başlangıç gününe göre sabit. */
export const revealPoint = (id: string, since: number): number => 0.25 + 0.5 * hash01(since, id);

/** Başlatmayı engelleyen neden; yoksa null. */
export function programBlock(state: GameState, id: string): string | null {
  const c = state.countries[id];
  if (!state.nuclear || !c) return tx('Bu dünyada nükleer program yok');
  if (isArmed(state, id)) return tx('Zaten nükleer güçsün');
  if (state.nuclear.programs[id]) return tx('Program sürüyor');
  if (c.overlordId) return tx('Bağlı olduğun güç izin vermez');
  if ((c.demilitarizedUntil ?? 0) > state.day) return tx('Silahsızlandırma antlaşması sürüyor');
  if ((state.cooldowns[restKey(id)] ?? 0) > state.day) return tx('Program yeni bırakıldı');
  return c.gdp < MIN_GDP ? tx('En az 200 milyar $ GSYİH gerekir') : null;
}

export const startNuclear = (state: GameState, id: string): GameState => (programBlock(state, id) ? state : withProgram(state, id, { since: state.day, progress: 0 }));

/** Programı bırakır. Dünyanın bildiği bir programdan vazgeçmek itibar ve ilişki kazandırır. */
export function abandonNuclear(state: GameState, id: string): GameState {
  const p = state.nuclear?.programs[id];
  if (!p) return state;
  let next = withoutProgram({ ...state, cooldowns: { ...state.cooldowns, [restKey(id)]: state.day + QUIT_DAYS } }, id);
  if (!p.known) return next;
  next = adjustCredibility(next, id, QUIT.credibility);
  for (const armed in next.nuclear!.arms) if (next.countries[armed]) next = adjustRelation(next, id, armed, QUIT.relation);
  return appendLog(next, [{ day: state.day, countryId: id, text: tx`${nameOf(state, id)} nükleer programını bıraktı` }]);
}

/** Oyuncu bu programı biliyor mu: kendisininki, ortaya çıkan, müttefikinin, istihbarat ortağının ve elçisi olan ülkenin programı. */
export function programKnown(state: GameState, id: string): boolean {
  const p = state.nuclear?.programs[id];
  if (!p) return false;
  const me = state.playerId;
  if (p.known || id === me) return true;
  return Boolean(me) && (hasTreaty(state, me!, id, 'alliance') || hasTreaty(state, me!, id, 'intelSharing') || envoysOf(state, me!).some((e) => e.to === id));
}

/** `by` ülkesinin tesisi vurmasını engelleyen neden; sermayeyi saymaz. */
export function strikeBlock(state: GameState, by: string, target: string): string | null {
  const p = state.nuclear?.programs[target];
  if (!p || !(isHuman(state, by) ? programKnown(state, target) : p.known)) return tx('Bilinen bir programı yok');
  if (hasTreaty(state, by, target, 'alliance')) return tx('Müttefikin');
  if (getRelation(state, by, target) > FEAR) return tx('İlişki −50 altında olmalı');
  if (state.day - (state.nuclear!.strikes[target] ?? -STRIKE_DAYS) < STRIKE_DAYS) return tx('Tesis yeni vuruldu');
  const air = (id: string) => airPower(state.countries[id], state.customModels);
  return air(by) > air(target) ? null : tx('Hava üstünlüğün yok');
}

/** Tesise hava baskını: ilerlemenin yarısı yok olur. */
export function strikeSite(state: GameState, by: string, target: string): GameState {
  if (strikeBlock(state, by, target) || !canAffordCapital(state, by, 'strikeSite').ok) return state;
  const p = state.nuclear!.programs[target];
  let next = withProgram(spendCapital(state, by, 'strikeSite'), target, { ...p, progress: p.progress * STRIKE.setback, known: true });
  next = { ...next, nuclear: { ...next.nuclear!, strikes: { ...next.nuclear!.strikes, [target]: state.day } } };
  next = addThreat(adjustRelation(next, by, target, STRIKE.relation), by, STRIKE.threat, true);
  return appendLog(next, [{ day: state.day, countryId: by, text: tx`${nameOf(state, by)}, ${nameOf(state, target)} ülkesinin nükleer tesisini vurdu` }]);
}

function reveal(state: GameState, id: string): GameState {
  let next = addThreat(withProgram(state, id, { ...state.nuclear!.programs[id], known: true }), id, REVEAL.threat, false);
  const armed = Object.keys(next.nuclear!.arms).filter((a) => next.countries[a]);
  for (const other of new Set([...armed, ...(state.neighbors[id] ?? [])])) {
    if (!next.countries[other] || hasTreaty(next, id, other, 'alliance')) continue;
    next = adjustRelation(next, id, other, REVEAL.relation);
    if (!isHuman(state, other) && armed.includes(other) && getRelation(next, id, other) < REVEAL.sanction) next = imposeSanction(next, other, id);
  }
  return appendLog(next, [{ day: state.day, countryId: id, text: tx`${nameOf(state, id)} ülkesinin gizli nükleer programı ortaya çıktı` }]);
}

function finish(state: GameState, id: string): GameState {
  const next = withoutProgram(state, id);
  const arms = { ...next.nuclear!.arms, [id]: { base: FIRST_WARHEADS, since: state.day } };
  return appendLog(addThreat({ ...next, nuclear: { ...next.nuclear!, arms } }, id, FINISH_THREAT, false), [
    { day: state.day, countryId: id, text: tx`${nameOf(state, id)} nükleer silaha sahip oldu` },
  ]);
}

/** Süren programların günlük adımı: bedel ödenir, program ilerler, bir noktada ortaya çıkar, sonunda silah olur. */
export function stepNuclear(state: GameState): GameState {
  if (!state.nuclear) return state;
  let next = state;
  for (const id in state.nuclear.programs) {
    const c = next.countries[id];
    const p = next.nuclear!.programs[id];
    if (!c || !p) continue;
    if (c.overlordId) {
      const told = programKnown(next, id);
      next = withoutProgram(next, id); // bağlı olduğu güç izin vermez
      if (told) next = appendLog(next, [{ day: state.day, countryId: id, text: tx`${nameOf(state, id)} nükleer programını bıraktı` }]);
      continue;
    }
    const cost = (c.gdp * PROGRAM_SHARE) / 365;
    if (c.treasury < cost) continue; // parası yetmeyen program durur
    const speed = isSlowed(next, id) ? SANCTIONED : 1;
    const progress = p.progress + speed / (365 * programYears(c));
    next = withProgram({ ...next, countries: { ...next.countries, [id]: { ...c, treasury: c.treasury - cost } } }, id, { ...p, progress });
    if (!p.known && progress >= revealPoint(id, p.since)) next = reveal(next, id);
    if (progress >= 1) next = finish(next, id);
  }
  return next;
}

/** Program başlatmak için nedeni var mı: silahlı ve düşman komşu ya da düşmanına karşı uzun süredir bulunamayan koruyucu. */
function fears(state: GameState, id: string): boolean {
  if ((state.neighbors[id] ?? []).some((n) => isArmed(state, n) && getRelation(state, id, n) <= FEAR)) return true;
  const a = state.ambitions?.active[id];
  return a?.kind === 'shelter' && getRelation(state, id, a.target!) <= FEAR && state.day - a.since > SHELTER_WAIT && !measure(state, id, a).done;
}

/** Yapay zekânın aylık nükleer kararı: programını bırakmak, başlatmak ya da düşmanının bilinen tesisini vurmak. */
export function nuclearAction(state: GameState, id: string): GameState {
  const n = state.nuclear;
  if (!n) return state;
  if (n.programs[id]) return shieldOf(state, id) ? abandonNuclear(state, id) : state;
  if (personalityOf(state, id) === 'pacifist') return state;
  for (const target in n.programs) {
    if (!n.programs[target].known || n.programs[target].progress < STRIKE_WORTH || state.day - (n.strikes[target] ?? -Infinity) < 2 * STRIKE_DAYS || (isHuman(state, target) && state.day < PLAYER_GRACE_DAYS)) continue;
    const near = isArmed(state, id) || (state.neighbors[id] ?? []).includes(target);
    if (near && !shieldOf(state, target, id) && !strikeBlock(state, id, target)) return strikeSite(state, id, target);
  }
  const running = Object.keys(n.programs).filter((x) => !isHuman(state, x)).length;
  if (running >= MAX_AI_PROGRAMS || state.countries[id].population < AI_POPULATION || shieldOf(state, id) || programBlock(state, id) || !fears(state, id)) return state;
  return startNuclear(state, id);
}
