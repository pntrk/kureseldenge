// Üç boyutlu birlik modelleri: hepsi kodla kurulur, +X yönüne bakar, boyu yaklaşık 1 birimdir.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const col = new T.Color();
function part(g, c, [x = 0, y = 0, z = 0] = [], [rx = 0, ry = 0, rz = 0] = [], s = [1, 1, 1]) {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(...s)));
  g.computeVertexNormals(); col.set(c); const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.toArray(a, i * 3);
  g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
}
const box = (w, h, d, c, p, r) => part(new T.BoxGeometry(w, h, d), c, p, r);
const cyl = (r1, r2, h, c, p, r, n = 10) => part(new T.CylinderGeometry(r1, r2, h, n), c, p, r);
const shape = pts => { const s = new T.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); return s; };
// Yandan kesiti (x,y) verilen gövde, z yönünde kalınlaşır
const side = (pts, w, c, z = 0, b = .015) => part(new T.ExtrudeGeometry(shape(pts), { depth: w - 2 * b, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 1 }), c, [0, 0, z - w / 2 + b]);
// Üstten kesiti (x,z) verilen gövde, yukarı kalınlaşır
const top = (pts, h, c, y = 0, b = .012, at = [0, 0]) => part(new T.ExtrudeGeometry(shape(pts), { depth: h - 2 * b, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 1 }), c, [at[0], y + h - b, at[1]], [Math.PI / 2, 0, 0]);
const Z = Math.PI / 2;
export const RENK = { TUR: { ana: '#f0402f', zirh: '#b9b57c', koyu: '#7f7d52' }, IRQ: { ana: '#3b82ff', zirh: '#e0c48c', koyu: '#a5875c' }, X: { ana: '#e8e2cf', zirh: '#8b99a3', koyu: '#5d6a73' } };

/** Birlik seviyesi modelde görünür: her seviye bir altın çubuk, 3 ve 5'te yeni donanım. */
const cubuk = (g, sv, x, y, en = .066, d = .03) => { for (let i = 0; i < sv; i++) g.push(box(d, .016, en * .66, '#ffcf4a', [x, y, (i - (sv - 1) / 2) * en])); };

function tank(k, sv = 1) {
  const g = [];
  for (const z of [-.235, .235]) {
    g.push(side([[-.46, .05], [-.38, 0], [.36, 0], [.48, .1], [.44, .165], [-.44, .165]], .15, '#2b2a26', z));
    for (let i = 0; i < 6; i++) g.push(cyl(.052, .052, .165, '#6d6b5c', [-.33 + i * .135, .058, z], [Z, 0, 0]));
    g.push(box(.78, .07, .02, k.zirh, [-.02, .15, z * 1.34])); g.push(box(.5, .06, .026, k.ana, [-.08, .152, z * 1.345]));
  }
  g.push(side([[-.47, .13], [.36, .1], [.5, .155], [.22, .235], [-.47, .235]], .42, k.zirh));
  g.push(box(.2, .02, .34, k.koyu, [-.35, .247, 0]));
  g.push(top([[-.27, -.15], [-.3, 0], [-.27, .15], [.1, .17], [.24, .07], [.24, -.07], [.1, -.17]], .13, k.zirh, .235, .02));
  g.push(box(.12, .1, .29, k.ana, [-.34, .3, 0]));
  g.push(cyl(.024, .028, .58, k.koyu, [.5, .305, 0], [0, 0, -Z])); g.push(cyl(.038, .038, .1, k.koyu, [.52, .305, 0], [0, 0, -Z])); g.push(cyl(.034, .034, .06, '#2b2a26', [.77, .305, 0], [0, 0, -Z]));
  g.push(cyl(.055, .06, .035, k.koyu, [-.07, .38, .07])); g.push(cyl(.035, .035, .06, '#2b2a26', [.05, .39, -.08]));
  g.push(part(new T.CircleGeometry(.115, 18), k.ana, [-.14, .368, -.05], [-Z, 0, 0]));
  g.push(cyl(.004, .004, .3, '#2b2a26', [-.26, .47, -.11], [0, 0, .15], 4));
  cubuk(g, sv, -.41, .264, .086, .046);
  if (sv > 1) for (const z of [-1, 1]) for (let i = 0; i < 3; i++) g.push(cyl(.014, .014, .06, '#2b2a26', [.06 - i * .035, .33, z * .165], [z * .9, 0, -.5], 6));
  if (sv > 2) { for (let i = 0; i < 4; i++) for (const z of [-.1, .1]) g.push(box(.075, .035, .15, k.koyu, [.41 - i * .085, .178 + i * .014, z], [0, 0, -.3])); for (const z of [-1, 1]) for (let i = 0; i < 4; i++) g.push(box(.15, .1, .03, k.koyu, [-.3 + i * .17, .17, z * .335])); for (const z of [-1, 1]) g.push(box(.17, .1, .04, k.koyu, [.15, .3, z * .12], [0, z * .75, 0])); }
  if (sv > 3) { g.push(cyl(.04, .05, .05, '#2b2a26', [-.12, .4, -.05]), box(.06, .05, .05, k.koyu, [-.12, .44, -.05]), cyl(.009, .009, .2, '#2b2a26', [-.02, .445, -.05], [0, 0, -Z], 6)); g.push(cyl(.031, .031, .3, k.zirh, [.46, .305, 0], [0, 0, -Z])); }
  if (sv > 4) { for (const z of [-1, 1]) g.push(box(.07, .06, .015, '#1c2a33', [.03, .385, z * .13], [z * .3, 0, 0]), box(.6, .014, .02, '#ffcf4a', [-.06, .205, z * .325])); g.push(cyl(.004, .004, .34, '#2b2a26', [-.26, .48, .11], [0, 0, .2], 4)); }
  return g;
}
function firlatici(k, sv = 1) {
  const g = [side([[-.46, .1], [.46, .1], [.46, .16], [-.46, .16]], .28, k.koyu)];
  for (const x of [-.36, -.2, -.04, .32]) for (const z of [-.15, .15]) g.push(cyl(.075, .075, .07, '#262521', [x, .075, z], [Z, 0, 0], 12), cyl(.035, .035, .074, '#77745f', [x, .075, z], [Z, 0, 0], 8));
  g.push(side([[.2, .15], [.49, .15], [.49, .25], [.42, .36], [.2, .36]], .3, k.zirh)); g.push(side([[.425, .27], [.482, .27], [.432, .345], [.425, .345]], .27, '#26343a', 0, 0)); g.push(box(.12, .012, .2, k.ana, [.3, .372, 0]));
  const R = [0, 0, .42], c = [-.16, .36, 0], at = (dx, dy, z) => [c[0] + dx * Math.cos(.42) - dy * Math.sin(.42), c[1] + dx * Math.sin(.42) + dy * Math.cos(.42), z];
  g.push(box(.56, .19, .32, k.zirh, c, R)); g.push(box(.1, .2, .33, k.ana, at(-.1, 0, 0), R));
  for (const z of [-.11, -.037, .037, .11]) for (const y of [-.05, .045]) g.push(cyl(.03, .03, .02, '#1b1a18', at(.283, y, z), [0, 0, .42 - Z], 8), part(new T.ConeGeometry(.022, .05, 6), '#e8e2cf', at(.31, y, z), [0, 0, .42 - Z]));
  g.push(cyl(.06, .08, .1, k.koyu, [-.16, .21, 0])); cubuk(g, sv, .22, .372, .052, .026);
  if (sv > 2) g.push(cyl(.012, .012, .2, '#2b2a26', [.1, .3, .1], [], 6), part(new T.SphereGeometry(.07, 10, 6, 0, Math.PI * 2, 0, Z), '#e8e2cf', [.1, .4, .1], [0, 0, -.9])); if (sv > 4) for (const z of [-.08, .08]) g.push(cyl(.035, .035, .52, '#e8e2cf', at(0, .13, z), [0, 0, .42 - Z], 8), part(new T.ConeGeometry(.035, .1, 8), '#d8322a', at(.31, .13, z), [0, 0, .42 - Z])); return g;
}
function jet(k, sv = 1) {
  const g = [], b = '#aab6bd', d = '#7b8891';
  g.push(cyl(.062, .075, .5, b, [-.08, 0, 0], [0, 0, -Z], 10)); g.push(part(new T.ConeGeometry(.062, .36, 10), b, [.35, 0, 0], [0, 0, -Z])); g.push(cyl(.075, .058, .12, d, [-.38, 0, 0], [0, 0, Z], 10));
  g.push(part(new T.SphereGeometry(.05, 10, 6), '#2b4654', [.2, .055, 0], [], [2.1, .9, .85]));
  for (const s of [-1, 1]) {
    g.push(top([[.16, .04 * s], [.02, .12 * s], [-.24, .46 * s], [-.33, .46 * s], [-.28, .04 * s]].sort(() => 0), .018, b, -.012, .004)); g.push(top([[-.2, .36 * s], [-.24, .46 * s], [-.33, .46 * s], [-.317, .36 * s]], .02, k.ana, -.013, .004));
    g.push(top([[-.32, .05 * s], [-.44, .22 * s], [-.5, .22 * s], [-.47, .05 * s]], .014, d, -.01, .003));
    g.push(side([[-.24, .03], [-.4, .2], [-.48, .2], [-.43, .03]], .014, d, .065 * s, .003)); g.push(side([[-.375, .165], [-.4, .2], [-.48, .2], [-.468, .165]], .018, k.ana, .065 * s, .003));
    g.push(box(.2, .05, .06, d, [.02, -.04, .085 * s])); g.push(cyl(.013, .013, .2, '#e8e2cf', [-.12, -.045, .28 * s], [0, 0, Z], 6)); g.push(part(new T.ConeGeometry(.013, .04, 6), k.ana, [0, -.045, .28 * s], [0, 0, -Z]));
  }
  g.push(cyl(.05, .035, .03, '#ff9a3c', [-.45, 0, 0], [0, 0, Z], 10)); cubuk(g, sv, -.2, .078, .03, .05); if (sv > 2) for (const s of [-1, 1]) g.push(cyl(.015, .015, .2, '#e8e2cf', [-.1, -.045, .18 * s], [0, 0, Z], 6), part(new T.ConeGeometry(.015, .05, 6), k.ana, [.02, -.045, .18 * s], [0, 0, -Z])); if (sv > 4) for (const s of [-1, 1]) g.push(top([[.17, .06 * s], [.14, .09 * s], [-.2, .44 * s], [-.23, .43 * s]], .008, '#ffcf4a', .004, .001)); return g;
}
function gemiGovde(pts, h, c, dip) { // alt kenarı içeri çekilmiş tekne
  const g = new T.ExtrudeGeometry(shape(pts), { depth: h, bevelEnabled: false }); g.rotateX(Z); g.translate(0, h, 0);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < h * .5) { p.setZ(i, p.getZ(i) * .62); p.setX(i, p.getX(i) * dip); } return part(g, c);
}
function firkateyn(k, sv = 1) {
  const o = [[-.5, -.085], [-.5, .085], [.18, .1], [.38, .05], [.55, 0], [.38, -.05], [.18, -.1]], g = [gemiGovde(o, .11, '#8d9aa3', .9)];
  g.push(top(o.map(([x, z]) => [x * .97, z * .9]), .012, '#5d5a50', .105, .002)); g.push(gemiGovde(o.map(([x, z]) => [x * .955, z * .87]), .03, k.ana, .98));
  g.push(top([[-.2, -.075], [-.2, .075], [.13, .075], [.19, .04], [.19, -.04], [.13, -.075]], .07, '#aab6bd', .11, .006)); g.push(top([[-.02, -.06], [-.02, .06], [.12, .06], [.16, .03], [.16, -.03], [.12, -.06]], .06, '#c3cdd2', .18, .006));
  g.push(box(.02, .02, .1, '#23333c', [.148, .215, 0])); g.push(part(new T.ConeGeometry(.045, .2, 4), '#8d9aa3', [.03, .33, 0])); g.push(cyl(.035, .035, .02, '#e8e2cf', [.03, .4, 0])); g.push(box(.015, .02, .11, '#5d6a73', [.03, .43, 0]));
  g.push(box(.1, .09, .09, '#8d9aa3', [-.13, .22, 0])); g.push(cyl(.025, .03, .05, '#3a4247', [-.13, .28, 0]));
  g.push(cyl(.035, .04, .045, '#aab6bd', [.33, .14, 0])); g.push(cyl(.008, .008, .13, '#3a4247', [.41, .15, 0], [0, 0, -Z], 6)); g.push(box(.07, .015, .07, '#5d6a73', [.25, .12, 0]));
  g.push(part(new T.RingGeometry(.045, .055, 18), '#fff', [-.37, .122, 0], [-Z, 0, 0])); g.push(box(.04, .003, .008, '#fff', [-.37, .121, 0])); g.push(cyl(.003, .003, .12, '#ddd', [-.49, .17, 0], [], 4)); g.push(box(.07, .045, .004, k.ana, [-.525, .21, 0])); cubuk(g, sv, -.27, .124, .028, .03);
  if (sv > 2) for (let i = 0; i < 3; i++) for (const z of [-.02, .02]) g.push(box(.022, .006, .026, '#2b3338', [.2 + i * .028, .122, z])); if (sv > 3) g.push(part(new T.SphereGeometry(.035, 10, 7), '#e8e2cf', [-.06, .25, 0]), cyl(.012, .012, .14, '#3a4247', [-.13, .28, .05], [0, 0, .7], 6)); if (sv > 4) g.push(box(.09, .03, .03, '#3a4247', [-.37, .15, 0]), box(.17, .004, .012, '#23333c', [-.36, .172, 0], [0, .5, 0]), box(.17, .004, .012, '#23333c', [-.36, .172, 0], [0, 2.07, 0]), box(.07, .012, .01, '#3a4247', [-.44, .155, 0])); return g;
}
function yuk(k) {
  const o = [[-.5, -.1], [-.5, .1], [.36, .1], [.5, .03], [.52, 0], [.5, -.03], [.36, -.1]], g = [gemiGovde(o, .12, '#9c3b2e', .94)]; g.push(top(o.map(([x, z]) => [x * .985, z * .96]), .015, '#394046', .115, .002));
  const C = ['#d9a441', '#3f7f8c', '#c2532f', '#e8e2cf', '#5d8a4c', '#7a5a8c']; let n = 0;
  for (let i = 0; i < 6; i++) for (let j = -1; j < 2; j++) for (let y = 0; y < 2 + ((i * 7 + j * 3 + 9) % 2); y++) g.push(box(.105, .042, .054, C[(n++ * 5 + i) % 6], [-.25 + i * .115, .15 + y * .044, j * .057]));
  g.push(box(.09, .19, .16, '#f0ebdc', [-.41, .22, 0])); g.push(box(.095, .025, .165, '#23333c', [-.405, .28, 0])); g.push(cyl(.02, .025, .08, '#c2532f', [-.44, .35, 0])); return g;
}
function petrol() {
  const g = [], c = '#3a3f3f'; g.push(top([[-.32, -.2], [-.32, .2], [.34, .2], [.34, -.2]], .03, '#8b7a58', 0, .004));
  for (const z of [-.09, .09]) { g.push(box(.03, .5, .03, c, [-.08, .26, z], [0, 0, -.2])); g.push(box(.03, .5, .03, c, [.08, .26, z], [0, 0, .2])); }
  g.push(box(.6, .045, .05, '#d8322a', [.02, .52, 0], [0, 0, .12])); g.push(side([[-.05, -.13], [.07, -.1], [.1, 0], [.07, .1], [-.05, .13]], .07, '#d8322a').translate(.33, .55, 0)); g.push(cyl(.006, .006, .42, '#ddd', [.38, .26, 0], [], 4)); g.push(cyl(.09, .09, .06, c, [-.24, .13, 0], [Z, 0, 0], 12)); g.push(box(.16, .1, .12, '#5d6a73', [-.24, .08, 0]));
  for (const [x, z] of [[-.2, .42], [.06, .46]]) g.push(cyl(.12, .12, .15, '#e8e2cf', [x, .075, z], [], 16), cyl(.122, .122, .03, '#d8322a', [x, .1, z], [], 16)); return g;
}
/** Cephe piyadesi: çok sayıda çizilir, o yüzden az yüzlü. Rengi örnek renginden gelir. */
function asker() { return [box(.2, .34, .12, '#e4e0d2', [0, .5, 0], [0, 0, -.12]), box(.13, .13, .13, '#f2ead8', [.05, .74, 0]), box(.19, .09, .19, '#c8c8bc', [.04, .81, 0]), box(.1, .36, .09, '#a9a796', [.07, .18, .07], [0, 0, .35]), box(.1, .36, .09, '#a9a796', [-.07, .18, -.07], [0, 0, -.4]), box(.46, .05, .05, '#2b2a26', [.22, .56, .05])]; }
/** Stratejik füze gövdesi. */
function roket() { const g = [cyl(.075, .075, .72, '#eceae0', [-.05, 0, 0], [0, 0, -Z], 10), part(new T.ConeGeometry(.075, .26, 10), '#d8322a', [.44, 0, 0], [0, 0, -Z]), cyl(.078, .078, .07, '#2b2a26', [.16, 0, 0], [0, 0, -Z], 10), cyl(.06, .08, .08, '#3a4247', [-.44, 0, 0], [0, 0, -Z], 10)]; for (let i = 0; i < 4; i++) { const a = i * Z; g.push(box(.2, .16, .014, '#d8322a', [-.36, Math.cos(a) * .12, Math.sin(a) * .12], [a, 0, 0])); } return g; }
/** Deniz ablukasının şamandırası. */
function samandira() { return [cyl(.2, .24, .16, '#d8322a', [0, .08, 0], [], 10), cyl(.1, .18, .2, '#f2ead8', [0, .26, 0], [], 8), cyl(.1, .1, .1, '#d8322a', [0, .4, 0], [], 8), part(new T.SphereGeometry(.07, 8, 6), '#ffd27a', [0, .5, 0])]; }
/** Cephe hedefleri: ikmal merkezi, hava üssü, sanayi bölgesi. */
function ikmal() { const g = [top([[-.5, -.38], [-.5, .38], [.5, .38], [.5, -.38]], .03, '#6f664f', 0, .004), side([[-.42, .03], [-.42, .16], [-.22, .3], [-.02, .16], [-.02, .03]], .5, '#b9b08a', -.05, .006)]; for (const [x, y, z, c] of [[.18, .1, -.2, '#8a7a4c'], [.36, .1, -.2, '#7a6a40'], [.27, .24, -.2, '#94855a'], [.18, .1, .02, '#5f7a5a'], [.36, .1, .02, '#6d8866']]) g.push(box(.16, .13, .17, c, [x, y, z])); for (const x of [.14, .27, .4]) g.push(cyl(.055, .055, .15, '#c2532f', [x, .1, .25], [], 10)); return g; }
function havaUssu() { const g = [top([[-.62, -.12], [-.62, .12], [.62, .12], [.62, -.12]], .025, '#3b4045', .004, .003), top([[-.4, -.42], [-.4, -.12], [.35, -.12], [.35, -.42]], .02, '#565c5f', 0, .003)]; for (let i = -4; i < 5; i++) g.push(box(.07, .004, .018, '#f2ead8', [i * .13, .032, 0])); for (const x of [-.27, .03]) g.push(cyl(.13, .13, .2, '#8f9a8c', [x, .02, -.34], [Z, 0, 0], 12)); g.push(cyl(.035, .05, .3, '#d9d2c0', [.3, .16, -.32], [], 8), cyl(.075, .06, .07, '#2b4654', [.3, .34, -.32], [], 8), cyl(.08, .08, .02, '#c2532f', [.3, .39, -.32], [], 8)); return g; }
function fabrika() { const g = [top([[-.5, -.36], [-.5, .36], [.5, .36], [.5, -.36]], .03, '#5f5c55', 0, .004)]; for (let i = 0; i < 3; i++) g.push(side([[-.02 + i * .17, .03], [-.02 + i * .17, .3], [.15 + i * .17, .2], [.15 + i * .17, .03]], .46, i % 2 ? '#a88a6a' : '#b8987a', .02, .004)); for (const [x, h] of [[-.2, .6], [-.34, .48]]) g.push(cyl(.04, .06, h, '#8c5a48', [x, h / 2 + .02, 0], [], 10), cyl(.043, .043, .05, '#f2ead8', [x, h - .05, 0], [], 10)); g.push(cyl(.09, .09, .16, '#8b99a3', [-.28, .1, .24], [], 12), cyl(.09, .09, .16, '#8b99a3', [-.28, .1, -.24], [], 12)); return g; }
const make = { ikmal, havaUssu, fabrika, tank, firlatici, jet, firkateyn, yuk, petrol, asker, roket, samandira }, cache = {};
export function model(ad, ulke = 'X', sv = 1) { const id = ad + ulke + (sv > 1 ? sv : ''); return cache[id] ??= (g => { g.computeBoundingSphere(); return g; })(mergeGeometries(make[ad](RENK[ulke], sv))); }
/** Panel resimlerini çizen araç da aynı parçaları kullanır (araclar/gorsel). */
export const parca = { box, cyl, side, top, part };
