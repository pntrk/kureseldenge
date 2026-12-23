import { branchPower, frontKey, quality, strength } from '../sim/military/forces';
import { MAX_ACTIVE_PROGRAMS } from '../sim/military/programs';
import { garrisonCoverage, warScoreFor } from '../sim/military/strategy';
import { PLAYER_GRACE_DAYS, warsOf } from '../sim/military/war';
import { UNITS } from '../sim/military/units';
import { UNIT_TYPES, type Country, type FrontStance, type GameState, type UnitType } from '../sim/types';
import { nextRedLine } from '../sim/nuclear/standoff';
import { deterrenceNote, deterrenceView } from './deterrence';
import { logShare, makeBar, type Chip, type PowerBar, type Tone } from './indicators';
import { armyCostNote } from './armyCost';
import { fleetNote, worstModel } from './fleet';
import { partWord, stoppedLines } from './parts';
import { ready, type Tile } from './tiles';

const STRENGTH_WORDS = ['Zayıf', 'Orta', 'Güçlü', 'Süper'] as const;
const MIN_BRANCH = 100; // bölme ölçeğinin alt ucu
const MIN_ARMY = 1000;

const playerOf = (state: GameState): Country | undefined => state.countries[state.playerId ?? ''];

export interface ForceRow {
  unit: UnitType;
  count: number;
  segments: number; // 0–10, dünyanın o koldaki en güçlüsüne göre logaritmik
  word: string;
  tone: Tone;
  locked: boolean; // bu ülke bu kolu kuramaz
}

/** Oyuncunun beş kuvveti. */
export function forceRows(state: GameState): ForceRow[] {
  const me = playerOf(state);
  if (!me) return [];
  const world = Object.values(state.countries);
  return UNIT_TYPES.map((unit) => {
    const count = Math.floor(me.forces[unit] ?? 0);
    if (UNITS[unit].coastalOnly && !me.coastal) return { unit, count, segments: 0, word: 'Kıyı yok', tone: 'bad', locked: true };
    const top = world.reduce((max, c) => Math.max(max, branchPower(c, unit, state.customModels)), 0);
    const { segments, word, tone } = makeBar('army', 'army', UNITS[unit].short, logShare(branchPower(me, unit, state.customModels), MIN_BRANCH, top), STRENGTH_WORDS);
    return { unit, count, segments, word, tone, locked: false };
  });
}

/** Ordunun tamamı: ülke kartındaki Ordu çubuğuyla aynı ölçek. */
export function armyBar(state: GameState): PowerBar | null {
  const me = playerOf(state);
  if (!me) return null;
  const top = Object.values(state.countries).reduce((max, c) => Math.max(max, strength(c, state.customModels)), 0);
  return makeBar('army', 'army', 'Ordu', logShare(strength(me, state.customModels), MIN_ARMY, top), STRENGTH_WORDS);
}

export interface FrontRow {
  enemy: string;
  advantage: number; // −100 (aleyhine) ile +100 (lehine)
  text: string;
  naval: boolean;
  stance: FrontStance;
  score: number; // barış masasındaki savaş puanı
  deployed: number;
  redLine: number | null; // düşmanın sıradaki nükleer kırmızı çizgisi (cephe yüzdesi)
}

/** Oyuncunun cepheleri, en kötüsü önde. */
export function frontRows(state: GameState): FrontRow[] {
  const me = playerOf(state);
  if (!me) return [];
  return warsOf(state, me.id)
    .map((w): FrontRow => {
      const attacking = w.attacker === me.id;
      const enemy = attacking ? w.defender : w.attacker;
      const advantage = attacking ? w.control : 0 - w.control;
      return {
        enemy,
        advantage,
        text: Math.abs(advantage) < 0.5 ? 'Dengede' : `%${Math.round(Math.abs(advantage))} ${advantage > 0 ? 'lehine' : 'aleyhine'}`,
        naval: w.kind === 'naval',
        stance: attacking ? w.attackerStance : w.defenderStance,
        score: Math.round(warScoreFor(state, w, me.id)),
        deployed: state.deployments[frontKey(me.id, enemy)] ?? 0,
        redLine: nextRedLine(state, w, enemy),
      };
    })
    .sort((a, b) => a.advantage - b.advantage || a.enemy.localeCompare(b.enemy));
}

/** Uyarı rozeti; `opens` varsa basınca "Ayrıntı"nın o bölümü açılır. */
export interface ArmyAlert extends Chip {
  opens: 'groups' | 'occupation' | 'fleet' | null;
}

export function armyAlerts(state: GameState): ArmyAlert[] {
  const me = playerOf(state);
  if (!me) return [];
  const out: ArmyAlert[] = [];
  if (state.day < PLAYER_GRACE_DAYS) out.push({ icon: 'guarantee', text: `Koruma ${PLAYER_GRACE_DAYS - state.day} gün`, tone: 'plain', opens: null });
  const disarmed = (me.demilitarizedUntil ?? 0) - state.day;
  if (disarmed > 0) out.push({ icon: 'lock', text: `Silahsız ${Math.ceil(disarmed)} gün`, tone: 'bad', opens: null });
  const coverage = Math.floor(garrisonCoverage(state, me.id) * 100);
  if (coverage < 100) out.push({ icon: 'base', text: `Garnizon %${coverage}`, tone: 'bad', opens: 'occupation' });
  const worn = worstModel(state);
  if (worn) out.push({ icon: 'forge', text: `${worn.name} %${worn.ready}`, tone: 'bad', opens: 'fleet' });
  if (frontRows(state).some((f) => f.deployed <= 0)) out.push({ icon: 'war', text: 'Cephe boş', tone: 'bad', opens: 'groups' });
  return out;
}

export type ArmyCommand = { kind: 'produce' | 'program' | 'fleet' | 'cost' | 'deterrence' };

/** Üretim, yerli program, filo ve caydırıcılık karoları. */
export function armyTiles(state: GameState): Tile<ArmyCommand>[] {
  const me = playerOf(state);
  if (!me) return [];
  const deterrence = deterrenceView(state);
  const orders = state.recruitment.filter((r) => r.countryId === me.id).length;
  const [stopped] = stoppedLines(state);
  const programs = me.programs ?? [];
  const slots = `${programs.length}/${MAX_ACTIVE_PROGRAMS}`;
  const stalled = programs.some((p) => me.treasury < p.dailyCost);
  const best = Math.max(0, ...programs.map((p) => p.progress / Math.max(p.totalDays, 1)));
  const progress = programs.length === 0 ? '' : stalled ? ' · para yetmiyor' : ` · %${Math.min(99, Math.round(best * 100))}`;
  const program: Tile<ArmyCommand> = ready({
    id: 'program',
    icon: 'industry',
    label: 'Yerli program',
    note: slots + progress,
    hint: 'Kendi silah modelini geliştir',
    command: { kind: 'program' },
  });
  return [
    ready({ id: 'produce', icon: 'plus', label: 'Üretim', note: stopped ? `${stopped.model}: ${partWord(stopped.part)} bekliyor` : orders > 0 ? `${orders} sipariş yolda` : 'sipariş yok', hint: 'Beş kuvvet için birlik üret', command: { kind: 'produce' } }),
    programs.length < MAX_ACTIVE_PROGRAMS ? program : { ...program, state: 'info', command: null, hint: 'Program yuvaları dolu' },
    ready({ id: 'fleet', icon: 'forge', label: 'Filo', note: fleetNote(state), hint: 'Eldeki modeller, yedek parça hazırlığı ve modernizasyon', command: { kind: 'fleet' } }),
    ready({ id: 'cost', icon: 'money', label: 'Gider', note: armyCostNote(state), hint: 'Maaş ve bakım, bütçedeki yeri ve tasarruf yolları', command: { kind: 'cost' } }),
    ...(deterrence ? [ready<ArmyCommand>({ id: 'deterrence', icon: 'nuclear', label: 'Caydırıcılık', note: deterrenceNote(state, deterrence), hint: 'Seni kimin koruduğu ve nükleer program', command: { kind: 'deterrence' } })] : []),
  ];
}

/** Ordunun niteliği ve bugünkü gücü, "Ayrıntı" için. */
export const armyPower = (state: GameState, me: Country): { power: number; quality: number } => ({ power: strength(me, state.customModels), quality: quality(me) });
