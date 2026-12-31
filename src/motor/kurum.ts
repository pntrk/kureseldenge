// BM Güvenlik Konseyi, gelişmiş finans/dış kredi/ortak tesisler ve yarı sezon karnesi köprüsü.
import { SEASON_STEPS } from '../sim/clock';
import { NON_MEMBERS } from '../data/un2025';
import { canAffordCapital, capitalCostFor, spendCapital } from '../sim/diplomacy/geopolitics';
import { bookOf, creditGrade, creditScore, interestRate, STANCES } from '../sim/finance/books';
import {
  askAmount,
  askBlock,
  askLoan,
  BOND,
  bondBlock,
  forgive,
  forgiveBlock,
  lend,
  lendBlock,
  loanAmount,
  openVenture,
  printBlock,
  printJump,
  printMoney,
  programBlock,
  repayAmount,
  repayBlock,
  repayDebt,
  sellBonds,
  setStance,
  settleLoan,
  stanceBlock,
  startProgram as startImfProgram,
  ventureBlock,
  ventureCost,
  ventureGood,
  ventureIncome,
} from '../sim/finance/moves';
import { START_DATE, type GameState, type GoodId, type MoneyStance, type UnKind, type UnVote, type YearEvent, type YearReport } from '../sim/types';
import { causeOf, openDraft, UN_KINDS, victimOf } from '../sim/un/agenda';
import { councilOf, draftOf, FIT_STABILITY, isCandidate, isPermanent, nextVacancy, unOf } from '../sim/un/council';
import { NEEDED, tally, voteOf } from '../sim/un/vote';
import { tx } from '../i18n';
import { readReport, unreadReport } from '../sim/yearbook';

export const BM_PUAN = 35;
const SEZON_YIL = SEASON_STEPS / 365; // yıllık getirinin bir sezondaki toplamı
export const TESIS_PUAN = 25;
export const YUKSELT_PUAN = 30;

export const PARA_POL_SECENEK: readonly { id: MoneyStance; ad: string; ozet: string }[] = [
  { id: 'loose', ad: STANCES.loose.name, ozet: tx('büyüme artar, enflasyon yükselir') },
  { id: 'neutral', ad: STANCES.neutral.name, ozet: tx('dengeli büyüme ve fiyatlar') },
  { id: 'tight', ad: STANCES.tight.name, ozet: tx('enflasyonu düşürür, büyüme yavaşlar') },
];

const MAL_AD: Record<GoodId, string> = {
  energy: tx('Enerji'),
  food: tx('Gıda'),
  industry: tx('Sanayi'),
  chips: tx('Çip ve teknoloji'),
};

const SONUC_AD: Record<'passed' | 'vetoed' | 'failed', string> = {
  passed: tx('Kabul edildi'),
  vetoed: tx('Veto edildi'),
  failed: tx('Reddedildi'),
};

const OY_AD: Record<UnVote, string> = {
  yes: tx('Evet'),
  no: tx('Hayır'),
  abstain: tx('Çekimser'),
};

// ---------- 1) Birleşmiş Milletler Güvenlik Konseyi ----------

export interface BmKulisAday {
  id: string;
  ad: string;
  oy: UnVote;
  oyAd: string;
  daimi: boolean;
}

export interface BmDurum {
  uyelik: 'daimi' | 'secilmis' | 'yok';
  uyelikAd: string;
  kalanUyelikGun: number;
  aday: boolean;
  adayEngel: string;
  sonrakiSecimKalan: number | null;
  tasariBedel: number;
  kulisBedel: number;
  tasari: {
    tur: UnKind;
    turAd: string;
    hedef: string;
    hedefAd: string;
    getiren: string;
    getirenAd: string;
    magdurAd: string;
    kalanGun: number;
    evet: number;
    hayir: number;
    cek: number;
    gereken: number;
    gecerMi: boolean;
    vetolar: string[];
    vetoIds: string[];
    magdur?: string;
    oyHakki: boolean;
    daimiMi: boolean;
    benimOy: UnVote | null;
    etkinOy: UnVote | null;
    kulisAdaylari: BmKulisAday[];
  } | null;
  gecmis: {
    gun: number;
    turAd: string;
    hedef: string;
    hedefAd: string;
    sonucAd: string;
    evet: number;
    hayir: number;
    vetolar: string[];
    vetoIds: string[];
  }[];
}

export function bmDurum(s: GameState, ben: string, adi: (id: string) => string): BmDurum {
  const un = unOf(s);
  const c = s.countries[ben];
  const daimi = isPermanent(ben);
  const secilmis = !daimi && ben in un.elected;
  const uyelik: BmDurum['uyelik'] = daimi ? 'daimi' : secilmis ? 'secilmis' : 'yok';
  const uyelikAd = daimi ? tx('Daimî üye (Veto)') : secilmis ? tx('Seçilmiş üye') : tx('Konsey üyesi değil');
  const kalanUyelikGun = secilmis ? Math.max(0, (un.elected[ben] ?? s.day) - s.day) : 0;
  const aday = isCandidate(s, un, ben);
  const bosluk = nextVacancy(s, ben);
  const sonrakiSecimKalan = bosluk !== null ? Math.max(0, bosluk - s.day) : null;

  let adayEngel = '';
  if (!c) adayEngel = tx('Ülke yok');
  else if (uyelik !== 'yok') adayEngel = tx('Zaten Konsey üyesisin');
  else if (aday) adayEngel = tx('Adaylığın kayıtlı');
  else if (NON_MEMBERS.has(ben)) adayEngel = tx('BM üyesi değil');
  else if (c.overlordId) adayEngel = tx('Uydu ülke aday olamaz');
  else if (c.stability < FIT_STABILITY) adayEngel = tx`İstikrar en az ${FIT_STABILITY} olmalı`;
  else if (bosluk === null) adayEngel = tx('Bölge grubunda açık koltuk yok');

  const d = draftOf(s);
  let tasari: BmDurum['tasari'] = null;
  if (d) {
    const t = tally(s, d);
    const uyeler = councilOf(s);
    const oyHakki = uyeler.includes(ben);
    const kulisAdaylari: BmKulisAday[] = uyeler
      .filter((m) => m !== ben && m !== d.target && m !== d.by && m !== d.victim && !(m in d.lobbied))
      .map((m) => {
        const oy = voteOf(s, d, m);
        return { id: m, ad: adi(m), oy, oyAd: OY_AD[oy], daimi: isPermanent(m) };
      })
      .sort((a, b) => Number(a.oy === 'abstain') - Number(b.oy === 'abstain') || Number(b.daimi) - Number(a.daimi))
      .reverse()
      .slice(0, 5);

    tasari = {
      tur: d.kind,
      turAd: UN_KINDS[d.kind],
      hedef: d.target,
      hedefAd: adi(d.target),
      getiren: d.by,
      getirenAd: adi(d.by),
      magdur: d.victim ?? undefined,
      magdurAd: d.victim ? adi(d.victim) : '',
      kalanGun: Math.max(0, d.voteDay - s.day),
      evet: t.yes.length,
      hayir: t.no.length,
      cek: t.abstain.length,
      gereken: NEEDED,
      gecerMi: t.passes,
      vetolar: t.vetoes.map(adi),
      vetoIds: t.vetoes,
      oyHakki,
      daimiMi: daimi,
      benimOy: d.myVote ?? null,
      etkinOy: oyHakki ? voteOf(s, d, ben) : null,
      kulisAdaylari,
    };
  }

  return {
    uyelik,
    uyelikAd,
    kalanUyelikGun,
    aday,
    adayEngel,
    sonrakiSecimKalan,
    tasariBedel: capitalCostFor(s, 'unRaise'),
    kulisBedel: capitalCostFor(s, 'unLobby'),
    tasari,
    gecmis: un.past.slice(0, 5).map((r) => ({
      gun: r.day,
      turAd: UN_KINDS[r.kind],
      hedef: r.target,
      hedefAd: adi(r.target),
      sonucAd: SONUC_AD[r.outcome],
      evet: r.yes,
      hayir: r.no,
      vetolar: r.vetoes.map(adi),
      vetoIds: r.vetoes,
    })),
  };
}

export function bmAdayOl(s: GameState, ben: string): { s: GameState; ok: boolean; neden?: string } {
  const durum = bmDurum(s, ben, (x) => x);
  if (durum.adayEngel) return { s, ok: false, neden: durum.adayEngel };
  const un = unOf(s);
  return { s: { ...s, un: { ...un, candidate: true } }, ok: true };
}

export function bmOyVer(s: GameState, ben: string, oy: UnVote): { s: GameState; ok: boolean; neden?: string } {
  const d = draftOf(s);
  if (!d) return { s, ok: false, neden: tx('Masada aktif tasarı yok') };
  if (!councilOf(s).includes(ben)) return { s, ok: false, neden: tx('Konsey üyesi değilsin') };
  const un = unOf(s);
  return { s: { ...s, un: { ...un, draft: { ...d, myVote: oy } } }, ok: true };
}

export function bmKulisYap(
  s: GameState,
  ben: string,
  uyeId: string,
  yon: 1 | -1,
): { s: GameState; ok: boolean; neden?: string } {
  const d = draftOf(s);
  if (!d) return { s, ok: false, neden: tx('Masada tasarı yok') };
  if (!councilOf(s).includes(uyeId) || uyeId === ben) return { s, ok: false, neden: tx('Geçersiz üye') };
  if (uyeId in d.lobbied) return { s, ok: false, neden: tx('Bu üyeye zaten kulis yapıldı') };
  const cap = canAffordCapital(s, ben, 'unLobby');
  if (!cap.ok) return { s, ok: false, neden: tx`${cap.cost} diplomasi gerek` };
  const next = spendCapital(s, ben, 'unLobby');
  const un = unOf(next);
  return {
    s: { ...next, un: { ...un, draft: { ...d, lobbied: { ...d.lobbied, [uyeId]: yon } } } },
    ok: true,
  };
}

export interface BmHedefSecenek {
  tur: UnKind;
  ad: string;
  bedel: number;
  olur: boolean;
  engel: string;
}

export function bmHedefSecenekleri(s: GameState, ben: string, hedefId: string): BmHedefSecenek[] {
  const c = s.countries[ben];
  const bedel = capitalCostFor(s, 'unRaise');
  const cap = canAffordCapital(s, ben, 'unRaise');
  const aktif = draftOf(s);
  const turler: UnKind[] = ['condemn', 'embargo', 'ceasefire'];

  return turler.map((tur) => {
    let engel = '';
    if (!c || !s.countries[hedefId]) engel = tx('Ülke yok');
    else if (NON_MEMBERS.has(ben)) engel = tx('BM üyesi değilsin');
    else if (c.overlordId) engel = tx('Uydu ülke tasarı getiremez');
    else if (aktif) engel = tx('Konsey masasında başka tasarı var');
    else if (!cap.ok) engel = tx`${bedel} diplomasi gerek`;
    else {
      const neden = causeOf(s, hedefId, tur);
      if (neden) engel = neden;
    }
    return { tur, ad: UN_KINDS[tur], bedel, olur: !engel, engel };
  });
}

export function bmTasariGetir(
  s: GameState,
  ben: string,
  hedefId: string,
  tur: UnKind,
): { s: GameState; ok: boolean; neden?: string } {
  const sec = bmHedefSecenekleri(s, ben, hedefId).find((x) => x.tur === tur);
  if (!sec || !sec.olur) return { s, ok: false, neden: sec?.engel || tx('Tasarı getirilemiyor') };
  const next = spendCapital(s, ben, 'unRaise');
  const opened = openDraft(next, ben, tur, hedefId, victimOf(next, hedefId));
  return { s: opened, ok: true };
}

// ---------- 2) Gelişmiş Finans, Dış Kredi ve Ortak Tesisler ----------

export interface FinansOzet {
  enflasyon: number;
  krediPuan: number;
  krediNotu: string;
  faizYuzde: number;
  paraPol: MoneyStance;
  paraPolEngel: string;
  imfVar: boolean;
  imfKalan: number;
  tahvil: { tutar: number; engel: string };
  borcOde: { tutar: number; engel: string };
  paraBas: { enflasyonArtis: number; engel: string };
  imf: { engel: string };
  verilenKrediler: { id: number; hedef: string; hedefAd: string; kalan: number; faiz: number; silEngel: string }[];
  alinanKrediler: { id: number; kimden: string; kimdenAd: string; kalan: number; faiz: number; kapatOlur: boolean }[];
  tesisler: { hedef: string; hedefAd: string; malAd: string; sezonGetiri: number }[];
}

export function finansOzet(
  s: GameState,
  ben: string,
  paraBirim: number,
  adi: (id: string) => string,
): FinansOzet | null {
  const c = s.countries[ben];
  const book = bookOf(s, ben);
  if (!c || !book || !s.finance) return null;
  const para = (x: number) => Math.max(1, Math.round(x / paraBirim));
  const skor = Math.round(creditScore(s, ben));

  return {
    enflasyon: Math.round(book.inflation * 10) / 10,
    krediPuan: skor,
    krediNotu: creditGrade(skor),
    faizYuzde: Math.round(interestRate(s, ben) * 1000) / 10,
    paraPol: book.stance,
    paraPolEngel: stanceBlock(s, ben) ?? '',
    imfVar: !!book.program,
    imfKalan: book.program ? Math.max(0, book.program.until - s.day) : 0,
    tahvil: { tutar: para(c.gdp * BOND.share), engel: bondBlock(s, ben) ?? '' },
    borcOde: { tutar: repayAmount(c) > 0 ? para(repayAmount(c)) : 0, engel: repayBlock(s, ben) ?? '' },
    paraBas: { enflasyonArtis: Math.round(printJump(s, ben)), engel: printBlock(s, ben) ?? '' },
    imf: { engel: programBlock(s, ben) ?? '' },
    verilenKrediler: s.finance.loans
      .filter((l) => l.from === ben)
      .map((l) => ({
        id: l.id,
        hedef: l.to,
        hedefAd: adi(l.to),
        kalan: para(l.left),
        faiz: Math.round(l.rate * 1000) / 10,
        silEngel: forgiveBlock(s, l.id) ?? '',
      })),
    alinanKrediler: s.finance.loans
      .filter((l) => l.to === ben)
      .map((l) => ({
        id: l.id,
        kimden: l.from,
        kimdenAd: adi(l.from),
        kalan: para(l.left),
        faiz: Math.round(l.rate * 1000) / 10,
        kapatOlur: c.treasury >= l.left,
      })),
    tesisler: s.finance.ventures
      .filter((v) => (v.by ?? ben) === ben && s.countries[v.to])
      .map((v) => ({
        hedef: v.to,
        hedefAd: adi(v.to),
        malAd: MAL_AD[v.good] ?? v.good,
        sezonGetiri: para(ventureIncome(s, v.cost, v.to, ben) * SEZON_YIL),
      })),
  };
}

export interface UlkeFinansBag {
  krediVer: { tutar: number; bedel: number; engel: string };
  krediIste: { tutar: number; bedel: number; engel: string };
  ortakTesis: { tutar: number; bedel: number; malAd: string; sezonGetiri: number; engel: string };
}

export function ulkeFinansBag(
  s: GameState,
  ben: string,
  hedefId: string,
  paraBirim: number,
): UlkeFinansBag | null {
  if (!s.finance || !s.countries[ben] || !s.countries[hedefId] || ben === hedefId) return null;
  const para = (x: number) => Math.max(1, Math.round(x / paraBirim));
  const vCost = ventureCost(s);
  const vGood = ventureGood(s, hedefId);
  return {
    krediVer: {
      tutar: para(loanAmount(s, ben, hedefId)),
      bedel: capitalCostFor(s, 'lend'),
      engel: lendBlock(s, hedefId) ?? '',
    },
    krediIste: {
      tutar: para(askAmount(s, hedefId)),
      bedel: capitalCostFor(s, 'askLoan'),
      engel: askBlock(s, hedefId) ?? '',
    },
    ortakTesis: {
      tutar: para(vCost),
      bedel: capitalCostFor(s, 'venture'),
      malAd: MAL_AD[vGood] ?? vGood,
      sezonGetiri: para(ventureIncome(s, vCost, hedefId, ben) * SEZON_YIL),
      engel: ventureBlock(s, hedefId) ?? '',
    },
  };
}

export const paraPolAyarla = (s: GameState, ben: string, stance: MoneyStance) => setStance(s, ben, stance);
export const tahvilSat = (s: GameState, ben: string) => sellBonds(s, ben);
export const borcOdeYap = (s: GameState, ben: string) => repayDebt(s, ben);
export const paraBasYap = (s: GameState, ben: string) => printMoney(s, ben);
export const imfBaslat = (s: GameState, ben: string) => startImfProgram(s, ben);
export const krediVerYap = (s: GameState, hedefId: string) => lend(s, hedefId);
export const krediIsteYap = (s: GameState, hedefId: string) => askLoan(s, hedefId);
export const krediAffetYap = (s: GameState, loanId: number) => forgive(s, loanId);
export const krediKapatYap = (s: GameState, loanId: number) => settleLoan(s, loanId);
export const tesisKurYap = (s: GameState, hedefId: string) => openVenture(s, hedefId);

// ---------- 3) Yarı sezon karnesi ----------

const START_MS = Date.parse(`${START_DATE}T00:00:00Z`);
const DAY_MS = 86_400_000;

export interface KarneRaporOzet {
  yil: number;
  not: string;
  puan: number;
  buyume: number;
  dunyaBuyume: number;
  siraOnce: number;
  siraSonra: number;
  istikrarFark: number;
  savasKazan: number;
  olaylar: string[];
}

export interface KarneDurum {
  okunmamis: KarneRaporOzet | null;
  canli: {
    yil: number;
    kalanGun: number;
    buyume: number;
    istikrar: number;
    anlasma: number;
  };
  raporlar: KarneRaporOzet[];
}

function olayMetin(e: YearEvent, adi: (id: string) => string): string {
  switch (e.kind) {
    case 'warBegan':
      return tx`${adi(e.id)}, ${adi(e.other)} ile savaşa girdi.`;
    case 'warEnded':
      return tx`${adi(e.id)} ile ${adi(e.other)} arasındaki savaş sona erdi.`;
    case 'warFought':
      return tx`${adi(e.id)} ve ${adi(e.other)} savaşıp barıştı.`;
    case 'annexed':
      return tx`${adi(e.id)}, ${adi(e.other)} ülkesini ilhak etti.`;
    case 'nuclear':
      return tx`${adi(e.id)} stratejik güç eşiğini aştı.`;
    case 'government':
      return tx`${adi(e.id)} ülkesinde hükümet değişti.`;
    case 'rise':
      return tx`${adi(e.id)} ekonomi sıralamasında ${e.by} basamak yükseldi.`;
  }
}

function raporCevir(r: YearReport, adi: (id: string) => string): KarneRaporOzet {
  return {
    yil: r.year,
    not: r.grade,
    puan: r.score,
    buyume: Math.round(r.me.growth * 1000) / 10,
    dunyaBuyume: Math.round(r.me.worldGrowth * 1000) / 10,
    siraOnce: r.me.rank[0],
    siraSonra: r.me.rank[1],
    istikrarFark: Math.round(r.me.stability[1] - r.me.stability[0]),
    savasKazan: r.me.won,
    olaylar: r.world.slice(0, 5).map((e) => olayMetin(e, adi)),
  };
}

export function karneOzet(s: GameState, ben: string, adi: (id: string) => string): KarneDurum {
  const c = s.countries[ben];
  const simdi = new Date(START_MS + s.day * DAY_MS);
  const yil = simdi.getUTCFullYear();
  const sonrakiYilBasi = Date.UTC(yil + 1, 0, 1);
  const kalanGun = Math.max(1, Math.ceil((sonrakiYilBasi - simdi.getTime()) / DAY_MS));
  const bazGdp = s.yearbook?.base?.gdp?.[ben] ?? c?.gdp ?? 1;
  const buyume = c && bazGdp > 0 ? Math.round(((c.gdp / bazGdp) - 1) * 1000) / 10 : 0;
  const anlasma = Object.values(s.treaties).filter((t) => t.a === ben || t.b === ben).length;
  const okunmamisHam = unreadReport(s);

  return {
    okunmamis: okunmamisHam ? raporCevir(okunmamisHam, adi) : null,
    canli: {
      yil,
      kalanGun,
      buyume,
      istikrar: Math.round(c?.stability ?? 0),
      anlasma,
    },
    raporlar: (s.yearbook?.reports ?? []).slice(0, 5).map((r) => raporCevir(r, adi)),
  };
}

export const karneOkundu = (s: GameState): GameState => readReport(s);
