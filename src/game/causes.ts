import { warsOf } from '../sim/military/war';
import { bookOf, HIGH_INFLATION } from '../sim/finance/books';
import { bondBlock, stanceBlock } from '../sim/finance/moves';
import { supportReasons, supportTarget } from '../sim/politics';
import { GOODS } from '../sim/trade/goods';
import { cutGoods, mainCut } from '../sim/trade/view';
import { difficultyOf } from '../sim/diplomacy/geopolitics';
import { FULL_HEALTH } from '../sim/economy';
import type { GameState } from '../sim/types';
import { formatScore, signedStat } from '../ui/format';
import type { AdviceAction } from './advisor';
import { armyStrain } from './armyCost';
import { dailyBudget } from './budget';
import type { HistorySample } from './history';
import type { Gauge, GaugeId, IconId } from './indicators';

export interface CauseLine {
  label: string;
  text: string;
  good: boolean;
}

/** Bir göstergeyi düzeltmenin yolu: basınca ilgili yer açılır. */
export interface Remedy {
  icon: IconId;
  label: string;
  action: AdviceAction;
}

export interface GaugeStory {
  heading: string; // nedenlerin birimi: "Bugün", "Desteği çekenler"
  lines: CauseLine[];
  outlook: string; // nereye gidiyor
  remedies: Remedy[];
  past: number[]; // son 90 günün örnekleri; azsa boş
}

const PAST_DAYS = 90;
const MIN_SAMPLES = 4;
const MAX_LINES = 4;
const MAX_REMEDIES = 3;
const PAST_KEYS: Partial<Record<GaugeId, keyof HistorySample>> = { stability: 'stability', support: 'support', treasury: 'treasury', capital: 'capital', credibility: 'credibility' };

const signed = (x: number): string => `${x < 0 ? '−' : '+'}${formatScore(Math.abs(x))}`;
const byWeight = <T extends { amount: number }>(xs: T[]) => [...xs].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));

function past(state: GameState, history: readonly HistorySample[], id: GaugeId): number[] {
  const key = PAST_KEYS[id];
  if (!key) return [];
  const values = history.filter((s) => state.day - s.day <= PAST_DAYS).map((s) => s[key]).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  return values.length >= MIN_SAMPLES ? values : [];
}

/** Halkanın arkasındaki neden–sonuç: ne çekiyor, nereye gidiyor, ne yapılabilir. */
export function gaugeStory(state: GameState, history: readonly HistorySample[], gauge: Gauge): GaugeStory {
  const me = state.countries[state.playerId!];
  const book = bookOf(state, me.id);
  const enemy = warsOf(state, me.id).map((w) => (w.attacker === me.id ? w.defender : w.attacker))[0];
  const cuts = cutGoods(state, me.id);
  const economy: AdviceAction = { kind: 'tab', tab: 'economy' };
  const finance: AdviceAction = { kind: 'finance' };
  const supply: AdviceAction = { kind: 'trade', tab: 'supply' };
  const goals: AdviceAction = { kind: 'goals' };

  // Duruma uyan çareler; ilk üçü gösterilir
  const peace: Remedy | false = enemy !== undefined && { icon: 'peace', label: 'Savaşı bitir', action: { kind: 'country', id: enemy } };
  const cut: Remedy | false = cuts.length > 0 && { icon: 'supply', label: 'Kesilen malı başka yerden al', action: supply };
  const steer = stanceBlock(state, me.id) === null; // yeni değişen para politikası bir süre kilitlidir
  const prices: Remedy | false = steer && Boolean(book && book.inflation > HIGH_INFLATION && book.stance !== 'tight') && { icon: 'inflation', label: 'Parayı sıkıp fiyatları indir', action: finance };
  const lowerTax: Remedy | false = me.taxRate > 0.3 && { icon: 'money', label: 'Vergiyi %30’un altına çek', action: economy };
  const jobs: Remedy | false = steer && Boolean(book && me.unemployment > 8 && book.inflation <= HIGH_INFLATION && book.stance !== 'loose') && { icon: 'jobs', label: 'Parayı gevşetip iş aç', action: finance };
  const social: Remedy | false = Boolean(book) && { icon: 'people', label: 'Sosyal harcamayı artır', action: economy };
  const reward: Remedy = { icon: 'goal', label: 'Bir önceliği tamamla', action: goals };
  const pick = (...xs: (Remedy | false)[]) => xs.filter((x): x is Remedy => x !== false).slice(0, MAX_REMEDIES);

  const base = { heading: 'Neden', lines: [] as CauseLine[], outlook: '', past: past(state, history, gauge.id) };
  switch (gauge.id) {
    case 'stability':
    case 'treasury': {
      const stat = gauge.id;
      const lines = gauge.reasons.map((r) => ({ label: r.label, text: signedStat(stat, r.amount), good: r.amount > 0 }));
      if (stat === 'stability') return { ...base, heading: 'Bugün', lines, remedies: pick(peace, cut, prices, lowerTax, social, me.spending.health < FULL_HEALTH && { icon: 'people', label: 'Sağlığa pay ayır', action: economy }) };
      const { net } = dailyBudget(state, me.id);
      const days = net < 0 ? Math.floor(me.treasury / -net) : null;
      return {
        ...base,
        heading: 'Bugün',
        lines,
        outlook: days === null ? 'Kasa büyüyor.' : days <= 0 ? 'Kasa boş: açık borca yazılıyor.' : days < 3650 ? `Bu gidişle ${days} gün yeter.` : '',
        remedies: pick(
          armyStrain(state) > 0.05 && { icon: 'army', label: 'Ordu giderini azalt', action: { kind: 'tab', tab: 'military' } },
          net < 0 && { icon: 'money', label: 'Gideri kıs ya da vergiyi artır', action: economy },
          net < 0 && Boolean(book) && bondBlock(state, me.id) === null && { icon: 'credit', label: 'Tahvil sat', action: finance },
          { icon: 'trade', label: 'Ticaret ortağı bul', action: { kind: 'tab', tab: 'diplomacy' } },
        ),
      };
    }
    case 'support': {
      const target = Math.max(0, Math.min(100, supportTarget(state, me.id)));
      const gap = target - me.support;
      return {
        ...base,
        heading: 'Halk neye bakıyor',
        lines: byWeight(supportReasons(state, me.id)).slice(0, MAX_LINES).filter((r) => Math.abs(r.amount) >= 0.5).map((r) => ({ label: r.label, text: signed(r.amount), good: r.amount > 0 })),
        outlook: Math.abs(gap) < 1 ? 'Yerinde duruyor.' : `Yavaşça ${Math.round(target)} düzeyine ${gap > 0 ? 'çıkıyor' : 'iniyor'}.`,
        remedies: pick(peace, cut, prices, lowerTax, jobs, social),
      };
    }
    case 'capital': {
      const [stab, cred] = [0.65 + 0.35 * (me.stability / 100), 0.65 + 0.35 * ((me.credibility ?? 75) / 100)];
      const full = 0.42 * difficultyOf(state).capitalRegenMult;
      const daily = full * stab * cred;
      const missing = 100 - (me.diplomaticCapital ?? 100);
      const line = (label: string, x: number): CauseLine => ({ label, text: `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(2).replace('.', ',')}`, good: x > 0 });
      return {
        ...base,
        heading: 'Her gün',
        lines: [line('Yenilenme', full), ...(stab < 0.995 ? [line('İstikrar eksiği', full * (stab - 1))] : []), ...(cred < 0.995 ? [line('İtibar eksiği', full * stab * (cred - 1))] : [])],
        outlook: missing < 1 ? 'Dolu: kullanmazsan artmaz.' : `Dokunmazsan ${Math.ceil(missing / daily)} günde dolar.`,
        remedies: pick(missing < 25 && { icon: 'relation', label: 'Harca: teklif götür', action: { kind: 'tab', tab: 'diplomacy' } }, me.stability < 60 && { icon: 'stability', label: 'İstikrarı yükselt', action: economy }, reward),
      };
    }
    case 'credibility': {
      const value = me.credibility ?? 75;
      return { ...base, lines: value < 70 ? [{ label: 'Zamanla toparlanma', text: 'yavaş', good: true }] : [], outlook: value < 70 ? 'Kendiliğinden yavaşça 70’e toparlanır.' : 'Anlaşma bozmak, savaş açmak ve para basmak düşürür.', remedies: pick(reward) };
    }
    case 'supply':
      return {
        ...base,
        heading: 'Kesilenler',
        lines: cuts.slice(0, MAX_LINES).map((good) => {
          const main = mainCut(state, me.id, good);
          return { label: GOODS[good].label, text: main ? (state.countries[main.seller]?.name ?? main.seller) : 'stok bitti', good: false };
        }),
        outlook: cuts.length === 0 ? 'Bütün mallar geliyor.' : '',
        remedies: pick(cut, { icon: 'supply', label: cuts.length > 0 ? 'Stokları gör' : 'Stok yap, kesintiye hazırlan', action: supply }),
      };
    case 'threat':
      return { ...base, outlook: enemy ? 'Savaş sürerken düşmez.' : 'Barışta her gün biraz düşer.', remedies: pick(peace) };
    case 'exhaustion':
      return { ...base, outlook: enemy ? 'Savaş sürdükçe artar.' : 'Barışta her gün azalır.', remedies: pick(peace) };
  }
}
