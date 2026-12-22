import { stepEconomy } from '../sim/economy';
import { isEnergyExporter } from '../sim/identity';
import { quality } from '../sim/military/forces';
import { dailyResearchPoints } from '../sim/tech/engine';
import type { Country, GameState, SpendingKey, StatKey } from '../sim/types';
import type { RingView } from '../ui/gauges';
import { formatDecimal } from '../ui/format';
import { supplyGauge, type Chip, type ConceptIcon } from './indicators';

export type Lever = 'tax' | SpendingKey;

const POINT = 0.01;
const MAX_CHIPS = 3;
const NOTHING = 1e-9; // kayan nokta gürültüsü

type Reading = Partial<Record<ConceptIcon, number>>;

const at = (c: Country, lever: Lever, value: number): Country => (lever === 'tax' ? { ...c, taxRate: value } : { ...c, spending: { ...c.spending, [lever]: value } });

/** Ayarın dokunabileceği değerlerin bugünkü günlük akışı: simülasyonun kendi adımından okunur, büyük olan iyidir. */
function read(c: Country): Reading {
  const { changes } = stepEconomy(c);
  const sum = (stat: StatKey) => (changes.find((x) => x.stat === stat)?.reasons ?? []).reduce((s, r) => (r.label === 'Sınır' ? s : s + r.amount), 0);
  return { stability: sum('stability'), growth: sum('gdp'), jobs: -sum('unemployment'), tech: dailyResearchPoints(c), army: quality(c) };
}

/** Ayar bir puan artarsa ne olur. Fazlası boşa giden harcamada "En çok" yazar. */
export function leverChips(c: Country, lever: Lever): Chip[] {
  const value = lever === 'tax' ? c.taxRate : c.spending[lever];
  const [now, more, none] = [value, value + POINT, 0].map((v) => read(at(c, lever, v)));
  const chips: Chip[] = lever === 'tax' ? [{ icon: 'money', text: '▲', tone: 'good' }] : [];
  for (const icon of ['stability', 'growth', 'jobs', 'tech', 'army'] as const) {
    const eps = NOTHING * Math.max(1, Math.abs(now[icon]!));
    const gain = more[icon]! - now[icon]!;
    if (gain > eps) chips.push({ icon, text: '▲', tone: 'good' });
    else if (gain < -eps) chips.push({ icon, text: '▼', tone: 'bad' });
    else if (now[icon]! - none[icon]! > eps) chips.push({ icon, text: 'En çok', tone: 'plain' });
  }
  return chips.slice(0, MAX_CHIPS);
}

/** Dünya enerji fiyatının ülkenin yıllık büyümesine etkisi (0–1). */
export const energyEffect = (c: Country, price: number): number => (isEnergyExporter(c) ? 0.04 : -0.015) * (price - 1);

export const NOTABLE_ENERGY = 0.0005;
const FULL_DEBT = 1.5;
const DEBT_LEVELS = { high: 0.75, critical: 1.1 };

export function debtRatio(c: Country): number {
  return c.gdp > 0 ? c.debt / c.gdp : 0;
}

export function debtWord(ratio: number): string {
  if (ratio >= DEBT_LEVELS.critical) return 'Kritik';
  if (ratio >= DEBT_LEVELS.high) return 'Yüksek';
  return ratio >= 0.4 ? 'Dengeli' : 'Sağlam';
}

/** Ekonomi panelinin üç halkası. */
export function economyGauges(state: GameState): { debt: RingView; energy: RingView; supply: RingView } {
  const me = state.countries[state.playerId!];
  const debt = debtRatio(me);
  const price = state.energyPrice ?? 1;
  const effect = energyEffect(me, price);
  return {
    debt: { fill: debt / FULL_DEBT, text: `%${Math.round(debt * 100)}`, tone: debt >= DEBT_LEVELS.critical ? 'bad' : debt >= DEBT_LEVELS.high ? 'mid' : 'good' },
    energy: { fill: (price - 0.5) / 1.5, text: `${formatDecimal(price)}×`, tone: effect > NOTABLE_ENERGY ? 'good' : effect < -NOTABLE_ENERGY ? 'bad' : 'mid' },
    supply: supplyGauge(state, me.id),
  };
}
