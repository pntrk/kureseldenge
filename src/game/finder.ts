import type { GameState } from '../sim/types';
import type { MapMode } from '../map/renderer';
import { countryMatches } from '../ui/countrySearch';
import { formatMoney, normalizeSearch } from '../ui/format';
import type { AdviceAction } from './advisor';
import type { GaugeId, IconId } from './indicators';
import { findTile } from './tiles';

/** Pencere açan ya da oyunu yöneten işler. */
export type FinderCommand = 'army' | 'production' | 'fleet' | 'armyCost' | 'techTree' | 'rankings' | 'settings' | 'saves' | 'home' | 'journal' | 'news' | 'guide' | 'pause' | 'skip' | 'autoResearch' | 'autoOffers' | 'wheel';

export type FinderGoal =
  | { kind: 'country'; id: string }
  | { kind: 'open'; action: AdviceAction }
  | { kind: 'command'; id: FinderCommand }
  | { kind: 'mode'; mode: MapMode }
  | { kind: 'gauge'; id: GaugeId }
  | { kind: 'act'; target: string; tile: string }
  | { kind: 'fill'; text: string }; // eylem için ülke adı bekler

export interface Finding {
  id: string;
  icon: IconId | null; // yoksa ülkenin bayrağı
  countryId?: string;
  label: string;
  sub: string;
  goal: FinderGoal;
}

interface Entry {
  id: string;
  icon: IconId;
  label: string;
  sub: string;
  words: string; // eş anlamlılar
  goal: FinderGoal;
  quick?: true; // boş kutuda kısa yol
}

const tab = (t: 'economy' | 'diplomacy' | 'military' | 'tech'): FinderGoal => ({ kind: 'open', action: { kind: 'tab', tab: t } });
const run = (id: FinderCommand): FinderGoal => ({ kind: 'command', id });

/** Oyundaki bütün yerler. Yeni bir pencere eklenince buraya da eklenir. */
export const PLACES: readonly Entry[] = [
  { id: 'economy', icon: 'money', label: 'Ekonomi', sub: 'Vergi ve harcama', words: 'vergi bütçe harcama gelir gider sağlık eğitim altyapı sosyal işsizlik büyüme gsyih', goal: tab('economy'), quick: true },
  { id: 'finance', icon: 'credit', label: 'Maliye', sub: 'Enflasyon, borç, IMF', words: 'enflasyon faiz borç tahvil imf merkez bankası para basma kredi notu iflas yapılandırma pahalılık', goal: { kind: 'open', action: { kind: 'finance' } }, quick: true },
  { id: 'loans', icon: 'invest', label: 'Alacaklar ve tesisler', sub: 'Verdiğin krediler, ortak tesisler', words: 'alacak borç ver kredi ortak tesis yatırım ortaklar', goal: { kind: 'open', action: { kind: 'finance', tab: 'links' } } },
  { id: 'diplomacy', icon: 'relation', label: 'Diplomasi', sub: 'Teklif, anlaşma, blok', words: 'teklif anlaşma antlaşma elçi blok nato ittifak dış politika', goal: tab('diplomacy'), quick: true },
  { id: 'council', icon: 'council', label: 'Güvenlik Konseyi', sub: 'BM tasarıları', words: 'bm birleşmiş milletler veto oylama kınama ambargo tasarı kulis', goal: { kind: 'open', action: { kind: 'council' } }, quick: true },
  { id: 'elections', icon: 'election', label: 'Seçimler', sub: 'Takvim ve vaatler', words: 'seçim sandık vaat oy muhalefet iktidar anket hükümet', goal: { kind: 'open', action: { kind: 'elections' } }, quick: true },
  { id: 'military', icon: 'army', label: 'Ordu', sub: 'Birlik, üretim, nükleer', words: 'asker birlik üretim tank uçak gemi siha füze silah savunma nükleer', goal: tab('military'), quick: true },
  { id: 'army', icon: 'warRoom', label: 'Ordu karargâhı', sub: 'Ordu grupları, doktrin, modeller', words: 'karargah grup doktrin cephe sevk model program altay', goal: run('army') },
  { id: 'parts', icon: 'forge', label: 'Üretim ve parçalar', sub: 'Model, tedarikçi, sipariş', words: 'üretim sipariş model tedarikçi parça motor gövde elektronik mühimmat yerli savunma sanayii', goal: run('production') },
  { id: 'fleet', icon: 'forge', label: 'Filo', sub: 'Hazırlık ve modernizasyon', words: 'filo hazırlık yedek parça modernizasyon yenile eski tank uçak bakım envanter', goal: run('fleet') },
  { id: 'armyCost', icon: 'money', label: 'Ordu gideri', sub: 'Maaş, bakım, ödenek', words: 'ordu gider maaş bakım masraf terhis hurda azalt ödenek savunma bütçesi tasarruf', goal: run('armyCost') },
  { id: 'tech', icon: 'tech', label: 'Ar-Ge', sub: 'Süren araştırmalar', words: 'araştırma bilim laboratuvar arge', goal: tab('tech') },
  { id: 'techTree', icon: 'tech', label: 'Teknoloji ağacı', sub: 'Bütün teknolojiler', words: 'araştırma bilim ağaç yapay zeka uzay enerji tarım arge', goal: run('techTree'), quick: true },
  { id: 'trade', icon: 'trade', label: 'Ticaret', sub: 'Tedarik ve stoklar', words: 'tedarik stok enerji gıda çip sanayi petrol gaz satıcı ithalat ihracat kesinti', goal: { kind: 'open', action: { kind: 'trade', tab: 'supply' } }, quick: true },
  { id: 'straits', icon: 'access', label: 'Boğazlar ve geçitler', sub: 'Kapatma, açma, abluka', words: 'boğaz geçit süveyş hürmüz istanbul panama malakka kanal abluka deniz', goal: { kind: 'open', action: { kind: 'trade', tab: 'straits' } } },
  { id: 'goals', icon: 'goal', label: 'Hedefler', sub: 'Zafer ve öncelikler', words: 'zafer öncelik kazanmak görev karne yıl sonu raporu', goal: { kind: 'open', action: { kind: 'goals' } }, quick: true },
  { id: 'journal', icon: 'later', label: 'Hamlelerin', sub: 'Yaptıkların, sonuçları', words: 'hamle sonuç etki geçmiş defter neden', goal: run('journal'), quick: true },
  { id: 'news', icon: 'news', label: 'Haberler', sub: 'Dünyada olanlar', words: 'haber günlük olay gündem', goal: run('news') },
  { id: 'rankings', icon: 'ranking', label: 'Güç sıralaması', sub: 'Ülkelerin dünya sırası', words: 'sıralama lider en güçlü büyük ülke', goal: run('rankings') },
  { id: 'home', icon: 'home', label: 'Ülkem', sub: 'Haritada ülkene dön', words: 'ülkem ev başkent dön', goal: run('home') },
  { id: 'saves', icon: 'offer', label: 'Kaydet ve yükle', sub: 'Oyun kayıtları', words: 'kayıt kaydet yükle save', goal: run('saves') },
  { id: 'settings', icon: 'settings', label: 'Ayarlar', sub: 'Ses, görüntü, kısayollar', words: 'ses müzik ekran kısayol tuş simge anlam gösterge', goal: run('settings') },
  { id: 'guide', icon: 'look', label: 'İlk adımlar', sub: 'Oyunun kısa turu', words: 'rehber yardım nasıl oynanır öğren tur başlangıç', goal: run('guide') },
  { id: 'pause', icon: 'pause', label: 'Duraklat ya da sürdür', sub: 'Boşluk tuşu', words: 'dur bekle hız zaman devam', goal: run('pause') },
  { id: 'skip', icon: 'skip', label: 'Sıradaki ana sar', sub: 'Önemli bir şey olana kadar (N)', words: 'ileri sar atla hızlı geç zaman bekle', goal: run('skip') },
  { id: 'autoResearch', icon: 'auto', label: 'Ar-Ge’yi danışmana bırak', sub: 'Aç ya da kapat', words: 'otomatik araştırma laboratuvar oto hep yap', goal: run('autoResearch') },
  { id: 'autoOffers', icon: 'auto', label: 'Teklifleri danışmana bırak', sub: 'Aç ya da kapat', words: 'otomatik teklif kabul oto hep yap', goal: run('autoOffers') },
  { id: 'wheel', icon: 'plus', label: 'Hızlı eylem çarkı', sub: 'Haritada sağ tık ya da uzun basış (Q)', words: 'çark menü sağ tık hızlı eylem', goal: run('wheel') },
  { id: 'g-stability', icon: 'stability', label: 'İstikrar neden değişiyor', sub: 'Nedenler ve çareler', words: 'istikrar huzur isyan neden düşüyor', goal: { kind: 'gauge', id: 'stability' } },
  { id: 'g-support', icon: 'people', label: 'Halk desteği neden değişiyor', sub: 'Nedenler ve çareler', words: 'destek halk memnuniyet oy neden düşüyor', goal: { kind: 'gauge', id: 'support' } },
  { id: 'g-treasury', icon: 'money', label: 'Hazine neden değişiyor', sub: 'Nedenler ve çareler', words: 'hazine kasa para bitti neden düşüyor', goal: { kind: 'gauge', id: 'treasury' } },
  { id: 'g-capital', icon: 'capital', label: 'Diplomatik sermaye', sub: 'Ne işe yarar, ne zaman dolar', words: 'sermaye puan şimşek diplomatik', goal: { kind: 'gauge', id: 'capital' } },
  { id: 'g-credibility', icon: 'credibility', label: 'İtibar', sub: 'Ne düşürür, ne yükseltir', words: 'itibar güven yıldız', goal: { kind: 'gauge', id: 'credibility' } },
  ...(
    [
      ['political', 'Siyasi', 'siyasi ülkeler'],
      ['relations', 'İlişkiler', 'dost düşman ilişki'],
      ['gdp', 'Ekonomi', 'zengin gsyih'],
      ['military', 'Askeri', 'ordu güç nükleer'],
      ['stability', 'İstikrar', 'istikrar huzur'],
      ['alliances', 'Bloklar', 'nato blok ittifak'],
      ['tech', 'Teknoloji', 'teknoloji bilim'],
      ['threat', 'Tehdit', 'tehlike tehdit'],
      ['trade', 'Ticaret', 'yol rota boğaz'],
      ['intents', 'Niyetler', 'niyet hedef gizli plan'],
    ] as const
  ).map(([mode, label, words]): Entry => ({ id: `map-${mode}`, icon: 'world', label: `${label} haritası`, sub: 'Harita modu', words: `harita mod renk ${words}`, goal: { kind: 'mode', mode } })),
];

/** Başka bir ülkeye yönelen işler; `tile` ülke kartındaki karonun kimliğidir. */
export const ACTS: readonly { tile: string; icon: IconId; label: string; words: string }[] = [
  { tile: 'trade', icon: 'trade', label: 'Ticaret anlaşması', words: 'ticaret anlaşması' },
  { tile: 'customsUnion', icon: 'customs', label: 'Gümrük birliği', words: 'gümrük' },
  { tile: 'energyPact', icon: 'energy', label: 'Enerji anlaşması', words: 'enerji gaz petrol' },
  { tile: 'investment', icon: 'invest', label: 'Ortak yatırım', words: 'yatırım' },
  { tile: 'creditLine', icon: 'credit', label: 'Kredi hattı', words: 'kredi hattı' },
  { tile: 'lend', icon: 'credit', label: 'Kredi ver', words: 'kredi borç ver' },
  { tile: 'askLoan', icon: 'credit', label: 'Kredi iste', words: 'kredi borç iste al' },
  { tile: 'venture', icon: 'industry', label: 'Ortak tesis', words: 'tesis fabrika' },
  { tile: 'alliance', icon: 'alliance', label: 'İttifak', words: 'ittifak müttefik' },
  { tile: 'nonAggression', icon: 'pact', label: 'Saldırmazlık', words: 'saldırmazlık' },
  { tile: 'militaryAccess', icon: 'access', label: 'Geçiş hakkı', words: 'geçiş hakkı' },
  { tile: 'militaryBase', icon: 'base', label: 'Askeri üs', words: 'üs askeri' },
  { tile: 'intelSharing', icon: 'intel', label: 'İstihbarat paylaşımı', words: 'istihbarat casus' },
  { tile: 'guarantee', icon: 'guarantee', label: 'Bağımsızlık garantisi', words: 'garanti koru' },
  { tile: 'researchPact', icon: 'tech', label: 'Ar-Ge ortaklığı', words: 'arge araştırma ortaklığı' },
  { tile: 'techTransfer', icon: 'tech', label: 'Teknoloji transferi', words: 'teknoloji transfer al' },
  { tile: 'envoy', icon: 'envoy', label: 'Elçi gönder', words: 'elçi ilişki düzelt' },
  { tile: 'aid', icon: 'aid', label: 'Mali yardım', words: 'yardım para gönder hibe' },
  { tile: 'sanction', icon: 'sanction', label: 'Yaptırım', words: 'yaptırım ambargo' },
  { tile: 'note', icon: 'note', label: 'Nota', words: 'nota protesto' },
  { tile: 'undermine', icon: 'pressure', label: 'Baskı elçisi', words: 'baskı karıştır' },
  { tile: 'probe', icon: 'intel', label: 'Niyetini öğren', words: 'niyet hedef casus' },
  { tile: 'war', icon: 'war', label: 'Savaş ilan et', words: 'savaş saldır işgal' },
  { tile: 'peaceTable', icon: 'peace', label: 'Barış masası', words: 'barış ateşkes' },
  { tile: 'blockade', icon: 'blockade', label: 'Deniz ablukası', words: 'abluka' },
];

const MAX_FOUND = 8;
const MAX_ACTS = 5;

/** "Rusya'ya" → "Rusya": özel ada gelen ek aramayı bozmasın. */
const clean = (query: string): string => normalizeSearch(query.replace(/['’]\p{L}*/gu, ' ')).replace(/\s+/g, ' ').trim();

const PREPARED = [...PLACES, ...ACTS].map((x) => ({ x, label: ` ${normalizeSearch(x.label)}`, all: ` ${normalizeSearch(`${x.label} ${x.words}`)}` }));
const prepared = new Map<unknown, { label: string; all: string }>(PREPARED.map(({ x, ...rest }) => [x, rest]));

/** Bütün sözcükler bir sözcük başına uyuyorsa puan; adı aramayla başlayan öne geçer. 0: uymuyor. */
function scoreOf(entry: unknown, words: readonly string[]): number {
  const { label, all } = prepared.get(entry)!;
  if (words.length === 0 || !words.every((w) => all.includes(` ${w}`))) return 0;
  if (label.startsWith(` ${words.join(' ')}`)) return 3;
  return words.every((w) => label.includes(` ${w}`)) ? 2 : 1;
}

const best = <T>(entries: readonly T[], words: readonly string[]): T[] =>
  entries
    .map((e, i) => ({ e, i, score: scoreOf(e, words) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map((x) => x.e);

const placeFinding = ({ id, icon, label, sub, goal }: Entry): Finding => ({ id, icon, label, sub, goal });

export const QUICK: readonly Finding[] = PLACES.filter((p) => p.quick).map(placeFinding);

/** `whole`: ad sözcük başından uymalı ("elçi" Belçika değildir). */
const countriesFor = (state: GameState, query: string, whole = false) =>
  Object.values(state.countries)
    .filter((c) => countryMatches(c, query) && (!whole || !normalizeSearch(c.name).includes(query) || ` ${normalizeSearch(c.name)}`.includes(` ${query}`)))
    .map((c) => ({ c, starts: normalizeSearch(c.name).startsWith(query) }))
    .sort((a, b) => Number(b.starts) - Number(a.starts) || b.c.gdp - a.c.gdp)
    .map((x) => x.c);

function actFindings(state: GameState, target: string, words: readonly string[]): Finding[] {
  const out: Finding[] = [];
  for (const act of best(ACTS, words)) {
    const tile = findTile(state, target, act.tile);
    if (!tile) continue;
    const sub = { ready: 'Yapabilirsin', active: 'Yürürlükte', refused: tile.note, locked: tile.note, info: tile.note }[tile.state] || 'Ayrıntı';
    out.push({ id: `act-${target}-${act.tile}`, icon: act.icon, countryId: target, label: `${state.countries[target].name}: ${act.label}`, sub, goal: { kind: 'act', target, tile: act.tile } });
  }
  return out.slice(0, MAX_ACTS);
}

/** Aramanın sonuçları, en uygunu önde. `selected`: haritada seçili ülke; adsız yazılan eylem ona yönelir. */
export function find(state: GameState, rawQuery: string, selected: string | null = null): Finding[] {
  const query = clean(rawQuery);
  if (!query) return [];
  const words = query.split(' ');
  const me = state.playerId;
  const foreign = selected && selected !== me && state.countries[selected] ? selected : null;
  // Eylemin kendi adı ülke sanılmasın: "Mali yardım" önce iştir
  const named = best(ACTS, words);
  const here = foreign ? actFindings(state, foreign, words) : [];
  const fills = here.length > 0 ? [] : named.slice(0, 2).map((a): Finding => ({ id: `fill-${a.tile}`, icon: a.icon, label: a.label, sub: 'Ülke adını da yaz', goal: { kind: 'fill', text: `${a.label} ` } }));
  const acts: Finding[] = [];
  // "ülke eylem" ya da "eylem ülke": sözcüklerin bir ucu ülke, öteki ucu iş
  for (let cut = 1; cut < words.length && acts.length === 0; cut++) {
    for (const [name, rest] of [[words.slice(0, cut), words.slice(cut)], [words.slice(cut), words.slice(0, cut)]]) {
      if (name.join(' ').length < 3) continue;
      const target = countriesFor(state, name.join(' '), true).find((c) => c.id !== me);
      if (target) acts.push(...actFindings(state, target.id, rest));
    }
  }
  const matching = countriesFor(state, query).slice(0, MAX_FOUND);
  const exact = matching.length > 0 && normalizeSearch(matching[0].name).startsWith(query);
  const countries = matching.map((c): Finding => ({ id: `country-${c.id}`, icon: null, countryId: c.id, label: c.name, sub: formatMoney(c.gdp), goal: { kind: 'country', id: c.id } }));
  const places = best(PLACES, words).map(placeFinding);
  // Önce yazılanın bütününe uyanlar, sonra "ülke + iş" diye bölünenler
  // Tam adı yazılan iş, sözcüğü geçen yerden öncedir
  const actNamed = named.length > 0 && scoreOf(named[0], words) === 3 && !PLACES.some((p) => scoreOf(p, words) === 3);
  const whole = actNamed ? [...here, ...fills, ...places] : [...here, ...places, ...fills];
  const rest = exact ? [...countries, ...whole, ...acts] : [...whole, ...acts, ...countries];
  return rest.slice(0, MAX_FOUND);
}
