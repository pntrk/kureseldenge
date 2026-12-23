import { isUrgentOffer } from '../sim/diplomacy/offerPace';
import { ambitionOf } from '../sim/ambition/engine';
import { isExposed, measure } from '../sim/ambition/measure';
import { ambitionKnown } from '../sim/ambition/player';
import { getRelation, hasTreaty } from '../sim/diplomacy/relations';
import { evaluateProposal } from '../sim/diplomacy/treaties';
import { strength } from '../sim/military/forces';
import { programKnown, strikeBlock } from '../sim/nuclear/program';
import { isArmed } from '../sim/nuclear/shield';
import { bookOf, creditGrade, creditScore, deficitShare, inflationTarget, interestRate } from '../sim/finance/books';
import { programBlock, restructureBlock, stanceBlock } from '../sim/finance/moves';
import { holdsElections } from '../sim/elections/engine';
import { HELD_DAYS, promiseBlock } from '../sim/elections/player';
import { isAtWar, warsOf } from '../sim/military/war';
import { TECH_IDS } from '../sim/tech/catalog';
import { canStartResearch } from '../sim/tech/engine';
import { mainCut, SHORT_SUPPLY_DAYS, supplyAlert, supplyRisks } from '../sim/trade/view';
import type { GameState } from '../sim/types';
import { UN_KINDS } from '../sim/un/agenda';
import { victoryProgress } from '../sim/victory';
import { pollOf, promiseView } from './elections';
import { armyStrain } from './armyCost';
import { partWord, stoppedLines } from './parts';
import { councilCall } from './un';

export type AdviceSeverity = 'critical' | 'warning' | 'opportunity' | 'info';
export type AdviceTab = 'economy' | 'diplomacy' | 'military' | 'tech';
export type AdviceAction = { kind: 'tab'; tab: AdviceTab } | { kind: 'country'; id: string; aim?: true } | // aim: kart niyet görünümüyle açılır
  { kind: 'goals' } | { kind: 'council' } | { kind: 'elections' } | { kind: 'finance'; tab?: 'links' } | { kind: 'trade'; tab: 'supply' | 'straits' };

export interface Advice {
  id: string; // kart kimliği: aynı kimlik kümesinde kart yeniden kurulmaz
  severity: AdviceSeverity;
  title: string;
  text: string;
  action: AdviceAction;
}

const ORDER: Record<AdviceSeverity, number> = { critical: 0, warning: 1, opportunity: 2, info: 3 };
const LOSING_RATIO = 1.5;
const UNREST = 35;
const DEBT_LIMIT = 0.9;
const HOSTILE = -50;
const WARY = -25;
const ELECTION_DAYS = 90;
const PROMISE_DAYS = 120;
const FRIENDLY = 40;
const HIGH_INFLATION = 9;
const BAD_CREDIT = 40;
const MODEST_DEFICIT = 0.03; // ağır borç bile bundan küçük açıkla erir
const HEAVY_ARMY = 0.15;
const STRAINED_DEBT = 0.6;
const STRAINED_DEFICIT = 0.055;
const VICTORY_NEAR = 0.75;
const TRADE_TRIES = 5;

const num = (x: number) => Math.round(x).toLocaleString('tr-TR');
const ratioText = (x: number) => x.toLocaleString('tr-TR', { maximumFractionDigits: 1 });

/** Ülkenin savaştığı, hâlâ haritadaki ülkeler. */
export function enemiesOf(state: GameState, id: string): string[] {
  return [...new Set(warsOf(state, id).map((w) => (w.attacker === id ? w.defender : w.attacker)))].filter((x) => state.countries[x]);
}

/** Ticareti kabul edecek en büyük dost ekonomi. Sermaye eksiği karşı tarafın cevabı sayılmaz. */
function tradePartner(state: GameState, player: string, enemies: string[]): string | null {
  const friends = Object.keys(state.countries)
    .filter((id) => id !== player && !enemies.includes(id) && getRelation(state, player, id) >= FRIENDLY && !hasTreaty(state, player, id, 'trade'))
    .sort((a, b) => state.countries[b].gdp - state.countries[a].gdp || (a < b ? -1 : 1))
    .slice(0, TRADE_TRIES);
  if (friends.length === 0) return null;
  const able = { ...state, countries: { ...state.countries, [player]: { ...state.countries[player], diplomaticCapital: 100 } } };
  return friends.find((id) => evaluateProposal(able, player, id, 'trade').accepted) ?? null;
}

/** Oyuncuyu hedef aldığı bilinen ülke; ifşanın etkisi sürdükçe önlem alınmış sayılır. */
function aimedAtPlayer(state: GameState, player: string): Advice | null {
  for (const id in state.ambitions?.active) {
    const a = ambitionOf(state, id);
    if (a?.target !== player || (a.kind !== 'dominate' && a.kind !== 'contain') || isExposed(state, a) || isAtWar(state, player, id) || !ambitionKnown(state, id)) continue;
    const { name } = state.countries[id];
    const { detail } = measure(state, id, a);
    return {
      id: `aimed-${id}`,
      severity: 'warning',
      title: a.kind === 'dominate' ? 'Seni gözüne kestirdi' : 'Seni çevreliyor',
      text: `${name} ${a.kind === 'dominate' ? 'sana boyun eğdirmek' : 'komşularını yanına çekip seni yalnız bırakmak'} istiyor (${detail}). Niyetini dünyaya duyur, müttefik bul ya da sınırını güçlendir.`,
      action: { kind: 'country', id, aim: true },
    };
  }
  return null;
}

/** Kesilmeden önce uyarılacak tek zayıflık: önce tek satıcı, sonra riskli yol, sonra azalan stok. */
function supplyWeakness(state: GameState, player: string): Advice | null {
  const { reliance, low, route } = supplyRisks(state, player);
  if (reliance) {
    const { row, seller } = reliance;
    return {
      id: `reliance-${row.good}`,
      severity: 'warning',
      title: 'Tek satıcıya bağlısın',
      text: `${row.label} ihtiyacının %${num(seller.need * 100)} kadarı ${seller.name} ülkesinden geliyor ve aranız soğuk. Başka bir satıcıya yıldız ver, stok yap ya da yerli üretime başla.`,
      action: { kind: 'trade', tab: 'supply' },
    };
  }
  if (route) {
    return {
      id: `route-${route.row.good}`,
      severity: 'warning',
      title: 'Riskli yol',
      text: `${route.row.label} ihtiyacının %${num(route.need * 100)} kadarı riskli bir yoldan geliyor (${route.note}). Yolu farklı bir satıcıya yıldız ver ya da stok yap.`,
      action: { kind: 'trade', tab: route.strait ? 'straits' : 'supply' },
    };
  }
  if (!low) return null;
  return {
    id: `lowstock-${low.good}`,
    severity: 'warning',
    title: 'Stok azaldı',
    text: `${low.label} stoku ${num(low.stock)} güne indi ve satıcılarından biri riskli. Yeni bir kesintide çabuk biter.`,
    action: { kind: 'trade', tab: 'supply' },
  };
}

/** Oyuncunun durumundan, önem sırasıyla en fazla `max` öneri çıkarır (saf; durumu değiştirmez). */
export function adviseFor(state: GameState, max = 3): Advice[] {
  const player = state.playerId;
  const me = player ? state.countries[player] : undefined;
  if (!player || !me) return [];
  const out: Advice[] = [];
  const myStrength = strength(me, state.customModels);

  // Kritik: kaybedilen savaş
  const enemies = enemiesOf(state, player);
  if (enemies.length > 0) {
    const enemyStrength = enemies.reduce((s, id) => s + strength(state.countries[id], state.customModels), 0);
    const ratio = enemyStrength / Math.max(myStrength, 1);
    if (ratio >= LOSING_RATIO) {
      out.push({
        id: 'war-losing',
        severity: 'critical',
        title: 'Savaş aleyhine dönüyor',
        text: `Düşmanlarının toplam gücü seninkinin ${ratioText(ratio)} katı. Asker topla, müttefik ara ya da barış iste.`,
        action: { kind: 'tab', tab: 'military' },
      });
    }
  }
  // Kritik: istikrar
  if (me.stability < UNREST) {
    out.push({
      id: 'stability',
      severity: 'critical',
      title: 'İstikrar çöküyor',
      text: `İstikrar ${num(me.stability)}. Vergi ve harcama dengesini gözden geçir; uzun süre böyle kalırsa iktidar sarsılır.`,
      action: { kind: 'tab', tab: 'economy' },
    });
  }
  // Uyarı: borç
  const debtShare = me.gdp > 0 ? me.debt / me.gdp : 0;
  // Maliyeli dünyada olağan açık borçla döner; boş hazine ancak açık büyükken ya da borç birikmişken uyarıdır
  const heavy = debtShare > DEBT_LIMIT && (!state.finance || deficitShare(state, player) > MODEST_DEFICIT);
  const strained = !state.finance || (debtShare > STRAINED_DEBT && deficitShare(state, player) > MODEST_DEFICIT) || deficitShare(state, player) > STRAINED_DEFICIT;
  if (heavy || (me.treasury <= 0 && me.debt > 0 && strained)) {
    out.push({
      id: 'debt',
      severity: 'warning',
      title: debtShare > DEBT_LIMIT ? 'Borç yükü ağır' : 'Hazine boş',
      text:
        debtShare > DEBT_LIMIT
          ? `Kamu borcu GSYİH'nın %${num(debtShare * 100)}'i. Faiz yükü büyümeyi yiyor.`
          : 'Açıklar borçla kapanıyor. Harcamaları kıs ya da vergiyi artır.',
      action: { kind: 'tab', tab: 'economy' },
    });
  }
  if (armyStrain(state) > HEAVY_ARMY) {
    out.push({
      id: 'army-cost',
      severity: 'warning',
      title: 'Ordu bütçesini aşıyor',
      text: 'Maaş ve bakımın bir bölümü her gün hazineden çıkıyor. Ordu panelindeki Gider karosundan bakımı kıs ya da eski birlikleri azalt.',
      action: { kind: 'tab', tab: 'military' },
    });
  }
  // Uyarı: alıp başını giden enflasyon, elde sıkılaştırma varken
  const book = bookOf(state, player);
  if (book && book.stance !== 'tight' && stanceBlock(state, player) === null && book.inflation > HIGH_INFLATION && inflationTarget(state, player) > HIGH_INFLATION) {
    out.push({
      id: 'inflation',
      severity: 'warning',
      title: 'Enflasyon yükseliyor',
      text: `Enflasyon %${num(book.inflation)}, gidişat %${num(inflationTarget(state, player))}. Sıkı para politikası onu daha hızlı düşürür.`,
      action: { kind: 'finance' },
    });
  }
  // Uyarı: kimsenin borç vermediği ülkeye çıkış yolu
  if (book && !book.program && creditScore(state, player) < BAD_CREDIT && (programBlock(state, player) === null || restructureBlock(state, player) === null)) {
    out.push({
      id: 'credit',
      severity: 'warning',
      title: 'Kredi notun çöktü',
      text: `Notun ${creditGrade(creditScore(state, player))}, faiz %${num(interestRate(state, player) * 100)}. IMF programı ya da borcu yapılandırmak nefes aldırır.`,
      action: { kind: 'finance' },
    });
  }
  // Kritik ya da uyarı: tedariki kesik mal (stoku en önce bitecek olan)
  const supply = supplyAlert(state, player);
  const cut = supply && mainCut(state, player, supply.row.good);
  if (supply && cut) {
    const { row, days } = supply;
    out.push({
      id: `supply-${row.good}`,
      severity: days < SHORT_SUPPLY_DAYS ? 'critical' : 'warning',
      title: `${row.label} kesik`,
      text: `${row.label} ihtiyacının %${num(row.cutNeed * 100)} kadarı gelmiyor (${cut.note}). ${days > 0 ? `Stok ${num(Math.max(1, days))} gün yeter.` : 'Stok bitti.'}`,
      action: { kind: 'trade', tab: cut.cause === 'strait' || cut.cause === 'blockade' ? 'straits' : 'supply' },
    });
  }
  // Uyarı: parçası gelmeyen üretim hattı
  const [stopped] = stoppedLines(state);
  if (stopped) {
    out.push({
      id: `parts-${stopped.part}`,
      severity: 'warning',
      title: `${stopped.model} üretimi durdu`,
      text: `${state.countries[stopped.seller]?.name ?? 'Tedarikçi'} ${partWord(stopped.part)} göndermiyor. Yeni tedarikçi 30 gün gecikmeyle başlar; parçayı yerlileştiren teknoloji bağımlılığı bitirir.`,
      action: { kind: 'tab', tab: 'military' },
    });
  }
  // Uyarı: düşman ve güçlü komşu (en güçlüsü)
  let rival: { id: string; power: number; rel: number } | null = null;
  for (const n of state.neighbors[player] ?? []) {
    const c = state.countries[n];
    if (!c || enemies.includes(n)) continue;
    const rel = getRelation(state, player, n);
    const power = strength(c, state.customModels);
    if (rel <= HOSTILE && power > myStrength && (!rival || power > rival.power)) rival = { id: n, power, rel };
  }
  const aimed = aimedAtPlayer(state, player);
  if (aimed) out.push(aimed);
  if (rival && aimed?.id !== `aimed-${rival.id}`) {
    out.push({
      id: `threat-${rival.id}`,
      severity: 'warning',
      title: 'Tehlikeli komşu',
      text: `${state.countries[rival.id].name} sana düşman (ilişki ${num(rival.rel)}) ve senden güçlü. Sınırı tahkim et ya da ilişkiyi yumuşat.`,
      action: { kind: 'country', id: rival.id },
    });
  }
  // Güvenlik Konseyi: beklenen oy, oyuncuya ya da müttefikine dair tasarı
  const call = councilCall(state);
  if (call) {
    const { draft, kind } = call;
    out.push({
      id: `council-${kind}-${draft.target}@${draft.day}`,
      severity: kind !== 'ally' ? 'warning' : 'opportunity',
      title: kind === 'vote' ? 'Konsey oyunu bekliyor' : kind === 'accused' ? 'Konsey seni görüşüyor' : kind === 'victim' ? 'Konsey saldırıyı görüşüyor' : 'Müttefikin Konsey’de',
      text: `${UN_KINDS[draft.kind]} tasarısı ${draft.voteDay - state.day} gün sonra oylanacak (hedef: ${state.countries[draft.target].name}).`,
      action: { kind: 'council' },
    });
  }
  // Uyarı: arası bozuk ülkenin bilinen nükleer programı (en ilerlemişi) ve kendi programının ortaya çıkması
  const programs = state.nuclear?.programs ?? {};
  const [racer] = Object.keys(programs)
    .filter((id) => id !== player && getRelation(state, player, id) <= WARY && programKnown(state, id))
    .sort((a, b) => programs[b].progress - programs[a].progress);
  if (racer) {
    out.push({
      id: `nuclear-${racer}`,
      severity: 'warning',
      title: 'Nükleer silah peşinde',
      text: `${state.countries[racer].name} ile aranız bozuk ve nükleer programı %${num(programs[racer].progress * 100)} ilerledi. ${isArmed(state, player) ? 'Yaptırımın programı yavaşlatır' : 'Yalnız nükleer güçlerin yaptırımı yavaşlatır'}; ültimatom${strikeBlock(state, player, racer) ? '' : ' ve baskın'} "Bütün eylemler"de.`,
      action: { kind: 'country', id: racer },
    });
  }
  if (programs[player]?.known) {
    out.push({
      id: 'reactor',
      severity: 'info',
      title: 'Programın ortaya çıktı',
      text: 'Dünya nükleer programını biliyor: yaptırım onu yavaşlatır, düşmanların tesisini vurabilir. Hava gücünü artır, müttefik bul ya da programı bırak.',
      action: { kind: 'tab', tab: 'military' },
    });
  }
  // Uyarı: seçim
  const canPromise = promiseBlock(state) === null;
  const poll = pollOf(me);
  if (me.nextElection !== null && me.nextElection >= state.day && holdsElections(state, me.id) && (canPromise || (me.nextElection - state.day <= ELECTION_DAYS && poll.tone !== 'good'))) {
    out.push({
      id: 'election',
      severity: poll.tone === 'good' ? 'opportunity' : 'warning',
      title: 'Seçim yaklaşıyor',
      text: `Seçime ${num(me.nextElection - state.day)} gün var, halk desteği ${num(me.support)}. Kazanmak için en az ${poll.needed} gerekiyor.${canPromise ? ' Bir vaat ver: destek hemen artar.' : ''}`,
      action: canPromise ? { kind: 'elections' } : { kind: 'tab', tab: 'economy' },
    });
  }
  // Uyarı: tutulmayan seçim sözünün süresi daralıyor
  const promise = state.elections?.promise;
  const left = promise?.due != null && promise.met === undefined ? promise.due - HELD_DAYS - state.day : null;
  if (left !== null && left > 0 && left <= PROMISE_DAYS) {
    const v = promiseView(state)!;
    out.push({
      id: 'promise',
      severity: 'warning',
      title: 'Seçim sözün bekliyor',
      text: `“${v.name}” sözünü ${left} gün içinde tutmaya başla: ${v.now} → ${v.goal}.`,
      action: { kind: 'tab', tab: v.kind === 'peace' ? 'military' : 'economy' },
    });
  }
  // Uyarı: henüz kesilmemiş tedarikin en zayıf yeri. Savaş ve seçim daha acildir; aynı anda en çok biri konuşur.
  const weak = supplyWeakness(state, player);
  if (weak) out.push(weak);
  // Bilgi: arası bozuk, niyetini saklayan komşu
  const quiet = (state.neighbors[player] ?? []).find((n) => state.countries[n] && getRelation(state, player, n) <= WARY && ambitionOf(state, n) && !ambitionKnown(state, n));
  if (quiet) {
    out.push({
      id: `secret-${quiet}`,
      severity: 'info',
      title: 'Niyetini saklayan komşu',
      text: `${state.countries[quiet].name} ile aranız bozuk ve gizli bir planı var. Kime karşı olduğunu öğren.`,
      action: { kind: 'country', id: quiet, aim: true },
    });
  }
  // Fırsat: boş Ar-Ge yuvası
  if (TECH_IDS.some((t) => canStartResearch(me, t) === null)) {
    out.push({
      id: 'research',
      severity: 'opportunity',
      title: 'Boş Ar-Ge yuvası',
      text: 'Araştırma yuvan boşta. Yeni bir teknoloji başlat.',
      action: { kind: 'tab', tab: 'tech' },
    });
  }
  // Fırsat: bekleyen teklifler; bekletilmeyecek olan öteki fırsatların önüne geçer
  const pending = state.incomingProposals ?? [];
  if (pending.length > 0) {
    out[pending.some(isUrgentOffer) ? 'unshift' : 'push']({
      id: 'proposals',
      severity: 'opportunity',
      title: 'Bekleyen teklifler',
      text: `${pending.length} diplomatik teklif yanıtını bekliyor.`,
      action: { kind: 'tab', tab: 'diplomacy' },
    });
  }
  // Fırsat: dost ama ticaret anlaşması olmayan, kabul edecek en büyük ekonomi
  const partner = tradePartner(state, player, enemies);
  if (partner) {
    out.push({
      id: `trade-${partner}`,
      severity: 'opportunity',
      title: 'Ticaret fırsatı',
      text: `${state.countries[partner].name} ile ilişkin iyi (${num(getRelation(state, player, partner))}) ama ticaret anlaşman yok.`,
      action: { kind: 'country', id: partner },
    });
  }
  // Bilgi: zafere yakın yol
  if (!state.victory?.achieved) {
    const near = victoryProgress(state)
      .filter((p) => p.progress >= VICTORY_NEAR && p.progress < 1)
      .sort((a, b) => b.progress - a.progress)[0];
    if (near) {
      out.push({
        id: `victory-${near.path}`,
        severity: 'info',
        title: `${near.name} yakın`,
        text: `İlerleme %${num(near.progress * 100)}. ${near.detail}`,
        action: { kind: 'goals' },
      });
    }
  }
  return out
    .map((a, i) => ({ a, i }))
    .sort((x, y) => ORDER[x.a.severity] - ORDER[y.a.severity] || x.i - y.i)
    .slice(0, max)
    .map((x) => x.a);
}
