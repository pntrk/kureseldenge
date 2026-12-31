import { warPrepKey } from '../ai';
import { areBlocPartners } from '../diplomacy/actions';
import { adjustRelation, getRelation, hasTreaty } from '../diplomacy/relations';
import { cancelTreaty } from '../diplomacy/treaties';
import { worthAttacking } from '../military/odds';
import { canDeclareWar, isDigesting, warsOf } from '../military/war';
import { hash01, personalityOf } from '../personality';
import { nextRandom } from '../rng';
import { isHuman } from '../seats';
import type { Fortune, GameState, MoodId, PersonalityId } from '../types';
import { MOOD_IDS, moodOf } from './mood';

const MOOD_DAYS = [200, 160] as const; // en az süre ve üstüne eklenen
const FRICTION_CHANCE = 1 / 31; // günde kriz çıkma olasılığı (dünyanın haliyle çarpılır)
const FALLOUT_CHANCE = 1 / 40; // günde bir ittifakın çatlama olasılığı
const QUIET_DAYS = 18; // sezonun ilk günlerinde kriz çıkmaz
const EAGER: Record<PersonalityId, number> = { expansionist: 2.2, balanced: 1, mercantile: 0.35, pacifist: 0.15 };
const BLUFF = 0.25; // yığınağın gözdağı olarak kalma payı
const HOSTILE = -62;
const FEUD = -78;
const FEUD_DAYS = 110;
const FEUD_NERVE = 0.9; // krizdeki rakibin yetineceği en yüksek üstünlük oranı
const BUSY_DAYS = 24; // başka savaşı olan rakibin krizi bu kadar ertelenir

const moodLength = (seed: number, day: number) => MOOD_DAYS[0] + Math.floor(hash01(seed, `sure${day}`) * MOOD_DAYS[1]);

/** Yeni dünya: havası tohumdan gelir. Eski kayıtlar da aynı yoldan havaya kavuşur. */
export function createFortune(seed: number, day = 0, player?: string, rivals: readonly string[] = []): Fortune {
  const mood = MOOD_IDS[Math.floor(hash01(seed, 'hava') * MOOD_IDS.length)];
  // Rakiplerin krizi: ilki sezonun ilk yarısında, ikincisi sonrasında; bazen gözdağı olarak kalır, bazen yinelenir
  const feuds = player ? rivals.flatMap((by, i) => {
    const first = day + (i ? 270 : 75) + Math.floor(hash01(seed, `kriz${by}`) * (i ? 260 : 170));
    return [{ by, target: player, day: first }, { by, target: player, day: first + 150 + Math.floor(hash01(seed, `kriz2${by}`) * 150) }];
  }) : [];
  return { seed: seed >>> 0 || 1, mood, since: day, until: day + moodLength(seed, day), asked: {}, ...(feuds.length ? { feuds } : {}) };
}

function turnMood(state: GameState, f: Fortune): GameState {
  const others = MOOD_IDS.filter((m) => m !== f.mood);
  const mood: MoodId = others[Math.floor(hash01(f.seed, `hava${state.day}`) * others.length)];
  const fortune: Fortune = { ...f, mood, since: state.day, until: state.day + moodLength(f.seed, state.day) };
  return { ...state, fortune };
}

/** Komşu iki yapay zekâ ülkesi arasında kriz: güçlü ve hırslı olan sınıra yığınak yapar. Geri de çekilebilir. */
function flashpoint(state: GameState, f: Fortune, roll: number): GameState {
  const pairs: { a: string; b: string; w: number }[] = [];
  let total = 0;
  for (const a of Object.keys(state.countries).sort()) {
    const c = state.countries[a];
    if (isHuman(state, a) || c.overlordId || c.stability < 45 || (c.warExhaustion ?? 0) > 30 || warsOf(state, a).length || isDigesting(state, a)) continue;
    if (Object.keys(state.cooldowns).some((k) => k.startsWith(`warprep:${a}>`) && state.cooldowns[k] > state.day - 60)) continue;
    for (const b of state.neighbors[a] ?? []) {
      const d = state.countries[b];
      if (!d || isHuman(state, b) || d.overlordId || hasTreaty(state, a, b, 'alliance') || hasTreaty(state, a, b, 'nonAggression') || areBlocPartners(state, a, b) || canDeclareWar(state, a, b)) continue;
      if (warsOf(state, b).length > 1 || !worthAttacking(state, a, b, 0.95)) continue;
      const w = Math.exp(-getRelation(state, a, b) / 28) * EAGER[personalityOf(state, a)] * Math.sqrt(c.troops / 100_000);
      pairs.push({ a, b, w });
      total += w;
    }
  }
  if (!pairs.length) return state;
  let x = roll * total;
  const { a, b } = pairs.find((p) => (x -= p.w) < 0) ?? pairs[pairs.length - 1];
  const relation = getRelation(state, a, b);
  // Gözdağıysa ilişki savaş eşiğine inmez: hazırlık turunda kendiliğinden geri çekilir
  const bluff = hash01(f.seed, `blof${a}${b}${state.day}`) < BLUFF;
  const next = adjustRelation(state, a, b, bluff ? -15 : Math.min(-15, HOSTILE - relation));
  const ready = state.day + 14 + Math.floor(hash01(f.seed, `hazir${a}${b}${state.day}`) * 24);
  return { ...next, cooldowns: { ...next.cooldowns, [warPrepKey(a, b)]: ready } };
}

/** Oyuncunun rakibiyle kriz: ilişki düzelmişse ya da antlaşma varsa hiç çıkmaz; oyuncu güçlüyse rakip göze alamaz. */
function feudCrisis(state: GameState, f: Fortune, by: string, target: string): GameState {
  const c = state.countries[by];
  if (!c || !state.countries[target] || c.overlordId || canDeclareWar(state, by, target) || hasTreaty(state, by, target, 'alliance') || hasTreaty(state, by, target, 'nonAggression') || areBlocPartners(state, by, target)) return state;
  const relation = getRelation(state, by, target);
  if (relation > 0 || warsOf(state, by).length > 0 || !worthAttacking(state, by, target, 0.7)) return state;
  const bluff = hash01(f.seed, `blof${by}${state.day}`) < BLUFF;
  const next = adjustRelation(state, by, target, bluff ? -8 : Math.min(-10, FEUD - relation));
  return { ...next, cooldowns: { ...next.cooldowns, [warPrepKey(by, target)]: state.day + prepDays(state, by, target, 30) } };
}

/** Bir ittifak çatlar: en soğuk ortaklar daha olası. */
function fallout(state: GameState, roll: number): GameState {
  const list = Object.values(state.treaties).filter((t) => t.type === 'alliance' && !isHuman(state, t.a) && !isHuman(state, t.b) && state.countries[t.a] && state.countries[t.b] && state.countries[t.a].overlordId !== t.b && state.countries[t.b].overlordId !== t.a);
  if (!list.length) return state;
  list.sort((x, y) => getRelation(state, x.a, x.b) - getRelation(state, y.a, y.b) || (x.a + x.b < y.a + y.b ? -1 : 1));
  const t = list[Math.floor(roll * Math.min(list.length, 40))];
  return adjustRelation(cancelTreaty(state, t.a, t.b, 'alliance'), t.a, t.b, -30);
}

/** Günlük talih adımı: dünyanın hali döner, krizler çıkar, ittifaklar çatlar. */
export function stepFortune(state: GameState): GameState {
  if (!state.fortune) return state;
  let next = state.day >= state.fortune.until ? turnMood(state, state.fortune) : state;
  const mood = moodOf(next);
  let rng = next.rng;
  const draw = () => { const r = nextRandom(rng); rng = r.rng; return r.value; };
  const crisis = draw() < FRICTION_CHANCE * (mood?.friction ?? 1);
  const where = draw();
  const split = draw() < FALLOUT_CHANCE * (next.fortune!.mood === 'coldWar' ? 2 : 1);
  const which = draw();
  if (crisis && next.day >= QUIET_DAYS) next = flashpoint(next, next.fortune!, where);
  for (const x of next.fortune!.feuds ?? []) {
    if (x.day !== next.day || !next.countries[x.by]) continue;
    if (warsOf(next, x.by).length > 0) next = { ...next, fortune: { ...next.fortune!, feuds: next.fortune!.feuds!.map((y) => (y === x ? { ...x, day: x.day + BUSY_DAYS } : y)) } };
    else next = feudCrisis(next, next.fortune!, x.by, x.target);
  }
  if (split && next.day >= QUIET_DAYS) next = fallout(next, which);
  return { ...next, rng };
}

/** Rakibin oyuncuyla krizi sürüyor mu? Kriz boyunca sabrı kısalır ve daha az üstünlükle yetinir. */
const inFeud = (state: GameState, id: string, target: string): boolean => (state.fortune?.feuds ?? []).some((x) => x.by === id && x.target === target && state.day >= x.day && state.day < x.day + FEUD_DAYS);

/** Ülkenin o dönemki mizacı: savaş eşiği ve istediği üstünlük zamanla oynar, saldırı günü ezberlenemez. */
export function temperDrift(state: GameState, id: string, target: string): { hate: number; ratio: number; nerve: number } {
  if (!state.fortune) return { hate: 0, ratio: 1, nerve: Infinity };
  const { seed } = state.fortune;
  const season = Math.floor((state.day + hash01(seed, `kay${id}`) * 90) / 90);
  const feud = inFeud(state, id, target);
  return { hate: (feud ? 15 : 0) + (hash01(seed, `${id}>${target}:${season}`) - 0.5) * 22 + (moodOf(state)?.hate ?? 0), ratio: 0.88 + 0.24 * hash01(seed, `${target}<${id}:${season}`), nerve: feud ? FEUD_NERVE : Infinity };
}

/** Oyuncuya ilk saldırıdan önce beklenen ek süre; her sezon ve her rakip için başka. */
export const patienceDays = (state: GameState, id: string, target: string): number => (state.fortune && !inFeud(state, id, target) ? Math.floor(hash01(state.fortune.seed, `sabir${id}${target}`) * 150) : 0);
/** Sınır yığınağının süresi. */
export const prepDays = (state: GameState, id: string, target: string, normal: number): number => (state.fortune ? 18 + Math.floor(hash01(state.fortune.seed, `yigin${id}${target}${state.day}`) * 30) : normal);
