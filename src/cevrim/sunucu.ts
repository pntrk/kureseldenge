// Sunucudaki doğrulamanın girişi: supabase/functions/dogrula bu dosyanın derlenmiş halini kullanır.
import { dunyaAc, dunyaBaslat, oynat, SURUM, type Dunya, type DunyaAnlik } from './dunya';
import { dunyaOzeti, paketAc, paketle } from './ozet';
export interface Is { dunya: number; tohum: number; ilk: string[]; adim: number; hedef: number; veri: string | null; defter: [number, number, string, string, unknown[]][] }
export { SURUM };
const SURE = 450; // ms
/** Telefon bildirimine yetecek kadar: sınırına yığılanlar (ve saldırı saati), savaşları, bekleyen teklifler. */
function haberi(d: Dunya, id: string) {
  const m = d.motor(id)!, s = m.s;
  return { y: m.yiginakUyari().map((x) => [x.id, s.day + x.kalan, x.ilan ? 1 : 0]), s: Object.values(s.wars).filter((w) => w.attacker === id || w.defender === id).map((w) => (w.attacker === id ? w.defender : w.attacker)), t: s.incomingProposals.map((p) => [p.id, p.from, p.kind]) };
}
export async function isle(is: Is) {
  const d = is.veri ? dunyaAc(await paketAc<DunyaAnlik>(is.veri)) : dunyaBaslat(is.tohum, is.ilk);
  const L = is.defter.map(([sira, adim, ulke, ad, args]) => ({ sira, adim, ulke, ad, args })), t = performance.now();
  // Süre dolunca durur ve kaldığı saati yazar: ağır bir dünya da sunucunun işlem sınırına takılmaz
  do oynat(d, L, is.hedef, 1); while (d.adim < is.hedef && performance.now() - t < SURE);
  const p_haber = Object.fromEntries(d.oyuncular().map((id) => [id, haberi(d, id)]));
  return { p_haber, p_lig: d.lig.sonuclar(), p_dunya: is.dunya, p_adim: d.adim, p_veri: await paketle(d.disaAktar()), p_puan: d.puanlar(), p_ozet: dunyaOzeti(d) };
}
