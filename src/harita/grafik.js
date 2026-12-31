// Panellerin görsel dili: araç resimleri, kadran, iki yönlü çubuk, karşılaştırma çubuğu, güç ağı, füze sırası, teknoloji ağacı.
// Hepsi yalnız metin üretir; sayı her zaman şeklin yanında da yazar, renk tek başına bir şey anlatmaz.
const kis = (n, a, b) => Math.max(a, Math.min(b, n)), r1 = n => Math.round(n * 10) / 10;
export const RENKLER = { iyi: '#6ee7a0', orta: '#f5a642', kotu: '#ff6153', ben: '#4fd0c4', o: '#ee6a5c' };
/** Araç, tesis ve füze resimleri: public/birim, araclar/gorsel ile üretilir. */
export const resim = (ad, cls = '') => `<img class="rs ${cls}" src="./birim/${ad}.webp" alt="" decoding="sync" draggable="false">`;
export const ROL_RESIM = { assault: 'tank', mixed: 'infantry', defense: 'artillery', airWing: 'fighter', fleet: 'warship' };
export const KOL_RESIM = { infantry: 'infantry', armor: 'tank', air: 'fighter', navy: 'warship', drones: 'drone' };
export const FUZE_RESIM = { defense: 'airDefense', silo: 'missileSilo', airbase: 'havaUssu', supply: 'supplyDepot', facility: 'heavyIndustry', front: 'artillery' };

/** Yarım kadran: 0'dan `enb`ye. `esik` kritik değerler, `hedef` gideceği yer. */
export function kadran(v, { enb = 100, esik = [], hedef = null, renk = RENKLER.ben, yazi = '', ad = '', alt = '', cls = '' } = {}) {
  const p = x => kis(x / enb, 0, 1) * 100, nok = (x, r) => { const a = Math.PI * (1 - p(x) / 100); return [r1(60 + Math.cos(a) * r), r1(58 - Math.sin(a) * r)]; };
  const cen = x => { const [a, b] = nok(x, 39), [c, d] = nok(x, 53); return `<path d="M${a} ${b}L${c} ${d}" stroke="#0a2029" stroke-width="2.5"/>`; };
  const igne = hedef === null ? '' : (([a, b], [c, d]) => `<path d="M${a} ${b}L${c} ${d}" stroke="#f8f4e9" stroke-width="3" stroke-linecap="round"/>`)(nok(hedef, 37), nok(hedef, 56));
  return `<div class="kdr ${cls}"><div class="kdr-g"><svg viewBox="0 0 120 64" aria-hidden="true"><path d="M14 58A46 46 0 0 1 106 58" fill="none" stroke="#ffffff1f" stroke-width="10"/><path class="kdr-d" d="M14 58A46 46 0 0 1 106 58" fill="none" stroke="${renk}" stroke-width="10" pathLength="100" stroke-dasharray="${r1(p(v))} 200"/>${esik.map(cen).join('')}${igne}</svg><b>${yazi || v}</b></div>${ad ? `<span>${ad}</span>` : ''}${alt ? `<small>${alt}</small>` : ''}</div>`;
}
/** Ortadan iki yana: eksi sola kırmızı, artı sağa yeşil. */
export const sapma = (n, enb, iyi = n >= 0) => { const w = r1(kis(Math.abs(n) / Math.max(.001, enb), 0, 1) * 50); return `<span class="sap" aria-hidden="true"><i class="${iyi ? 'iyi' : 'kotu'}" style="${n < 0 ? `right:50%` : `left:50%`};width:${n ? Math.max(1.5, w) : 0}%"></i></span>`; };
/** İki tarafın gücü karşı karşıya. */
export const karsi = (a, b, cls = '') => { const t = Math.max(.001, a + b); return `<div class="kar ${cls}" aria-hidden="true"><i style="width:${r1(a / t * 100)}%"></i><u></u></div>`; };
/** n / m dolu göz. */
export const goz = (n, m, cls = '') => `<span class="goz ${cls}" aria-hidden="true">${Array.from({ length: m }, (_, i) => `<i class="${i < n ? 'd' : ''}"></i>`).join('')}</span>`;
/** Füze sırası: hazır olanlar dolu, sıradaki dolmakta. */
export const fuzeSira = (n, m, yuzde = 0, cls = '') => `<div class="fzs ${cls}" aria-hidden="true">${Array.from({ length: Math.min(16, m) }, (_, i) => `<i${i < n ? ' class="d"' : i === n && yuzde ? ` style="--y:${Math.round(yuzde)}%"` : ''}></i>`).join('')}</div>`;
/** Güç ağı: altı alanda iki ülke üst üste. `L`: [ad, ben, o]; `enb` dış halka. */
export function ag(L, enb, tek = false) {
  const n = L.length, X = 150, Y = 104, R = 72, nok = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [r1(X + Math.cos(a) * r), r1(Y + Math.sin(a) * r)]; };
  const cok = f => L.map((x, i) => nok(i, kis(f(x) / enb, .03, 1) * R).join(',')).join(' ');
  return `<svg class="ag" viewBox="0 0 300 214" aria-hidden="true">${[1, .66, .33].map(k => `<polygon points="${L.map((_, i) => nok(i, R * k).join(',')).join(' ')}" fill="${k === 1 ? '#ffffff08' : 'none'}" stroke="#ffffff${k === 1 ? '38' : '1c'}"/>`).join('')}${L.map((_, i) => { const [a, b] = nok(i, R); return `<path d="M${X} ${Y}L${a} ${b}" stroke="#ffffff1c"/>`; }).join('')}${tek ? '' : `<polygon points="${cok(x => x[2])}" fill="#ee6a5c33" stroke="#ee6a5c" stroke-width="2" stroke-linejoin="round"/>`}<polygon points="${cok(x => x[1])}" fill="#4fd0c43d" stroke="#4fd0c4" stroke-width="2.5" stroke-linejoin="round"/>${L.map((x, i) => { const [a, b] = nok(i, kis(x[1] / enb, .03, 1) * R); return `<circle cx="${a}" cy="${b}" r="3.2" fill="#4fd0c4"/>`; }).join('')}${L.map((x, i) => { const [a, b] = nok(i, R + 12), or = Math.abs(a - X) < 4 ? 'middle' : a > X ? 'start' : 'end', y = b + (b < Y - R ? -8 : b > Y + R ? 8 : -2); return `<text x="${a}" y="${y}" text-anchor="${or}"><tspan class="ag-a">${x[0]}</tspan><tspan x="${a}" dy="15" class="ag-n">${x[1]}</tspan>${tek ? '' : `<tspan class="ag-o" dx="5">${x[2]}</tspan>`}</text>`; }).join('')}</svg>`;
}
/** Teknoloji ağacı: her satır bir basamak; dal çizgileri önkoşuldan ona bağlı konulara iner. `T`: { id, kisa, tier, once[], durum, not }. */
export function agac(T, secili) {
  const S = [...new Set(T.map(t => t.tier))].sort(), yer = new Map(), H = 92, D = 62;
  const sat = S.map((s, i) => { const L = T.filter(t => t.tier === s); L.sort((a, b) => (yer.get(a.once.find(o => yer.has(o)))?.[0] ?? 0) - (yer.get(b.once.find(o => yer.has(o)))?.[0] ?? 0)); L.forEach((t, j) => yer.set(t.id, [(j + .5) / L.length * 100, i * H])); return L; });
  const yol = T.flatMap(t => t.once.filter(o => yer.has(o)).map(o => { const [a, b] = yer.get(o), [c, d] = yer.get(t.id), y0 = b + D, m = (y0 + d) / 2; return `<path class="${t.durum === 'var' || t.durum === 'surer' || t.durum === 'acik' ? 'ac' : ''}" vector-effect="non-scaling-stroke" d="M${r1(a)} ${y0}V${m}H${r1(c)}V${d}"/>`; })).join('');
  return `<div class="agac" style="height:${S.length * H - (H - D)}px"><svg viewBox="0 0 100 ${S.length * H - (H - D)}" preserveAspectRatio="none" aria-hidden="true">${yol}</svg>${sat.flat().map(t => { const [x, y] = yer.get(t.id), n = sat[S.indexOf(t.tier)].length; return `<button class="ag-t ${t.durum}${t.hedef ? ' hedefte' : ''}" style="left:${r1(x)}%;top:${y}px;width:calc(${n > 1 ? 100 / n : 62}% - 8px)" data-f="tekSec" data-a="${t.id}" aria-pressed="${t.id === secili}"><b>${t.kisa}</b><small>${t.not}</small></button>`; }).join('')}</div>`;
}
