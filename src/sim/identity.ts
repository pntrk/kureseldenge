import { REGIME_TABLE } from '../data/regimes';
import { RESOURCE_TABLE } from '../data/resources';
import type { Country, RegimeId, ResourceId } from './types';
import { tx } from '../i18n';

export const RESOURCE_LABELS: Record<ResourceId, string> = {
  oil: tx('Petrol'),
  gas: tx('Doğalgaz'),
  agriculture: tx('Tarım'),
  industry: tx('Sanayi'),
  tech: tx('Teknoloji'),
  tourism: tx('Turizm'),
};

export const REGIME_LABELS: Record<RegimeId, string> = {
  democracy: tx('Demokrasi'),
  hybrid: tx('Hibrit rejim'),
  authoritarian: tx('Otoriter rejim'),
};

export const INITIAL_SUPPORT = 55;

/** Ülkenin ana ihracatı: tablodan; yoksa nüfus, kişi başı gelir ve kıyıya göre tahmin. */
export function exportsFor(id: string, gdp: number, population: number, coastal: boolean): ResourceId[] {
  const known = RESOURCE_TABLE[id];
  if (known) return [...known];
  const perCapita = population > 0 ? gdp / population : 0;
  if (coastal && population < 1.5e6) return ['tourism'];
  if (perCapita >= 30_000) return ['industry', 'tech'];
  if (perCapita >= 8_000) return ['industry', 'agriculture'];
  return ['agriculture'];
}

export function regimeFor(id: string): RegimeId {
  return REGIME_TABLE[id] ?? 'hybrid';
}

/** Seçim aralığı (gün): demokraside 4 yıl, hibritte 5 yıl, otoriterde seçim yok. */
export function electionPeriod(regime: RegimeId): number | null {
  return regime === 'democracy' ? 1460 : regime === 'hybrid' ? 1825 : null;
}

/** İlk seçim günü: ülke kimliğinden sabit bir kaydırma (1..aralık); seçimler yıllara dağılır. */
export function firstElectionDay(id: string, regime: RegimeId): number | null {
  const period = electionPeriod(regime);
  if (period === null) return null;
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 131 + id.charCodeAt(i)) % 1_000_003;
  return 1 + (h % period);
}

/** Başlangıçta hükümetin kaç gündür iktidarda olduğu: kimlikten sabit, 0–4 yıl (yıpranma ülkeler arasında dağılır). */
export function initialGovSince(id: string): number {
  let h = 11;
  for (let i = 0; i < id.length; i++) h = (h * 137 + id.charCodeAt(i) * 7) % 1_000_033;
  return -(h % 1460);
}

export function hasResource(c: Pick<Country, 'exports'>, r: ResourceId): boolean {
  return c.exports.includes(r);
}

export function isEnergyExporter(c: Pick<Country, 'exports'>): boolean {
  return c.exports.includes('oil') || c.exports.includes('gas');
}
