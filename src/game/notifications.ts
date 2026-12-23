import { PRIORITIES } from '../sim/priorities/catalog';
import { TREATY_SPECS } from '../sim/diplomacy/treaties';
import { EVENTS } from '../sim/events/catalog';
import { imposedTerms, nuclearRuin } from './warEnd';
import { armyCostNotices } from './armyCost';
import { fleetChanges, listNames } from './fleet';
import type { EventKind, ForcedPassage, GameState, Priority, StraitId } from '../sim/types';
import { alertPrefix } from '../sim/trade/alerts';
import { barriersOf } from '../sim/trade/barriers';
import { GOODS, STRAIT_NAMES } from '../sim/trade/goods';
import { DEPENDENT_NEED, straitNeed } from '../sim/trade/straits';
import { ASSEMBLY_CREDIBILITY, ASSEMBLY_THREAT, UN_KINDS } from '../sim/un/agenda';
import { VICTORY_NAMES } from '../sim/victory';
import { electionNotices } from './elections';
import { financeNotices } from './finance';
import { mineralCause, mineralsSlow } from './materials';
import { partWord, stoppedLines } from './parts';
import { rewardText } from './priorities';

export type NoticeTone = 'alert' | 'good' | 'info';

export interface GameNotice {
  id: string;
  tone: NoticeTone;
  title: string;
  text: string;
  countryId?: string; // tıklanınca gidilecek ülke
}

/** Tedarik kesintisi ve biten stok da olay penceresiyle bildirilir. */
export type TradeNoticeKind = 'tradeCut' | 'stockOut';
/** Nükleer silahın kullanılması. */
export type NuclearNoticeKind = 'nuclearDisaster';

export interface EventNotice {
  kind: EventKind | TradeNoticeKind | NuclearNoticeKind;
  countryId: string;
  countryName: string;
  day: number;
  label: string;
  description: string;
  effects: string; // günlükteki etki özeti (boş olabilir; birden çok satırsa liste olarak yazılır)
}

/** Uyarının günlüğe yazılan metni. */
function alertText(state: GameState, key: string, day: number): string {
  const prefix = alertPrefix(key);
  return state.log.find((l) => l.day === day && l.countryId === state.playerId && l.text.startsWith(prefix))?.text ?? '';
}

/** Pencere gösterme günü yenilenen uyarıların hepsi tek pencerede toplanır. */
function tradeNotice(prev: GameState, next: GameState, player: string): EventNotice[] {
  const alerts = next.trade?.alerts;
  if (!alerts || alerts === prev.trade?.alerts) return [];
  const fresh = Object.entries(alerts).filter(([key, a]) => a.shown !== prev.trade?.alerts[key]?.shown);
  if (fresh.length === 0) return [];
  const cut = fresh.some(([key]) => key.startsWith('cut:'));
  return [
    {
      kind: cut ? 'tradeCut' : 'stockOut',
      countryId: player,
      countryName: next.countries[player]?.name ?? player,
      day: Math.max(...fresh.map(([, a]) => a.day)),
      label: cut ? 'Tedarik kesintisi' : 'Stok tükendi',
      description: cut
        ? 'Açığı önce stok karşılar; kesilen payın bir bölümü zamanla başka satıcılardan bulunur. Stok biterse eksik doğrudan ekonomiye yansır. Tedarikçilerini ve stok hedeflerini Ticaret penceresinde görebilirsin.'
        : 'Depo boşaldı; başka satıcılardan bulunamayan pay artık doğrudan zarar veriyor. Kesintinin nedenini ve öteki satıcıları Ticaret penceresinde görebilirsin.',
      effects: fresh.map(([key, a]) => alertText(next, key, a.day)).join('\n'),
    },
  ];
}

/** Oyuncu ülkesinde olan ve seçenek sunmayan yeni olaylar ile tedarik uyarıları: okunması için bilgi penceresinde gösterilir (saf). */
export function playerEventNotices(prev: GameState, next: GameState): EventNotice[] {
  const player = next.playerId;
  if (!player) return [];
  return [...disaster(prev, next), ...newEvents(prev, next, player), ...tradeNotice(prev, next, player)];
}

function disaster(prev: GameState, next: GameState): EventNotice[] {
  if (!nuclearRuin(prev, next)) return [];
  const entry = next.log.filter((l) => l.text.includes('nükleer silah kullandı')).at(-1);
  const id = entry?.countryId ?? next.playerId!;
  return [
    {
      kind: 'nuclearDisaster',
      countryId: id,
      countryName: next.countries[id]?.name ?? id,
      day: next.day,
      label: 'Nükleer felaket',
      description: 'Kriz kontrolden çıktı ve nükleer silah kullanıldı. Bu savaşın kazananı yok.',
      effects: ['Savaş durdu; iki ülkenin ekonomisi, ordusu ve kurumları ağır yıkıma uğradı.', 'Dünya ekonomisi iki yıl boyunca daha yavaş büyüyecek.'].join('\n'),
    },
  ];
}

/** Ortaya çıkan programlar, yeni nükleer güçler ve oyuncunun tesisine yapılan baskın. */
function nuclearNotices(prev: GameState, next: GameState, player: string): GameNotice[] {
  const [before, after] = [prev.nuclear, next.nuclear];
  if (!before || !after || before === after) return [];
  const out: GameNotice[] = [];
  const add = (id: string, key: string, tone: NoticeTone, title: string, text: string) => out.push({ id: `nuclear-${key}-${id}@${next.day}`, tone, title, text, countryId: id });
  for (const id in after.arms) {
    if (before.arms[id]) continue;
    if (id === player) add(id, 'armed', 'good', 'Nükleer güç oldun', 'Yapay zekâ ülkeler sana savaş açmaz; topraklarının yarısına gelen durur.');
    else add(id, 'armed', 'alert', 'Yeni nükleer güç', `${nameOf(prev, next, id)} nükleer silaha sahip oldu.`);
  }
  for (const id in after.programs) {
    const [was, now] = [before.programs[id], after.programs[id]];
    if (!was) continue;
    const struck = after.strikes[id] !== before.strikes[id];
    if (struck && id === player) {
      const by = next.log.filter((l) => l.day === after.strikes[id] && l.text.includes('nükleer tesisini vurdu')).at(-1)?.countryId ?? id;
      out.push({ id: `nuclear-struck@${next.day}`, tone: 'alert', title: 'Nükleer tesisin vuruldu', text: `${nameOf(prev, next, by)} vurdu: programın ilerlemesinin yarısı yok oldu.`, countryId: by });
    }
    if (!now.known || was.known || struck) continue;
    if (id === player) add(id, 'known', 'alert', 'Programın ortaya çıktı', 'Nükleer güçler ve komşuların tepkili; yaptırım ve baskın riski var.');
    else add(id, 'known', 'alert', 'Gizli nükleer program', `${nameOf(prev, next, id)} gizlice nükleer silah geliştiriyor.`);
  }
  return out;
}

const SENTENCE = { condemn: 'kınadı', embargo: 'ambargoya aldı', ceasefire: 'ateşkese çağırdı' } as const;

/** Tamamlanan ulusal öncelikler: ödülü ve yerine gelen. */
function priorityNotices(prev: GameState, next: GameState): GameNotice[] {
  const [before, after] = [prev.priorities, next.priorities];
  if (!before || !after || before === after) return [];
  const missing = (from: Priority[], list: Priority[]) => from.filter((p) => !list.some((q) => q.kind === p.kind && q.target === p.target));
  const [fresh] = missing(after.active, before.active);
  const won = after.won.slice(0, after.total - before.total);
  // Oyuncunun değiştirdiği değil, kendiliğinden düşen öncelik bildirilir.
  const gone = after.swappedAt === before.swappedAt ? missing(before.active, after.active).filter((p) => !won.some((w) => w.kind === p.kind && w.target === p.target)) : [];
  const dropped = gone.map((p) => ({
    id: `priority-gone-${p.kind}-${p.target ?? ''}@${next.day}`,
    tone: 'info' as const,
    title: 'Öncelik değişti',
    text: `“${PRIORITIES[p.kind].name}” gündemden düştü.${fresh ? ` Yerine “${PRIORITIES[fresh.kind].name}” geldi.` : ''}`,
  }));
  const done = won.slice(0, after.total - before.total).map((w, i) => ({
    id: `priority-${w.kind}-${w.target ?? ''}@${w.day}`,
    tone: 'good' as const,
    title: `Öncelik tamamlandı: ${PRIORITIES[w.kind].name}`,
    text: `${rewardText(w.kind)}.${i === 0 && fresh && gone.length === 0 ? ` Yeni öncelik: ${PRIORITIES[fresh.kind].name}.` : ''}`,
  }));
  return [...done, ...dropped];
}

/** Oyuncuyu ilgilendiren tasarılar, sonuçları ve Konsey üyeliği. */
function councilNotices(prev: GameState, next: GameState, player: string): GameNotice[] {
  const [before, after] = [prev.un, next.un];
  if (!before || !after || before === after) return [];
  const out: GameNotice[] = [];
  const add = (key: string, tone: NoticeTone, title: string, text: string, countryId?: string) => out.push({ id: `council-${key}@${next.day}`, tone, title, text, ...(countryId ? { countryId } : {}) });
  const { draft } = after;
  if (draft && draft.target === player && (before.draft?.target !== player || before.draft.day !== draft.day)) {
    add('raised', 'alert', 'Konsey seni görüşecek', `${nameOf(prev, next, draft.by)} sana karşı ${UN_KINDS[draft.kind].toLocaleLowerCase('tr')} tasarısı getirdi. Üyelere kulis yapabilirsin.`, draft.by);
  }
  const [result] = after.past;
  if (before.draft?.by === player && !draft && result === before.past[0]) add('dropped', 'info', 'Tasarın düştü', 'Dayanağı kalmadı; diplomatik sermayen geri verildi.', before.draft.target);
  if (result && result !== before.past[0] && [result.target, result.victim, result.by].includes(player)) {
    const passed = result.outcome === 'passed';
    const mine = result.target === player;
    const blamed = mine && result.assembly?.passed === true; // veto kararı durdurdu, Genel Kurul durmadı
    const title = blamed ? `Genel Kurul seni ${SENTENCE[result.kind]}` : mine && passed ? `BM seni ${SENTENCE[result.kind]}` : `${UN_KINDS[result.kind]} ${passed ? 'kabul edildi' : result.outcome === 'vetoed' ? 'veto edildi' : 'reddedildi'}`;
    const votes = `${result.yes} evet, ${result.no} hayır, ${result.abstain} çekimser.`;
    const assembly = result.assembly ? ` Genel Kurul: ${result.assembly.yes} evet, ${result.assembly.no} hayır.${blamed && !result.assembly.repeat ? ` İtibar −${ASSEMBLY_CREDIBILITY}, tehdit +${ASSEMBLY_THREAT}.` : ''}` : '';
    add('result', blamed || mine === passed ? 'alert' : 'good', title, votes + assembly, mine ? result.by : result.target);
  }
  const [was, is] = [player in before.elected, player in after.elected];
  if (!was && is) add('seat', 'good', 'Güvenlik Konseyi üyesisin', 'İki yıl boyunca her tasarıda oyun var.');
  else if (before.candidate && !after.candidate && !is) add('seat', 'info', 'Konsey seçimi kaybedildi', 'Bölgenden başka bir ülke seçildi. Gelecek yıl yeniden aday olabilirsin.');
  return out;
}

function newEvents(prev: GameState, next: GameState, player: string): EventNotice[] {
  if (prev.recentEvents === next.recentEvents) return [];
  const known = new Set(prev.recentEvents);
  const countryName = next.countries[player]?.name ?? player;
  return next.recentEvents
    .filter((e) => e.countryId === player && EVENTS[e.kind].options.length === 0 && !known.has(e))
    .map((e) => {
      const { label, description } = EVENTS[e.kind];
      const entry = next.log.find((l) => l.day === e.day && l.countryId === player && l.text.startsWith(`${label} (`));
      return { kind: e.kind, countryId: player, countryName, day: e.day, label, description, effects: entry?.text.split('): ')[1] ?? '' };
    });
}

const nameOf = (prev: GameState, next: GameState, id: string) => next.countries[id]?.name ?? prev.countries[id]?.name ?? id;

/** Kapanan ve zorla açılan geçitler ile oyuncuya konan ablukalar; oyuncunun kendi kararları kart vermez. */
function straitNotices(prev: GameState, next: GameState, player: string): GameNotice[] {
  const out: GameNotice[] = [];
  const shutBefore = new Set(barriersOf(prev)?.full);
  for (const { strait, by, targets } of Object.values(next.trade?.closures ?? {})) {
    if (targets || by === player || shutBefore.has(strait)) continue;
    shutBefore.add(strait); // iki kıyıdaş aynı gün kapatırsa tek kart
    const { need, good } = straitNeed(next, player, strait);
    const mine = good && need >= DEPENDENT_NEED ? ` İhtiyacının %${Math.round(need * 100)} kadarı (${GOODS[good].label.toLocaleLowerCase('tr')}) bu yoldan geliyor.` : '';
    out.push({
      id: `strait-${strait}@${next.day}`,
      tone: 'alert',
      title: `${STRAIT_NAMES[strait]} kapandı`,
      text: `${nameOf(prev, next, by)} geçidi herkese kapattı.${mine}`,
      countryId: by,
    });
  }
  for (const [strait, f] of Object.entries(next.trade?.forced ?? {}) as [StraitId, ForcedPassage][]) {
    if (f.by === player || prev.trade?.forced?.[strait]?.until === f.until) continue;
    out.push({
      id: `strait-force-${strait}@${next.day}`,
      tone: f.against === player ? 'alert' : 'info',
      title: `${STRAIT_NAMES[strait]} zorla açıldı`,
      text: `${nameOf(prev, next, f.by)} donanmasıyla açtı; ${f.until - next.day} gün kapatılamaz.`,
      countryId: f.by,
    });
  }
  for (const [key, b] of Object.entries(next.trade?.blockades ?? {})) {
    if (b.target !== player || prev.trade?.blockades?.[key]?.since === b.since) continue;
    out.push({
      id: `blockade-${key}@${next.day}`,
      tone: 'alert',
      title: 'Deniz ablukası',
      text: `${nameOf(prev, next, b.by)} seni denizden ablukaya aldı: deniz yoluyla alım ve satımın durdu.`,
      countryId: b.by,
    });
  }
  return out;
}

/** Parçası kesilen üretim hatları. */
function lineNotices(prev: GameState, next: GameState): GameNotice[] {
  if (prev.recruitment === next.recruitment) return [];
  const slowed = mineralsSlow(next) && !mineralsSlow(prev);
  const by = slowed ? mineralCause(next) : '';
  const slow: GameNotice[] = slowed ? [{ id: `minerals@${next.day}`, tone: 'alert', title: 'İleri üretim yavaşladı', text: `${nameOf(prev, next, by)} kritik mineral göndermiyor: 3. ve 4. nesil siparişler gecikiyor. Savunma stoku tut ya da arayı düzelt.`, countryId: by }] : [];
  const before = stoppedLines(prev);
  const stopped = stoppedLines(next)
    .filter((x) => !before.some((y) => y.model === x.model && y.part === x.part))
    .map((x) => ({ id: `line-${x.model}-${x.part}@${next.day}`, tone: 'alert' as const, title: `${x.model} üretimi durdu`, text: `${nameOf(prev, next, x.seller)} ${partWord(x.part)} göndermiyor. Sipariş bekler; yeni tedarikçi seç ya da parçayı yerlileştir.`, ...(next.countries[x.seller] ? { countryId: x.seller } : {}) }));
  return [...stopped, ...slow];
}

/** Yedek parçasızlık %90 ve %70 eşiğinde, biten modernizasyon bir kez duyurulur. */
function fleetNotices(prev: GameState, next: GameState): GameNotice[] {
  const { fell, done } = fleetChanges(prev, next);
  return [
    ...(fell ? [{ id: `spares@${next.day}`, tone: 'alert' as const, title: `Hazırlık düşüyor: %${fell.ready}`, text: `${listNames(fell.names)}: ${fell.why}. Gücü de aynı oranda düşer; ${fell.lean ? 'filo toparlansın istersen tam bakıma dön' : fell.ownPart ? 'parçayı yerlileştir ya da yeni satıcı bul' : 'arayı düzelt ya da lisans al'}.` }] : []),
    ...(done.length > 0 ? [{ id: `modern-${done[0]}@${next.day}`, tone: 'good' as const, title: 'Modernizasyon bitti', text: `${listNames(done)}: gücü %15 arttı.` }] : []),
  ];
}

export function noticesBetween(prev: GameState, next: GameState): GameNotice[] {
  const player = next.playerId;
  if (prev === next || !player) return [];
  const out: GameNotice[] = [];

  if (prev.wars !== next.wars) {
    for (const [key, w] of Object.entries(next.wars)) {
      if (w.attacker !== player && w.defender !== player) continue;
      const before = prev.wars[key];
      if (before && before.since === w.since) continue;
      const enemy = w.attacker === player ? w.defender : w.attacker;
      out.push({
        id: `war-start-${key}@${w.since}`,
        tone: 'alert',
        title: 'Savaş başladı',
        text: `${nameOf(prev, next, w.attacker)}, ${nameOf(prev, next, w.defender)} ülkesine savaş ilan etti.`,
        countryId: enemy,
      });
    }
    for (const [key, w] of Object.entries(prev.wars)) {
      if (w.attacker !== player && w.defender !== player) continue;
      const after = next.wars[key];
      if ((after && after.since === w.since) || nuclearRuin(prev, next)) continue; // felaketi kendi penceresi anlatır
      const enemy = w.attacker === player ? w.defender : w.attacker;
      const terms = imposedTerms(prev, next, enemy);
      out.push({
        id: `war-end-${key}@${w.since}`,
        tone: terms.length > 0 ? 'alert' : 'good',
        title: terms.length > 0 ? 'Savaşı kaybettin' : 'Savaş sona erdi',
        text: terms.length > 0 ? `${nameOf(prev, next, enemy)} ile savaş ağır koşullarla bitti: ${terms.join(', ')}.` : next.countries[enemy] ? `${nameOf(prev, next, enemy)} ile savaş sona erdi.` : `${nameOf(prev, next, enemy)} ile savaş, ülkenin haritadan silinmesiyle bitti.`,
        ...(next.countries[enemy] ? { countryId: enemy } : {}),
      });
    }
  }

  if (prev.treaties !== next.treaties) {
    for (const [key, t] of Object.entries(next.treaties)) {
      if ((t.a !== player && t.b !== player) || prev.treaties[key]) continue;
      const partner = t.a === player ? t.b : t.a;
      out.push({
        id: `treaty-${key}@${t.since}`,
        tone: 'good',
        title: 'Anlaşma imzalandı',
        text: `${nameOf(prev, next, partner)} ile ${TREATY_SPECS[t.type]?.label ?? t.type} yürürlüğe girdi.`,
        countryId: partner,
      });
    }
    for (const [key, t] of Object.entries(prev.treaties)) {
      if ((t.a !== player && t.b !== player) || next.treaties[key]) continue;
      const partner = t.a === player ? t.b : t.a;
      out.push({
        id: `treaty-end-${key}@${next.day}`,
        tone: 'info',
        title: 'Anlaşma sona erdi',
        text: `${nameOf(prev, next, partner)} ile ${TREATY_SPECS[t.type]?.label ?? t.type} artık yürürlükte değil.`,
        ...(next.countries[partner] ? { countryId: partner } : {}),
      });
    }
  }

  const alerts = next.trade?.alerts;
  const known = prev.trade?.alerts;
  if (alerts && known && alerts !== known) {
    for (const [key, a] of Object.entries(alerts)) {
      const old = known[key];
      if (!old || old.day === a.day || old.shown !== a.shown) continue; // yeni uyarı pencerede gösterilir
      const [kind, , seller] = key.split(':');
      out.push({
        id: `trade-${key}@${a.day}`,
        tone: 'alert',
        title: kind === 'cut' ? 'Tedarik kesintisi' : 'Stok tükendi',
        text: alertText(next, key, a.day),
        ...(seller && next.countries[seller] ? { countryId: seller } : {}),
      });
    }
  }

  if (prev.trade !== next.trade) out.push(...straitNotices(prev, next, player));
  out.push(...lineNotices(prev, next), ...fleetNotices(prev, next), ...armyCostNotices(prev, next));
  out.push(...nuclearNotices(prev, next, player));
  out.push(...councilNotices(prev, next, player));
  out.push(...priorityNotices(prev, next));
  out.push(...electionNotices(prev, next));
  out.push(...financeNotices(prev, next));

  const before = prev.victory?.streaks;
  const after = next.victory?.streaks;
  if (after && !next.victory?.achieved) {
    if ((before?.economic ?? 0) === 0 && after.economic > 0) {
      out.push({ id: 'milestone-economic', tone: 'good', title: `${VICTORY_NAMES.economic}: hedefe ulaştın`, text: 'Dünya ekonomisindeki payın hedefte. Bir yıl koru, zafer senin.' });
    }
    if ((before?.peace ?? 0) === 0 && after.peace > 0) {
      out.push({ id: 'milestone-peace', tone: 'good', title: `${VICTORY_NAMES.peace}: koşul sağlandı`, text: 'Oyunda on yeni ortak kazandın ve savaşta değilsin. Bir yıl böyle sürdür.' });
    }
  }
  return out;
}
