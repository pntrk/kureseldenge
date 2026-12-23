import type { Country } from '../types';

/** Üretim ödeneği: savunma bütçesinin ordudan artan parası. */
export const fundOf = (c: Country): number => c.army?.fund ?? 0;
/** Sipariş ve modernizasyona harcanabilecek para. */
export const armsMoney = (c: Country): number => c.treasury + fundOf(c);

/** Bedeli önce ödenekten, kalanını hazineden öder. */
export function payForArms(c: Country, cost: number): Country {
  const fromFund = Math.min(fundOf(c), cost);
  const treasury = Math.max(0, c.treasury - (cost - fromFund));
  return fromFund > 0 ? { ...c, treasury, army: { ...c.army!, fund: c.army!.fund - fromFund } } : { ...c, treasury };
}
