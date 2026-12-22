import { envoysOf } from '../sim/diplomacy/actions';
import type { TradableUnit } from '../sim/diplomacy/arms';
import { analyzeDiplomaticAction } from '../sim/diplomacy/geopolitics';
import { hasTreaty, isSanctioning } from '../sim/diplomacy/relations';
import { evaluateProposal, TREATY_SPECS, type ProposalResult } from '../sim/diplomacy/treaties';
import { canDeclareWar, isAtWar } from '../sim/military/war';
import { blockadeKey } from '../sim/trade/goods';
import { blockadeBlock } from '../sim/trade/straits';
import type { EnvoyMission, GameState, Reason, TreatyType, UltimatumDemand } from '../sim/types';
import { formatScore } from '../ui/format';
import { costChip, down, envoyBlock, TREATY_CHIPS, up } from './actionCards';
import type { Chip, IconId } from './indicators';
import { lockReason, shortReason } from './shortReason';

/** Durumu değiştiren karo komutları. */
export type StateTileCommand =
  | { kind: 'treaty' | 'cancelTreaty'; target: string; type: TreatyType }
  | { kind: 'envoy'; target: string; mission: EnvoyMission }
  | { kind: 'recallEnvoy' | 'guarantee' | 'revokeGuarantee' | 'sanction' | 'liftSanction' | 'aid' | 'techTransfer' | 'note' | 'war' | 'blockade' | 'liftBlockade'; target: string }
  | { kind: 'buyArms' | 'sellArms'; target: string; unit: TradableUnit }
  | { kind: 'inviteBloc'; target: string; blocId: string }
  | { kind: 'ultimatum'; target: string; demand: UltimatumDemand };
/** `peaceTable` ve `warRoom` yalnız pencere açar. */
export type TileCommand = StateTileCommand | { kind: 'peaceTable' | 'warRoom'; target: string };

/** Hazır, karşı taraf reddeder, engel var, zaten yapılmış, yalnız bilgi. */
export type TileState = 'ready' | 'refused' | 'locked' | 'active' | 'info';

/** Bir ülkeyle yapılabilecek tek iş. Reddedilen, kilitli ve bilgi karosuna basmak komut vermez, nedenleri açar. */
export interface Tile {
  id: string;
  icon: IconId;
  label: string;
  cost: Chip | null;
  effects: Chip[];
  state: TileState;
  note: string; // karoya sığan kısa neden ya da bilgi
  reasons: Reason[];
  hint: string; // tam cümle: ipucu ve nedenler görünümü
  command: TileCommand | null;
  confirm: boolean; // önce kazanç–kayıp özeti açılır
}

export const TREATY_TILES: Record<TreatyType, { icon: IconId; label: string }> = {
  trade: { icon: 'trade', label: 'Ticaret' },
  customsUnion: { icon: 'customs', label: 'Gümrük birliği' },
  energyPact: { icon: 'energy', label: 'Enerji' },
  investment: { icon: 'invest', label: 'Ortak yatırım' },
  creditLine: { icon: 'credit', label: 'Kredi hattı' },
  nonAggression: { icon: 'pact', label: 'Saldırmazlık' },
  alliance: { icon: 'alliance', label: 'İttifak' },
  militaryAccess: { icon: 'access', label: 'Geçiş hakkı' },
  militaryBase: { icon: 'base', label: 'Askeri üs' },
  intelSharing: { icon: 'intel', label: 'İstihbarat' },
  researchPact: { icon: 'tech', label: 'Ar-Ge ortaklığı' },
};

type Look = Pick<Tile, 'id' | 'icon' | 'label' | 'hint' | 'command'> & Partial<Pick<Tile, 'cost' | 'effects' | 'note' | 'confirm'>>;

const ready = (x: Look): Tile => ({ cost: null, effects: [], note: '', confirm: false, ...x, state: 'ready', reasons: [] });
const locked = (x: Look, reason: string, reasons: Reason[] = []): Tile => ({ ...ready(x), state: 'locked', note: shortReason(reason), hint: reason, reasons });
/** Yapılmış iş: basınca geri almanın bedeli özetlenir. */
const active = (x: Look, hint: string, command: StateTileCommand): Tile => ({ ...ready(x), state: 'active', note: '', hint, command, confirm: true });
/** `block` yoksa hazır, varsa nedeniyle kilitli. */
const unless = (block: string | null, x: Look): Tile => (block ? locked(x, block) : ready(x));

/** Karşı tarafın değerlendirdiği iş: kabul, eksik puan ya da engel. */
function judged(x: Look, ev: ProposalResult): Tile {
  if (ev.accepted) return { ...ready(x), reasons: ev.reasons };
  if (ev.blocked) return locked(x, lockReason(ev), ev.reasons);
  return {
    ...ready(x),
    state: 'refused',
    note: `${Math.ceil(ev.threshold - ev.score)} puan eksik`,
    hint: `Şimdi kabul etmez: ${formatScore(ev.score)} / ${ev.threshold} puan`,
    reasons: ev.reasons,
  };
}

export function treatyTile(state: GameState, target: string, type: TreatyType): Tile {
  const me = state.playerId!;
  const spec = TREATY_SPECS[type];
  const look: Look = { id: type, ...TREATY_TILES[type], cost: costChip(state, type), effects: TREATY_CHIPS[type], hint: spec.summary, command: { kind: 'treaty', target, type } };
  if (hasTreaty(state, me, target, type)) return active(look, `${spec.label} yürürlükte`, { kind: 'cancelTreaty', target, type });
  if (isAtWar(state, me, target)) return locked(look, 'Savaştasınız');
  const t = judged(look, evaluateProposal(state, me, target, type));
  // Bağlayıcı ya da yan etkisi olan anlaşma basmadan önce okunsun
  return { ...t, confirm: t.state === 'ready' && (type === 'alliance' || analyzeDiplomaticAction(state, me, target, type).riskLevel !== 'low') };
}

function envoyTile(state: GameState, target: string): Tile {
  const me = state.playerId!;
  const there = envoysOf(state, me).find((e) => e.to === target);
  const look: Look = {
    id: 'envoy',
    icon: 'envoy',
    label: 'Elçi',
    cost: there ? null : costChip(state, 'envoy'), // görev değişimi bedelsiz
    effects: [up('relation')],
    hint: 'İlişkiyi her gün biraz iyileştirir',
    command: { kind: 'envoy', target, mission: 'improve' },
  };
  if (there?.mission === 'improve') return active(look, 'Elçi ilişki geliştiriyor', { kind: 'recallEnvoy', target });
  return unless(isAtWar(state, me, target) ? 'Savaştasınız' : envoyBlock(state, me, target), look);
}

function sanctionTile(state: GameState, target: string): Tile {
  const look: Look = {
    id: 'sanction',
    icon: 'sanction',
    label: 'Yaptırım',
    effects: [down('relation'), down('money')],
    hint: 'Aradaki ticareti ve anlaşmaları keser; iki taraf da zarar eder',
    command: { kind: 'sanction', target },
    confirm: true,
  };
  return isSanctioning(state, state.playerId!, target) ? active(look, 'Yaptırım uyguluyorsun', { kind: 'liftSanction', target }) : ready(look);
}

function warTile(state: GameState, target: string): Tile {
  return unless(canDeclareWar(state, state.playerId!, target), {
    id: 'war',
    icon: 'war',
    label: 'Savaş',
    effects: [{ icon: 'threat', text: '▲', tone: 'bad' }, down('relation')],
    hint: 'Savaş ilan et',
    command: { kind: 'war', target },
    confirm: true,
  });
}

function blockadeTile(state: GameState, target: string): Tile {
  const me = state.playerId!;
  const look: Look = { id: 'blockade', icon: 'blockade', label: 'Abluka', effects: [{ icon: 'trade', text: '▼', tone: 'good' }], hint: 'Düşmanın bütün deniz ticaretini keser', command: { kind: 'blockade', target }, confirm: true };
  if (blockadeKey(me, target) in (state.trade?.blockades ?? {})) return active(look, 'Abluka sürüyor: denizden ne alabilir ne satabilir', { kind: 'liftBlockade', target });
  return unless(blockadeBlock(state, me, target), look);
}

const vassalTile: Tile = { ...ready({ id: 'vassal', icon: 'vassal', label: 'Uydu devletin', hint: 'Sana her yıl GSYİH’sinin %5’i kadar pay öder; ona savaş açılamaz', command: null, note: 'yıllık %5 pay' }), state: 'info' };

const canDealWith = (state: GameState, target: string): boolean => Boolean(state.playerId && state.countries[state.playerId] && state.countries[target] && target !== state.playerId);

/** Ülke kartının ilk görünümü: o ülkeyle en sık yapılan işler. */
export function mainTiles(state: GameState, target: string): Tile[] {
  if (!canDealWith(state, target)) return [];
  if (isAtWar(state, state.playerId!, target)) {
    const blockade = blockadeTile(state, target);
    return [
      ready({ id: 'peaceTable', icon: 'peace', label: 'Barış masası', hint: 'Barış koşullarını aç', command: { kind: 'peaceTable', target } }),
      ready({ id: 'warRoom', icon: 'warRoom', label: 'Harekât odası', hint: 'Cepheyi yönet', command: { kind: 'warRoom', target } }),
      sanctionTile(state, target),
      ...(blockade.state === 'locked' ? [] : [blockade]),
    ];
  }
  const vassal = state.countries[target].overlordId === state.playerId;
  return [
    treatyTile(state, target, 'trade'),
    treatyTile(state, target, 'researchPact'),
    envoyTile(state, target),
    vassal ? vassalTile : treatyTile(state, target, 'alliance'),
    sanctionTile(state, target),
    ...(vassal ? [] : [warTile(state, target)]),
  ];
}
