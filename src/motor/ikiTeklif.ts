// İki teklif: araları kötü iki ülke aynı anda gelir. Birini kabul eden ötekini kaybeder. Biri puan ve hazine, öteki güç ve nüfuz verir.
import { respondToProposal } from '../sim/diplomacy/actions';
import { adjustRelation, getRelation, hasTreaty, isSanctioning, pairKey } from '../sim/diplomacy/relations';
import { TREATY_NAMES } from '../sim/diplomacy/treaties';
import { manpowerTotal } from '../sim/military/units';
import { diluted } from '../sim/military/elite';
import { isAtWar } from '../sim/military/war';
import { hash01 } from '../sim/personality';
import { tx } from '../i18n';
import { clamp, type GameState, type TreatyType, type UnitType } from '../sim/types';
import { anlasmaDegeri } from './ekonomi';
import { BOLGELER } from './bolge';
import { nufuz } from './nufuz';

export interface IkiTeklif { a: string; b: string; ta: TreatyType; tb: TreatyType; kol: UnitType; adet: number; ek: number }
export const IKILI_GUN = [60, 150, 288, 396, 492, 600] as const; // sezonun 3., 7., 13., 17., 21. ve 26. günü
const DARGIN = -20, BANA_ILISKI = -10; // ikisinin arası bundan kötü, benimle arası bundan iyi olmalı
const PESIN = 10, EK_PUAN = 20, EK_FARK = 15; // birinci teklifin peşin hazinesi, ek puanı ve puanda en az üstünlüğü
const SILAH_GUC = 9, SILAH_EN_AZ = 2; // ikinci teklifin birliklerinin hedeflenen gücü; bundan azını veren ülke ikinci teklif olamaz
const CEZA_TABAN = 10, CEZA_EN = 25;
const EKONOMI: readonly TreatyType[] = ['trade', 'investment', 'energyPact', 'researchPact'], GUVENLIK: readonly TreatyType[] = ['militaryAccess', 'intelSharing'];
const KOL: readonly UnitType[] = ['armor', 'infantry', 'drones'];
const BOLGEDE = new Set(BOLGELER.flatMap((b) => b.ulkeler));
const DISI = new Set(['CYN']); // KKTC bu yarışta taraf yapılmaz

export interface IkiliBaglam { ben: string; tohum: number; para: number; adi: (id: string) => string; birimGuc: (u: UnitType) => number; gucu: (s: GameState) => number; imzaPuan: (id: string, t: TreatyType) => number; kararPuan: (n: number) => number; kopan: (y: GameState) => { puan: number } }

/** Geri çevrilen ülkenin ilişkisinden düşecek: iki ülkenin arası ne kadar kötüyse o kadar çok. */
const ceza = (s: GameState, q: IkiTeklif) => Math.min(CEZA_EN, CEZA_TABAN + Math.round(Math.max(0, -getRelation(s, q.a, q.b)) / 8));
const dargin = (s: GameState, x: string, y: string) => getRelation(s, x, y) <= DARGIN || isAtWar(s, x, y) || isSanctioning(s, x, y) || isSanctioning(s, y, x);
const uygun = (s: GameState, ben: string, x: string) => !!s.countries[x] && x !== ben && !DISI.has(x) && !s.countries[x].overlordId && !isAtWar(s, ben, x) && !isSanctioning(s, x, ben) && !isSanctioning(s, ben, x) && getRelation(s, ben, x) >= BANA_ILISKI;
export const ikiliGecerli = (s: GameState, ben: string, q: IkiTeklif): boolean => uygun(s, ben, q.a) && uygun(s, ben, q.b) && !hasTreaty(s, ben, q.a, q.ta) && !hasTreaty(s, ben, q.b, q.tb);

const imzala = (s: GameState, ben: string, from: string, t: TreatyType): GameState => {
  const id = `ikili:${from}:${s.day}`;
  return respondToProposal({ ...s, incomingProposals: [...s.incomingProposals, { id, from, kind: 'treaty', treatyType: t, createdDay: s.day, expiresDay: s.day + 24, summary: TREATY_NAMES[t] }] }, id, true);
};
/** Reddedilenin ilişkisi, kabulün dünyadaki yankısı da içinde, tam `n` düşer. */
const kus = (o: GameState, s: GameState, ben: string, x: string, n: number): GameState => adjustRelation(s, ben, x, getRelation(o, ben, x) - n - getRelation(s, ben, x));

/** Seçimi uygular: 0 birinci teklif, 1 ikinci teklif, 2 ikisi de geri çevrilir. */
export function ikiliUygula(s: GameState, ben: string, q: IkiTeklif, i: number, para: number): GameState {
  const n = ceza(s, q);
  if (i === 2) { const y = Math.ceil(n / 2); return kus(s, kus(s, s, ben, q.a, y), ben, q.b, y); }
  const [kim, oteki] = i ? [q.b, q.a] : [q.a, q.b];
  let y = imzala(s, ben, kim, i ? q.tb : q.ta);
  const c = y.countries[ben], d = y.countries[kim];
  if (i) y = birlikVer(y, kim, ben, q.kol, q.adet);
  else y = { ...y, countries: { ...y.countries, [ben]: { ...c, treasury: c.treasury + PESIN * para }, [kim]: { ...d, treasury: d.treasury - PESIN * para } } };
  return kus(s, y, ben, oteki, n);
}

const guclenme = (s: GameState, b: Pick<IkiliBaglam, 'ben' | 'gucu'>, u: UnitType, n: number) => { const c = s.countries[b.ben], f = { ...c.forces, [u]: c.forces[u] + n }; return b.gucu({ ...s, countries: { ...s.countries, [b.ben]: { ...c, forces: f, troops: manpowerTotal(f), elite: u === 'infantry' ? diluted(c, n) : c.elite } } }) - b.gucu(s); };

/** Veren ülkenin `hedef` güç için yollayacağı en iyi kol; veren, o kolunun üçte birinden çoğunu yollamaz. */
export function enIyiKol(s: GameState, b: Pick<IkiliBaglam, 'ben' | 'birimGuc' | 'gucu'>, veren: string, hedef: number): { u: UnitType; adet: number; g: number } {
  const c = s.countries[b.ben];
  return KOL.map((u) => { const ham = Math.ceil(hedef / b.birimGuc(u)), kat = c.forces[u] > 0 ? clamp(hedef / Math.max(1, guclenme(s, b, u, ham)), 1, 3) : 1, adet = Math.min(Math.ceil(ham * kat), Math.floor(s.countries[veren].forces[u] / 3)); return { u, adet, g: adet > 0 && c.forces[u] > 0 ? guclenme(s, b, u, adet) : 0 }; }).sort((p, r) => r.g - p.g)[0];
}
/** Birlik el değiştirir: verenden çıkar, alana girer. */
export function birlikVer(s: GameState, veren: string, alan: string, kol: UnitType, adet: number): GameState {
  const c = s.countries[alan], d = s.countries[veren], f = { ...c.forces, [kol]: c.forces[kol] + adet }, g = { ...d.forces, [kol]: Math.max(0, d.forces[kol] - adet) };
  return { ...s, countries: { ...s.countries, [alan]: { ...c, forces: f, troops: manpowerTotal(f), elite: kol === 'infantry' ? diluted(c, adet) : c.elite }, [veren]: { ...d, forces: g, troops: manpowerTotal(g) } } };
}

/** O gün gelecek iki teklif: önce komşular ve seninle arası iyi olanlar; aynı çift ve son teklifi yapanlar yinelenmez. */
export function ikiliBul(s: GameState, b: IkiliBaglam, adaylar: readonly string[], gecmis: readonly string[]): IkiTeklif | null {
  const { ben } = b, yakin = new Set(s.neighbors[ben] ?? []), yorgun = new Set(gecmis.slice(-2).flatMap((k) => k.split('|')));
  const L = [...new Set([...yakin, ...adaylar])].filter((x) => uygun(s, ben, x) && !yorgun.has(x)).sort();
  const C: { x: string; y: string; n: number }[] = [];
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const x = L[i], y = L[j], k = pairKey(x, y); if (gecmis.includes(k) || !dargin(s, x, y)) continue;
    C.push({ x, y, n: getRelation(s, ben, x) + getRelation(s, ben, y) + 25 * (+yakin.has(x) + +yakin.has(y)) + 20 * +(BOLGEDE.has(x) || BOLGEDE.has(y)) + 30 * hash01(b.tohum, `ikili:${k}:${gecmis.length}`) });
  }
  const c = s.countries[ben];
  for (const { x, y } of C.sort((p, r) => r.n - p.n).slice(0, 12)) {
    // Bölge yarışındaki küçük ülke nüfuz getirir, ikinci teklif odur; değilse ekonomisi büyük olan parayı verir
    const zengin = BOLGEDE.has(x) !== BOLGEDE.has(y) ? (BOLGEDE.has(y) ? [x, y] : [y, x]) : s.countries[x].gdp >= s.countries[y].gdp ? [x, y] : [y, x];
    for (const [a, z] of [zengin, [zengin[1], zengin[0]]]) {
      const ta = EKONOMI.filter((t) => !hasTreaty(s, ben, a, t)).sort((p, r) => anlasmaDegeri(s, ben, a, r, b.para) - anlasmaDegeri(s, ben, a, p, b.para))[0];
      const tb = (getRelation(s, ben, z) >= 25 && !hasTreaty(s, ben, z, 'alliance') ? 'alliance' : GUVENLIK.find((t) => !hasTreaty(s, ben, z, t))) as TreatyType | undefined;
      // En çok gücü veren kol; veren ülke o kolunun üçte birinden çoğunu yollamaz
      const kol = enIyiKol(s, b, z, SILAH_GUC);
      if (!ta || !tb || kol.g < SILAH_EN_AZ || s.countries[a].treasury < 3 * PESIN * b.para) continue;
      const q: IkiTeklif = { a, b: z, ta, tb, kol: kol.u, adet: kol.adet, ek: Math.max(EK_PUAN, b.imzaPuan(z, tb) - b.imzaPuan(a, ta) + EK_FARK) };
      // Kural motorunun kabul etmeyeceği teklif gösterilmez
      if (hasTreaty(ikiliUygula(s, ben, q, 0, b.para), ben, a, ta) && hasTreaty(ikiliUygula(s, ben, q, 1, b.para), ben, z, tb)) return q;
    }
  }
  return null;
}

const isaretli = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
/** Pencerenin seçenekleri. Sayılar seçimin kopyada işletilmesinden çıkar. */
export function ikiliSecenek(s: GameState, b: IkiliBaglam, q: IkiTeklif) {
  const { ben, adi } = b, rel = (y: GameState, x: string) => Math.round(getRelation(y, ben, x)) - Math.round(getRelation(s, ben, x));
  return [0, 1, 2].map((i) => {
    const y = ikiliUygula(s, ben, q, i, b.para);
    if (i === 2) return { ad: tx('İkisini de geri çevir'), alt: tx`${adi(q.a)} ile ilişki ${isaretli(rel(y, q.a))}, ${adi(q.b)} ile ${isaretli(rel(y, q.b))}`, puan: 0, ek: 0, y };
    const [kim, oteki, t] = i ? [q.b, q.a, q.tb] : [q.a, q.b, q.ta], ek = i ? 0 : q.ek, puan = b.imzaPuan(kim, t) + b.kararPuan(ek) + b.kopan(y).puan;
    const k = Math.round(anlasmaDegeri(s, ben, kim, t, b.para) * 10) / 10, g = b.gucu(y) - b.gucu(s), nf = nufuz(y, ben, ben, kim) - nufuz(s, ben, ben, kim);
    const L = [puan ? tx`${isaretli(puan)} puan` : '', i ? '' : tx`+${PESIN} hazine`, k >= 0.1 ? tx`günde +${String(k).replace('.', ',')} hazine` : '', g ? tx`güç ${isaretli(g)}` : '', nf > 0 ? tx`nüfuz +${nf}` : ''].filter(Boolean).join(', ');
    return { ad: `${adi(kim)}: ${TREATY_NAMES[t]}`, alt: `${L}. ${tx`${adi(oteki)} ile ilişki ${isaretli(rel(y, oteki))}`}`, puan, ek, y };
  });
}
