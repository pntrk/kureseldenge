// Sunucudaki doğrulamanın girişi: supabase/functions/dogrula bu dosyanın derlenmiş halini kullanır.
import { dunyaAc, dunyaBaslat, oynat, SURUM, type DunyaAnlik } from './dunya';
import { dunyaOzeti, paketAc, paketle } from './ozet';
export interface Is { dunya: number; tohum: number; ilk: string[]; adim: number; hedef: number; veri: string | null; defter: [number, number, string, string, unknown[]][] }
export { SURUM };
export async function isle(is: Is) {
  const d = is.veri ? dunyaAc(await paketAc<DunyaAnlik>(is.veri)) : dunyaBaslat(is.tohum, is.ilk);
  oynat(d, is.defter.map(([sira, adim, ulke, ad, args]) => ({ sira, adim, ulke, ad, args })), is.hedef);
  return { p_dunya: is.dunya, p_adim: d.adim, p_veri: await paketle(d.disaAktar()), p_puan: d.puanlar(), p_ozet: dunyaOzeti(d) };
}
