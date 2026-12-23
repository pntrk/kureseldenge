import { ambitionOf } from '../sim/ambition/engine';
import { blocsOf } from '../sim/diplomacy/actions';
import { analyzeDiplomaticAction, type DiplomaticActionKind } from '../sim/diplomacy/geopolitics';
import { getRelation } from '../sim/diplomacy/relations';
import { strength } from '../sim/military/forces';
import { coalitionAgainst, estimateWarThreat, TERRAIN_DEFS } from '../sim/military/strategy';
import { warKindBetween } from '../sim/military/war';
import { stepBlockades } from '../sim/trade/straits';
import { sanctionImpact, type GoodNeed } from '../sim/trade/view';
import { STRIKE } from '../sim/nuclear/program';
import { shieldOf } from '../sim/nuclear/shield';
import type { Country, GameState } from '../sim/types';
import { formatMoney, formatScore, formatShare } from '../ui/format';
import { TREATY_CHIPS, up } from './actionCards';
import { spareNotes } from './fleet';
import { mineralNote } from './materials';
import { stallNotes } from './parts';
import type { Chip, IconId } from './indicators';
import { powerText } from './shortReason';
import { runTile } from './tileCommands';
import { TREATY_TILES, type StateTileCommand } from './tiles';

/** Onaydan önce gösterilen özet: komutun gerçekte yapacağı değişiklikler ve süreğen etkileri. */
export interface Outcome {
  headings: [string, string]; // sol ve sağ sütun
  gains: Chip[];
  losses: Chip[];
  angry: { id: string; delta: number }[]; // ilişkisi düşen öteki ülkeler, en büyük düşüş önde
  angryTotal: number;
  enemies: string[]; // bu komutla sana karşı savaşa girecek ülkeler
  dropped: string[]; // yan sonuç olarak bozulacak anlaşma, garanti ve blok üyelikleri; hedef dışındakiler ülke adıyla
  notes: string[];
}

const MAX_ANGRY = 6;
const MAX_NOTES = 3;
const MAX_DROPPED_NAMES = 3;
const MIN_CHANGE = 0.5;
const NOTABLE_NEED = 0.01;
const NOTABLE_LOSS = 0.0005;
const COALITION_THREAT = 55; // bu tehditten sonra koalisyon kurulabilir
const COALITION_NOTE = 'Bu tehditle sana karşı koalisyon kurulabilir';

const signed = (x: number): string => `${x < 0 ? '−' : '+'}${formatScore(Math.abs(x))}`;

const STATS: { icon: IconId; read(c: Country): number; badWhenUp?: true }[] = [
  { icon: 'stability', read: (c) => c.stability },
  { icon: 'people', read: (c) => c.support },
  { icon: 'credibility', read: (c) => c.credibility ?? 75 },
  { icon: 'threat', read: (c) => c.threat ?? 0, badWhenUp: true },
  { icon: 'bloc', read: (c) => c.blocLoyalty ?? 85 },
];

/** Yan etki çözümlemesi olan komutların simülasyondaki adı. */
function actionKind(c: StateTileCommand): DiplomaticActionKind | null {
  switch (c.kind) {
    case 'treaty':
      return c.type;
    case 'guarantee':
    case 'inviteBloc':
    case 'ultimatum':
      return c.kind;
    case 'buyArms':
    case 'license':
      return 'armsBuy';
    case 'sellArms':
      return 'armsExport';
    default:
      return null;
  }
}

/** Tek günlük farktan okunamayan, sonradan süren etkiler. */
function lasting(state: GameState, c: StateTileCommand): { gains?: Chip[]; losses?: Chip[]; notes?: string[] } {
  const good = (icon: IconId, text: string): Chip => ({ icon, text, tone: 'good' });
  const split = (chips: Chip[]) => ({ gains: chips.filter((x) => x.tone === 'good'), losses: chips.filter((x) => x.tone === 'bad') });
  switch (c.kind) {
    case 'treaty':
      return split(TREATY_CHIPS[c.type]);
    case 'cancelTreaty':
      return split(TREATY_CHIPS[c.type].map((x) => (x.tone === 'good' ? { ...x, text: x.text === '▲' ? '▼' : '▲', tone: 'bad' } : x.icon === 'war' ? good('war', 'Yükümlülük biter') : { ...x, text: '▲', tone: 'good' })));
    case 'recallEnvoy':
      return { notes: ['Elçinin günlük etkisi durur; harcanan sermaye geri gelmez'] };
    case 'guarantee':
      return { gains: [up('relation')], losses: [{ icon: 'war', text: 'Yükümlülük', tone: 'bad' }] };
    case 'liftSanction':
      return { gains: [good('trade', 'Ticaret açılır')] };
    case 'blockade':
      return { gains: [good('trade', 'Onlara ▼')], notes: ['Donanma gücün ablukalar arasında bölünür'] };
    case 'liftBlockade':
      return { notes: ['Denizden ticareti yeniden açılır'] };
    case 'buyArms':
      return { gains: [up('army')] };
    case 'license':
      return { gains: [good('forge', 'Üretim hakkı')], notes: ['Yedek parçada satıcıya bağlı kalmazsın; üretimi kendi hattında %20 uzun sürer'] };
    case 'inviteBloc':
      return { gains: [good('bloc', '+1 üye')] };
    case 'ultimatum':
      return { gains: { liftSanctions: [good('trade', 'Yaptırım kalkar')], openTrade: [good('trade', 'Ticaret'), good('access', 'Geçiş')], reparations: [good('later', '2 yıl pay')], vassalize: [good('vassal', 'Uydun olur')], endProgram: [good('nuclear', 'Program biter')] }[c.demand] };
    case 'expose': {
      const a = ambitionOf(state, c.target);
      const aimed = a?.target;
      return {
        gains: [a?.kind === 'contain' ? good('blockade', 'Kimseyi çeviremez') : good('war', 'Saldırması zorlaşır'), ...(aimed && aimed !== state.playerId ? [good('relation', `${state.countries[aimed].name} +10`)] : [])],
        notes: ['Tehdidi artar, komşularıyla arası bozulur; etkisi bir yıl sürer'],
      };
    }
    case 'back':
      return { gains: [good('goal', 'Hedefi kolaylaşır')], notes: ['Hedefine ulaşırsa sana ilişki +15'] };
    case 'strikeSite': {
      const p = state.nuclear?.programs[c.target]?.progress ?? 0;
      const at = (x: number) => `%${Math.floor(x * 100)}`;
      return { gains: [good('nuclear', `${at(p)} → ${at(p * STRIKE.setback)}`)], notes: ['Bir yıl boyunca yeniden vurulamaz; karşılık savaş olabilir'] };
    }
    case 'war':
      return warEffects(state, c.target);
    default:
      return {};
  }
}

function warEffects(state: GameState, target: string): { gains: Chip[]; losses: Chip[]; notes: string[] } {
  const me = state.countries[state.playerId!];
  const them = state.countries[target];
  const mine = strength(me, state.customModels);
  const theirs = strength(them, state.customModels);
  const weaker = theirs > mine * 1.15;
  const power: Chip = { icon: 'army', text: powerText(mine, theirs), tone: weaker ? 'bad' : 'good' };
  const threat = estimateWarThreat(state, me.id, target);
  const terrain = TERRAIN_DEFS[them.terrain ?? 'plains'];
  const naval = warKindBetween(state, me.id, target) === 'naval';
  const shield = shieldOf(state, target, me.id);
  const nuclear = !shield ? [] : [shield.own ? 'Nükleer güç: ülkenin yarısına varınca nükleer kriz çıkar, ilhak edilemez' : `${state.countries[shield.by].name} ülkesinin nükleer şemsiyesi altında`];
  const spoils: Chip[] = [
    ...(shield?.own ? [] : [{ icon: 'goal', text: 'Toprak', tone: 'good' } as Chip]),
    { icon: 'money', text: 'Tazminat', tone: 'good' },
  ];
  const coalition = !coalitionAgainst(state, me.id) && (me.threat ?? 0) + threat.declareThreat >= COALITION_THREAT;
  return {
    gains: weaker ? spoils : [power, ...spoils],
    losses: weaker ? [power] : [],
    notes: [...nuclear, ...(shield && coalition ? [COALITION_NOTE] : []), `${naval ? 'Denizaşırı çıkarma · ' : ''}${terrain.label} arazi: savunması +%${Math.round(terrain.defenseBonus * 100)}`, ...(shield?.own ? [] : [`Tam ilhak ayrıca +${threat.annexThreat} tehdit getirir`]), ...(!shield && coalition ? [COALITION_NOTE] : [])],
  };
}

function sanctionEffects(state: GameState, target: string): { gains: Chip[]; losses: Chip[]; notes: string[] } {
  const { theirs, ours, theirLoss, ourLoss, cutAlready } = sanctionImpact(state, state.playerId!, target);
  if (cutAlready) return { gains: [], losses: [], notes: ['Aranızdaki ticaret zaten kesik; yaptırım yeni açık doğurmaz'] };
  const side = (needs: GoodNeed[], loss: number): Chip[] => [
    ...needs.filter((n) => n.need >= NOTABLE_NEED).map((n): Chip => ({ icon: 'supply', text: `${n.label} ${formatShare(n.need)}`, tone: 'bad' })),
    ...(loss >= NOTABLE_LOSS ? [{ icon: 'money', text: `Yılda −${formatShare(loss)}`, tone: 'bad' } as Chip] : []),
  ];
  const gains = side(theirs, theirLoss);
  const losses = side(ours, ourLoss);
  return { gains, losses, notes: gains.length + losses.length === 0 ? ['Aranızda kayda değer ticaret yok'] : [] };
}

/** Komutun kendisi dışında bozduğu bağlar. */
function droppedTies(state: GameState, after: GameState, c: StateTileCommand): string[] {
  const me = state.playerId!;
  const ties = new Map<string, string[]>(); // bağın adı → karşı taraflar
  const lose = (label: string, other: string) => ties.set(label, [...(ties.get(label) ?? []), other]);
  const cancelled = c.kind === 'cancelTreaty' ? c.type : null;
  for (const [key, t] of Object.entries(state.treaties)) {
    if (!(key in after.treaties) && (t.a === me || t.b === me) && t.type !== cancelled) lose(TREATY_TILES[t.type].label, t.a === me ? t.b : t.a);
  }
  for (const [key, g] of Object.entries(state.guarantees ?? {})) {
    if (!(key in (after.guarantees ?? {})) && (g.guarantor === me || g.target === me) && c.kind !== 'revokeGuarantee') lose('Garanti', g.guarantor === me ? g.target : g.guarantor);
  }
  for (const [key, b] of Object.entries(state.trade?.blockades ?? {})) {
    if (!(key in (after.trade?.blockades ?? {})) && b.by === me && c.kind === 'blockade') lose('Abluka', b.target);
  }
  const blocs = blocsOf(state, me).filter((b) => !after.blocs[b.id]?.members.includes(me));
  const named = [...ties].map(([label, ids]) => {
    if (ids.every((id) => id === c.target)) return label;
    const names = ids.slice(0, MAX_DROPPED_NAMES).map((id) => state.countries[id]?.name ?? id);
    return `${label} (${names.join(', ')}${ids.length > names.length ? ` +${ids.length - names.length}` : ''})`;
  });
  return [...blocs.map((b) => `${b.short} üyeliği`), ...named];
}

export interface Changes extends Pick<Outcome, 'gains' | 'losses' | 'enemies' | 'angry' | 'angryTotal'> {}

/** İki durum arasında oyuncunun başına gelenler: sermaye, para, göstergeler, ilişkiler ve yeni savaşlar. `target` ile ilişki rozet olur, ötekilerinki listedir. */
export function changesBetween(before: GameState, after: GameState, me: string, target: string | null): Changes {
  const [was, is] = [before.countries[me], after.countries[me]];
  const gains: Chip[] = [];
  const losses: Chip[] = [];
  const add = (icon: IconId, text: string, isGood: boolean, tone: Chip['tone'] = isGood ? 'good' : 'bad') => (isGood ? gains : losses).push({ icon, text, tone });

  const spent = Math.round((is.diplomaticCapital ?? 100) - (was.diplomaticCapital ?? 100));
  if (spent !== 0) add('capital', signed(spent), spent > 0, 'cost');
  const money = is.treasury - was.treasury;
  if (Math.abs(money) >= 1) add('money', `${money < 0 ? '−' : '+'}${formatMoney(Math.abs(money))}`, money > 0);
  for (const { icon, read, badWhenUp } of STATS) {
    const change = read(is) - read(was);
    if (Math.abs(change) >= MIN_CHANGE) add(icon, signed(change), badWhenUp ? change < 0 : change > 0);
  }
  if (target !== null && before.countries[target]) {
    const relation = getRelation(after, me, target) - getRelation(before, me, target);
    if (Math.abs(relation) >= MIN_CHANGE) add('relation', signed(relation), relation > 0);
    const shaken = (after.countries[target]?.stability ?? 0) - before.countries[target].stability;
    if (shaken <= -MIN_CHANGE) add('stability', `Onlara ${signed(shaken)}`, true);
  }

  const enemies = Object.entries(after.wars)
    .filter(([key, w]) => !(key in before.wars) && (w.attacker === me || w.defender === me))
    .map(([, w]) => (w.attacker === me ? w.defender : w.attacker))
    .filter((id) => id !== target)
    .sort();
  const angry = Object.keys(before.countries)
    .filter((id) => id !== me && id !== target && !enemies.includes(id))
    .map((id) => ({ id, delta: getRelation(after, me, id) - getRelation(before, me, id) }))
    .filter((x) => x.delta <= -MIN_CHANGE)
    .sort((a, b) => a.delta - b.delta);
  return { gains, losses, enemies, angry: angry.slice(0, MAX_ANGRY), angryTotal: angry.length };
}

/** Komutu kopya durumda çalıştırır; öncesiyle sonrasını karşılaştırır. Verilen durum değişmez. */
export function outcomeOf(state: GameState, c: StateTileCommand): Outcome {
  const me = state.playerId!;
  const { target } = c;
  const done = runTile(state, c).state;
  const after = c.kind === 'blockade' ? stepBlockades(done) : done; // güç bölününce ertesi gün düşecek ablukalar
  const { gains, losses, enemies, angry, angryTotal } = changesBetween(state, after, me, target);

  const known = (chips: Chip[], icon: IconId) => chips.some((x) => x.icon === icon);
  const extra = c.kind === 'sanction' ? sanctionEffects(state, target) : lasting(state, c);
  // Sayısı bilinen etkinin oku yinelenmez
  const fresh = (chips: Chip[] = []) => chips.filter((x) => !(['▲', '▼'].includes(x.text) && (known(gains, x.icon) || known(losses, x.icon))));
  const kind = actionKind(c);
  const fx = kind ? analyzeDiplomaticAction(state, me, target, kind) : null;
  const minerals = mineralNote(state, after);
  const notes = [
    ...(minerals ? [minerals] : []),
    ...(c.kind === 'sanction' || c.kind === 'war' ? stallNotes(state, target) : []),
    ...(fx && fx.secondarySanctioners.length > 0 ? [`${fx.secondarySanctioners.map((x) => x.name).join(', ')} ikincil yaptırım uygular`] : []),
    ...(extra.notes ?? []),
    ...(fx?.economicTradeOff ? [fx.economicTradeOff] : []),
    ...(c.kind === 'sanction' || c.kind === 'war' ? spareNotes(state, after) : []),
    ...(fx?.domesticReason ? [`İç kamuoyu: ${fx.domesticReason}`] : []),
  ];

  return {
    headings: c.kind === 'sanction' ? ['Onlara', 'Sana'] : ['Kazanç', 'Kayıp'],
    gains: [...fresh(extra.gains), ...gains],
    losses: [...fresh(extra.losses), ...losses],
    angry,
    angryTotal,
    enemies,
    dropped: droppedTies(state, after, c),
    notes: notes.slice(0, MAX_NOTES),
  };
}
