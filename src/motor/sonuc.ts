// Bir seçimin sonucu: seçim kopya dünyada işletilir, öncesi ve sonrası okunur. Pencerede yazan da, sonradan kayda geçen de budur.
import { zaman } from '../sim/clock';
import { getRelation } from '../sim/diplomacy/relations';
import { EVENTS } from '../sim/events/catalog';
import { describeEffects, flowText } from '../sim/events/effectText';
import { supportStability } from '../sim/politics';
import type { EventKind, GameState } from '../sim/types';
import { num, tx } from '../i18n';

const PARA = 9e7;
export interface Deger { ad: string; once: number; sonra: number; iyi: boolean }
/** `son`: etkinin bittiği adım. */
export interface Suren { metin: string; son: number; iyi: boolean }
export interface Bekleyen { tur: EventKind; gun: number; ad: string; metin: string; oldu?: boolean }
export interface Sonuc { etki: Deger[]; suren: Suren[]; sonra: Bekleyen[]; savas: string[] }
export interface KararKaydi extends Sonuc { id: number; gun: number; ad: string; secim: string; ulke: string; puan: number }
export const KAYIT_EN = 12;

const yuvarla = (n: number) => Math.round(n);
/** `o` öncesi, `y` sonrası. `guc` ve `adi` motorun kendi ölçüsü ve dilidir. */
export function sonucOku(o: GameState, y: GameState, ben: string, adi: (id: string) => string, guc: (s: GameState, id: string) => number): Sonuc {
  const a = o.countries[ben], b = y.countries[ben], etki: Deger[] = [], suren: Suren[] = [], sonra: Bekleyen[] = [], savas: string[] = [];
  if (!a || !b) return { etki, suren, sonra, savas };
  const ek = (ad: string, x: number, z: number, cok = true) => { if (yuvarla(x) !== yuvarla(z)) etki.push({ ad, once: yuvarla(x), sonra: yuvarla(z), iyi: z > x === cok }); };
  ek(tx('Hazine'), a.treasury / PARA, b.treasury / PARA);
  ek(tx('Borç'), a.debt / PARA, b.debt / PARA, false);
  ek(tx('İstikrar'), a.stability, b.stability);
  ek(tx('Halk desteği'), a.support, b.support);
  ek(tx('İşsizlik'), a.unemployment, b.unemployment, false);
  ek(tx('Vergi'), a.taxRate * 100, b.taxRate * 100);
  ek(tx('Diplomasi'), a.diplomaticCapital ?? 0, b.diplomaticCapital ?? 0);
  ek(tx('Güç'), guc(o, ben), guc(y, ben));
  // İlişkiler: en çok değişen iki ülke adıyla, kalanı tek satırda sayılır
  const R = Object.keys(y.countries).filter((x) => x !== ben && o.countries[x]).map((x) => ({ x, p: getRelation(o, ben, x), q: getRelation(y, ben, x) })).filter((r) => yuvarla(r.p) !== yuvarla(r.q)).sort((p, q) => Math.abs(q.q - q.p) - Math.abs(p.q - p.p) || (p.x < q.x ? -1 : 1));
  for (const r of R.slice(0, 2)) ek(tx`${adi(r.x)} ilişkisi`, r.p, r.q);
  for (const k in y.wars) {
    const w = y.wars[k], eski = o.wars[k], ic = w.attacker === ben || w.defender === ben;
    if (!eski && ic) savas.push(w.attacker === ben ? tx`${adi(w.defender)} ile savaş başlar` : tx`${adi(w.attacker)} sana savaş ilan eder`);
    else if (eski && ic) { const t = w.attacker === ben ? 1 : -1; ek(tx('Cephe'), eski.control * t, w.control * t); }
  }
  for (const k in o.wars) if (!y.wars[k]) savas.push(tx`${adi(o.wars[k].attacker)} ile ${adi(o.wars[k].defender)} arasındaki savaş biter`);
  const eski = new Set(o.activeEvents);
  for (const e of y.activeEvents) {
    if (eski.has(e) || e.countryId !== ben) continue;
    const sure = zaman(Math.min(720, e.end) - y.day);
    if (e.income) suren.push({ metin: tx`${sure} boyunca günde ${flowText(e.income)} hazine`, son: e.end, iyi: e.income > 0 });
    if (e.stability) suren.push({ metin: tx`${sure} boyunca istikrar günde ${(e.stability > 0 ? '+' : '−') + num(Math.round(Math.abs(e.stability) * 240) / 10)}`, son: e.end, iyi: e.stability > 0 });
    if (e.support) { // halk desteği istikrarı besler: günlük karşılığı da yazılır
      const gun = (n: number) => supportStability({ ...b, support: n }).reduce((t, r) => t + r.amount, 0) * 24, f = Math.round((gun(b.support) - gun(b.support - e.support)) * 10) / 10;
      suren.push({ metin: tx`Destek ${sure} böyle kalır, istikrara günde ${(e.support > 0 ? '+' : '−') + num(Math.abs(f))}`, son: e.end, iyi: e.support > 0 });
    }
  }
  for (const k in y.truces ?? {}) if ((y.truces![k] ?? 0) > (o.truces?.[k] ?? 0) && k.split('|').includes(ben) && !o.wars[k]) suren.push({ metin: tx`${zaman(y.truces![k] - y.day)} boyunca ${adi(k.split('|').find((x) => x !== ben)!)} sana saldıramaz, sen de ona`, son: y.truces![k], iyi: true });
  const sira = new Set(o.scheduledEvents);
  for (const e of y.scheduledEvents) if (!sira.has(e) && e.countryId === ben) sonra.push({ tur: e.kind, gun: e.day, ad: EVENTS[e.kind].label, metin: describeEffects(EVENTS[e.kind].effects ?? [], b.gdp) });
  return { etki, suren, sonra, savas };
}
/** Günlüğe yazılan kısa özet: en çok iki değer. */
export const sonucKisa = (x: Sonuc): string => [...x.etki.slice(0, 2).map((e) => `${e.ad} ${num(e.once)} → ${num(e.sonra)}`), ...x.suren.slice(0, x.etki.length > 1 ? 0 : 1).map((e) => e.metin)].join(', ');
