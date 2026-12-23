import type { Reason } from '../sim/types';

const MAX_LENGTH = 24;

/** Simülasyonun tam engel cümleleri → karoya sığan kısa neden. Sıra önemlidir: ilk tutan kalıp kullanılır. */
const PATTERNS: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/^Yetersiz diplomatik sermaye \((\d+)\/(\d+)\)$/, (m) => `${Number(m[2]) - Number(m[1])} sermaye eksik`],
  [/^Diplomatik sermaye yetersiz \((\d+)\/(\d+)\)$/, (m) => `${Number(m[2]) - Number(m[1])} sermaye eksik`],
  [/açık tutuyor \((\d+) gün\)$/, (m) => `${m[1]} gün açık kalır`],
  [/^Savaş veya yaptırım engeli$/, 'savaş ya da yaptırım'],
  [/^(Yaptırım varken|Yaptırım engeli)/, 'yaptırım var'],
  [/^Önce ticaret/, 'önce ticaret'],
  [/^Önce ittifak veya askeri geçiş/, 'önce geçiş hakkı'],
  [/enerji ihracatçısı olmalı$/, 'enerji satıcısı yok'],
  [/ sınırı: .*\((\d+\/\d+)\)$/, (m) => `ortak sınırı ${m[1]}`],
  [/^Barış ateşkesi.*\((\d+) gün/, (m) => `ateşkes ${m[1]} gün`],
  [/^Silahsızlandırma.*\((\d+) gün/, (m) => `silahsızlık ${m[1]} gün`],
  [/(?:soğuması|süresi) \((\d+) gün|^Yeni nota için (\d+) gün|^Soğuma süresi \((\d+)/, (m) => `${m[1] ?? m[2] ?? m[3]} gün bekle`],
  [/^Ortak kara sınırı yok/, 'sınır ve deniz yok'],
  [/en az (\d+) savaş gemisi/i, (m) => `${m[1]} gemi gerekir`],
  [/teknolojisi yok$/, 'yeni teknoloji yok'],
  [/^(Zaten )?savaştasınız$/i, 'savaştasınız'],
  [/^İlişki en az (\d+) olmalı$/, (m) => `ilişki ${m[1]} gerekir`],
  [/^4\. nesil yalnız müttefike/, 'yalnız müttefike'],
  [/(iki ülkenin de kıyısı olmalı|^Kıyın yok|^Hedefin kıyısı yok)$/, 'kıyı gerekir'],
  [/^Satıcının savunma sanayii/, 'satıcı üretemiyor'],
  [/^İhracat için envanter/, 'envanter yetersiz'],
  [/^Alıcının hazinesi/, 'alıcının parası yok'],
  [/^Bu ülke sana yaptırım uygulamıyor$/, 'yaptırımı yok'],
  [/^Bağlı olduğun güc/, 'hamin olan ülke'],
  [/^(Zaten|Kendi) uydu devlet/, 'zaten uydun'],
  [/^Zaten .* uydusu$/, 'başkasının uydusu'],
  [/^Hedefin blok kotası dolu$/, 'blok kotası dolu'],
  [/^Donanman yetersiz/, 'donanman yetersiz'],
  [/^İlişki −50 altında/, 'ilişki −50 altı'],
];

const lower = (s: string) => s.charAt(0).toLocaleLowerCase('tr') + s.slice(1);

export function shortReason(label: string): string {
  for (const [pattern, to] of PATTERNS) {
    const m = label.match(pattern);
    if (m) return typeof to === 'string' ? to : to(m);
  }
  return label.length <= MAX_LENGTH ? lower(label) : `${lower(label).slice(0, MAX_LENGTH - 1).trimEnd()}…`;
}

/** Değerlendirmenin asıl engeli: puan taşımayan son neden, yoksa son neden. İlişki sıfırken de listededir ama engel değildir. */
export function lockReason(ev: { reasons: readonly Reason[] }): string {
  const known = ev.reasons.filter((r) => r.label !== 'İlişki');
  return (known.filter((r) => r.amount === 0).at(-1) ?? known.at(-1))?.label ?? 'Şimdi yapılamaz';
}

/** Güçlerin bir bakışta karşılaştırması: "½ sen", "denk", "2 kat". */
export function powerText(mine: number, theirs: number): string {
  const r = Math.max(theirs, 1) / Math.max(mine, 1);
  if (r >= 9.5) return 'çok güçlü';
  if (r >= 1.75) return `${Math.round(r)} kat`;
  if (r > 1.15) return '1,5 kat';
  if (r >= 0.87) return 'denk';
  if (r > 0.6) return '¾ sen';
  if (r > 0.42) return '½ sen';
  if (r > 0.29) return '⅓ sen';
  return r > 0.15 ? '¼ sen' : 'çok zayıf';
}
