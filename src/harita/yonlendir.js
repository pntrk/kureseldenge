// Haritada ordu yönlendirme: basılı tutunca ya da sağ tıkla açılan hızlı emirler, hedefe uzanan oklar ve cephe etiketine yapışma.
import { tx } from '../i18n';
import { bayrak } from './bayrak.js';
import { ik } from './ikon.js';

export const BASILI_MS = 420; // parmak bu kadar durursa hızlı emirler açılır
const YAPIS = 46; // cephe etiketine bu kadar yaklaşan hedef o cephe sayılır
const kac = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** Farenin ve parmağın ipuçları farklıdır. */
export const fareVar = () => matchMedia('(hover:hover) and (pointer:fine)').matches;

/** Cepheye bu orduların eklenmesiyle güç: zaten orada olan yeniden sayılmaz. */
export const eklenen = (O, id) => O.reduce((n, o) => n + (o.hedef === id ? 0 : o.guc), 0);

export function yonlendirKur(S) {
  const menu = document.createElement('div'), halka = document.createElement('div'), ok = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  menu.id = 'hizliMenu'; menu.hidden = true; menu.setAttribute('role', 'menu'); halka.id = 'basHalka'; halka.hidden = true; ok.id = 'emirOk'; ok.setAttribute('aria-hidden', 'true'); document.body.append(ok, halka, menu);
  let L = [], donus = null, kapatan = null; // menüyü kapatan dokunuş haritada başka iş yapmaz
  const acik = () => !menu.hidden;
  const kapat = () => { if (menu.hidden) return; menu.hidden = true; menu.innerHTML = ''; L = []; donus?.focus?.({ preventScroll: true }); donus = null; };
  menu.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const f = L[+b.dataset.i]?.f; donus = null; kapat(); f?.(); });
  menu.addEventListener('contextmenu', e => e.preventDefault());
  menu.addEventListener('keydown', e => { const y = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!y) return; e.preventDefault(); e.stopPropagation(); const B = [...menu.querySelectorAll('button:not(:disabled)')]; B[(B.indexOf(document.activeElement) + y + B.length) % B.length]?.focus(); });
  addEventListener('pointerdown', e => { kapatan = null; if (acik() && !menu.contains(e.target)) { kapat(); kapatan = e; } }, true); addEventListener('resize', kapat); addEventListener('blur', kapat);

  /** Satır: ad, alt, simge, ulke (bayrak), ana, engel, f. */
  function ac(x, y, { ad, alt = '', ulke = '', satir }) {
    L = satir.filter(Boolean); if (!L.length) return false;
    menu.innerHTML = `<div class="hm-bas">${ulke ? bayrak(ulke, 'br-tab') : ik('ordu')}<b>${kac(ad)}</b>${alt ? `<span>${kac(alt)}</span>` : ''}</div><div class="hm-l">${L.map((q, i) => `<button role="menuitem" data-i="${i}"${q.engel ? ' disabled' : ''} class="${q.ana ? 'hm-ana' : ''}">${q.ulke ? bayrak(q.ulke, 'br-tab') : ik(q.ik ?? 'ordu')}<span><b>${kac(q.ad)}</b>${q.engel || q.alt ? `<small>${kac(q.engel || q.alt)}</small>` : ''}</span>${q.tus && fareVar() ? `<kbd>${q.tus}</kbd>` : ''}</button>`).join('')}</div>`;
    menu.hidden = false; const w = menu.offsetWidth, h = menu.offsetHeight, W = innerWidth, H = innerHeight, parmak = !fareVar();
    // Parmağın altında kalmasın: telefonda üstte açılır, sığmazsa altta
    const X = Math.max(8, Math.min(W - w - 8, parmak ? x - w / 2 : x + 4)), ust = y - h - 22, Y = parmak ? (ust >= 8 ? ust : Math.min(H - h - 8, y + 26)) : Math.min(H - h - 8, y + 4);
    menu.style.transform = `translate(${Math.round(X)}px,${Math.round(Math.max(8, Y))}px)`; donus = document.activeElement; if (!parmak) menu.querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); return true;
  }

  /** Basılı tutarken parmağın çevresinde dolan halka. */
  const basla = (x, y) => { halka.hidden = false; halka.style.left = x + 'px'; halka.style.top = y + 'px'; halka.style.animation = 'none'; void halka.offsetWidth; halka.style.animation = ''; };
  const birak = () => { halka.hidden = true; };

  /** Ekran noktasının gösterdiği hedef: alttaki cephe kartı, haritadaki cephe etiketi ya da altındaki ülke. */
  function hedef(x, y) {
    const k = document.elementFromPoint(x, y)?.closest?.('#birlik [data-cephe]'); if (k) return { id: k.dataset.cephe, cephe: true, kart: k };
    const [X, Z] = S.zemin(x, y), id = S.sahipAt(X, Z), yurt = !!id && S.kok(id) === S.ben(); let en = null, m = YAPIS;
    for (const f of S.cepheler()) { if (!f.w.ben || !f.ekr || (yurt && !f.etG)) continue; const d = Math.hypot(f.ekr[0] - x, (f.ekr[1] + (f.etG ? 27 : 0) - y) * 1.3); if (d < m) { m = d; en = f; } }
    return en ? { id: en.w.a === S.ben() ? en.w.b : en.w.a, cephe: true, X, Z } : { id, X, Z };
  }
  /** Seçili her ordudan hedefe uzanan ok; hedeflenen cephe etiketi ve kartı parlar. */
  function oklar(B, x, y, tur, h) {
    ok.setAttribute('class', tur); ok.innerHTML = B.map(b => { const [a, c, on] = S.ekran(b.x, b.y, b.z), d = Math.hypot(x - a, y - c); if (!on || d < 26) return ''; const k = (d - 13) / d, X = a + (x - a) * k, Y = c + (y - c) * k, u = Math.atan2(y - c, x - a), q = (e, r) => `${(X - Math.cos(u + e) * r).toFixed(1)} ${(Y - Math.sin(u + e) * r).toFixed(1)}`; return `<path class="g" d="M${a.toFixed(1)} ${c.toFixed(1)}L${X.toFixed(1)} ${Y.toFixed(1)}"/><path d="M${a.toFixed(1)} ${c.toFixed(1)}L${X.toFixed(1)} ${Y.toFixed(1)}"/><path class="u" d="M${X.toFixed(1)} ${Y.toFixed(1)}L${q(.5, 15)}L${q(-.5, 15)}Z"/>`; }).join('') + `<circle cx="${x}" cy="${y}" r="11"/>`;
    isaret(h?.cephe ? h.id : '');
  }
  function isaret(id) { for (const f of S.cepheler()) f.et.classList.toggle('hedefte', !!id && f.w.ben && (f.w.a === id || f.w.b === id)); for (const k of document.querySelectorAll('#birlik [data-cephe]')) k.classList.toggle('hedefte', k.dataset.cephe === id); }
  const gizle = () => { if (ok.innerHTML) { ok.innerHTML = ''; isaret(''); } };
  return { kapatti: e => kapatan === e, ac, kapat, acik, basla, birak, hedef, oklar, gizle };
}
