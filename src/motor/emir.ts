import { frontContext } from '../sim/military/aim';
import { skillOf } from '../sim/military/levels';
import { plantsOf } from '../sim/course';
// Cephe emirleri, savaş hesabı ve rakibin gücüne göre savaş puanı: ekranın gördüğü bütün sayılar buradan çıkar.
import { resolveCombat } from '../sim/military/combat';
import { bestFocus, CLASS_BRANCH, CLASS_IDS, CLASS_NAMES, classCounts, classPowers, effectOf, matchEdge, volley } from '../sim/military/arsenal';
import type { ClassId } from '../sim/types';
import { freeReserveForces, groupsOf } from '../sim/military/groups';
import { SAVAS_BUTCESI } from './kabine';
import { stepWear } from '../sim/military/wear';
import { branchPower, strength } from '../sim/military/forces';
import { nextRun, RECOIL, recoil, giveOrder, ORDER_EDGE, ORDER_IDS, orderFit, orderLeanings, type OrderCue, ORDERS, plannedOrder, repeats, ROUND_DAYS } from '../sim/military/orders';
import { countryLogistics } from '../sim/sru/logistics';
import { UNITS, manpowerTotal } from '../sim/military/units';
import { TERRAIN_DEFS } from '../sim/military/strategy';
import { UNIT_TYPES } from '../sim/types';
import { declareWar, defenceStake, warKindBetween } from '../sim/military/war';
import { joinersOf } from '../sim/diplomacy/reactions';
import { tx } from '../i18n';
import type { Forces, FrontOrder, GameState, UnitType, War, WarRound } from '../sim/types';

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
export const CASUS_BEDEL = 10, CASUS_ARTIS = 5;
/** Casusluğun diplomasi bedeli; İHA'sı 3. seviyede olan yarısını öder. */
export const casusBedel = (s: GameState, w: War | undefined, ben: string): number => Math.ceil((CASUS_BEDEL + CASUS_ARTIS * (w?.spies?.[ben] ?? 0)) * (s.countries[ben] && skillOf(s.countries[ben], 'drones', s.customModels) ? 0.5 : 1));

/** Rakibin gücü seninkinin kaç katıysa zafer o kadar değerlidir; zayıfa yenilmek de o kadar pahalıdır. */
const kat = (x: number, az: number, cok: number) => Math.max(az, Math.min(cok, x));
const bes = (n: number) => 5 * Math.round(n / 5);
export const zaferKat = (oran: number): number => kat(oran, 0.3, 2);
export const zaferPuan = (taban: number, oran: number): number => bes(taban * zaferKat(oran));
/** Günün emrini yenmenin puanı: denk ya da güçlü rakipte tam, zayıf rakipte gücü oranında, en az üçte biri. */
export const emirPuan = (taban: number, oran: number): number => bes(taban * kat(oran, 1 / 3, 1));
/** Savaşı ne kadar ilerletirsen zafer o kadar değerlidir: %35'te taban puanın beşte dördü, ordu çökünce beşte altısı. */
export const ilerlemeKat = (pay: number): number => 0.8 + (0.4 * (Math.min(100, Math.max(35, pay)) - 35)) / 65;
export const kayipPuan = (taban: number, oran: number): number => bes(taban * kat(1 / Math.max(oran, 0.01), 0.5, 1.5));
/** Rakibin gücünün benimkine oranı: savaş açılırken ne ise puan boyunca odur. */
export function gucOrani(s: GameState, ben: string, id: string, w?: War): number {
  if (w?.stake) { const [b, o] = w.attacker === ben ? [w.stake.a, w.stake.d] : [w.stake.d, w.stake.a]; return o / Math.max(1, b); }
  const b = s.countries[ben], o = s.countries[id];
  if (!b || !o) return 1;
  return defenceStake(s, id, joinersOf(s, ben, id).joins) / Math.max(1, strength(b, s.customModels)); // savaş açılırsa sayılacak olan
}

const SAVAS_KOL: UnitType[] = ['infantry', 'armor', 'air', 'drones'];
function paylar(f: Forces): Record<UnitType, number> {
  const p = (u: UnitType) => (f[u] ?? 0) * UNITS[u].powerPerUnit, t = Math.max(1, SAVAS_KOL.reduce((n, u) => n + p(u), 0));
  return { infantry: p('infantry') / t, armor: p('armor') / t, air: p('air') / t, navy: 0, drones: p('drones') / t };
}
/** Cephedeki kuvvetin sınıf sınıf gücü; donanma yalnız denizden ulaşılan ya da iki kıyısı olan savaşta sayılır. */
function siniflar(s: GameState, id: string, f: Forces, deniz: boolean) {
  const c = s.countries[id], P = Object.fromEntries(UNIT_TYPES.map((u) => [u, u === 'navy' && !deniz ? 0 : (branchPower(c, u, s.customModels) * Math.min(1, (f[u] ?? 0) / Math.max(1, c.forces[u])))])) as Record<UnitType, number>;
  return { kol: P, guc: classPowers(c, P), sayi: classCounts(c, f) };
}
const denizli = (s: GameState, ben: string, id: string) => (s.countries[ben].coastal && s.countries[id].coastal) || (s.wars[pairKey(ben, id)]?.kind ?? warKindBetween(s, ben, id)) === 'naval';

/** İki envanterin üstünlük farkı ve bu rakibe karşı en çok işe yarayacak araç sınıfı. */
function yapi(s: GameState, ben: string, id: string, benF: Forces, oF: Forces) {
  const b = paylar(benF), o = paylar(oF), dz = denizli(s, ben, id), B = siniflar(s, ben, benF, dz), O = siniflar(s, id, oF, dz);
  const fark = (g: typeof B.guc) => matchEdge(volley(g, O.guc, bestFocus(g, O.guc)), volley(O.guc, g, bestFocus(O.guc, g))), simdi = fark(B.guc), top = CLASS_IDS.reduce((n, k) => n + B.guc[k], 0);
  const L = CLASS_IDS.filter((k) => CLASS_BRANCH[k] !== 'navy').map((k) => ({ k, n: fark({ ...B.guc, [k]: B.guc[k] + 0.15 * top }) - simdi })).sort((x, y) => y.n - x.n);
  const yz = (p: Record<UnitType, number>) => SAVAS_KOL.map((u) => ({ id: u, pay: Math.round(p[u] * 100) }));
  return { ben: yz(b), o: yz(o), ustunluk: Math.round(simdi * 100), oneri: L[0].n > 0.005 ? CLASS_NAMES[L[0].k] : null };
}
/** Savaş envanteri: iki tarafın araçları, kimin kimi vurduğu, günde ne yitirdiği ve öncelikli hedef. */
export function envanter(s: GameState, ben: string, id: string) {
  const c = s.countries[ben], d = s.countries[id];
  if (!c || !d) return null;
  const w = s.wars[pairKey(ben, id)], a = !w || w.attacker === ben, b = w?.lastBreakdown, dz = denizli(s, ben, id);
  const B = siniflar(s, ben, b ? (a ? b.attackerBranches : b.defenderBranches) : benimKuvvet(s, ben, id, true), dz), O = siniflar(s, id, b ? (a ? b.defenderBranches : b.attackerBranches) : d.forces, dz);
  const secili = w?.focus?.[a ? 'a' : 'd'] ?? null, odak = secili ?? bestFocus(B.guc, O.guc), oOdak = w?.focus?.[a ? 'd' : 'a'] ?? bestFocus(O.guc, B.guc), benAtes = volley(B.guc, O.guc, odak), oAtes = volley(O.guc, B.guc, oOdak);
  const enCok = (f: (k: ClassId) => number) => { const L = CLASS_IDS.map((k) => ({ k, n: f(k) })).sort((x, y) => y.n - x.n)[0]; return L.n > 0 ? CLASS_NAMES[L.k] : ''; };
  const enCokId = (f: (k: ClassId) => number) => { const L = CLASS_IDS.map((k) => ({ k, n: f(k) })).sort((x, y) => y.n - x.n)[0]; return L.n > 0 ? L.k : ''; };
  const topG = Math.max(1, ...CLASS_IDS.flatMap((k) => [B.guc[k], O.guc[k]]));
  const yaz = (X: typeof B, ates: typeof benAtes, gelen: typeof benAtes, H: Partial<Record<ClassId, number>> | undefined) => CLASS_IDS.filter((k) => X.guc[k] > 0 && X.sayi[k] >= 0.5).map((k) => ({ id: k, pay: Math.round((X.guc[k] / topG) * 100), hedefId: enCokId((j) => ates.fire[k][j] * effectOf(k, j) ** 2), vuranId: enCokId((j) => gelen.fire[j][k] * effectOf(j, k) ** 2), kol: CLASS_BRANCH[k], ad: CLASS_NAMES[k], sayi: Math.round(X.sayi[k]), kayip: H ? Math.round((H[k] ?? 0) * ROUND_DAYS * ((H[k] ?? 0) * ROUND_DAYS < 10 ? 10 : 1)) / ((H[k] ?? 0) * ROUND_DAYS < 10 ? 10 : 1) : null, hedef: enCok((j) => ates.fire[k][j] * effectOf(k, j) ** 2), vuran: enCok((j) => gelen.fire[j][k] * effectOf(j, k) ** 2) }));
  return { savas: !!w, ben: yaz(B, benAtes, oAtes, a ? b?.attackerHits : b?.defenderHits), o: yaz(O, oAtes, benAtes, a ? b?.defenderHits : b?.attackerHits), odak, odakAd: odak ? CLASS_NAMES[odak] : '', oOdakAd: oOdak ? CLASS_NAMES[oOdak] : '', oto: !secili, ustunluk: Math.round(matchEdge(benAtes, oAtes) * 100) };
}
export const odakSec = (s: GameState, ben: string, id: string, k: ClassId | null): GameState => {
  const key = pairKey(ben, id), w = s.wars[key];
  if (!w) return s;
  const { [w.attacker === ben ? 'a' : 'd']: _eski, ...kalan } = w.focus ?? {};
  return { ...s, wars: { ...s.wars, [key]: { ...w, focus: k ? { ...kalan, [w.attacker === ben ? 'a' : 'd']: k } : kalan } } };
};
const benimKuvvet = (s: GameState, ben: string, id: string, hepsi: boolean): Forces => {
  const L = groupsOf(s, ben).filter((g) => g.assignedTo === id);
  const S = L.length ? L : hepsi ? groupsOf(s, ben) : [];
  if (!S.length) return s.countries[ben].forces;
  const t = { infantry: 0, armor: 0, air: 0, navy: 0, drones: 0 };
  for (const g of S) for (const u in t) t[u as UnitType] += g.forces[u as UnitType] ?? 0;
  return t;
};

/**
 * Savaş hesabı: motorun kendi kuralıyla bir sezon günü adım adım oynatılır. Emirler berabereyse, sen üstünsen ve rakip
 * üstünse cephe kaç puan kayar? Cephe o gün sınırı geçerse savunma payı da taraf değiştirir, bu yüzden tek adım çarpılmaz. Savaş yoksa bütün orduların cepheye gittiği, rakibin de gücünün %80'ini ayırdığı varsayılır;
 * kabine savaşın ilk günü savunma bütçesini artıracak ve yedeği orduya katacaksa (`kabine`) bunlar da hesaba girer.
 */
export function savasHesap(s: GameState, ben: string, id: string, kabine: { butce: boolean; yedek: boolean }) {
  const c = s.countries[ben], d = s.countries[id];
  if (!c || !d) return null;
  const k = pairKey(ben, id), var_ = s.wars[k];
  let t = s, ilan = s, bagli = 0;
  // Rakibin yanında savaşa girecekler de cephe açar: ordu, güçleri oranında bölünür
  const yaninda = var_ ? 0 : joinersOf(s, ben, id).joins.reduce((n, x) => n + strength(s.countries[x], s.customModels), 0), rakip = strength(d, s.customModels);
  const pay = rakip / Math.max(1, rakip + yaninda);
  const yon = var_ && var_.attacker !== ben ? -1 : 1, coktu = !!var_ && Math.abs(var_.control) >= 100; // cephenin sonuna varıldı: çatışma bitti, söz barış masasında
  if (var_ && !var_.lastBreakdown) { // savaş açıldı, ilk saati işlemedi: benim ordularım nerede duruyorsa orada sayılır, rakibin cepheye ayıracağı güç kestirilir
    t = { ...s, deployments: { ...s.deployments, [`${id}>${ben}`]: Math.max(s.deployments[`${id}>${ben}`] ?? 0, d.troops * 0.8) } };
    const G = groupsOf(s, ben).filter((g) => g.assignedTo === id), kara = G.find((g) => g.role !== 'fleet');
    if (kara) { // kabinenin ilk gün yapacakları burada da sayılır: ilandan önceki hesapla aynı sayı çıkar
      const y = kabine.yedek ? freeReserveForces(s, ben) : null, dolu = y ? { ...kara, forces: Object.fromEntries(Object.entries(kara.forces).map(([u, n]) => [u, n + Math.max(0, y[u as UnitType])])) as unknown as Forces } : kara;
      t = { ...t, countries: { ...t.countries, [ben]: { ...c, spending: { ...c.spending, military: kabine.butce ? Math.max(c.spending.military, SAVAS_BUTCESI) : c.spending.military } } }, armyGroups: (s.armyGroups ?? []).map((g) => (g.id === kara.id ? { ...g, forces: dolu.forces } : g)), deployments: { ...t.deployments, [`${ben}>${id}`]: Math.min(c.troops, G.reduce((n, g) => n + manpowerTotal((g === kara ? dolu : g).forces), 0)) } };
    }
  } else if (!var_) { // savaş yok: ilan kopyada işler, istikrar, ilişki ve duruş ilandan sonraki gibidir
    const cephem = new Set(Object.values(s.wars).flatMap((x) => (x.attacker === ben ? [x.defender] : x.defender === ben ? [x.attacker] : [])));
    ilan = declareWar(s, ben, id, false, true);
    let G = groupsOf(s, ben).filter((g) => !g.assignedTo || !cephem.has(g.assignedTo)); // başka cephede savaşan ordu buraya sayılmaz
    bagli = groupsOf(s, ben).length - G.length;
    if (!G.length && bagli) G = groupsOf(s, ben).map((g) => ({ ...g, forces: Object.fromEntries(Object.entries(g.forces).map(([u, n]) => [u, n / (cephem.size + 1)])) as unknown as Forces }));
    const y = freeReserveForces(s, ben), kara = G.find((g) => g.role !== 'fleet');
    if (kabine.yedek && kara) { // yedekler ilk gün bir kara ordusuna katılır
      const dolu = { ...kara, forces: Object.fromEntries(Object.entries(kara.forces).map(([u, n]) => [u, n + Math.max(0, y[u as UnitType])])) as unknown as Forces };
      G = G.map((g) => (g === kara ? dolu : g));
    }
    if (pay < 1) G = G.map((g) => ({ ...g, forces: Object.fromEntries(Object.entries(g.forces).map(([u, n]) => [u, n * pay])) as unknown as Forces }));
    const yeni = new Map(G.map((g) => [g.id, g])), butce = kabine.butce ? Math.max(c.spending.military, SAVAS_BUTCESI) : c.spending.military;
    const toplam = G.length ? G.reduce((n, g) => n + manpowerTotal(g.forces), 0) : c.troops * 0.7 * pay;
    t = { ...ilan, countries: { ...ilan.countries, [ben]: { ...ilan.countries[ben], spending: { ...c.spending, military: butce } } }, armyGroups: (s.armyGroups ?? []).map((g) => (yeni.has(g.id) ? { ...yeni.get(g.id)!, assignedTo: id } : g)), deployments: { ...ilan.deployments, [`${ben}>${id}`]: Math.min(c.troops, toplam), [`${id}>${ben}`]: Math.max(s.deployments[`${id}>${ben}`] ?? 0, d.troops * 0.8) } };
  }
  const w: War = var_ ?? ilan.wars[k] ?? { attacker: ben, defender: id, since: s.day, control: 0, kind: warKindBetween(s, ben, id), attackerStance: 'balanced', defenderStance: 'defense', attackerCasualties: 0, defenderCasualties: 0 };
  // Cephe tam sınırdayken günlük küçük oynamalar savunma payını taraf değiştirtmesin
  const sinirda = Math.abs(w.control) < 1 ? { ...w, control: 0 } : w;
  const ADIM = 8; // ilk sezon gününden sonrası daha uzun adımlarla kestirilir
  const cepheler = frontContext(t);
  const dene = (win: -1 | 0 | 1) => {
    const round: WarRound = { a: 'counter', d: 'counter', win: (win * yon) as -1 | 0 | 1, edge: ORDER_EDGE * win * yon, day: s.day, run: nextRun(var_, (win * yon) as -1 | 0 | 1) };
    let n: War | undefined = { ...sinirda, round }, b: War['lastBreakdown'] = coktu ? var_!.lastBreakdown : undefined, gun = 0, sure = 0;
    const ilk = n.control;
    let ulk = t.countries, ordu = t.armyGroups; // iki ordu da savaş boyunca yorulur
    for (let g = 0; n && n.control * yon < 100 && n.control * yon > -100 && g < ROUND_DAYS * 30; ) {
      const onceki: War = n, son: War | undefined = resolveCombat({ ...t, countries: ulk, armyGroups: ordu, wars: { [k]: onceki } }, cepheler).wars[k];
      if (!son?.lastBreakdown) break;
      b ??= son.lastBreakdown;
      const adim = g < ROUND_DAYS ? 2 : ADIM;
      n = { ...son, round, control: Math.max(-100, Math.min(100, onceki.control + son.lastBreakdown.dailyDelta * adim)) };
      g += adim;
      { const y = stepWear({ ...t, countries: ulk, armyGroups: ordu, wars: { [k]: { ...son, round } } }, adim, [ben, id]); ulk = y.countries; ordu = y.armyGroups; }
      if (g <= ROUND_DAYS) gun = (n.control - ilk) * yon;
      if (g >= ROUND_DAYS && gun <= 0.5) break; // bu gidişle ülke düşmez, sonrası sayılmaz
      if (n.control * yon >= 100) sure = Math.ceil(g / ROUND_DAYS);
    }
    return { b, gun: Math.round(gun * 10) / 10, sure };
  };
  const esit = dene(0), iyi = dene(1), kotu = dene(-1), b = esit.b, oran = gucOrani(s, ben, id, var_), L = countryLogistics(s, ben), O = countryLogistics(s, id);
  const bg = b ? (yon > 0 ? b.attackerPower : b.defenderPower) : 0, og = b ? (yon > 0 ? b.defenderPower : b.attackerPower) : 0;
  const kayip = (n: number, asker: number) => Math.round((n * ROUND_DAYS * 1000) / Math.max(1, asker)) / 10;
  return {
    oran: og > 0 ? Math.round((bg / og) * 100) / 100 : 9.99, esit: esit.gun, iyi: iyi.gun, kotu: kotu.gun,
    ben: bg, o: og, coktu, sure: coktu ? { iyi: 0, esit: 0 } : iyi.sure ? { iyi: iyi.sure, esit: esit.sure } : null,
    kayipBen: b ? kayip(yon > 0 ? b.attackerLoss : b.defenderLoss, c.troops) : 0, kayipO: b ? kayip(yon > 0 ? b.defenderLoss : b.attackerLoss, d.troops) : 0,
    cephane: Math.round(L.ammoDays), yakit: Math.round(L.fuelDays), cephaneO: Math.round(O.ammoDays), yakitO: Math.round(O.fuelDays),
    arazi: TERRAIN_DEFS[(var_ && var_.control * yon < 0 ? c : d).terrain].label, araziBonus: Math.round(TERRAIN_DEFS[(var_ && var_.control * yon < 0 ? c : d).terrain].defenseBonus * 100),
    yapi: yapi(s, ben, id, benimKuvvet(s, ben, id, true), d.forces), guc: oran, pay: Math.round(pay * 100), bagli,
  };
}

const NEDEN: Record<OrderCue, string> = {
  armor: tx('tankı çok'), air: tx('uçağı çok'), drones: tx('İHA’sı çok'), infantry: tx('piyadesi çok'), ahead: tx('cephede önde'), behind: tx('cephede geride'),
  supply: tx('ikmali az'), bold: tx('saldırgan yönetim'), calm: tx('temkinli yönetim'),
};
/** Bir log2 katkının oyuncuya gösterilen güç yüzdesi. */
const yuzde = (log: number) => Math.round((2 ** log - 1) * 100);
export const EMIR_FARK = yuzde(ORDER_EDGE);

export function emirGorunum(s: GameState, ben: string, id: string) {
  const k = pairKey(ben, id), w = s.wars[k];
  if (!w) return null;
  const a = w.attacker === ben, secili = w.next?.[a ? 'a' : 'd'] ?? null, r = w.round, casus = w.spied?.by === ben ? w.spied.order : null;
  const son = (w.past ?? []).slice(-5).map((x) => ({ ben: x[a ? 0 : 1], o: x[a ? 1 : 0] }));
  // Rakibin herkesçe görülen yatkınlığı: olasılıklar kurmayın kullandığı ağırlıklarla aynı yöndedir
  const L = orderLeanings(s, w, id), top = L.reduce((n, x) => n + Math.exp(3 * x.lean), 0);
  const egilim = L.map((x) => ({ id: x.order, pay: Math.round((Math.exp(3 * x.lean) / top) * 100), neden: x.cues.map((c) => NEDEN[c]) })).sort((x, y) => y.pay - x.pay);
  return {
    bitti: Math.abs(w.control) >= 100, egilim, secili, casus, casusBedel: casusBedel(s, w, ben), fark: EMIR_FARK,
    bugun: r ? { ben: a ? r.a : r.d, o: a ? r.d : r.a, sonuc: r.win * (a ? 1 : -1), toplam: yuzde(r.edge * (a ? 1 : -1)) } : null, son,
    kalan: ROUND_DAYS - (s.day % ROUND_DAYS), karsi: karsiHucum(s, ben, id),
    emirler: ORDER_IDS.map((o) => ({ id: o, ad: ORDERS[o].label, yener: [...ORDERS[o].beats], yenilir: ORDER_IDS.filter((x) => ORDERS[x].beats.includes(o)), uyum: yuzde(orderFit(s, w, ben, o)), tekrar: repeats(w, ben, o) })),
  };
}
/** Karşı hücum: gerideki taraf emri yenerse cephenin bir günde kaç puan döneceği. `bugun` günün açılmış emrine, yoksa sonraki emre bakar. */
export function karsiHucum(s: GameState, ben: string, id: string, bugun = false): { benim: boolean; n: number; gun: number } | null {
  const k = pairKey(ben, id), w = s.wars[k]; if (!w?.round || Math.abs(w.control) < RECOIL.from || Math.abs(w.control) >= 100) return null;
  // Cepheye yeni gönderilen ordu da sayılsın diye güçler şimdiki durumdan bulunur
  const b = bugun ? w.lastBreakdown : resolveCombat({ ...s, wars: { [k]: w } }, frontContext(s)).wars[k]?.lastBreakdown ?? w.lastBreakdown; if (!b) return null;
  const geride = w.control > 0 ? w.defender : w.attacker, onde = geride === w.attacker ? w.defender : w.attacker, win = geride === w.attacker ? 1 : -1;
  if (bugun && w.round?.win !== win) return null;
  const gun = bugun ? w.round!.run ?? 1 : nextRun(w, win), oran = Math.log2(Math.max(1, b.attackerPower) / Math.max(1, b.defenderPower)) * win;
  const n = Math.round(Math.min(Math.abs(w.control), recoil(Math.abs(w.control), gun, oran, plantsOf(s.countries[onde], 'supplyDepot'))) * 10) / 10;
  return n > 0 ? { benim: geride === ben, n, gun } : null;
}
export const emirAd = (o: FrontOrder): string => ORDERS[o].label;
export const emirVer = (s: GameState, ben: string, id: string, o: FrontOrder | null): GameState => giveOrder(s, pairKey(ben, id), ben, o);

/** Rakibin sonraki emrini öğrenir ve sabitler; bedelini çağıran öder. */
export function casusluk(s: GameState, ben: string, id: string): GameState {
  const k = pairKey(ben, id), o = plannedOrder(s, k, id);
  if (!o) return s;
  const n = giveOrder(s, k, id, o), w = n.wars[k];
  return { ...n, wars: { ...n.wars, [k]: { ...w, spied: { by: ben, order: o }, spies: { ...w.spies, [ben]: (w.spies?.[ben] ?? 0) + 1 } } } };
}
