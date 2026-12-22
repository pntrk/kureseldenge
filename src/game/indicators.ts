import { coalitionAgainst } from '../sim/military/strategy';
import { warsOf } from '../sim/military/war';
import { TECH_IDS } from '../sim/tech/catalog';
import { canStartResearch, maxResearchSlots, techScore } from '../sim/tech/engine';
import { needCut, shortage, stockDays } from '../sim/trade/flow';
import { ALERT_NEED, GOOD_IDS } from '../sim/trade/goods';
import { dependency } from '../sim/trade/network';
import { supplyRows, type SupplyRow } from '../sim/trade/view';
import type { Country, GameState, GoodId, Reason, StatKey } from '../sim/types';
import { formatMoney } from '../ui/format';
import { adviseFor } from './advisor';
import { dailyBudget } from './budget';
import { computeRankings } from './history';

/** Arayüzün ortak gösterge dili: tonlar, simgeler ve rozetler. */
export type Tone = 'good' | 'mid' | 'bad';

/** Oyunun kavramları; her birinin tek simgesi vardır ve Ayarlar'daki "Göstergeler" listesinde adıyla durur. */
export type ConceptIcon =
  | 'stability'
  | 'people'
  | 'money'
  | 'supply'
  | 'capital'
  | 'credibility'
  | 'army'
  | 'tech'
  | 'relation'
  | 'threat'
  | 'exhaustion'
  | 'war'
  | 'offer'
  | 'trade'
  | 'goal';

export type IconId =
  | ConceptIcon
  | 'world'
  | 'bloc'
  | 'lock'
  | 'search'
  | 'ranking'
  | 'settings'
  | 'menu'
  | 'close'
  | 'chevron'
  | 'up'
  | 'look'
  | 'plus'
  | 'minus'
  | 'home'
  | 'pause'
  | 'news'
  | 'later';

export interface Chip {
  icon: IconId;
  text: string;
  tone: 'good' | 'bad' | 'cost' | 'plain';
}

export type PanelId = 'economy' | 'diplomacy' | 'military' | 'tech';
export type MenuId = PanelId | 'trade' | 'goals';
export type GaugeId = 'stability' | 'support' | 'treasury' | 'supply' | 'capital' | 'credibility' | 'threat' | 'exhaustion';

export interface Gauge {
  id: GaugeId;
  icon: IconId;
  label: string;
  fill: number; // 0–1
  text: string;
  tone: Tone;
  trend: -1 | 0 | 1;
  reasons: Reason[]; // en etkili üç neden; günlük kaydı olmayan değerde boş
  hint: string;
  panel: MenuId;
}

export interface PowerBar {
  id: 'economy' | 'people' | 'army' | 'tech' | 'supply' | 'credibility';
  icon: IconId;
  label: string;
  segments: number; // 0–10
  word: string;
  tone: Tone;
}

const MAX_REASONS = 3;
const SHORT_SUPPLY_DAYS = 15;
const SHORT_TREASURY_MONTHS = 3;
const FULL_TREASURY_MONTHS = 12;
const SHOWN_FROM = 5; // tehdit ve yorgunluk bunun altında görünmez
const CREDIBLE = { low: 50, high: 65 };

const ratio = (x: number) => (Number.isNaN(x) ? 0 : Math.min(1, Math.max(0, x)));
/** `low` altı kötü, `high` ve üstü iyi. */
const toneOf = (value: number, low: number, high: number): Tone => (value < low ? 'bad' : value >= high ? 'good' : 'mid');

/** Tedariki kesik mallar içinde stoku en önce bitecek olan; %5'in altındaki kesinti sayılmaz. */
export function supplyAlert(state: GameState, id: string): { row: SupplyRow; days: number } | null {
  let worst: { good: GoodId; days: number } | null = null;
  for (const good of cutGoods(state, id)) {
    const days = shortage(state, id, good) > 0 ? 0 : (stockDays(state.trade!.supply[id][good]) ?? 0);
    if (!worst || days < worst.days) worst = { good, days };
  }
  return worst && { row: supplyRows(state, id).find((r) => r.good === worst.good)!, days: worst.days };
}

const cutGoods = (state: GameState, id: string) => GOOD_IDS.filter((good) => needCut(state, id, good) >= ALERT_NEED);

/** Günlük kaydı tutulan değerin yönü ve nedenleri; ekranda 0 görünecek kadar küçük olanlar atlanır. */
function dailyChange(state: GameState, stat: StatKey, visible: number): Pick<Gauge, 'trend' | 'reasons'> {
  const change = state.lastChanges.find((c) => c.stat === stat);
  if (!change) return { trend: 0, reasons: [] };
  const reasons = change.reasons.filter((r) => Math.abs(r.amount) >= visible).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  return { trend: Math.abs(change.delta) < visible ? 0 : change.delta > 0 ? 1 : -1, reasons: reasons.slice(0, MAX_REASONS) };
}

function treasuryGauge(c: Country): Pick<Gauge, 'fill' | 'tone'> {
  const { expense, net } = dailyBudget(c);
  const months = c.treasury / ((expense * 365) / 12);
  const bad = c.treasury <= 0 || (net < 0 && months < SHORT_TREASURY_MONTHS);
  return { fill: ratio(months / FULL_TREASURY_MONTHS), tone: bad ? 'bad' : net >= 0 ? 'good' : 'mid' };
}

function supplyGauge(state: GameState, id: string): Pick<Gauge, 'fill' | 'tone' | 'text'> {
  const alert = supplyAlert(state, id);
  if (!alert) return { fill: 1, tone: 'good', text: 'Açık' };
  if (alert.days <= 0) return { fill: 0, tone: 'bad', text: 'Bitti' };
  return { fill: ratio(alert.days / alert.row.target), tone: alert.days < SHORT_SUPPLY_DAYS ? 'bad' : 'mid', text: `${Math.max(1, Math.round(alert.days))} gün` };
}

/** Oyuncunun üst çubuktaki durum halkaları; tehdit ve yorgunluk yalnız anlamlı düzeydeyken gelir. */
export function playerGauges(state: GameState): Gauge[] {
  const me = state.playerId ? state.countries[state.playerId] : undefined;
  if (!me) return [];
  const still = { trend: 0 as const, reasons: [] };
  const capital = me.diplomaticCapital ?? 100;
  const credibility = me.credibility ?? 75;
  const threat = me.threat ?? 0;
  const exhaustion = me.warExhaustion ?? 0;
  const coalition = coalitionAgainst(state, me.id);
  const out: Gauge[] = [
    {
      id: 'stability',
      icon: 'stability',
      label: 'İstikrar',
      fill: ratio(me.stability / 100),
      text: `${Math.round(me.stability)}`,
      tone: toneOf(me.stability, 35, 70),
      ...dailyChange(state, 'stability', 0.005),
      hint: 'Ülkenin düzeni. 35 altında iktidar sarsılır.',
      panel: 'economy',
    },
    {
      id: 'support',
      icon: 'people',
      label: 'Destek',
      fill: ratio(me.support / 100),
      text: `${Math.round(me.support)}`,
      tone: toneOf(me.support, 35, 60),
      ...still,
      hint: 'Halk desteği: düşükse seçim kaybedilir, otoriter rejimde istikrar sarsılır.',
      panel: 'economy',
    },
    {
      id: 'treasury',
      icon: 'money',
      label: 'Hazine',
      text: formatMoney(me.treasury),
      ...treasuryGauge(me),
      ...dailyChange(state, 'treasury', 0.5),
      hint: 'Halka, paranın kaç aylık gidere yettiğini gösterir; bir yıl dolu halkadır.',
      panel: 'economy',
    },
    {
      id: 'supply',
      icon: 'supply',
      label: 'Tedarik',
      ...supplyGauge(state, me.id),
      ...still,
      hint: 'Dışarıdan aldığın mallar geliyor mu? Kesintide stokun yeteceği gün yazar.',
      panel: 'trade',
    },
    {
      id: 'capital',
      icon: 'capital',
      label: 'Sermaye',
      fill: ratio(capital / 100),
      text: `${Math.floor(capital)}`,
      tone: toneOf(capital, 18, 70),
      ...still,
      hint: 'Diplomatik sermaye: teklif, elçi ve yaptırım bununla yapılır, zamanla dolar.',
      panel: 'diplomacy',
    },
    {
      id: 'credibility',
      icon: 'credibility',
      label: 'İtibar',
      fill: ratio(credibility / 100),
      text: `${Math.round(credibility)}`,
      tone: toneOf(credibility, CREDIBLE.low, CREDIBLE.high),
      ...still,
      hint: 'Uluslararası itibar: düşükse tekliflerin zor kabul edilir, sermaye yavaş dolar.',
      panel: 'diplomacy',
    },
  ];
  if (threat >= SHOWN_FROM || coalition) {
    out.push({
      id: 'threat',
      icon: 'threat',
      label: 'Tehdit',
      fill: ratio(threat / 100),
      text: `${Math.round(threat)}`,
      tone: threat >= 45 || coalition ? 'bad' : 'mid',
      ...still,
      hint: coalition ? `Sana karşı ${coalition.members.length} ülkelik koalisyon var.` : 'Dünyanın seni ne kadar tehlikeli gördüğü; yükselirse karşında koalisyon kurulur.',
      panel: 'diplomacy',
    });
  }
  if (exhaustion >= SHOWN_FROM) {
    out.push({
      id: 'exhaustion',
      icon: 'exhaustion',
      label: 'Yorgunluk',
      fill: ratio(exhaustion / 100),
      text: `%${Math.round(exhaustion)}`,
      tone: exhaustion >= 30 ? 'bad' : 'mid',
      ...still,
      hint: 'Savaş yorgunluğu: ekonomiyi, halk desteğini ve muharebe gücünü düşürür.',
      panel: 'military',
    });
  }
  return out;
}

type Words = readonly [string, string, string, string]; // 0–3, 4–5, 6–7, 8–10 bölme

const MIN_GDP = 1e9;
const MIN_POWER = 1000;

const segmentsOf = (x: number) => Math.round(10 * ratio(x));
/** Değerin `floor` ile `top` arasındaki logaritmik yeri. */
const logShare = (value: number, floor: number, top: number) => (top > floor ? Math.log(Math.max(value, floor) / floor) / Math.log(top / floor) : 0);

const makeBar = (id: PowerBar['id'], icon: IconId, label: string, share: number, words: Words): PowerBar => {
  const segments = segmentsOf(share);
  return {
    id,
    icon,
    label,
    segments,
    word: words[segments >= 8 ? 3 : segments >= 6 ? 2 : segments >= 4 ? 1 : 0],
    tone: segments >= 6 ? 'good' : segments >= 4 ? 'mid' : 'bad',
  };
};

/** Ülke kartının güç çubukları: ekonomi ve ordu dünyanın en büyüğüne göre logaritmik ölçülür. */
export function countryBars(state: GameState, id: string): PowerBar[] {
  const c = state.countries[id];
  if (!c) return [];
  const world = computeRankings(state);
  const power = world.find((r) => r.id === id)!.militaryStrength;
  const topGdp = world.find((r) => r.gdpRank === 1)!.country.gdp;
  const topPower = world.find((r) => r.militaryRank === 1)!.militaryStrength;
  const credibility = c.credibility ?? 75;
  const bars = [
    makeBar('economy', 'money', 'Ekonomi', logShare(c.gdp, MIN_GDP, topGdp), ['Küçük', 'Orta', 'Büyük', 'Dev']),
    makeBar('people', 'people', 'Halk', (c.stability + c.support) / 200, ['Huzursuz', 'Orta', 'Memnun', 'Memnun']),
    makeBar('army', 'army', 'Ordu', logShare(power, MIN_POWER, topPower), ['Zayıf', 'Orta', 'Güçlü', 'Süper']),
    makeBar('tech', 'tech', 'Teknoloji', techScore(c) / 100, ['Zayıf', 'Orta', 'İleri', 'Öncü']),
  ];
  if (state.trade?.supply[id]) {
    const need = GOOD_IDS.reduce((sum, good) => sum + dependency(state, id, good), 0) / GOOD_IDS.length;
    const bar = makeBar('supply', 'supply', 'Tedarik', 1 - need, ['Kırılgan', 'Orta', 'Sağlam', 'Sağlam']);
    bars.push(cutGoods(state, id).length > 0 ? { ...bar, word: 'Kesik', tone: 'bad' } : bar);
  }
  // İtibarın kelimesi ve rengi üst çubuktaki halkayla aynı eşikten gelir
  const tone = toneOf(credibility, CREDIBLE.low, CREDIBLE.high);
  bars.push({ ...makeBar('credibility', 'credibility', 'İtibar', credibility / 100, ['', '', '', '']), word: { bad: 'Düşük', mid: 'Orta', good: 'Yüksek' }[tone], tone });
  return bars;
}

const ECONOMY_ADVICE = new Set(['stability', 'debt', 'election']);

/** Menü düğmelerinde bekleyen işlerin sayısı. */
export function menuBadges(state: GameState): Record<MenuId, number> {
  const badges: Record<MenuId, number> = { economy: 0, diplomacy: 0, military: 0, tech: 0, trade: 0, goals: 0 };
  const me = state.playerId ? state.countries[state.playerId] : undefined;
  if (!me) return badges;
  badges.economy = adviseFor(state, Infinity).filter((a) => ECONOMY_ADVICE.has(a.id)).length;
  badges.diplomacy = state.incomingProposals?.length ?? 0;
  badges.military = warsOf(state, me.id).length;
  badges.tech = Math.max(0, Math.min(maxResearchSlots(me) - me.research.length, TECH_IDS.filter((t) => canStartResearch(me, t) === null).length));
  badges.trade = cutGoods(state, me.id).length;
  return badges;
}
