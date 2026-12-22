/** Ülke kimliğinden sabit bir gün kaydırması: ülke listesi değişse de o ülkenin günü kaymaz. */
export function dayOffset(id: string, period: number): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % period;
  return h;
}
