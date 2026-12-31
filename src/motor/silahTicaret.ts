// Silah ve teknoloji alışverişinin görünümü: kim aldı, kim sattı, ne ödendi, ne yolda. Yalnız okur, oyunu değiştirmez.
import { countryName } from '../i18n';
import { ARMS_DELIVERY_DAYS, ARMS_PACKAGES, armsDeliveryModel, armsPackagePrice, evaluateArmsBuy, evaluateArmsExport, TRADABLE_UNITS, type TradableUnit } from '../sim/diplomacy/arms';
import { getRelation, hasTreaty } from '../sim/diplomacy/relations';
import { modelDef } from '../sim/military/models';
import { contractRuns } from '../sim/military/strategy';
import { TECHS } from '../sim/tech/catalog';
import type { ArmsTrade, GameState, TechId, UnitType } from '../sim/types';

export interface SilahIs {
  yon: 'al' | 'sat'; // al: bize gelen, sat: bizden giden
  tur: ArmsTrade['kind'];
  kim: string; ad: string;
  kol?: UnitType;
  mal: string; // model ya da teknoloji adı; genel modelde boş
  adet: number;
  para: number;
  once: number; // kaç saat önce
  kalan: number; // teslime kalan saat, 0: geldi
}
export interface SilahOrtak { id: string; ad: string; al: number; sat: number; alN: number; satN: number }
export interface SilahTicaret {
  al: number; sat: number; alN: number; satN: number;
  destekAl: number; destekVer: number; // süren destek ödemeleri: günde gelen, günde giden
  ortaklar: SilahOrtak[];
  liste: SilahIs[];
  yabanci: { kol: UnitType; pay: number }[]; // ordudaki yabancı yapım silahın payı
  lisans: string[];
}

const ad = (s: GameState, id: string) => countryName(id, s.countries[id]?.name ?? id);
const malAdi = (s: GameState, t: ArmsTrade): string => {
  if (!t.item) return '';
  if (t.kind === 'tech' || t.kind === 'gift') return TECHS[t.item as TechId]?.name ?? t.item;
  const m = modelDef(t.item, s.customModels);
  return m && !m.generic ? m.name : '';
};

/** `ben` ülkesinin bütün alışverişi; `kim` verilirse yalnız onunla olanı. */
export function silahTicaret(s: GameState, ben: string, para: number, kim?: string): SilahTicaret {
  const T = (s.armsTrades ?? []).filter((t) => (t.buyer === ben || t.seller === ben) && s.countries[t.buyer] && s.countries[t.seller] && (!kim || t.buyer === kim || t.seller === kim));
  // Aynı modelden birkaç sipariş varsa son alınan en geç gelir: kuyruk sondan eşlenir
  const yolda = s.recruitment.filter((r) => r.countryId === ben && r.source === 'import').sort((a, b) => a.arrives - b.arrives), giden = new Map<string, typeof yolda>();
  const kalan = (t: ArmsTrade): number => {
    if (t.kind !== 'arms' || s.day >= t.day + ARMS_DELIVERY_DAYS) return 0;
    if (t.buyer !== ben) return Math.max(0, Math.ceil(t.day + ARMS_DELIVERY_DAYS - s.day));
    const k = t.item ?? '', L = giden.get(k) ?? giden.set(k, yolda.filter((r) => r.modelId === k)).get(k)!, r = L.pop();
    return r ? Math.max(0, Math.ceil(r.arrives - s.day)) : 0;
  };
  const O = new Map<string, SilahOrtak>(), top = { al: 0, sat: 0, alN: 0, satN: 0 }, liste: SilahIs[] = [];
  for (const t of [...T].reverse()) {
    const yon = t.buyer === ben ? 'al' : 'sat', o = yon === 'al' ? t.seller : t.buyer, n = Math.round(t.price / para);
    const x = O.get(o) ?? O.set(o, { id: o, ad: ad(s, o), al: 0, sat: 0, alN: 0, satN: 0 }).get(o)!;
    x[yon] += n; x[yon === 'al' ? 'alN' : 'satN']++; top[yon] += n; top[yon === 'al' ? 'alN' : 'satN']++;
    liste.push({ yon, tur: t.kind, kim: o, ad: ad(s, o), kol: t.unit, mal: malAdi(s, t), adet: t.count ?? 0, para: n, once: s.day - t.day, kalan: kalan(t) });
  }
  const yuv = (x: number) => Math.round((x * 2400) / para) / 100;
  let destekAl = 0, destekVer = 0;
  for (const r of s.contracts ?? []) if (contractRuns(s, r) && (!kim || r.payer === kim || r.receiver === kim)) { if (r.receiver === ben) destekAl += r.daily; else if (r.payer === ben) destekVer += r.daily; }
  const c = s.countries[ben], kol = new Map<UnitType, [number, number]>();
  for (const id in c?.inventory ?? {}) {
    const m = modelDef(id, s.customModels), n = c.inventory[id];
    if (!m || !n) continue;
    const k = kol.get(m.branch) ?? [0, 0]; k[1] += n;
    if (!m.generic && !m.origins.includes(ben) && !c.licenses?.includes(id) && (!kim || m.origins.includes(kim))) k[0] += n;
    kol.set(m.branch, k);
  }
  return {
    ...top, destekAl: yuv(destekAl), destekVer: yuv(destekVer),
    ortaklar: [...O.values()].sort((a, b) => b.al + b.sat - a.al - a.sat || b.alN + b.satN - a.alN - a.satN || (a.id < b.id ? -1 : 1)),
    liste,
    yabanci: TRADABLE_UNITS.map((k) => ({ kol: k as UnitType, pay: Math.round(((kol.get(k)?.[0] ?? 0) / Math.max(1, kol.get(k)?.[1] ?? 0)) * 100) })).filter((x) => x.pay > 0),
    lisans: (c?.licenses ?? []).map((m) => modelDef(m, s.customModels)?.name ?? m),
  };
}

/** Bir ülkenin silahını kimden aldığı ve kime sattığı, en büyüğünden. */
export function silahBagi(s: GameState, id: string): { kimden: { id: string; ad: string }[]; kime: { id: string; ad: string }[] } {
  const say = (f: (t: ArmsTrade) => string | null) => { const M = new Map<string, number>(); for (const t of s.armsTrades ?? []) { const o = f(t); if (o && s.countries[o]) M.set(o, (M.get(o) ?? 0) + t.price + 1); } return [...M].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 4).map(([x]) => ({ id: x, ad: ad(s, x) })); };
  return { kimden: say((t) => (t.buyer === id ? t.seller : null)), kime: say((t) => (t.seller === id ? t.buyer : null)) };
}

/** Dünyanın en çok silah ve teknoloji alıp satanları. */
export function silahDunya(s: GameState, para: number): { id: string; ad: string; al: number; sat: number }[] {
  const M = new Map<string, { al: number; sat: number }>(), ekle = (id: string, k: 'al' | 'sat', n: number) => { const x = M.get(id) ?? M.set(id, { al: 0, sat: 0 }).get(id)!; x[k] += n; };
  for (const t of s.armsTrades ?? []) { if (!t.price || !s.countries[t.buyer] || !s.countries[t.seller]) continue; const n = Math.round(t.price / para); ekle(t.buyer, 'al', n); ekle(t.seller, 'sat', n); }
  return [...M].map(([id, x]) => ({ id, ad: ad(s, id), ...x })).sort((a, b) => b.al + b.sat - a.al - a.sat || (a.id < b.id ? -1 : 1)).slice(0, 7);
}

/** Bugün hemen yapılabilecek alışverişler: en çok kazandıran satışlar ve en yeni silahı veren satıcılar; eşitlikte sana yakın olan önde. */
export function silahFirsat(s: GameState, ben: string, para: number): Record<'al' | 'sat', { id: string; ad: string; kol: TradableUnit; adet: number; mal: string; para: number }[]> {
  type Aday = { p: number; x: ReturnType<typeof satir> };
  const al: Aday[] = [], sat: Aday[] = [], me = s.countries[ben];
  const satir = (id: string, kol: TradableUnit, model: string, tutar: number) => { const m = modelDef(model, s.customModels); return { id, ad: ad(s, id), kol, adet: ARMS_PACKAGES[kol].count, mal: m && !m.generic ? m.name : '', para: Math.max(1, Math.round(tutar / para)) }; };
  for (const id in s.countries) {
    if (id === ben) continue;
    const c = s.countries[id], dost = hasTreaty(s, ben, id, 'alliance');
    let enS = null as Aday | null, enA = null as Aday | null;
    for (const kol of TRADABLE_UNITS) {
      if (evaluateArmsExport(s, ben, id, kol).accepted) { const m = armsDeliveryModel(me, kol, s.customModels, dost), t = armsPackagePrice(me, kol, s.customModels, m); if (!enS || t > enS.p) enS = { p: t, x: satir(id, kol, m, t) }; }
      const m = armsDeliveryModel(c, kol, s.customModels, dost), d = modelDef(m, s.customModels);
      if (d && !d.generic && !d.origins.includes(ben) && evaluateArmsBuy(s, ben, id, kol).accepted) { const t = armsPackagePrice(c, kol, s.customModels, m); if (!enA || d.generation > enA.p) enA = { p: d.generation, x: satir(id, kol, m, t) }; }
    }
    if (enS) sat.push(enS);
    if (enA) al.push(enA);
  }
  const sirala = (L: Aday[]) => L.sort((a, b) => b.p - a.p || getRelation(s, ben, b.x.id) - getRelation(s, ben, a.x.id) || (a.x.id < b.x.id ? -1 : 1)).slice(0, 3).map((y) => y.x);
  return { al: sirala(al), sat: sirala(sat) };
}
