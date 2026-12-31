import { LANGS, setLanguage, type Dictionary, type Lang } from './index';

interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

/** Tarayıcı ve Android WebView kaydı. */
const getStore = (): KeyValueStore => ({
  get: (key) => localStorage.getItem(key),
  set: (key, value) => localStorage.setItem(key, value),
});

const KEY = 'kuresel-denge:lang';
const isLang = (x: unknown): x is Lang => LANGS.some((l) => l.id === x);

/** Kayıtlı dil; yoksa cihazın dili, o da yoksa İngilizce. */
export function preferredLang(store: KeyValueStore = getStore(), device: string = typeof navigator === 'undefined' ? 'tr' : navigator.language): Lang {
  try {
    const saved: unknown = JSON.parse(store.get(KEY) ?? 'null');
    if (isLang(saved)) return saved;
  } catch {
    // bozuk kayıt: cihazın dili
  }
  const own = device.toLowerCase().split(/[-_]/)[0];
  return isLang(own) ? own : own === 'in' ? 'id' : 'en'; // eski cihazlar Endonezceye 'in' der
}

export const saveLang = (lang: Lang, store: KeyValueStore = getStore()): void => void store.set(KEY, JSON.stringify(lang));

const FILES: Record<Exclude<Lang, 'tr'>, () => Promise<[{ default: Dictionary }, { default: Dictionary }]>> = {
  en: () => Promise.all([import('./en.json'), import('./countries.en.json')]),
  es: () => Promise.all([import('./es.json'), import('./countries.es.json')]),
  pt: () => Promise.all([import('./pt.json'), import('./countries.pt.json')]),
  fr: () => Promise.all([import('./fr.json'), import('./countries.fr.json')]),
  de: () => Promise.all([import('./de.json'), import('./countries.de.json')]),
  id: () => Promise.all([import('./id.json'), import('./countries.id.json')]),
};

/** Sözlüğü yükler; oyunun modülleri bundan sonra açılmalıdır (adlar yüklenirken bir kez okunur). */
export async function loadLanguage(lang: Lang): Promise<void> {
  if (lang === 'tr') return setLanguage('tr');
  const [words, countries] = await FILES[lang]();
  setLanguage(lang, words.default, countries.default);
}
