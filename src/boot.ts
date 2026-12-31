// Açılış: önce dil yüklenir, sonra oyun (metinler modüller yüklenirken okunur).
import { currentLang, LANGS, tx, type Lang } from './i18n';
import { loadLanguage, preferredLang, saveLang } from './i18n/preference';

await loadLanguage(preferredLang()).catch(() => undefined); // sözlük yüklenemezse oyun Türkçe açılır
document.documentElement.lang = currentLang();
document.title = tx('Küresel Denge: Canlı Harita');

// index.html içindeki sabit yazılar
if (currentLang() !== 'tr') {
  const gez = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (gez.nextNode()) {
    const n = gez.currentNode as Text, metin = n.data.trim();
    if (metin && !n.parentElement?.closest('script,style')) n.data = n.data.replace(metin, () => tx(metin));
  }
  for (const e of document.querySelectorAll('[title],[aria-label],[placeholder]')) for (const a of ['title', 'aria-label', 'placeholder']) {
    const v = e.getAttribute(a);
    if (v) e.setAttribute(a, tx(v));
  }
}

const secim = document.getElementById('dilSec') as HTMLSelectElement | null;
if (secim) {
  for (const l of LANGS) secim.add(new Option(l.name, l.id, false, l.id === currentLang()));
  const kod = document.getElementById('dilKod'); if (kod) kod.textContent = currentLang().toUpperCase();
  secim.onchange = () => { saveLang(secim.value as Lang); location.reload(); };
}

// @ts-ignore: harita düz JavaScript
await import('./harita/sahne.js');
