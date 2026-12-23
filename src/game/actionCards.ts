import { canAffordCapital, capitalCostFor, analyzeDiplomaticAction, type DiplomaticActionKind } from '../sim/diplomacy/geopolitics';
import { envoysOf, MAX_ENVOYS, proposalStillValid, respondToProposal, sendEnvoy } from '../sim/diplomacy/actions';
import { getRelation, isSanctioning } from '../sim/diplomacy/relations';
import { evaluateProposal, liftSanction, proposeTreaty } from '../sim/diplomacy/treaties';
import { strength } from '../sim/military/forces';
import { supplierChoices, SWITCH_DAYS, switchSupplier } from '../sim/military/parts';
import { evaluatePeaceOption, PEACE_OPTION_IDS } from '../sim/military/strategy';
import { TECHS, type TechEffects, techCost } from '../sim/tech/catalog';
import { rankResearch } from '../sim/tech/choice';
import { canStartResearch, dailyResearchPoints, startResearch } from '../sim/tech/engine';
import { chipSpeed } from '../sim/trade/effects';
import { GOOD_IDS } from '../sim/trade/goods';
import { mainCut, SHORT_SUPPLY_DAYS, supplyAlert, supplyRisks } from '../sim/trade/view';
import type { AutoTask, Country, GameState, IncomingProposal, PartId, TechId, TreatyType } from '../sim/types';
import { ambitionOf } from '../sim/ambition/engine';
import { measure } from '../sim/ambition/measure';
import { learnAmbition, learnBlock } from '../sim/ambition/player';
import { UN_KINDS } from '../sim/un/agenda';
import { victoryProgress } from '../sim/victory';
import { formatMoney } from '../ui/format';
import { AMBITION_ICONS, ambitionLine } from './ambitions';
import { adviseFor, enemiesOf, type Advice, type AdviceAction, type AdviceSeverity } from './advisor';
import { isDelegated, offersToShow } from './delegation';
import { pollOf, promiseView } from './elections';
import { financeGauges } from './finance';
import { partsStep, stoppedLines } from './parts';
import { councilCall, UN_ICONS } from './un';
import type { Chip, IconId } from './indicators';
import { GOOD_ICONS } from './supply';

/** Tek tıkla biten işler: durumu değiştirir. */
export type StateCommand =
  | { kind: 'envoy'; id: string }
  | { kind: 'acceptOffers'; ids: string[] }
  | { kind: 'research'; tech: TechId }
  | { kind: 'propose'; id: string }
  | { kind: 'liftSanction'; id: string }
  | { kind: 'probe'; id: string }
  | { kind: 'switchSupplier'; part: PartId; id: string };
export type CardCommand = StateCommand | { kind: 'open'; action: AdviceAction } | { kind: 'peaceTable'; id: string };

export interface ActionCard {
  id: string; // danışman önerisinin kimliği
  severity: AdviceSeverity;
  icon: IconId;
  title: string;
  flags: string[];
  chips: Chip[];
  note: string;
  hint: string; // danışmanın tam cümlesi
  main: { label: string; command: CardCommand; blocked: string | null };
  auto?: AutoTask; // bu iş danışmana bırakılabilir
  look: AdviceAction | null; // ana düğme zaten aynı yeri açıyorsa null
}

type CardBody = Omit<ActionCard, 'id' | 'severity' | 'hint'>;

export const SNOOZE_DAYS = 30;
export const CHANCE_SNOOZE_DAYS = 120; // hep yeni bir ülkeyle dönen öneriler
export const MAX_CARDS = 3;
export const MAX_CHANCES = 1; // aynı anda görünen fırsat ya da bilgi kartı
const MAX_FLAGS = 5;
const MAX_EFFECTS = 2; // araştırma kartında bir: teknolojinin adına yer kalsın

export const up = (icon: IconId): Chip => ({ icon, text: '▲', tone: 'good' });
export const down = (icon: IconId): Chip => ({ icon, text: '▼', tone: 'bad' });

/** Anlaşmaların bir bakışta etkisi: en çok iki rozet. */
export const TREATY_CHIPS: Record<TreatyType, Chip[]> = {
  trade: [up('money'), up('relation')],
  customsUnion: [up('money'), down('people')],
  energyPact: [up('supply'), up('army')],
  investment: [up('money'), up('people')],
  creditLine: [up('money'), down('people')],
  nonAggression: [{ icon: 'threat', text: '▼', tone: 'good' }, up('relation')],
  alliance: [up('army'), { icon: 'war', text: 'Yükümlülük', tone: 'bad' }],
  militaryAccess: [up('army'), up('relation')],
  militaryBase: [up('army'), down('people')],
  intelSharing: [up('army'), up('relation')],
  researchPact: [up('tech'), up('relation')],
};

/** Yükümlülük getirmeyen anlaşmalar: toplu kabule yalnız bunlar girer. */
const SAFE_TREATIES: ReadonlySet<TreatyType> = new Set(['trade', 'nonAggression', 'energyPact', 'investment', 'researchPact']);

const decimal = (x: number) => x.toLocaleString('tr-TR', { maximumFractionDigits: 1 });
const signed = (x: number) => `${x < 0 ? '−' : '+'}${Math.abs(Math.round(x))}`;

/** Yükümlülük ve yan etki getirmeyen, hâlâ geçerli teklif. */
export function isSafeOffer(state: GameState, p: IncomingProposal): boolean {
  if (!proposalStillValid(state, p)) return false;
  if (p.kind === 'guarantee') return true;
  return p.kind === 'treaty' && SAFE_TREATIES.has(p.treatyType!) && analyzeDiplomaticAction(state, state.playerId!, p.from, p.treatyType!).riskLevel === 'low';
}

/** Düşünmeden kabul edilebilecek tekliflerin kimlikleri. */
export function safeOffers(state: GameState): string[] {
  return (state.incomingProposals ?? []).filter((p) => isSafeOffer(state, p)).map((p) => p.id);
}

/** Teklifleri sırayla kabul eder; önceki kabulün riskli ya da geçersiz yaptığı teklif listede kalır. */
function acceptSafe(state: GameState, ids: string[]): { state: GameState; accepted: string[] } {
  let next = state;
  const accepted: string[] = [];
  for (const id of ids) {
    if (!safeOffers(next).includes(id)) continue;
    next = respondToProposal(next, id, true);
    accepted.push(id);
  }
  return { state: next, accepted };
}

/** Teklifin bir bakışta etkisi. */
export const offerChips = (p: IncomingProposal): Chip[] => (p.kind === 'guarantee' ? [up('army')] : p.kind === 'protect' ? [up('relation'), { icon: 'war', text: 'Yükümlülük', tone: 'bad' }] : p.kind === 'blocInvite' ? [up('bloc')] : TREATY_CHIPS[p.treatyType!]);

function uniqueByIcon(chips: Chip[]): Chip[] {
  return chips.filter((c, i) => chips.findIndex((x) => x.icon === c.icon) === i);
}

export const costChip = (state: GameState, action: DiplomaticActionKind): Chip => ({ icon: 'capital', text: `${capitalCostFor(state, action)}`, tone: 'cost' });

export function lackingCapital(state: GameState, id: string, action: DiplomaticActionKind): string | null {
  const { ok, cost, have } = canAffordCapital(state, id, action);
  return ok ? null : `${cost - have} sermaye eksik`;
}

export function envoyBlock(state: GameState, from: string, to: string): string | null {
  const envoys = envoysOf(state, from);
  const there = envoys.find((e) => e.to === to);
  if (there) return there.mission === 'improve' ? 'Elçi görevde' : null; // baskıdaki elçi bedelsiz görev değiştirir
  return envoys.length >= MAX_ENVOYS ? 'Elçi yuvası dolu' : lackingCapital(state, from, 'envoy');
}

/** Teknolojinin getirdikleri, etki rozeti olarak. */
export function techChips(e: TechEffects): Chip[] {
  const unit = Math.max(e.infantryBonus ?? 0, e.armorBonus ?? 0, e.airBonus ?? 0, e.navyBonus ?? 0, e.dronesBonus ?? 0);
  const share = (x: number | undefined) => (x ? `+%${decimal(x * 100)}` : '');
  const points = (x: number | undefined) => (x ? `+${decimal(x)}` : '');
  const effects: [IconId, string][] = [
    ['money', share(e.gdpGrowth) || share(e.taxEfficiency) || share(e.debtInterestCut)],
    ['army', share(unit) || share(e.intelBonus) || share(e.cyberDefense) || share(e.electronicWarfare) || share(e.supplyBonus) || share(e.productionCostCut) || share(e.productionTimeCut)],
    ['stability', points(e.stabilityBonus)],
    ['jobs', points(e.jobsBonus)],
    ['inflation', e.inflationCut ? `−${decimal(e.inflationCut)}` : ''],
    ['invest', share(e.ventureYield)],
    ['tech', share(e.researchSpeed) || points(e.extraResearchSlot)],
    ...GOOD_IDS.map((good): [IconId, string] => [GOOD_ICONS[good], points((e.selfSupply?.[good] ?? 0) * 100)]),
  ];
  return effects.filter(([, text]) => text).map(([icon, text]) => ({ icon, text, tone: 'good' }));
}

const open = (label: string, action: AdviceAction): CardBody['main'] => ({ label, command: { kind: 'open', action }, blocked: null });
const powerRatio = (state: GameState, them: string[], me: Country): Chip => {
  const power = them.reduce((sum, id) => sum + strength(state.countries[id], state.customModels), 0);
  return { icon: 'army', text: `${decimal(power / Math.max(strength(me, state.customModels), 1))}×`, tone: 'bad' };
};

/** Konuşulacak bir koşul varsa barış masası, yoksa ordu paneli. `enemies` önem sırasındadır. */
function warAnswer(state: GameState, enemies: string[]): CardBody['main'] {
  const ready = enemies.find((id) => PEACE_OPTION_IDS.some((o) => evaluatePeaceOption(state, state.playerId!, id, o).available));
  return ready ? { label: 'Barış masası', command: { kind: 'peaceTable', id: ready }, blocked: null } : open('Orduyu aç', { kind: 'tab', tab: 'military' });
}

function supplyCard(state: GameState, me: Country, action: AdviceAction): CardBody {
  const { row, days } = supplyAlert(state, me.id)!;
  const { seller, cause, note } = mainCut(state, me.id, row.good)!;
  const own = cause === 'sanction' && isSanctioning(state, me.id, seller) && !isSanctioning(state, seller, me.id);
  const main: CardBody['main'] = own
    ? { label: 'Yaptırımı kaldır', command: { kind: 'liftSanction', id: seller }, blocked: null }
    : cause === 'war'
      ? warAnswer(state, [seller])
      : open(action.kind === 'trade' && action.tab === 'straits' ? 'Geçitleri aç' : 'Ticareti aç', action);
  return {
    icon: 'supply',
    title: `${row.label} kesik`,
    flags: [seller],
    chips: [{ icon: 'supply', text: days > 0 ? `${Math.max(1, Math.round(days))} gün` : 'Bitti', tone: days < SHORT_SUPPLY_DAYS ? 'bad' : 'plain' }],
    note,
    main,
    look: main.command.kind === 'open' ? null : action,
  };
}

function stoppedCard(state: GameState, me: Country, action: AdviceAction): CardBody {
  const { model, generation, part, seller } = stoppedLines(state)[0];
  const [other] = supplierChoices(state, me.id, part, generation);
  const step = partsStep(state, part, generation);
  const chip: Chip = { icon: part, text: 'Yok', tone: 'bad' };
  const body = (flag: string, chips: Chip[], note: string, main: CardBody['main']): CardBody => ({ icon: 'forge', title: `${model} üretimi durdu`, flags: state.countries[flag] ? [flag] : [], chips: [chip, ...chips], note, main, look: main.command.kind === 'open' ? null : action });
  if (other) return body(other.id, [{ icon: 'later', text: `+${SWITCH_DAYS} gün`, tone: 'plain' }], state.countries[other.id].name, { label: 'Tedarikçiyi değiştir', command: { kind: 'switchSupplier', part, id: other.id }, blocked: null });
  if (isSanctioning(state, me.id, seller) && !isSanctioning(state, seller, me.id)) return body(seller, [], state.countries[seller].name, { label: 'Yaptırımı kaldır', command: { kind: 'liftSanction', id: seller }, blocked: null });
  if (step) return body(seller, [{ icon: 'later', text: `${researchDays(state, me, step)} gün`, tone: 'plain' }], TECHS[step].short, { label: 'Araştır', command: { kind: 'research', tech: step }, blocked: null });
  return body(seller, [], state.countries[seller]?.name ?? '', open('Orduyu aç', action));
}

function offersCard(state: GameState, action: AdviceAction): CardBody {
  const offers = state.incomingProposals;
  const safe = safeOffers(state);
  const { accepted } = acceptSafe(state, safe);
  const shown = safe.length > 0 ? offers.filter((p) => accepted.includes(p.id)) : offers; // düğmenin kabul edeceği teklifler
  const count = accepted.length;
  const label = count < offers.length ? `${count} tanesini kabul et` : count > 1 ? 'Hepsini kabul et' : 'Kabul et';
  return {
    icon: 'offer',
    title: `${offers.length} teklif bekliyor`,
    flags: [...new Set(shown.map((p) => p.from))].slice(0, MAX_FLAGS),
    chips: uniqueByIcon(shown.flatMap(offerChips)).slice(0, MAX_EFFECTS),
    note: '',
    main: safe.length > 0 ? { label, command: { kind: 'acceptOffers', ids: safe }, blocked: null } : open('İncele', action),
    ...(safe.length > 0 && !isDelegated(state, 'offers') ? { auto: 'offers' as const } : {}),
    look: safe.length > 0 ? action : null,
  };
}

const SLOWEST = 0.05; // sıfır hızda gün sonsuza gitmesin

/** Şimdi başlarsa araştırmanın süresi: günlük puan süren projelerle bölüşülür. */
export function researchDays(state: GameState, me: Country, tech: TechId): number {
  const rate = (dailyResearchPoints(me) * chipSpeed(state, me.id)) / (me.research.length + 1);
  return Math.ceil(techCost(me, tech) / Math.max(rate, SLOWEST));
}

function researchCard(state: GameState, me: Country, action: AdviceAction): CardBody {
  const tech = TECHS[rankResearch(state, me.id)[0]];
  return {
    icon: 'tech',
    title: 'Laboratuvar boş',
    flags: [],
    chips: [...techChips(tech.effects).slice(0, 1), { icon: 'later', text: `${researchDays(state, me, tech.id)} gün`, tone: 'plain' }],
    note: tech.short,
    main: { label: 'Araştır', command: { kind: 'research', tech: tech.id }, blocked: null },
    ...(state.auto?.research ? {} : { auto: 'research' as const }),
    look: action,
  };
}

/** Önerinin kart hâli; ülke gerektiren önerilerde `target` kimliğin sonundaki ülkedir. */
function bodyOf(state: GameState, me: Country, { id, action }: Advice): CardBody {
  const [kind, target] = id.split('-');
  const plain = { flags: [], note: '', look: null };
  switch (kind) {
    case 'war': {
      const enemies = enemiesOf(state, me.id).sort((a, b) => strength(state.countries[b], state.customModels) - strength(state.countries[a], state.customModels));
      const main = warAnswer(state, enemies);
      return {
        icon: 'war',
        title: 'Savaş kaybediliyor',
        flags: enemies.slice(0, MAX_FLAGS),
        chips: [powerRatio(state, enemies, me)],
        note: '',
        main,
        look: main.command.kind === 'open' ? null : action,
      };
    }
    case 'stability': {
      const reasons = state.lastChanges.find((c) => c.stat === 'stability')?.reasons ?? [];
      const worst = reasons.filter((r) => r.amount < 0).sort((a, b) => a.amount - b.amount)[0];
      return { ...plain, icon: 'stability', title: 'İstikrar çöküyor', chips: [{ icon: 'stability', text: `${Math.round(me.stability)}`, tone: 'bad' }], note: worst?.label ?? '', main: open('Ekonomiyi aç', action) };
    }
    case 'debt': {
      const heavy = me.treasury > 0;
      const text = heavy ? `%${Math.round((me.debt / me.gdp) * 100)}` : formatMoney(me.debt);
      return { ...plain, icon: 'money', title: heavy ? 'Borç ağır' : 'Hazine boş', chips: [{ icon: 'money', text, tone: 'bad' }], note: heavy ? '' : 'Borç büyüyor', main: open('Bütçeyi aç', action) };
    }
    case 'inflation': {
      const g = financeGauges(state, me.id)!.inflation;
      return { ...plain, icon: 'inflation', title: 'Enflasyon yükseliyor', chips: [{ icon: 'inflation', text: g.value, tone: 'bad' }], note: g.note, main: open('Maliyeyi aç', action) };
    }
    case 'credit': {
      const g = financeGauges(state, me.id)!.grade;
      return { ...plain, icon: 'credit', title: 'Kredi notun çöktü', chips: [{ icon: 'credit', text: g.value, tone: 'bad' }], note: g.note, main: open('Maliyeyi aç', action) };
    }
    case 'supply':
      return supplyCard(state, me, action);
    case 'parts':
      return stoppedCard(state, me, action);
    case 'reliance': {
      const { row, seller } = supplyRisks(state, me.id).reliance!;
      return { ...plain, icon: GOOD_ICONS[row.good], title: 'Tek satıcıya bağlısın', flags: [seller.id], chips: [{ icon: GOOD_ICONS[row.good], text: `%${Math.round(seller.need * 100)}`, tone: 'bad' }], note: seller.name, main: open('Ticareti aç', action) };
    }
    case 'route': {
      const { row, need, note } = supplyRisks(state, me.id).route!;
      return { ...plain, icon: GOOD_ICONS[row.good], title: 'Riskli yol', chips: [{ icon: GOOD_ICONS[row.good], text: `%${Math.round(need * 100)}`, tone: 'bad' }], note, main: open('Ticareti aç', action) };
    }
    case 'lowstock': {
      const row = supplyRisks(state, me.id).low!;
      return { ...plain, icon: GOOD_ICONS[row.good], title: 'Stok azaldı', chips: [{ icon: 'supply', text: `${Math.round(row.stock)} gün`, tone: 'bad' }], note: row.label, main: open('Ticareti aç', action) };
    }
    case 'threat':
      return {
        icon: 'threat',
        title: 'Tehlikeli komşu',
        flags: [target],
        chips: [powerRatio(state, [target], me), { icon: 'relation', text: signed(getRelation(state, me.id, target)), tone: 'bad' }, costChip(state, 'envoy')],
        note: state.countries[target].name,
        main: { label: 'Elçi gönder', command: { kind: 'envoy', id: target }, blocked: envoyBlock(state, me.id, target) },
        look: action,
      };
    case 'aimed': {
      const a = ambitionOf(state, target)!;
      return {
        icon: AMBITION_ICONS[a.kind],
        title: a.kind === 'dominate' ? 'Seni gözüne kestirdi' : 'Seni çevreliyor',
        flags: [target],
        chips: [{ icon: 'goal', text: `%${Math.round(measure(state, target, a).progress * 100)}`, tone: 'bad' }],
        note: state.countries[target].name,
        main: open('Karşılık ver', action),
        look: null,
      };
    }
    case 'nuclear':
      return {
        icon: 'nuclear',
        title: 'Nükleer silah peşinde',
        flags: [target],
        chips: [{ icon: 'nuclear', text: `%${Math.floor(state.nuclear!.programs[target].progress * 100)}`, tone: 'bad' }],
        note: state.countries[target].name,
        main: open('Ülkeye git', action),
        look: null,
      };
    case 'council': {
      const { kind: call, draft } = councilCall(state)!;
      return {
        icon: 'council',
        title: call === 'vote' ? 'Konsey oyunu bekliyor' : call === 'accused' ? 'Konsey seni görüşüyor' : call === 'victim' ? 'Konsey saldırıyı görüşüyor' : 'Müttefikin Konsey’de',
        flags: [draft.target === me.id ? draft.by : draft.target],
        chips: [{ icon: UN_ICONS[draft.kind], text: UN_KINDS[draft.kind], tone: call === 'accused' ? 'bad' : 'plain' }],
        note: `${Math.max(0, draft.voteDay - state.day)} gün`,
        main: open(call === 'vote' ? 'Oy ver' : 'Kulis yap', action),
        look: null,
      };
    }
    case 'reactor':
      return { ...plain, icon: 'nuclear', title: 'Programın ortaya çıktı', chips: [{ icon: 'nuclear', text: `%${Math.floor(state.nuclear!.programs[me.id].progress * 100)}`, tone: 'plain' }], note: 'Baskın ve yaptırım riski', main: open('Orduyu aç', action) };
    case 'secret':
      return {
        icon: 'look',
        title: 'Niyetini saklıyor',
        flags: [target],
        chips: [costChip(state, 'probe')],
        note: state.countries[target].name,
        main: { label: 'Niyetini öğren', command: { kind: 'probe', id: target }, blocked: lackingCapital(state, me.id, 'probe') },
        look: action,
      };
    case 'election': {
      const poll = pollOf(me);
      return { ...plain, icon: 'election', title: 'Seçim yaklaşıyor', chips: [{ icon: 'people', text: `${Math.round(me.support)}/${poll.needed}`, tone: poll.tone === 'mid' ? 'cost' : poll.tone }], note: `${me.nextElection! - state.day} gün`, main: open(action.kind === 'elections' ? 'Vaat ver' : 'Ekonomiyi aç', action) };
    }
    case 'promise': {
      const v = promiseView(state)!;
      return { ...plain, icon: v.icon, title: 'Seçim sözün bekliyor', chips: [{ icon: v.icon, text: `${v.now} → ${v.goal}`, tone: 'cost' }], note: v.status.text, main: open(v.kind === 'peace' ? 'Orduyu aç' : 'Ekonomiyi aç', action) };
    }
    case 'proposals':
      return offersCard(state, action);
    case 'research':
      return researchCard(state, me, action);
    case 'trade':
      return {
        icon: 'trade',
        title: 'Ticaret fırsatı',
        flags: [target],
        chips: [...TREATY_CHIPS.trade, costChip(state, 'trade')],
        note: state.countries[target].name,
        main: { label: 'Teklif et', command: { kind: 'propose', id: target }, blocked: lackingCapital(state, me.id, 'trade') },
        look: action,
      };
    default: {
      const path = victoryProgress(state).find((p) => p.path === target)!;
      return { ...plain, icon: 'goal', title: 'Zafer yakın', chips: [{ icon: 'goal', text: `%${Math.round(path.progress * 100)}`, tone: 'good' }], note: path.name, main: open('Hedefleri aç', action) };
    }
  }
}

const isChance = (severity: AdviceSeverity) => severity === 'opportunity' || severity === 'info';
/** Bunlar türüyle susar: "Ticaret fırsatı" başka ülkeyle hemen geri gelmesin. */
const familyOf = (id: string): string | null => id.match(/^(trade|secret|victory)-/)?.[1] ?? null;
/** Susturulan fırsat, aynı kimlikle sonradan gelen uyarıyı gizlemez. */
const snoozeKey = (a: Pick<ActionCard, 'id' | 'severity'>) => (isChance(a.severity) ? `chance:${familyOf(a.id) ?? a.id}` : a.id);
export const snoozeDays = (a: Pick<ActionCard, 'id' | 'severity'>): number => (isChance(a.severity) && familyOf(a.id) ? CHANCE_SNOOZE_DAYS : SNOOZE_DAYS);

/** "Sonra": hangi kart hangi güne dek görünmeyecek. */
export const snoozeFor = (card: Pick<ActionCard, 'id' | 'severity'>, day: number): { key: string; until: number } => ({ key: snoozeKey(card), until: day + snoozeDays(card) });

/** Alttaki eylem kartları: danışmanın önerileri, aynı önem sırasıyla; en çok `max` kart. Susturulan öneri `until` gününe dek gizlenir; kritik olan susturulamaz. */
export function cardsFor(state: GameState, snoozed: ReadonlyMap<string, number>, max = MAX_CARDS): ActionCard[] {
  const me = state.playerId ? state.countries[state.playerId] : undefined;
  if (!me) return [];
  return adviseFor(state, Infinity)
    .filter((a) => a.severity === 'critical' || (snoozed.get(snoozeKey(a)) ?? 0) <= state.day)
    .slice(0, max)
    .map((a) => ({ id: a.id, severity: a.severity, hint: a.text, ...bodyOf(state, me, a) }));
}

/** Oyuncunun işi olmayan öneriler: araya girmez, ilgili panelde zaten görünür. */
const isQuiet = (state: GameState, c: ActionCard) => /^(trade|secret|council-ally)-/.test(c.id) || (c.id === 'proposals' && offersToShow(state) === 0);

/** Oyun sırasında ekranda duran kartlar: uyarılar ve en çok bir fırsat. */
export function screenCards(state: GameState, snoozed: ReadonlyMap<string, number>): ActionCard[] {
  let chances = MAX_CHANCES;
  return cardsFor(state, snoozed, Infinity)
    .filter((c) => !isQuiet(state, c) && (!isChance(c.severity) || chances-- > 0))
    .slice(0, MAX_CARDS);
}

/** Kartın tek tıklık işini yapar; yapılamıyorsa durum aynı nesne kalır ve ileti nedenini söyler. */
export function runCardCommand(state: GameState, c: StateCommand): { state: GameState; ok: boolean; message: string } {
  const player = state.playerId;
  const refuse = (message: string) => ({ state, ok: false, message });
  if (!player || !state.countries[player]) return refuse('Ülke yok');
  const nameOf = (id: string) => state.countries[id]?.name ?? id;
  switch (c.kind) {
    case 'envoy': {
      const block = envoyBlock(state, player, c.id);
      return block ? refuse(block) : sendEnvoy(state, player, c.id);
    }
    case 'acceptOffers': {
      const { state: next, accepted } = acceptSafe(state, c.ids);
      if (accepted.length === 0) return refuse('Teklifler tek tek incelenmeli');
      const left = next.incomingProposals.filter((p) => c.ids.includes(p.id));
      const waiting = left.filter((p) => proposalStillValid(next, p)).length;
      const capped = left.filter((p) => !proposalStillValid(next, p)).map((p) => nameOf(p.from)); // ertesi gün düşer: söylenmezse sessizce kaybolur
      const parts = [`${accepted.length} teklif kabul edildi`];
      if (waiting > 0) parts.push(`${waiting} teklif bekliyor`);
      if (capped.length > 0) parts.push(`${capped.join(', ')} anlaşma sınırına takıldı`);
      return { state: next, ok: true, message: parts.join(', ') };
    }
    case 'research': {
      const block = canStartResearch(state.countries[player], c.tech);
      return block ? refuse(block) : { state: startResearch(state, player, c.tech), ok: true, message: `Araştırma başladı: ${TECHS[c.tech].short}` };
    }
    case 'propose': {
      const block = lackingCapital(state, player, 'trade');
      if (block) return refuse(block);
      if (!evaluateProposal(state, player, c.id, 'trade').accepted) return refuse(`${nameOf(c.id)} şimdi kabul etmez`);
      return { state: proposeTreaty(state, player, c.id, 'trade').state, ok: true, message: `${nameOf(c.id)} ile ticaret anlaşması imzalandı` };
    }
    case 'probe': {
      const learned = learnAmbition(state, c.id);
      const line = ambitionLine(learned, c.id);
      return learned === state || !line ? refuse(learnBlock(state, c.id) ?? lackingCapital(state, player, 'probe') ?? 'Şimdi yapılamaz') : { state: learned, ok: true, message: `${nameOf(c.id)}: ${line.label}${line.target ? ` (${nameOf(line.target)})` : ''}` };
    }
    case 'switchSupplier': {
      const next = switchSupplier(state, player, c.part, c.id);
      return next === state ? refuse(`${nameOf(c.id)} artık satmıyor`) : { state: next, ok: true, message: `Yeni tedarikçi: ${nameOf(c.id)}` };
    }
    case 'liftSanction':
      if (!isSanctioning(state, player, c.id)) return refuse('Yaptırım zaten yok');
      return { state: liftSanction(state, player, c.id), ok: true, message: `${nameOf(c.id)} yaptırımı kaldırıldı` };
  }
}
