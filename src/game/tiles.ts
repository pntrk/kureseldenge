import { AMBITIONS } from '../sim/ambition/catalog';
import { ambitionOf } from '../sim/ambition/engine';
import { ambitionKnown, backBlock, exposeBlock, learnBlock } from '../sim/ambition/player';
import { blocsOf, envoysOf, evaluateInviteToBloc, evaluateTechTransfer, evaluateUltimatum, sendDiplomaticNote, ULTIMATUM_DEMANDS, ULTIMATUM_SPECS } from '../sim/diplomacy/actions';
import { ARMS_PACKAGES, armsPackagePrice, evaluateArmsBuy, evaluateArmsExport, evaluateLicense, licensePrice, sellableModels, TRADABLE_UNITS, type TradableUnit } from '../sim/diplomacy/arms';
import { analyzeDiplomaticAction, type DiplomaticActionKind } from '../sim/diplomacy/geopolitics';
import { hasTreaty, isGuaranteeing, isSanctioning } from '../sim/diplomacy/relations';
import { evaluateProposal, TREATY_SPECS, type ProposalResult } from '../sim/diplomacy/treaties';
import { canDeclareWar, isAtWar } from '../sim/military/war';
import { electionsOf } from '../sim/elections/engine';
import { askAmount, askBlock, lendBlock, lendRelation, loanAmount, ventureBlock, ventureCost, ventureGood, ventureIncome } from '../sim/finance/moves';
import { GOODS } from '../sim/trade/goods';
import { programKnown, strikeBlock } from '../sim/nuclear/program';
import { blockadeKey } from '../sim/trade/goods';
import { blockadeBlock } from '../sim/trade/straits';
import { causeOf } from '../sim/un/agenda';
import { draftOf } from '../sim/un/council';
import { raiseBlock } from '../sim/un/player';
import { buildableModels, modelPowerFactor } from '../sim/military/models';
import type { EnvoyMission, GameState, ModelDef, ModelId, Reason, TreatyType, UltimatumDemand } from '../sim/types';
import { formatMoneyShort, formatScore } from '../ui/format';
import { costChip, down, envoyBlock, lackingCapital, TREATY_CHIPS, up } from './actionCards';
import { nearElection } from './elections';
import { LOAN_CHIPS } from './finance';
import type { Chip, IconId } from './indicators';
import { lockReason, shortReason } from './shortReason';

/** Durumu değiştiren karo komutları. */
export type StateTileCommand =
  | { kind: 'treaty' | 'cancelTreaty'; target: string; type: TreatyType }
  | { kind: 'envoy'; target: string; mission: EnvoyMission }
  | { kind: 'recallEnvoy' | 'guarantee' | 'revokeGuarantee' | 'sanction' | 'liftSanction' | 'aid' | 'techTransfer' | 'note' | 'war' | 'blockade' | 'liftBlockade' | 'probe' | 'expose' | 'back' | 'strikeSite' | 'lend' | 'askLoan' | 'venture'; target: string }
  | { kind: 'buyArms' | 'sellArms'; target: string; unit: TradableUnit; model?: ModelId }
  | { kind: 'license'; target: string; model: ModelId }
  | { kind: 'inviteBloc'; target: string; blocId: string }
  | { kind: 'ultimatum'; target: string; demand: UltimatumDemand };
/** Yalnız pencere açan komutlar. */
export type WindowCommand = { kind: 'peaceTable' | 'warRoom' | 'council' | 'elections'; target: string };
export type TileCommand = StateTileCommand | WindowCommand;
export const opensWindow = (c: TileCommand): c is WindowCommand => c.kind === 'peaceTable' || c.kind === 'warRoom' || c.kind === 'council' || c.kind === 'elections';

/** Hazır, karşı taraf reddeder, engel var, zaten yapılmış, yalnız bilgi. */
export type TileState = 'ready' | 'refused' | 'locked' | 'active' | 'info';

/** Bir ülkeyle yapılabilecek tek iş. Reddedilen, kilitli ve bilgi karosuna basmak komut vermez, nedenleri açar. */
export interface Tile<C = TileCommand> {
  id: string;
  icon: IconId;
  label: string;
  cost: Chip | null;
  effects: Chip[];
  state: TileState;
  note: string; // karoya sığan kısa neden ya da bilgi
  reasons: Reason[];
  hint: string; // tam cümle: ipucu ve nedenler görünümü
  command: C | null;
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

export type Look<C = TileCommand> = Pick<Tile<C>, 'id' | 'icon' | 'label' | 'hint' | 'command'> & Partial<Pick<Tile, 'cost' | 'effects' | 'note' | 'confirm'>>;

export const ready = <C = TileCommand>(x: Look<C>): Tile<C> => ({ cost: null, effects: [], note: '', confirm: false, ...x, state: 'ready', reasons: [] });
export const locked = <C = TileCommand>(x: Look<C>, reason: string, reasons: Reason[] = []): Tile<C> => ({ ...ready(x), state: 'locked', note: shortReason(reason), hint: reason, reasons });
/** Yapılmış iş: basınca geri almanın bedeli özetlenir. */
const active = (x: Look, hint: string, command: StateTileCommand): Tile => ({ ...ready(x), state: 'active', note: '', hint, command, confirm: true });
/** `block` yoksa hazır, varsa nedeniyle kilitli. */
export const unless = <C = TileCommand>(block: string | null, x: Look<C>): Tile<C> => (block ? locked(x, block) : ready(x));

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
  return { ...t, confirm: t.state === 'ready' && (type === 'alliance' || risky(state, target, type)) };
}

const MISSIONS: Record<EnvoyMission, Pick<Tile, 'id' | 'icon' | 'label' | 'effects' | 'hint'> & { working: string }> = {
  improve: { id: 'envoy', icon: 'envoy', label: 'Elçi', effects: [up('relation')], hint: 'İlişkiyi her gün 0,35 artırır', working: 'Elçi ilişki geliştiriyor' },
  undermine: { id: 'undermine', icon: 'pressure', label: 'Baskı elçisi', effects: [{ icon: 'stability', text: '▼', tone: 'good' }, down('relation')], hint: 'Hedefin istikrarını her gün biraz sarsar, ilişkiyi 0,30 düşürür', working: 'Elçi baskı yapıyor' },
};

function envoyTile(state: GameState, target: string, mission: EnvoyMission): Tile {
  const me = state.playerId!;
  const { working, ...face } = MISSIONS[mission];
  const there = envoysOf(state, me).find((e) => e.to === target);
  const look: Look = { ...face, cost: there ? null : costChip(state, 'envoy'), command: { kind: 'envoy', target, mission } }; // görev değişimi bedelsiz
  if (there?.mission === mission) return active(look, working, { kind: 'recallEnvoy', target });
  return unless(isAtWar(state, me, target) ? 'Savaştasınız' : there ? null : envoyBlock(state, me, target), look);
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

export function blockadeTile(state: GameState, target: string): Tile {
  const me = state.playerId!;
  const look: Look = { id: 'blockade', icon: 'blockade', label: 'Abluka', effects: [{ icon: 'trade', text: '▼', tone: 'good' }], hint: 'Düşmanın bütün deniz ticaretini keser', command: { kind: 'blockade', target }, confirm: true };
  if (blockadeKey(me, target) in (state.trade?.blockades ?? {})) return active(look, 'Abluka sürüyor: denizden ne alabilir ne satabilir', { kind: 'liftBlockade', target });
  return unless(blockadeBlock(state, me, target), look);
}

const vassalTile: Tile = { ...ready({ id: 'vassal', icon: 'vassal', label: 'Uydu devletin', hint: 'Sana her yıl GSYİH’sinin %5’i kadar pay öder; ona savaş açılamaz', command: null, note: 'yıllık %5 pay' }), state: 'info' };

/** Karşı tarafta yan etki doğuran iş önce özetlenir. */
const risky = (state: GameState, target: string, action: DiplomaticActionKind): boolean => analyzeDiplomaticAction(state, state.playerId!, target, action).riskLevel !== 'low';

function guaranteeTile(state: GameState, target: string): Tile {
  const me = state.playerId!;
  const look: Look = {
    id: 'guarantee',
    icon: 'guarantee',
    label: 'Garanti',
    cost: costChip(state, 'guarantee'),
    effects: [up('relation'), { icon: 'war', text: 'Yükümlülük', tone: 'bad' }],
    hint: 'Bağımsızlığını güvenceye alır: saldırıya uğrarsa savaşa çağrılırsın',
    command: { kind: 'guarantee', target },
    confirm: true,
  };
  if (isGuaranteeing(state, me, target)) return active(look, 'Bağımsızlığını garanti ediyorsun', { kind: 'revokeGuarantee', target });
  return unless(isAtWar(state, me, target) ? 'Savaştasınız' : lackingCapital(state, me, 'guarantee'), look);
}

const ARMS_LABELS: Record<TradableUnit, string> = { armor: 'zırhlı araç', air: 'savaş uçağı', navy: 'savaş gemisi', drones: 'SİHA' };

const powerWord = (def: ModelDef): string => `güç ×${modelPowerFactor(def).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}`;
/** Karoya sığan ad: "Virginia sınıfı denizaltı" → "Virginia denizaltı". */
const shortName = (def: ModelDef): string => def.name.replace(' sınıfı', '');
const MAX_OFFERS = 3; // kol başına gösterilen model

/** Satıcının bu koldaki en yeni modelleri; 1. nesil yalnız başka modeli yoksa. */
function offers(state: GameState, seller: string, unit: TradableUnit): ModelDef[] {
  const all = sellableModels(state.countries[seller], unit, state.customModels);
  const modern = all.filter((m) => m.generation > 1);
  return (modern.length > 0 ? modern : all.slice(0, 1)).slice(0, MAX_OFFERS);
}

function armsTile(state: GameState, target: string, unit: TradableUnit, deal: 'buy' | 'sell', def: ModelDef, first: boolean): Tile {
  const me = state.playerId!;
  const buying = deal === 'buy';
  const price = formatMoneyShort(armsPackagePrice(state.countries[buying ? target : me], unit, state.customModels, def.id));
  const { count } = ARMS_PACKAGES[unit];
  const full = `${count} ${def.generic ? ARMS_LABELS[unit] : def.name}`;
  const capital = costChip(state, buying ? 'armsBuy' : 'armsExport');
  const look: Look = {
    id: first ? `${deal}-${unit}` : `${deal}-${unit}-${def.id}`,
    icon: 'arms',
    label: def.generic ? full : shortName(def),
    note: `${def.generation}. nesil · ${powerWord(def)}`,
    cost: buying ? { icon: 'money', text: price, tone: 'cost' } : capital,
    effects: buying ? [{ icon: 'army', text: `+${count}`, tone: 'good' }, capital] : [{ icon: 'money', text: `+${price}`, tone: 'good' }, { icon: 'arms', text: `×${count}`, tone: 'plain' }],
    hint: buying ? `${full} satın al${def.generic ? '' : `; yedek parçası ${state.countries[target].name} ülkesinden gelir`}` : `${full} sat`,
    command: { kind: buying ? 'buyArms' : 'sellArms', target, unit, model: def.id },
    confirm: risky(state, target, buying ? 'armsBuy' : 'armsExport'),
  };
  return judged(look, buying ? evaluateArmsBuy(state, me, target, unit, def.id) : evaluateArmsExport(state, me, target, unit, def.id));
}

/** Kendi hattından iyisini satan ülkeden üretim lisansı; kol başına bir model. */
function licenseTiles(state: GameState, target: string): Tile[] {
  const me = state.countries[state.playerId!];
  return TRADABLE_UNITS.flatMap((unit) => {
    const best = buildableModels(me, unit, state.customModels)[0];
    const ally = hasTreaty(state, me.id, target, 'alliance');
    const def = offers(state, target, unit).find((m) => !m.generic && !m.origins.includes(me.id) && !me.licenses?.includes(m.id) && (ally || m.generation < 4));
    if (!best || !def || modelPowerFactor(def) <= modelPowerFactor(best)) return [];
    return [
      judged(
        {
          id: `license-${unit}`,
          icon: 'forge',
          label: shortName(def),
          note: `${def.generation}. nesil · ${powerWord(def)}`,
          cost: { icon: 'money', text: formatMoneyShort(licensePrice(state.countries[target], def.id, state.customModels)), tone: 'cost' },
          effects: [{ icon: 'forge', text: 'Üretim hakkı', tone: 'good' }, costChip(state, 'armsBuy')],
          hint: `${def.name} modelini kendin üret; yedek parçada da bağımsız ol`,
          command: { kind: 'license', target, model: def.id },
          confirm: true,
        },
        evaluateLicense(state, me.id, target, def.id),
      ),
    ];
  });
}

function techTransferTile(state: GameState, target: string): Tile {
  const ev = evaluateTechTransfer(state, state.playerId!, target);
  return judged(
    {
      note: ev.techName ?? '',
      id: 'techTransfer',
      icon: 'tech',
      label: 'Teknoloji transferi',
      cost: { icon: 'money', text: formatMoneyShort(ev.price), tone: 'cost' },
      effects: [up('tech'), costChip(state, 'techTransfer')],
      hint: ev.techName ? `${ev.techName} araştırmasını hızlandırır` : 'Bir teknolojinin araştırmasını hızlandırır',
      command: { kind: 'techTransfer', target },
    },
    ev,
  );
}

function inviteTiles(state: GameState, target: string): Tile[] {
  const me = state.playerId!;
  return blocsOf(state, me)
    .filter((b) => b.leaderId === me && !b.members.includes(target))
    .map((b) =>
      judged(
        { id: `invite-${b.id}`, icon: 'bloc', label: `${b.short} daveti`, cost: costChip(state, 'inviteBloc'), effects: [up('bloc'), up('relation')], hint: `${b.name} bloğuna davet et`, command: { kind: 'inviteBloc', target, blocId: b.id }, confirm: risky(state, target, 'inviteBloc') },
        evaluateInviteToBloc(state, me, target, b.id),
      ),
    );
}

function noteTile(state: GameState, target: string): Tile {
  const trial = sendDiplomaticNote(state, state.playerId!, target);
  return unless(trial.ok ? null : trial.message, {
    id: 'note',
    icon: 'note',
    label: 'Nota',
    cost: costChip(state, 'note'),
    effects: [{ icon: 'stability', text: '▼', tone: 'good' }, down('relation')],
    hint: 'Hedefin istikrarını ve halk desteğini sarsar',
    command: { kind: 'note', target },
    confirm: true,
  });
}

const DEMANDS: Record<UltimatumDemand, { label: string; gain: Chip }> = {
  liftSanctions: { label: 'Yaptırımı kaldırt', gain: up('trade') },
  openTrade: { label: 'Ticarete zorla', gain: up('trade') },
  reparations: { label: 'Haraç iste', gain: up('money') },
  vassalize: { label: 'Uydu yap', gain: up('vassal') },
  endProgram: { label: 'Programı bıraktır', gain: { icon: 'nuclear', text: 'Biter', tone: 'good' } },
};

const ultimatumTile = (state: GameState, target: string, demand: UltimatumDemand): Tile =>
  judged(
    {
      id: `ultimatum-${demand}`,
      icon: 'ultimatum',
      label: DEMANDS[demand].label,
      cost: costChip(state, 'ultimatum'),
      effects: [DEMANDS[demand].gain, { icon: 'threat', text: '▲', tone: 'bad' }],
      hint: ULTIMATUM_SPECS[demand].summary,
      command: { kind: 'ultimatum', target, demand },
      confirm: true,
    },
    evaluateUltimatum(state, state.playerId!, target, demand),
  );

/** Tek seferlik mali yardım: GSYİH'nin binde biri, hazinedeki paradan fazla olamaz. */
export function aidAmount(state: GameState): number {
  const me = state.countries[state.playerId!];
  return Math.max(0, Math.min(me.gdp / 1000, me.treasury));
}

/** Bilinen nükleer programa karşı: ültimatom ve baskın. Bilinmiyorsa karo da yoktur. */
function nuclearTiles(state: GameState, target: string): Tile[] {
  if (!programKnown(state, target)) return [];
  return [
    ultimatumTile(state, target, 'endProgram'),
    unless(strikeBlock(state, state.playerId!, target) ?? lackingCapital(state, state.playerId!, 'strikeSite'), {
      id: 'strikeSite',
      icon: 'air',
      label: 'Tesisi vur',
      cost: costChip(state, 'strikeSite'),
      effects: [{ icon: 'nuclear', text: '−%50', tone: 'good' }, down('relation')],
      hint: 'Nükleer tesise hava baskını: programın yarısı yok olur, ilişkiler çöker',
      command: { kind: 'strikeSite', target },
      confirm: true,
    }),
  ];
}

/** Saldıran ya da bilinen nükleer programı olan ülkeyi Konsey'e taşıma; başka ülkede karo yoktur. */
function councilTile(state: GameState, target: string): Tile[] {
  const kinds = (['condemn', 'embargo', 'ceasefire'] as const).filter((k) => causeOf(state, target, k) === null);
  const draft = draftOf(state);
  const tabled = draft?.target === target;
  if (kinds.length === 0 && !tabled) return [];
  const look: Look = { id: 'council', icon: 'council', label: 'BM’ye taşı', hint: 'Güvenlik Konseyi’nde kınama, ambargo ya da ateşkes çağrısı iste', command: { kind: 'council', target } };
  if (tabled) return [ready({ ...look, note: 'Oylamada', hint: 'Bu ülkeye dair tasarı Güvenlik Konseyi’nde' })];
  const blocks = kinds.map((k) => raiseBlock(state, target, k));
  return [unless(blocks.includes(null) ? null : blocks[0], { ...look, cost: costChip(state, 'unRaise') })];
}

/** Seçimi yakın ülkede taraf tutma; başka ülkede karo yoktur. */
function electionTile(state: GameState, target: string): Tile[] {
  if (!nearElection(state, target)) return [];
  const note = electionsOf(state).backed[target] ? 'Taraf tuttun' : `${state.countries[target].nextElection! - state.day} gün`;
  return [ready({ id: 'elections', icon: 'election', label: 'Seçimi', note, hint: 'Seçimi yaklaşıyor: iktidarı ya da muhalefeti destekleyebilirsin', command: { kind: 'elections', target } })];
}

function aidTile(state: GameState, target: string): Tile {
  const amount = aidAmount(state);
  return unless(amount > 0 ? null : 'Hazine boş', {
    id: 'aid',
    icon: 'aid',
    label: 'Mali yardım',
    cost: { icon: 'money', text: formatMoneyShort(amount), tone: 'cost' },
    effects: [up('relation')],
    hint: 'Para gönderir, ilişkiyi iyileştirir',
    command: { kind: 'aid', target },
  });
}

/** Devletler arası kredi ve ortak tesis; maliyesiz dünyada karo yoktur. */
function financeTiles(state: GameState, target: string): Tile[] {
  if (!state.finance) return [];
  const money = (amount: number, tone: Chip['tone']): Chip => ({ icon: 'money', text: formatMoneyShort(amount), tone });
  const cost = ventureCost(state);
  return [
    unless(lendBlock(state, target), { id: 'lend', icon: 'money', label: 'Kredi ver', cost: costChip(state, 'lend'), effects: [money(loanAmount(state, state.playerId!, target), 'cost'), { icon: 'relation', text: `+${Math.max(1, Math.round(lendRelation(state, target)))}`, tone: 'good' }, ...LOAN_CHIPS.lend], hint: 'Beş yılda faiziyle geri gelir; savaşta ya da iflasta yanar', command: { kind: 'lend', target }, confirm: true }),
    unless(askBlock(state, target), { id: 'askLoan', icon: 'offer', label: 'Kredi iste', cost: costChip(state, 'askLoan'), effects: [money(askAmount(state, target), 'good')], hint: 'Beş yılda faiziyle ödenir', command: { kind: 'askLoan', target }, confirm: true }),
    unless(ventureBlock(state, target), { id: 'venture', icon: 'industry', label: 'Ortak tesis', cost: costChip(state, 'venture'), effects: [money(cost, 'cost'), { icon: 'money', text: `+${formatMoneyShort(ventureIncome(state, cost, target))}/yıl`, tone: 'good' }, LOAN_CHIPS.venture[1]], hint: `${GOODS[ventureGood(state, target)].label} tesisi: her yıl kazandırır, ortağı büyütür; savaşta ya da yaptırımda yitirilir`, command: { kind: 'venture', target }, confirm: true }),
  ];
}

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
    envoyTile(state, target, 'improve'),
    vassal ? vassalTile : treatyTile(state, target, 'alliance'),
    sanctionTile(state, target),
    ...(vassal ? [] : [warTile(state, target)]),
  ];
}

export type GroupId = 'economy' | 'defense' | 'science' | 'pressure' | 'help';
export interface TileGroup {
  id: GroupId;
  label: string;
  sections: { title: string; tiles: Tile[] }[]; // başlıksız bölümün adı boştur
}

/** Ülkeyle yapılabilecek bütün işler, beş başlık altında. */
export function allTiles(state: GameState, target: string): TileGroup[] {
  if (!canDealWith(state, target)) return [];
  const treaties = (...types: TreatyType[]) => types.map((t) => treatyTile(state, target, t));
  const plain = (tiles: Tile[]) => ({ title: '', tiles });
  const arms = (deal: 'buy' | 'sell') => TRADABLE_UNITS.flatMap((u) => offers(state, deal === 'buy' ? target : state.playerId!, u).map((m, i) => armsTile(state, target, u, deal, m, i === 0)));
  const licenses = licenseTiles(state, target);
  const vassal = state.countries[target].overlordId === state.playerId;
  const atWar = isAtWar(state, state.playerId!, target);
  return [
    { id: 'economy', label: 'Ekonomi', sections: [plain([...treaties('trade', 'customsUnion', 'energyPact', 'investment', 'creditLine'), ...financeTiles(state, target)])] },
    {
      id: 'defense',
      label: 'Savunma',
      sections: [
        plain([...treaties('nonAggression'), ...(vassal ? [vassalTile] : []), ...treaties('alliance'), ...treaties('militaryAccess', 'militaryBase', 'intelSharing'), guaranteeTile(state, target)]),
        { title: 'Silah al', tiles: arms('buy') },
        ...(licenses.length > 0 ? [{ title: 'Üretim lisansı', tiles: licenses }] : []),
        { title: 'Silah sat', tiles: arms('sell') },
      ],
    },
    { id: 'science', label: 'Bilim', sections: [plain([...treaties('researchPact'), techTransferTile(state, target), ...inviteTiles(state, target)])] },
    {
      id: 'pressure',
      label: 'Baskı',
      sections: [
        plain([
          sanctionTile(state, target),
          envoyTile(state, target, 'undermine'),
          noteTile(state, target),
          ...councilTile(state, target),
          ...electionTile(state, target),
          ...nuclearTiles(state, target),
          ...ULTIMATUM_DEMANDS.map((d) => ultimatumTile(state, target, d)),
          ...(vassal ? [] : [warTile(state, target)]),
          ...(atWar ? [blockadeTile(state, target)] : []),
        ]),
      ],
    },
    { id: 'help', label: 'Yardım', sections: [plain([aidTile(state, target), envoyTile(state, target, 'improve')])] },
  ];
}

/** Ülkenin niyetiyle ilgili işler: öğren, ifşa et, destekle. Niyeti yoksa boştur. */
export function ambitionTiles(state: GameState, target: string): Tile[] {
  const a = ambitionOf(state, target);
  const me = state.playerId;
  if (!a || !me || target === me) return [];
  const known = ambitionKnown(state, target);
  const block = (reason: string | null, action: 'probe' | 'expose' | 'back') => reason ?? lackingCapital(state, me, action);
  const probe: Tile = unless(block(learnBlock(state, target), 'probe'), {
    id: 'probe',
    icon: 'intel',
    label: 'Niyetini öğren',
    cost: costChip(state, 'probe'),
    hint: 'Gizli hedefini, hedefteki ülkeyi ve ne kadar ilerlediğini açar',
    command: { kind: 'probe', target },
  });
  const expose: Tile = unless(block(exposeBlock(state, target), 'expose'), {
    id: 'expose',
    icon: 'news',
    label: 'İfşa et',
    cost: costChip(state, 'expose'),
    effects: [{ icon: 'threat', text: '▲', tone: 'good' }, down('relation')],
    hint: 'Gizli niyetini dünyaya duyurur: yalnızlaşır, bir yıl hedefine yürümesi zorlaşır',
    command: { kind: 'expose', target },
    confirm: true,
  });
  const look: Look = {
    id: 'back',
    icon: 'aid',
    label: 'Destekle',
    cost: costChip(state, 'back'),
    effects: [up('relation')],
    hint: 'Hedefini kolaylaştırır; ulaşınca sana borçlu kalır',
    command: { kind: 'back', target },
    confirm: true,
  };
  const back: Tile = a.backed ? { ...ready({ ...look, cost: null, effects: [], note: 'Destekliyorsun', command: null }), state: 'info' } : unless(block(backBlock(state, target), 'back'), look);
  return [...(known ? [] : [probe]), ...(known && !AMBITIONS[a.kind].secret ? [] : [expose]), back];
}

export function findTile(state: GameState, target: string, id: string): Tile | null {
  return mainTiles(state, target).find((t) => t.id === id) ?? ambitionTiles(state, target).find((t) => t.id === id) ?? allTiles(state, target).flatMap((g) => g.sections.flatMap((s) => s.tiles)).find((t) => t.id === id) ?? null;
}
