// Sunucudaki doğrulamanın girişi: supabase/functions/dogrula bu dosyanın derlenmiş halini kullanır.
import { dunyaAc, dunyaBaslat, oynat, SURUM, type DunyaAnlik } from './dunya';
import { dunyaOzeti, paketAc, paketle } from './ozet';
export interface Is { dunya: number; tohum: number; ilk: string[]; adim: number; hedef: number; veri: string | null; defter: [number, number, string, string, unknown[]][] }
export { SURUM };
const SURE = 450; // ms
export async function isle(is: Is) {
  const d = is.veri ? dunyaAc(await paketAc<DunyaAnlik>(is.veri)) : dunyaBaslat(is.tohum, is.ilk);
  const L = is.defter.map(([sira, adim, ulke, ad, args]) => ({ sira, adim, ulke, ad, args })), t = performance.now();
  // Süre dolunca durur ve kaldığı saati yazar: ağır bir dünya da sunucunun işlem sınırına takılmaz
  do oynat(d, L, is.hedef, 1); while (d.adim < is.hedef && performance.now() - t < SURE);
  return { p_dunya: is.dunya, p_adim: d.adim, p_veri: await paketle(d.disaAktar()), p_puan: d.puanlar(), p_ozet: dunyaOzeti(d) };
}
