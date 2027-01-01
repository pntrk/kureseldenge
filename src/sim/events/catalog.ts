import { holdsElections } from '../elections/engine';
import { bookOf } from '../finance/books';
import { hasResource, isEnergyExporter } from '../identity';
import { isAtWar, warsOf } from '../military/war';
import { shortageOf } from '../trade/effects';
import { getRelation } from '../diplomacy/relations';
import { isHuman } from '../seats';
import { gambleTest } from './chance';
import { needWhy } from './fit';
import { zaman } from '../clock';
import type { Country, EventKind, GameState } from '../types';
import { describeEffects, describeGamble, gambleNeed, type EventEffect } from './effectText';
import { tx } from '../../i18n';

export interface EventOption {
  label: string;
  base?: string; // etkilerden önceki ad (şartlı seçenekte sonuç sonradan yazılır)
  hint?: string;
  effects?: EventEffect[]; // varsa olay veriyle uygulanır (yeni olaylar)
}

export interface EventDef {
  kind: EventKind;
  label: string;
  description: string;
  weight: number;
  eligible(state: GameState, id: string): boolean;
  options: EventOption[]; // ilk seçenek yapay zekânın seçimidir; boşsa karar sorulmaz
  effects?: EventEffect[]; // seçeneksiz yeni olayların etkileri
  chainOnly?: boolean; // yalnızca bir kararın sonucu olarak gelir, rastgele çekilmez
  playerOnly?: boolean; // yapay zekâya hiç gelmez
  playerWeight?: number; // oyuncu ülkesinde farklı ağırlık (yoksa weight)
}

/** Seçenek: etiketin sonuna etkilerin özeti eklenir; `hint` gizli sonuçlar için ipucu. */
const opt = (label: string, effects: EventEffect[], hint?: string): EventOption => {
  const summary = [describeEffects(effects), hint].filter(Boolean).join('; ');
  return { label: summary ? `${label} (${summary})` : label, base: label, hint, effects };
};
/** Seçeneklerin oyuncuya gösterilen hâli: her sonuç kesindir; şartlı olan o an çıkacak sonucuyla, sonradan gelen günüyle yazılır. */
export function optionLabels(state: GameState, kind: EventKind, id: string, other: string | null): string[] {
  const gdp = state.countries[id]?.gdp;
  const text = (e: EventEffect): string | null => {
    if (e.type === 'gamble') return describeGamble(e, gambleTest(state, id, other, e), gdp);
    if (e.type !== 'chain') return describeEffects([e], gdp) || null;
    const sonra = describeEffects(EVENTS[e.kind].effects ?? [], gdp);
    return e.delay === 'afterElection' ? tx`seçimden sonra ${sonra}` : tx`${zaman(e.delay)} sonra ${sonra}`;
  };
  return EVENTS[kind].options.map((o) => {
    if (!o.base || !o.effects?.length) return o.label;
    return `${o.base} (${o.effects.map(text).filter(Boolean).join(o.effects.some((e) => e.type === 'gamble' || e.type === 'chain') ? '; ' : ', ')})`;
  });
}
/** Seçeneğin şartı (güç, istikrar, itibar) ve bugün tutup tutmadığı; şartsızsa boş. */
export const optionNeed = (state: GameState, kind: EventKind, id: string, other: string | null, i: number): string =>
  (EVENTS[kind].options[i]?.effects ?? []).map((e) => (e.type === 'gamble' ? gambleNeed(e, gambleTest(state, id, other, e)) : '')).filter(Boolean).join(' ');
const country = (s: GameState, id: string): Country => s.countries[id];
const daysToElection = (s: GameState, id: string) => {
  const next = country(s, id).nextElection;
  return next === null ? Infinity : next - s.day;
};
/** Doğalgaz boru hattı için alıcı: enerji ithal eden komşular. */
export function pipelineBuyers(state: GameState, id: string): string[] {
  return neighborsOf(state, id).filter((n) => !isEnergyExporter(state.countries[n]) && !isAtWar(state, id, n));
}

const always = () => true;
const neighborsOf = (state: GameState, id: string) => (state.neighbors[id] ?? []).filter((n) => state.countries[n]);

/** Sınır olayının karşı tarafı: zaten savaşılan ya da uydu/efendi ilişkisindeki komşuyla ayrıca sınır olayı çıkmaz. */
export function borderRivals(state: GameState, id: string): string[] {
  return neighborsOf(state, id).filter((n) => !isAtWar(state, id, n) && state.countries[n].overlordId !== id && state.countries[id].overlordId !== n);
}

/** Yakınlaşma adayları: komşular ve komşuların komşuları, yoksa herhangi bir ülke; savaşılanlar hariç. */
export function rapprochementPartners(state: GameState, id: string): string[] {
  const near = state.neighbors[id] ?? [];
  const ok = (n: string) => n !== id && Boolean(state.countries[n]) && !isAtWar(state, id, n);
  const region = [...new Set([...near, ...near.flatMap((n) => state.neighbors[n] ?? [])])].filter(ok);
  return region.length > 0 ? region : Object.keys(state.countries).filter(ok);
}

/** Mülteci kaynağı olabilecek komşular: savaşta ya da istikrarı 30'un altında. */
export function refugeeSources(state: GameState, id: string): string[] {
  return neighborsOf(state, id).filter((n) => state.countries[n].stability < 30 || Object.values(state.wars).some((w) => w.attacker === n || w.defender === n) || isAtWar(state, id, n));
}

/** Soğuk ülkeler: komşular ve komşularının komşuları içinde ilişkisi −15'in altında olanlar. */
export function coldOnes(state: GameState, id: string): string[] {
  const near = state.neighbors[id] ?? [];
  return [...new Set([...near, ...near.flatMap((n) => state.neighbors[n] ?? [])])].filter((n) => n !== id && state.countries[n] && !isAtWar(state, id, n) && getRelation(state, id, n) < -15 && state.countries[n].overlordId !== id);
}
export const coldNeighbors = (state: GameState, id: string): string[] => coldOnes(state, id).filter((n) => (state.neighbors[id] ?? []).includes(n));
/** Dost ülkeler: müttefikler ve ilişkisi 25'in üstündeki yakın ülkeler. */
export function warmOnes(state: GameState, id: string): string[] {
  const near = state.neighbors[id] ?? [];
  return [...new Set([...near, ...near.flatMap((n) => state.neighbors[n] ?? [])])].filter((n) => n !== id && state.countries[n] && !isAtWar(state, id, n) && getRelation(state, id, n) >= 25);
}
/** Gerçekten zorda olan dost ülkeler: savaşta, istikrarsız ya da kasası boş. */
export const needyFriends = (state: GameState, id: string): string[] => warmOnes(state, id).filter((n) => needWhy(state, n) !== '');
/** Oyuncunun karışmadığı savaşların tarafları (barışı bir insanın kararına kalmayanlar). */
export function warringOthers(state: GameState, id: string): string[] {
  const out = new Set<string>();
  for (const w of Object.values(state.wars)) if (!w.allyOf && !isHuman(state, w.attacker) && !isHuman(state, w.defender)) for (const x of [w.attacker, w.defender]) if (state.countries[x] && !isAtWar(state, id, x) && getRelation(state, id, x) > -40) out.add(x);
  return [...out];
}
export const enemiesOf = (state: GameState, id: string): string[] => warsOf(state, id).map((w) => (w.attacker === id ? w.defender : w.attacker)).filter((n) => state.countries[n]);

export const EVENTS: Record<EventKind, EventDef> = {
  earthquake: {
    kind: 'earthquake', label: tx('Deprem'), description: tx('Büyük bir deprem şehirleri yıktı. Onarım bitene dek gelirin düşük kalacak.'), weight: 1, eligible: always,
    options: [
      opt(tx('Uluslararası yardım iste'), [{ type: 'gdp', pct: -0.02 }, { type: 'stability', amount: -2 }, { type: 'debt', gdpShare: 0.005 }, { type: 'growth', rate: -0.03, days: 180 }]),
      opt(tx('Kendi kaynaklarınla onar'), [{ type: 'gdp', pct: -0.02 }, { type: 'stability', amount: -5 }, { type: 'treasury', gdpShare: 0.005 }, { type: 'growth', rate: -0.015, days: 180 }]),
      opt(tx('Bir şey yapma'), [{ type: 'gdp', pct: -0.02 }, { type: 'stability', amount: -5 }, { type: 'growth', rate: -0.03, days: 180 }]),
    ],
  },
  crisis: {
    kind: 'crisis', label: tx('Ekonomik kriz'), description: tx('Borcun büyüdükçe piyasalar sana güvenmiyor, bankalar sarsıldı.'), weight: 1, eligible: always,
    options: [
      opt(tx('Teşvik paketi'), [{ type: 'debt', gdpShare: 0.015 }, { type: 'growth', rate: -0.01, days: 240 }]),
      opt(tx('Kemer sıkma'), [{ type: 'stability', amount: -8 }, { type: 'growth', rate: -0.02, days: 240 }]),
    ],
  },
  boom: { kind: 'boom', label: tx('Ekonomik patlama'), description: tx('Yatırımlar ve ihracat rekor kırıyor.'), weight: 1, eligible: always, options: [], effects: [{ type: 'growth', rate: 0.03, days: 365 }] },
  govCrisis: {
    kind: 'govCrisis', label: tx('Hükümet krizi'), description: tx('Koalisyon dağıldı, sokaklar karışık.'), weight: 1,
    eligible: (s, id) => country(s, id).regime !== 'authoritarian',
    options: [
      opt(tx('Hükümeti yeniden kur'), [{ type: 'stability', amount: -10 }, { type: 'growth', rate: -0.01, days: 90 }]),
      opt(tx('Sıkıyönetim'), [{ type: 'stability', amount: -5 }, { type: 'relation', target: 'neighbors', amount: -10 }]),
    ],
  },
  coup: {
    kind: 'coup', label: tx('Darbe'), description: tx('Ordunun bir kısmı yönetime el koydu.'), weight: 1, options: [],
    // istikrarsızlıkta ya da halkın desteğini yitirmiş otoriter yönetimde
    eligible: (s, id) => s.countries[id].stability < 35 || (s.countries[id].regime === 'authoritarian' && s.countries[id].support < 30),
  },
  // Yeni olay türleri eklenince sınır olaylarının (savaşa tırmanma kaynağı) dünyadaki payı korunsun diye ağırlık 4'ten 8'e çıktı;
  // oyuncuda 4 kalır ki oyuncunun karar pencereleri çeşitli olsun.
  border: {
    kind: 'border', label: tx('Sınır olayı'), description: tx('Sınırda silahlı bir çatışma çıktı.'), weight: 8, playerWeight: 4, eligible: (s, id) => borderRivals(s, id).length > 0,
    options: [{ label: tx('Sert karşılık ver (ilişki −60, istikrar +5)') }, { label: tx('Özür dile (ilişki −15, istikrar −3)') }],
  },
  discovery: { kind: 'discovery', label: tx('Kaynak keşfi'), description: tx('Büyük bir enerji yatağı bulundu; komşular kıskanıyor.'), weight: 1, eligible: always, options: [], effects: [{ type: 'growth', rate: 0.02, days: 730 }, { type: 'relation', target: 'neighbors', amount: -10 }] },
  refugees: {
    kind: 'refugees', label: tx('Mülteci dalgası'), description: tx('Komşudaki kaos yüz binleri sınıra yığdı.'), weight: 1, eligible: (s, id) => refugeeSources(s, id).length > 0,
    options: [{ label: tx('Sınırı kapat (istikrar −5, işsizlik +2, kaynakla ilişki −15)') }, { label: tx('Kabul et (istikrar −10, işsizlik +2, kaynakla ilişki +15)') }],
  },
  pandemic: {
    kind: 'pandemic', label: tx('Salgın'), description: tx('Hızla yayılan bir hastalık hastaneleri doldurdu.'), weight: 1, eligible: always,
    options: [
      opt(tx('Hayat devam etsin'), [{ type: 'calm', amount: -0.1, days: 120 }, { type: 'growth', rate: -0.02, days: 120 }]),
      opt(tx('Karantina'), [{ type: 'growth', rate: -0.05, days: 120 }]),
    ],
  },
  rapprochement: {
    kind: 'rapprochement', label: tx('Diplomatik yakınlaşma'), description: tx('Liderler bir zirvede yakınlaştı.'), weight: 2,
    eligible: (s, id) => rapprochementPartners(s, id).length > 0, options: [], effects: [{ type: 'relation', target: 'other', amount: 30 }],
  },
  tech: { kind: 'tech', label: tx('Teknoloji atılımı'), description: tx('Yerli bir buluş verimliliği artırdı.'), weight: 1, eligible: always, options: [], effects: [{ type: 'growth', rate: 0.015, days: 1095 }] },

  // ── Ülke kimliğine bağlı olaylar ──
  opecCut: {
    kind: 'opecCut', label: tx('OPEC kesinti kararı'), description: tx('Petrol üreticileri fiyatları yükseltmek için üretimi kısmayı önerdi.'), weight: 1,
    eligible: (s, id) => hasResource(country(s, id), 'oil'),
    options: [
      opt(tx('Kesintiye katıl'), [{ type: 'energyShock', amount: 0.25 }, { type: 'stability', amount: 2 }]),
      opt(tx('Reddet ve pompala'), [{ type: 'growth', rate: 0.01, days: 180 }, { type: 'relation', target: 'oilExporters', amount: -10 }, { type: 'chain', kind: 'opecRetaliation', delay: 60 }]),
    ],
  },
  shaleBoom: {
    kind: 'shaleBoom', label: tx('Kaya gazı devrimi'), description: tx('Yeni sondaj teknikleri dev rezervleri açtı; dünya piyasası enerjiyle doldu.'), weight: 1, options: [],
    eligible: (s, id) => isEnergyExporter(country(s, id)) && country(s, id).gdp / Math.max(1, country(s, id).population) >= 20_000,
    effects: [{ type: 'energyShock', amount: -0.2 }, { type: 'growth', rate: 0.01, days: 365 }],
  },
  pipelineDeal: {
    kind: 'pipelineDeal', label: tx('Boru hattı anlaşması'), description: tx('Enerji açığı olan bir komşu, uzun vadeli doğalgaz boru hattı öneriyor.'), weight: 1,
    eligible: (s, id) => hasResource(country(s, id), 'gas') && pipelineBuyers(s, id).length > 0,
    options: [opt(tx('İmzala'), [{ type: 'relation', target: 'other', amount: 20 }, { type: 'growth', rate: 0.008, days: 730 }]), opt(tx('Reddet'), [])],
  },
  energyCrisis: {
    kind: 'energyCrisis', label: tx('Enerji krizi'), description: tx('Elektrik ve akaryakıt faturaları uçtu; sanayi ve haneler zorlanıyor.'), weight: 1,
    eligible: (s, id) => !isEnergyExporter(country(s, id)) && s.energyPrice >= 1.4,
    options: [
      opt(tx('Sübvansiyon'), [{ type: 'treasury', gdpShare: 0.01 }, { type: 'support', amount: 3 }, { type: 'chain', kind: 'subsidyBill', delay: 180 }]),
      opt(tx('Fiyatı yansıt'), [{ type: 'support', amount: -8 }, { type: 'growth', rate: -0.01, days: 180 }]),
    ],
  },
  drought: {
    kind: 'drought', label: tx('Kuraklık'), description: tx('Yağmur yağmadı; hasat çöküyor, çiftçiler zor durumda.'), weight: 1,
    eligible: (s, id) => hasResource(country(s, id), 'agriculture'),
    options: [opt(tx('Çiftçiye destek'), [{ type: 'treasury', gdpShare: 0.005 }]), opt(tx('Piyasaya bırak'), [{ type: 'support', amount: -6 }, { type: 'growth', rate: -0.015, days: 270 }])],
  },
  goodHarvest: {
    kind: 'goodHarvest', label: tx('Bereketli hasat'), description: tx('Rekor hasat ihracatı ve kırsal geliri artırdı.'), weight: 1, options: [],
    eligible: (s, id) => hasResource(country(s, id), 'agriculture'),
    effects: [{ type: 'growth', rate: 0.01, days: 365 }, { type: 'support', amount: 3 }],
  },
  tourismBoom: {
    kind: 'tourismBoom', label: tx('Turizm patlaması'), description: tx('Ülke yılın gözde tatil rotası oldu; oteller dolup taşıyor.'), weight: 1, options: [],
    eligible: (s, id) => hasResource(country(s, id), 'tourism') && country(s, id).stability >= 55,
    effects: [{ type: 'growth', rate: 0.015, days: 365 }],
  },
  touristFlight: {
    kind: 'touristFlight', label: tx('Turist kaçışı'), description: tx('Güvenlik kaygıları rezervasyonları iptal ettirdi.'), weight: 1, options: [],
    eligible: (s, id) => hasResource(country(s, id), 'tourism') && (warsOf(s, id).length > 0 || country(s, id).stability < 40),
    effects: [{ type: 'growth', rate: -0.02, days: 365 }, { type: 'unemployment', amount: 1 }],
  },
  factoryStrike: {
    kind: 'factoryStrike', label: tx('Fabrika grevi'), description: tx('Sanayi işçileri ücret artışı için üretimi durdurdu.'), weight: 1,
    eligible: (s, id) => hasResource(country(s, id), 'industry'),
    options: [
      opt(tx('Ücretleri artır'), [{ type: 'treasury', gdpShare: 0.003 }, { type: 'support', amount: 4 }]),
      opt(tx('Bastır'), [{ type: 'support', amount: -6 }, { type: 'stability', amount: -3 }, { type: 'chain', kind: 'strikeWave', delay: 60 }]),
    ],
  },
  techGiant: {
    kind: 'techGiant', label: tx('Teknoloji devi doğdu'), description: tx('Yerli bir girişim küresel bir teknoloji şirketine dönüştü.'), weight: 1, options: [],
    eligible: (s, id) => hasResource(country(s, id), 'tech'),
    effects: [{ type: 'growth', rate: 0.012, days: 730 }],
  },
  cyberAttack: {
    kind: 'cyberAttack', label: tx('Siber saldırı'), description: tx('Bankalar ve enerji şebekesi hedef alındı; izler bir rakibi gösteriyor.'), weight: 1,
    eligible: (s, id) => Object.keys(s.countries).some((c) => c !== id),
    options: [
      opt(tx('Karşı operasyon'), [{ type: 'treasury', gdpShare: 0.002 }, { type: 'relation', target: 'other', amount: -15 }]),
      opt(tx('Sessiz kal'), [{ type: 'gdp', pct: -0.005 }, { type: 'stability', amount: -3 }]),
    ],
  },
  investmentWave: {
    kind: 'investmentWave', label: tx('Yatırım dalgası'), description: tx('Güven ortamı yabancı sermayeyi çekti.'), weight: 1, options: [],
    eligible: (s, id) => country(s, id).stability >= 65 && warsOf(s, id).length === 0,
    effects: [{ type: 'growth', rate: 0.01, days: 365 }],
  },
  scandal: {
    kind: 'scandal', label: tx('Yolsuzluk skandalı'), description: tx('Bir bakanın ihale yolsuzluğu basına sızdı.'), weight: 1,
    eligible: (s, id) => country(s, id).regime !== 'authoritarian',
    options: [
      opt(tx('Bakanı görevden al'), [{ type: 'stability', amount: -3 }, { type: 'support', amount: -3 }]),
      opt(tx('İnkâr et'), [{ type: 'support', amount: -4 }, { type: 'chain', kind: 'scandalGrows', delay: 120 }]),
    ],
  },
  protests: {
    kind: 'protests', label: tx('Kitlesel protestolar'), description: tx('Hükümete öfkelenen kalabalıklar meydanları doldurdu.'), weight: 1,
    eligible: (s, id) => country(s, id).support < 40,
    options: [
      opt(tx('Diyalog'), [{ type: 'taxCut', points: 2 }, { type: 'support', amount: 6 }]),
      opt(tx('Sert müdahale'), [{ type: 'stability', amount: 4 }, { type: 'support', amount: -10 }, { type: 'relation', target: 'democracies', amount: -5 }, { type: 'chain', kind: 'unrestReturns', delay: 90 }]),
    ],
  },
  electionPromises: {
    kind: 'electionPromises', label: tx('Seçim vaatleri'), description: tx('Seçim yaklaşıyor; parti kurmayları cömert bir paket istiyor.'), weight: 1,
    eligible: (s, id) => country(s, id).regime === 'democracy' && daysToElection(s, id) >= 60 && daysToElection(s, id) <= 240 && holdsElections(s, id),
    options: [
      opt(tx('Popülist paket'), [{ type: 'debt', gdpShare: 0.02 }, { type: 'support', amount: 10 }, { type: 'chain', kind: 'billsArrive', delay: 'afterElection' }]),
      opt(tx('Sorumlu bütçe'), [{ type: 'support', amount: -2 }]),
    ],
  },
  corruptionRing: {
    kind: 'corruptionRing', label: tx('Yolsuzluk ağı'), description: tx('Devlet ihalelerini yöneten bir çıkar ağı ortaya çıktı.'), weight: 1,
    eligible: (s, id) => country(s, id).regime !== 'democracy',
    options: [opt(tx('Soruşturma'), [{ type: 'stability', amount: -4 }, { type: 'growth', rate: 0.005, days: 730 }]), opt(tx('Göz yum'), [{ type: 'growth', rate: -0.008, days: 730 }])],
  },
  reformMovement: {
    kind: 'reformMovement', label: tx('Reform hareketi'), description: tx('Öğrenciler ve aydınlar siyasi açılım istiyor.'), weight: 1,
    eligible: (s, id) => country(s, id).regime === 'authoritarian',
    options: [opt(tx('Aç'), [{ type: 'support', amount: 8 }, { type: 'stability', amount: -6 }]), opt(tx('Bastır'), [{ type: 'support', amount: -8 }, { type: 'stability', amount: 3 }])],
  },
  nationalPride: {
    kind: 'nationalPride', label: tx('Ulusal başarı'), description: tx('Milli takım ya da bilim insanları dünyada büyük bir başarı kazandı.'), weight: 1, options: [],
    eligible: always,
    effects: [{ type: 'support', amount: 6 }],
  },
  brainDrain: {
    kind: 'brainDrain', label: tx('Beyin göçü'), description: tx('Genç ve eğitimli nüfus fırsat için yurt dışına gidiyor.'), weight: 1, options: [],
    eligible: (s, id) => country(s, id).unemployment >= 10 || country(s, id).support < 35,
    effects: [{ type: 'growth', rate: -0.007, days: 730 }],
  },

  // ── Dinamik ekonomi, cephe ve diplomasi olayları ──
  costOfLiving: {
    kind: 'costOfLiving',
    label: tx('Geçim sıkıntısı dalgası'),
    description: tx('Yüksek fiyatlar ve temel mal baskısı hanelerin alım gücünü zorluyor; kamuoyu adım bekliyor.'),
    weight: 1.4,
    eligible: (s, id) => (bookOf(s, id)?.inflation ?? 0) >= 12 || shortageOf(s, id, 'food') >= 0.12,
    options: [
      opt(tx('Hedefli geçim desteği'), [{ type: 'treasury', gdpShare: 0.008 }, { type: 'support', amount: 6 }, { type: 'chain', kind: 'costOfLivingCrisis', delay: 120 }]),
      opt(tx('Sıkı mali disiplin'), [{ type: 'support', amount: -5 }, { type: 'stability', amount: 3 }, { type: 'growth', rate: -0.005, days: 180 }]),
    ],
  },
  warWeariness: {
    kind: 'warWeariness',
    label: tx('Savaş yorgunluğu tartışması'),
    description: tx('Uzayan çatışmalar cephe gerisinde moral ve ekonomi baskısını büyütüyor.'),
    weight: 1.5,
    eligible: (s, id) => warsOf(s, id).length > 0 && (country(s, id).warExhaustion ?? 0) >= 35,
    options: [
      opt(tx('Cephe gerisi seferberliği'), [{ type: 'treasury', gdpShare: 0.006 }, { type: 'stability', amount: 4 }, { type: 'support', amount: 4 }]),
      opt(tx('Diplomatik çözüm mesajı'), [{ type: 'support', amount: 6 }, { type: 'stability', amount: -2 }, { type: 'growth', rate: 0.004, days: 180 }]),
    ],
  },
  armsExportBoom: {
    kind: 'armsExportBoom',
    label: tx('Savunma ihracatı talebi'),
    description: tx('Küresel gerilimler yerli savunma ve sanayi tesislerine rekor dış sipariş getirdi.'),
    weight: 1.2,
    eligible: (s, id) => (hasResource(country(s, id), 'industry') || hasResource(country(s, id), 'tech')) && Object.keys(s.wars).length >= 2 && warsOf(s, id).length === 0,
    options: [
      opt(tx('İhracat hatlarını genişlet'), [{ type: 'gdp', pct: 0.006 }, { type: 'growth', rate: 0.01, days: 365 }, { type: 'support', amount: 2 }]),
      opt(tx('Üretimi ulusal stoka ayır'), [{ type: 'stability', amount: 3 }, { type: 'growth', rate: 0.004, days: 365 }]),
    ],
  },
  diplomaticSummit: {
    kind: 'diplomaticSummit',
    label: tx('Bölgesel işbirliği zirvesi'),
    description: tx('Bölgesel bir ortakla ticaret koridorları ve güvenlik gündemli üst düzey zirve fırsatı doğdu.'),
    weight: 1.2,
    eligible: (s, id) => rapprochementPartners(s, id).length > 0 && (country(s, id).threat ?? 0) < 40,
    options: [
      opt(tx('Stratejik diyalog bildirisi'), [{ type: 'relation', target: 'other', amount: 14 }, { type: 'support', amount: 3 }]),
      opt(tx('Ticaret koridoru protokolü'), [{ type: 'relation', target: 'other', amount: 8 }, { type: 'growth', rate: 0.008, days: 365 }]),
    ],
  },

  // ── Duruma bağlı, riskli seçenekli kararlar (yalnız oyuncuya) ──
  spyRing: {
    kind: 'spyRing', label: tx('Casus ağı yakalandı'), description: tx('İstihbarat, başkentte çalışan yabancı ajanları suçüstü yakaladı.'), weight: 1.2, playerOnly: true,
    eligible: (s, id) => coldOnes(s, id).length > 0,
    options: [
      opt(tx('Dünyaya duyur'), [{ type: 'support', amount: 6 }, { type: 'relation', target: 'other', amount: -15 }]),
      opt(tx('Sessizce takas et'), [{ type: 'relation', target: 'other', amount: 12 }, { type: 'capital', amount: 4 }]),
      opt(tx('Kendi tarafına çevir'), [{ type: 'gamble', tilt: 'stability', win: [{ type: 'capital', amount: 14 }, { type: 'growth', rate: 0.006, days: 240 }], lose: [{ type: 'stability', amount: -5 }, { type: 'relation', target: 'other', amount: -20 }] }]),
    ],
  },
  borderShow: {
    kind: 'borderShow', label: tx('Sınırda gövde gösterisi'), description: tx('Komşu ordu sınırda tatbikata başladı. Kurmaylar nasıl karşılık vereceğini soruyor.'), weight: 2, playerOnly: true,
    eligible: (s, id) => coldNeighbors(s, id).length > 0,
    options: [
      opt(tx('Daha büyük tatbikat yap'), [{ type: 'treasury', gdpShare: 0.002 }, { type: 'gamble', tilt: 'power', win: [{ type: 'truce', days: 150 }, { type: 'support', amount: 4 }], lose: [{ type: 'relation', target: 'other', amount: -20 }] }]),
      opt(tx('Kırmızı hat görüşmesi öner'), [{ type: 'capital', amount: -6 }, { type: 'relation', target: 'other', amount: 10 }, { type: 'truce', days: 60 }]),
      opt(tx('Görmezden gel'), [{ type: 'support', amount: -4 }]),
    ],
  },
  mediation: {
    kind: 'mediation', label: tx('Arabuluculuk isteği'), description: tx('Savaşan bir ülke, tarafları masaya oturtmanı istiyor.'), weight: 1.3, playerOnly: true,
    eligible: (s, id) => warringOthers(s, id).length > 0,
    options: [
      opt(tx('Masayı kur'), [{ type: 'gamble', tilt: 'credibility', win: [{ type: 'mediate' }, { type: 'relation', target: 'other', amount: 20 }, { type: 'capital', amount: 12 }], lose: [{ type: 'capital', amount: -6 }, { type: 'support', amount: -2 }] }]),
      opt(tx('Ona silah sat'), [{ type: 'income', gdpShare: 0.008 }, { type: 'relation', target: 'other', amount: 10 }, { type: 'capital', amount: -5 }]),
      opt(tx('Karışma'), []),
    ],
  },
  defector: {
    kind: 'defector', label: tx('Sığınma isteyen bilim insanı'), description: tx('Rakip ülkeden bir mühendis sana geçmek istiyor.'), weight: 1, playerOnly: true,
    eligible: (s, id) => coldOnes(s, id).length > 0,
    options: [
      opt(tx('Kabul et'), [{ type: 'growth', rate: 0.008, days: 365 }, { type: 'relation', target: 'other', amount: -18 }]),
      opt(tx('Geri gönder'), [{ type: 'relation', target: 'other', amount: 15 }, { type: 'support', amount: -3 }]),
    ],
  },
  oreTender: {
    kind: 'oreTender', label: tx('Maden ihalesi'), description: tx('Yeni bulunan maden yatağı için yerli ve yabancı şirketler sıraya girdi.'), weight: 1.1, playerOnly: true,
    eligible: always,
    options: [
      opt(tx('Yabancı şirkete ver'), [{ type: 'income', gdpShare: 0.01 }, { type: 'support', amount: -4 }]),
      opt(tx('Devlet işletsin'), [{ type: 'treasury', gdpShare: 0.004 }, { type: 'growth', rate: 0.007, days: 480 }]),
      opt(tx('Hızlı ve denetimsiz aç'), [{ type: 'income', gdpShare: 0.014 }, { type: 'chain', kind: 'mineDisaster', delay: 70 }]),
    ],
  },
  officers: {
    kind: 'officers', label: tx('Subaylar huzursuz'), description: tx('Kışlalarda geciken maaşlar ve terfiler konuşuluyor.'), weight: 1.6, playerOnly: true,
    eligible: (s, id) => country(s, id).stability < 50 || warsOf(s, id).length > 0,
    options: [
      opt(tx('Maaşları artır'), [{ type: 'treasury', gdpShare: 0.006 }, { type: 'stability', amount: 5 }]),
      opt(tx('Komutanları değiştir'), [{ type: 'gamble', tilt: 'stability', win: [{ type: 'stability', amount: 8 }], lose: [{ type: 'stability', amount: -8 }] }]),
      opt(tx('Bekle'), [{ type: 'stability', amount: -2 }]),
    ],
  },
  frontRaid: {
    kind: 'frontRaid', label: tx('Cephede fırsat'), description: tx('Düşman hattında boşluk var. Baskını gücü fazla olan kazanır.'), weight: 4, playerOnly: true,
    eligible: () => false,
    options: [
      opt(tx('Baskın yap'), [{ type: 'gamble', tilt: 'power', win: [{ type: 'front', amount: 9 }, { type: 'support', amount: 4 }], lose: [{ type: 'front', amount: -6 }, { type: 'support', amount: -3 }] }]),
      opt(tx('Sınırlı ilerle'), [{ type: 'front', amount: 2 }]),
      opt(tx('Hattı sağlamlaştır'), [{ type: 'stability', amount: 3 }]),
    ],
  },
  corridor: {
    kind: 'corridor', label: tx('İnsani koridor'), description: tx('Yardım kuruluşları, cephedeki siviller için geçiş istiyor.'), weight: 2, playerOnly: true,
    eligible: (s, id) => warsOf(s, id).length > 0,
    options: [
      opt(tx('Koridoru aç'), [{ type: 'support', amount: 5 }, { type: 'capital', amount: 8 }, { type: 'front', amount: -3 }]),
      opt(tx('Reddet'), [{ type: 'front', amount: 2 }, { type: 'support', amount: -5 }, { type: 'capital', amount: -4 }]),
    ],
  },
  worldFair: {
    kind: 'worldFair', label: tx('Dünya fuarı adaylığı'), description: tx('Dünya fuarı için aday olabilirsin. Adaylığı itibarı yeten ülke kazanır.'), weight: 0.9, playerOnly: true,
    eligible: (s, id) => warsOf(s, id).length === 0,
    options: [
      opt(tx('Aday ol'), [{ type: 'treasury', gdpShare: 0.004 }, { type: 'gamble', tilt: 'credibility', win: [{ type: 'growth', rate: 0.012, days: 365 }, { type: 'support', amount: 8 }, { type: 'capital', amount: 6 }], lose: [{ type: 'support', amount: -3 }] }]),
      opt(tx('Vazgeç'), [{ type: 'support', amount: -1 }]),
    ],
  },
  offshoreDrill: {
    kind: 'offshoreDrill', label: tx('Açık denizde arama'), description: tx('Kıyı açıklarında enerji yatağı bulundu. Sondaj pahalıdır, getirisi zamana yayılır.'), weight: 0.9, playerOnly: true,
    eligible: (s, id) => country(s, id).coastal,
    options: [
      opt(tx('Sondaja başla'), [{ type: 'treasury', gdpShare: 0.005 }, { type: 'growth', rate: 0.01, days: 480 }, { type: 'support', amount: 2 }]),
      opt(tx('Arama hakkını sat'), [{ type: 'income', gdpShare: 0.004 }]),
    ],
  },
  allyPlea: {
    kind: 'allyPlea', label: tx('Dost ülkeden yardım çağrısı'), description: tx('Zor günler geçiren dost bir ülke destek istiyor.'), weight: 1.1, playerOnly: true,
    eligible: (s, id) => needyFriends(s, id).length > 0,
    options: [
      opt(tx('Kredi ve yardım gönder'), [{ type: 'treasury', gdpShare: 0.005 }, { type: 'relation', target: 'other', amount: 22 }, { type: 'capital', amount: 5 }]),
      opt(tx('Uzmanlar gönder'), [{ type: 'relation', target: 'other', amount: 10 }, { type: 'support', amount: -2 }]),
      opt(tx('Kibarca reddet'), [{ type: 'relation', target: 'other', amount: -12 }]),
    ],
  },
  smugglers: {
    kind: 'smugglers', label: tx('Kaçakçılık ağı'), description: tx('Sınır kapılarında büyük bir kaçakçılık ağı ortaya çıktı.'), weight: 0.9, playerOnly: true,
    eligible: (s, id) => neighborsOf(s, id).length > 0,
    options: [
      opt(tx('Büyük baskın düzenle'), [{ type: 'gamble', tilt: 'stability', win: [{ type: 'income', gdpShare: 0.007 }, { type: 'support', amount: 5 }], lose: [{ type: 'stability', amount: -4 }, { type: 'support', amount: -3 }] }]),
      opt(tx('Gümrükleri sıkılaştır'), [{ type: 'stability', amount: 2 }, { type: 'growth', rate: -0.003, days: 180 }]),
    ],
  },

  debtDeal: {
    kind: 'debtDeal', label: tx('Alacaklılar masada'), description: tx('Borcun ağırlaştı. Alacaklılar borcu hafifletmek için şart koşuyor.'), weight: 1, playerOnly: true, eligible: always,
    options: [
      opt(tx('Kemer sıkma karşılığı indirim'), [{ type: 'debtCut', pct: 0.3 }, { type: 'support', amount: -10 }, { type: 'stability', amount: -3 }]),
      opt(tx('Devlet varlıklarını sat'), [{ type: 'income', gdpShare: 0.015 }, { type: 'growth', rate: -0.015, days: 240 }]),
      opt(tx('Masadan kalk'), [{ type: 'support', amount: 4 }, { type: 'capital', amount: -5 }]),
    ],
  },
  unity: {
    kind: 'unity', label: tx('Ulusal birlik çağrısı'), description: tx('Ülke dağılmanın eşiğinde. Muhalefet ve ordu senden bir yol seçmeni bekliyor.'), weight: 1, playerOnly: true, eligible: always,
    options: [
      opt(tx('Muhalefetle güç paylaş'), [{ type: 'stability', amount: 12 }, { type: 'capital', amount: -8 }]),
      opt(tx('Olağanüstü hal ilan et'), [{ type: 'calm', amount: 0.15, days: 120 }, { type: 'support', amount: -8 }, { type: 'relation', target: 'democracies', amount: -5 }]),
      opt(tx('Halka destek paketi'), [{ type: 'treasury', gdpShare: 0.006 }, { type: 'support', amount: 12 }, { type: 'stability', amount: 5 }]),
    ],
  },

  // ── Zincir olayları ──
  mineDisaster: {
    kind: 'mineDisaster', label: tx('Maden kazası'), description: tx('Denetimsiz açılan madende facia yaşandı.'), weight: 0, chainOnly: true, options: [], eligible: always,
    effects: [{ type: 'support', amount: -10 }, { type: 'stability', amount: -5 }, { type: 'treasury', gdpShare: 0.004 }],
  },
  opecRetaliation: {
    kind: 'opecRetaliation', label: tx('OPEC misillemesi'), description: tx('Kesintiye uymayan ülkeye karşı diğer üreticiler piyasayı petrole boğdu.'), weight: 0, chainOnly: true, options: [], eligible: always,
    effects: [{ type: 'energyShock', amount: -0.15 }, { type: 'growth', rate: -0.01, days: 180 }],
  },
  subsidyBill: {
    kind: 'subsidyBill', label: tx('Sübvansiyon faturası'), description: tx('Enerji sübvansiyonlarının bedeli bütçeye yansıdı.'), weight: 0, chainOnly: true, options: [], eligible: always,
    effects: [{ type: 'debt', gdpShare: 0.01 }, { type: 'support', amount: -3 }],
  },
  strikeWave: {
    kind: 'strikeWave', label: tx('Grev dalgası'), description: tx('Bastırılan grev başka sektörlere yayıldı.'), weight: 0, chainOnly: true, options: [], eligible: always,
    effects: [{ type: 'gdp', pct: -0.005 }, { type: 'unemployment', amount: 1 }, { type: 'support', amount: -4 }],
  },
  scandalGrows: {
    kind: 'scandalGrows', label: tx('Skandal büyüyor'), description: tx('İnkâr edilen skandalda yeni belgeler ortaya çıktı.'), weight: 0, chainOnly: true, options: [], eligible: always,
    effects: [{ type: 'support', amount: -12 }, { type: 'stability', amount: -4 }],
  },
  unrestReturns: {
    kind: 'unrestReturns', label: tx('Huzursuzluk geri döndü'), description: tx('Bastırılan protestolar daha büyük kalabalıklarla geri geldi.'), weight: 0, chainOnly: true, options: [], eligible: always,
    effects: [{ type: 'stability', amount: -6 }, { type: 'support', amount: -5 }],
  },
  billsArrive: {
    kind: 'billsArrive', label: tx('Faturalar geldi'), description: tx('Seçim vaatlerinin bedeli bütçeyi zorluyor.'), weight: 0, chainOnly: true, options: [], eligible: always,
    effects: [{ type: 'debt', gdpShare: 0.01 }, { type: 'growth', rate: -0.005, days: 365 }],
  },
  costOfLivingCrisis: {
    kind: 'costOfLivingCrisis', label: tx('Destek bütçeyi zorladı'), description: tx('Karşılıksız geçim destekleri borç ve enflasyon baskısını artırdı.'), weight: 0, chainOnly: true, options: [], eligible: always,
    effects: [{ type: 'debt', gdpShare: 0.01 }, { type: 'support', amount: -5 }, { type: 'stability', amount: -3 }],
  },
};

/** Olayın çekilme ağırlığı: oyuncu ülkesi için `playerWeight` varsa o. */
export function eventWeight(kind: EventKind, isPlayer: boolean): number {
  const def = EVENTS[kind];
  if (def.playerOnly && !isPlayer) return 0;
  return isPlayer && def.playerWeight !== undefined ? def.playerWeight : def.weight;
}
