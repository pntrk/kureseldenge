// Oyuncular arası savaş duyurusu ve bildirim özeti: önce motor ve sunucu derlenir, sonra node araclar/cevrim/ilan_dene.mjs
import { dunyaBaslat } from './motor/dunya.mjs'; import { isle } from './sunucu/sunucu.mjs';
let n = 0, h = 0; const T = (a, k) => { k ? n++ : (h++, console.log('HATA', a)); }, O = ['DEU', 'TUR'], d = dunyaBaslat(7, O), ist = [], ver = (u, ad, args) => { ist.push([ist.length + 1, d.adim, u, ad, args]); d.hamle(u, ad, args); };
const ilan = () => d.tazele('TUR').yiginakUyari().find((x) => x.id === 'DEU'), git = (k) => { const O_ = []; while (d.adim < k) { d.saat(); O_.push(...d.motor('TUR').olaylar()); } return O_; };
git(5); ver('DEU', 'savasAc', ['TUR']); T('ilk üç gün savaş duyurulamaz', !ilan()); git(74); d.motor('TUR').olaylar();
ver('DEU', 'savasAc', ['TUR']); let v = ilan(); T('duyuru hemen görünür', v?.ilan && v.kalan === 24); T('işler listesinde', d.tazele('TUR').isler().some((x) => x.ulke === 'DEU' && x.id.startsWith('yiginak')));
const L = git(75); T('olay bir kez', L.filter((o) => /DEU|Almanya/.test(o.ulke + o.metin) && /savaş ilan etti/.test(o.metin)).length === 1); T('ertesi saat yinelenmez', !git(77).some((o) => /savaş ilan etti/.test(o.metin)));
const SA = async (son) => { let is = { dunya: 1, tohum: 7, ilk: O, adim: 0, hedef: 24, veri: null, defter: [] }, r; while (is.adim < son) { is.hedef = Math.min(is.adim + 6, son); is.defter = ist.filter((x) => x[1] >= is.adim && x[1] < is.hedef); r = await isle(is); is.adim = r.p_adim; is.veri = r.p_veri; } return r; };
let r = await SA(78); T('özet: ilan ve saati', JSON.stringify(r.p_haber.TUR.y) === '[["DEU",98,1]]'); T('özet: Almanya için boş', !r.p_haber.DEU.y.length); r = await SA(10); T('özet: boşa düşen ilan yok', !r.p_haber.TUR.y.length && !r.p_haber.TUR.s.length);
git(100); T('savaş 24 saat sonra başlar', Object.keys(d.motor('TUR').s.wars).some((k) => k.includes('DEU') && k.includes('TUR')) && !ilan()); r = await SA(100); T('özet: savaş', r.p_haber.TUR.s.includes('DEU') && !r.p_haber.TUR.y.length);
console.log(n, 'doğru', h, 'hata'); process.exit(h ? 1 : 0);
