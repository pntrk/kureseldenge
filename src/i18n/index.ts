/**
 * Çeviri çekirdeği. Kodda Türkçe metin yazılır ve anahtar görevi görür: tx('Ticaret'), tx`${ad} ile savaş başladı`.
 * Dil, oyunun modülleri yüklenmeden önce kurulur (boot.ts); değişince sayfa yeniden açılır.
 *
 * Sunucu (`neutral`) cümle üretmez: metin "şablon + değerler" olarak işaretli bir dizgeye yazılır, her oyuncunun
 * istemcisi `render` ile kendi dilinde açar.
 */
export type Lang = 'tr' | 'en' | 'es' | 'pt' | 'fr' | 'de' | 'id';
export const LANGS: readonly { id: Lang; name: string }[] = [
  { id: 'tr', name: 'Türkçe' },
  { id: 'en', name: 'English' },
  { id: 'es', name: 'Español' },
  { id: 'pt', name: 'Português (Brasil)' },
  { id: 'fr', name: 'Français' },
  { id: 'de', name: 'Deutsch' },
  { id: 'id', name: 'Bahasa Indonesia' },
];
const LOCALES: Record<Lang, string> = { tr: 'tr-TR', en: 'en-GB', es: 'es-ES', pt: 'pt-BR', fr: 'fr-FR', de: 'de-DE', id: 'id-ID' };

export type Dictionary = Readonly<Record<string, string>>;

const [OPEN, NEXT, CLOSE] = ['\u0001', '\u0002', '\u0003'];
const LOWER = '\u0004l';
const NUMBER = '\u0004n';
const COUNTRY = '\u0004c';

let lang: Lang = 'tr';
let dictionary: Dictionary | null = null;
let countries: Dictionary | null = null;
let neutral = false;

export function setLanguage(next: Lang, words: Dictionary | null = null, countryNames: Dictionary | null = null): void {
  lang = next;
  dictionary = words;
  countries = countryNames;
  neutral = false;
  reverse = null;
  shapes = null;
  origins.clear();
  found.clear();
}

/** Sunucu kipi: metinler dilsiz saklanır. */
export function setNeutral(on: boolean): void {
  neutral = on;
}

export const currentLang = (): Lang => lang;
export const locale = (): string => LOCALES[lang];

/** Cümleye giren sayı: kesirli olan dilin ayracıyla yazılır (1,6). */
const deger = (v: unknown): string => (typeof v === 'number' && Number.isFinite(v) && !Number.isInteger(v) ? num(v) : String(v));
/** Şablondaki {0}, {1} yerlerini ve {0|day|days} çoğul seçimlerini doldurur. */
function fill(template: string, args: readonly unknown[]): string {
  return template.replace(/\{(\d+)(?:\|([^|}]*)\|([^}]*))?\}/g, (_, i: string, one?: string, many?: string) => {
    const value = deger(args[Number(i)]);
    if (one === undefined) return value;
    return value.replace(/[^\d.,−-]/g, '') === '1' ? one : many!;
  });
}

/** Çevrilen cümlelerin aslı: metni çözen birkaç yer (kısa nedenler) Türkçesine bakar. */
const ORIGINS_LIMIT = 4000;
const origins = new Map<string, { key: string; args: readonly unknown[] }>();
let reverse: Map<string, string> | null = null;
const found = new Map<string, string>(); // çözülmüş satırlar

function remember(out: string, key: string, args: readonly unknown[]): string {
  if (origins.size >= ORIGINS_LIMIT) origins.delete(origins.keys().next().value!);
  origins.set(out, { key, args });
  return out;
}

/** Bu dilde yazılmış metnin Türkçe aslı; bilinmiyorsa kendisi. */
export function original(text: string): string {
  if (!dictionary) return text;
  const made = origins.get(text);
  if (made) return fill(made.key, made.args.map((a) => (typeof a === 'string' ? original(a) : a)));
  reverse ??= new Map(Object.entries(dictionary).map(([tr, own]) => [own, tr]));
  const known = reverse.get(text) ?? found.get(text);
  if (known !== undefined || !/\p{L}{2}/u.test(text)) return known ?? text;
  const out = unfill(text) ?? piecewise(text);
  if (found.size >= ORIGINS_LIMIT) found.delete(found.keys().next().value!);
  found.set(text, out);
  return out;
}

/** Şablonu bilinmeyen bileşik satır ("Deprem (Peru): istikrar -5, …"): parçaları tek tek çevrilir. */
function piecewise(text: string): string {
  const parts = text.split(/(\s?[,:;·—()]\s?)/);
  return parts.length < 2 ? text : parts.map((p) => original(p)).join('');
}

/** Yerleri doldurulmuş şablonlar: kayıttan ya da sunucudan gelen cümlenin aslını bulmak için. */
interface Shape {
  key: string;
  probe: string; // en uzun sabit parça: ucuz ilk eleme
  size: number;
  pattern: RegExp;
  holes: number[];
}
const HOLE = /\{(\d+)(?:\|([^|}]*)\|([^}]*))?\}/g;
const MIN_FIXED = 5;
let shapes: Shape[] | null = null;
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function shapeOf([key, own]: [string, string]): Shape | null {
  const fixed = own.replace(HOLE, '\n').split('\n');
  const size = fixed.join('').replace(/[^\p{L}]/gu, '').length;
  if (fixed.length < 2 || size < MIN_FIXED) return null;
  const holes: number[] = [];
  let [source, at] = ['', 0];
  for (const m of own.matchAll(HOLE)) {
    source += escape(own.slice(at, m.index));
    if (m[2] === undefined) holes.push(Number(m[1]));
    source += m[2] === undefined ? '(.*?)' : `(?:${escape(m[2])}|${escape(m[3])})`;
    at = m.index + m[0].length;
  }
  return { key, probe: fixed.reduce((a, b) => (b.length > a.length ? b : a)), size, pattern: new RegExp(`^${source}${escape(own.slice(at))}$`, 's'), holes };
}

function unfill(text: string): string | null {
  shapes ??= Object.entries(dictionary!).map(shapeOf).filter((s) => s !== null).sort((a, b) => b.size - a.size);
  for (const s of shapes) {
    if (!text.includes(s.probe)) continue;
    const m = text.match(s.pattern);
    if (!m) continue;
    const args: string[] = [];
    s.holes.forEach((hole, i) => (args[hole] = m[i + 1]));
    return fill(s.key, args.map(original));
  }
  return null;
}

const templates = new WeakMap<TemplateStringsArray, string>();

function keyOf(strings: TemplateStringsArray): string {
  let key = templates.get(strings);
  if (key === undefined) templates.set(strings, (key = strings.reduce((all, part, i) => all + (i > 0 ? `{${i - 1}}` : '') + part, '')));
  return key;
}

export function tx(text: string | TemplateStringsArray, ...args: unknown[]): string {
  if (typeof text === 'string') return neutral ? OPEN + text + CLOSE : (dictionary?.[text] ?? text);
  if (neutral) return OPEN + [keyOf(text), ...args].join(NEXT) + CLOSE;
  if (dictionary) return remember(fill(dictionary[keyOf(text)] ?? keyOf(text), args), keyOf(text), args);
  let out = text[0];
  for (let i = 0; i < args.length; i++) out += deger(args[i]) + text[i + 1];
  return out;
}

/** Cümle içinde küçük harfle geçen ad. */
export const lower = (text: string): string => (neutral ? OPEN + LOWER + NEXT + text + CLOSE : text.toLocaleLowerCase(locale()));
export const upper = (text: string): string => text.toLocaleUpperCase(locale());
/** İlk harfi büyütür. */
export const capital = (text: string): string => upper(text.charAt(0)) + text.slice(1);

type NumberOptions = Pick<Intl.NumberFormatOptions, 'minimumFractionDigits' | 'maximumFractionDigits'>;
const formats = new Map<string, Intl.NumberFormat>();

/** Dilin ayraçlarıyla sayı. */
export function num(value: number, options: NumberOptions = {}): string {
  const { minimumFractionDigits: min, maximumFractionDigits: max } = options;
  if (neutral) return OPEN + [NUMBER, value, min ?? '', max ?? ''].join(NEXT) + CLOSE;
  const key = `${lang}:${min}:${max}`;
  let format = formats.get(key);
  if (!format) formats.set(key, (format = new Intl.NumberFormat(locale(), options)));
  return format.format(value);
}

/** Ülkenin bu dildeki adı; `name` Türkçesidir. */
export const countryName = (id: string, name: string): string => (neutral ? OPEN + COUNTRY + NEXT + id + NEXT + name + CLOSE : (countries?.[id] ?? name));

/** Dilsiz metni okuyanın dilinde açar; işaretsiz metin aynen döner. */
export function render(text: string): string {
  if (!text.includes(OPEN)) return text;
  let at = 0;
  const read = (until: boolean): string[] => {
    const parts = [''];
    while (at < text.length) {
      const c = text[at++];
      if (c === OPEN) parts[parts.length - 1] += expand(read(true));
      else if (c === CLOSE && until) return parts;
      else if (c === NEXT && until) parts.push('');
      else parts[parts.length - 1] += c;
    }
    return parts;
  };
  return read(false).join('');
}

function expand([head, ...args]: string[]): string {
  if (head === LOWER) return lower(args[0]);
  if (head === COUNTRY) return countryName(args[0], args[1]);
  if (head === NUMBER) return num(Number(args[0]), { ...(args[1] ? { minimumFractionDigits: Number(args[1]) } : {}), ...(args[2] ? { maximumFractionDigits: Number(args[2]) } : {}) });
  return fill(dictionary?.[head] ?? head, args);
}

/** Sunucudan gelen durumdaki bütün metinleri açar. */
export function renderAll<T>(value: T): T {
  if (typeof value === 'string') return render(value) as T;
  if (Array.isArray(value)) return value.map(renderAll) as T;
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, renderAll(v)])) as T;
}
