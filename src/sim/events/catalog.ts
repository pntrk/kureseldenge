import { holdsElections } from '../elections/engine';
import { hasResource, isEnergyExporter } from '../identity';
import { isAtWar, warsOf } from '../military/war';
import type { Country, EventKind, GameState } from '../types';
import { describeEffects, type EventEffect } from './effectText';

export interface EventOption {
  label: string;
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
  playerWeight?: number; // oyuncu ülkesinde farklı ağırlık (yoksa weight)
}

/** Seçenek: etiketin sonuna etkilerin özeti eklenir; `hint` gizli sonuçlar için ipucu. */
const opt = (label: string, effects: EventEffect[], hint?: string): EventOption => {
  const summary = [describeEffects(effects), hint].filter(Boolean).join('; ');
  return { label: summary ? `${label} (${summary})` : label, effects };
};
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

export const EVENTS: Record<EventKind, EventDef> = {
  earthquake: {
    kind: 'earthquake', label: 'Deprem', description: 'Büyük bir deprem şehirleri yıktı. GSYİH %2 düştü; onarım bitene dek büyüme yavaşlayacak.', weight: 1, eligible: always,
    options: [{ label: 'Uluslararası yardım iste (borç +GSYİH %0,5, istikrar −2, büyüme −%3/yıl, 180 gün)' }, { label: 'Kendi kaynaklarınla onar (hazine −GSYİH %1, istikrar −5, büyüme −%1,5/yıl, 180 gün)' }, { label: 'Bir şey yapma (istikrar −5, büyüme −%3/yıl, 180 gün)' }],
  },
  crisis: {
    kind: 'crisis', label: 'Ekonomik kriz', description: 'Bankacılık sistemi sarsıldı, piyasalar çöküyor.', weight: 1, eligible: always,
    options: [{ label: 'Teşvik paketi (borç +GSYİH %3, büyüme −%1/yıl, 365 gün)' }, { label: 'Kemer sıkma (istikrar −8, büyüme −%2/yıl, 365 gün)' }],
  },
  boom: { kind: 'boom', label: 'Ekonomik patlama', description: 'Yatırımlar ve ihracat rekor kırıyor.', weight: 1, eligible: always, options: [] },
  govCrisis: {
    kind: 'govCrisis', label: 'Hükümet krizi', description: 'Koalisyon dağıldı, sokaklar karışık.', weight: 1,
    eligible: (s, id) => country(s, id).regime !== 'authoritarian',
    options: [{ label: 'Hükümeti yeniden kur (istikrar −10, büyüme −%1/yıl, 90 gün)' }, { label: 'Sıkıyönetim (istikrar −5, komşularla ilişki −10)' }],
  },
  coup: {
    kind: 'coup', label: 'Darbe', description: 'Ordunun bir kısmı yönetime el koydu.', weight: 1, options: [],
    // istikrarsızlıkta ya da halkın desteğini yitirmiş otoriter yönetimde
    eligible: (s, id) => s.countries[id].stability < 35 || (s.countries[id].regime === 'authoritarian' && s.countries[id].support < 30),
  },
  // Yeni olay türleri eklenince sınır olaylarının (savaşa tırmanma kaynağı) dünyadaki payı korunsun diye ağırlık 4'ten 8'e çıktı;
  // oyuncuda 4 kalır ki oyuncunun karar pencereleri çeşitli olsun.
  border: {
    kind: 'border', label: 'Sınır olayı', description: 'Sınırda silahlı bir çatışma çıktı.', weight: 8, playerWeight: 4, eligible: (s, id) => borderRivals(s, id).length > 0,
    options: [{ label: 'Sert karşılık ver (ilişki −60, istikrar +5; savaşa dönüşebilir)' }, { label: 'Özür dile (ilişki −15, istikrar −3)' }],
  },
  discovery: { kind: 'discovery', label: 'Kaynak keşfi', description: 'Büyük bir enerji yatağı bulundu; komşular kıskanıyor.', weight: 1, eligible: always, options: [] },
  refugees: {
    kind: 'refugees', label: 'Mülteci dalgası', description: 'Komşudaki kaos yüz binleri sınıra yığdı.', weight: 1, eligible: (s, id) => refugeeSources(s, id).length > 0,
    options: [{ label: 'Sınırı kapat (istikrar −5, işsizlik +2, kaynakla ilişki −15)' }, { label: 'Kabul et (istikrar −10, işsizlik +2, kaynakla ilişki +15)' }],
  },
  pandemic: {
    kind: 'pandemic', label: 'Salgın', description: 'Hızla yayılan bir hastalık hastaneleri doldurdu.', weight: 1, eligible: always,
    options: [{ label: 'Hayat devam etsin (istikrar günde −0,1, büyüme −%2/yıl, 120 gün)' }, { label: 'Karantina (büyüme −%5/yıl, 120 gün, istikrar korunur)' }],
  },
  rapprochement: {
    kind: 'rapprochement', label: 'Diplomatik yakınlaşma', description: 'Liderler bir zirvede yakınlaştı.', weight: 2,
    eligible: (s, id) => rapprochementPartners(s, id).length > 0, options: [],
  },
  tech: { kind: 'tech', label: 'Teknoloji atılımı', description: 'Yerli bir buluş verimliliği artırdı.', weight: 1, eligible: always, options: [] },

  // ── Ülke kimliğine bağlı olaylar ──
  opecCut: {
    kind: 'opecCut', label: 'OPEC kesinti kararı', description: 'Petrol üreticileri fiyatları yükseltmek için üretimi kısmayı önerdi.', weight: 1,
    eligible: (s, id) => hasResource(country(s, id), 'oil'),
    options: [
      opt('Kesintiye katıl', [{ type: 'energyShock', amount: 0.25 }, { type: 'stability', amount: 2 }]),
      opt('Reddet ve pompala', [{ type: 'growth', rate: 0.01, days: 180 }, { type: 'relation', target: 'oilExporters', amount: -10 }, { type: 'chain', kind: 'opecRetaliation', delay: 60 }], 'misilleme gelebilir'),
    ],
  },
  shaleBoom: {
    kind: 'shaleBoom', label: 'Kaya gazı devrimi', description: 'Yeni sondaj teknikleri dev rezervleri açtı; dünya piyasası enerjiyle doldu.', weight: 1, options: [],
    eligible: (s, id) => isEnergyExporter(country(s, id)) && country(s, id).gdp / Math.max(1, country(s, id).population) >= 20_000,
    effects: [{ type: 'energyShock', amount: -0.2 }, { type: 'growth', rate: 0.01, days: 365 }],
  },
  pipelineDeal: {
    kind: 'pipelineDeal', label: 'Boru hattı anlaşması', description: 'Enerji açığı olan bir komşu, uzun vadeli doğalgaz boru hattı öneriyor.', weight: 1,
    eligible: (s, id) => hasResource(country(s, id), 'gas') && pipelineBuyers(s, id).length > 0,
    options: [opt('İmzala', [{ type: 'relation', target: 'other', amount: 20 }, { type: 'growth', rate: 0.008, days: 730 }]), opt('Reddet', [])],
  },
  energyCrisis: {
    kind: 'energyCrisis', label: 'Enerji krizi', description: 'Elektrik ve akaryakıt faturaları uçtu; sanayi ve haneler zorlanıyor.', weight: 1,
    eligible: (s, id) => !isEnergyExporter(country(s, id)) && s.energyPrice >= 1.4,
    options: [
      opt('Sübvansiyon', [{ type: 'treasury', gdpShare: 0.01 }, { type: 'support', amount: 3 }, { type: 'chain', kind: 'subsidyBill', delay: 180 }], 'faturası sonra gelir'),
      opt('Fiyatı yansıt', [{ type: 'support', amount: -8 }, { type: 'growth', rate: -0.01, days: 180 }]),
    ],
  },
  drought: {
    kind: 'drought', label: 'Kuraklık', description: 'Yağmur yağmadı; hasat çöküyor, çiftçiler zor durumda.', weight: 1,
    eligible: (s, id) => hasResource(country(s, id), 'agriculture'),
    options: [opt('Çiftçiye destek', [{ type: 'treasury', gdpShare: 0.005 }]), opt('Piyasaya bırak', [{ type: 'support', amount: -6 }, { type: 'growth', rate: -0.015, days: 270 }])],
  },
  goodHarvest: {
    kind: 'goodHarvest', label: 'Bereketli hasat', description: 'Rekor hasat ihracatı ve kırsal geliri artırdı.', weight: 1, options: [],
    eligible: (s, id) => hasResource(country(s, id), 'agriculture'),
    effects: [{ type: 'growth', rate: 0.01, days: 365 }, { type: 'support', amount: 3 }],
  },
  tourismBoom: {
    kind: 'tourismBoom', label: 'Turizm patlaması', description: 'Ülke yılın gözde tatil rotası oldu; oteller dolup taşıyor.', weight: 1, options: [],
    eligible: (s, id) => hasResource(country(s, id), 'tourism') && country(s, id).stability >= 55,
    effects: [{ type: 'growth', rate: 0.015, days: 365 }],
  },
  touristFlight: {
    kind: 'touristFlight', label: 'Turist kaçışı', description: 'Güvenlik kaygıları rezervasyonları iptal ettirdi.', weight: 1, options: [],
    eligible: (s, id) => hasResource(country(s, id), 'tourism') && (warsOf(s, id).length > 0 || country(s, id).stability < 40),
    effects: [{ type: 'growth', rate: -0.02, days: 365 }, { type: 'unemployment', amount: 1 }],
  },
  factoryStrike: {
    kind: 'factoryStrike', label: 'Fabrika grevi', description: 'Sanayi işçileri ücret artışı için üretimi durdurdu.', weight: 1,
    eligible: (s, id) => hasResource(country(s, id), 'industry'),
    options: [
      opt('Ücretleri artır', [{ type: 'treasury', gdpShare: 0.003 }, { type: 'support', amount: 4 }]),
      opt('Bastır', [{ type: 'support', amount: -6 }, { type: 'stability', amount: -3 }, { type: 'chain', kind: 'strikeWave', delay: 60 }], 'grev yayılabilir'),
    ],
  },
  techGiant: {
    kind: 'techGiant', label: 'Teknoloji devi doğdu', description: 'Yerli bir girişim küresel bir teknoloji şirketine dönüştü.', weight: 1, options: [],
    eligible: (s, id) => hasResource(country(s, id), 'tech'),
    effects: [{ type: 'growth', rate: 0.012, days: 730 }],
  },
  cyberAttack: {
    kind: 'cyberAttack', label: 'Siber saldırı', description: 'Bankalar ve enerji şebekesi hedef alındı; izler bir rakibi gösteriyor.', weight: 1,
    eligible: (s, id) => Object.keys(s.countries).some((c) => c !== id),
    options: [
      opt('Karşı operasyon', [{ type: 'treasury', gdpShare: 0.002 }, { type: 'relation', target: 'other', amount: -15 }]),
      opt('Sessiz kal', [{ type: 'gdp', pct: -0.005 }, { type: 'stability', amount: -3 }]),
    ],
  },
  investmentWave: {
    kind: 'investmentWave', label: 'Yatırım dalgası', description: 'Güven ortamı yabancı sermayeyi çekti.', weight: 1, options: [],
    eligible: (s, id) => country(s, id).stability >= 65 && warsOf(s, id).length === 0,
    effects: [{ type: 'growth', rate: 0.01, days: 365 }],
  },
  scandal: {
    kind: 'scandal', label: 'Yolsuzluk skandalı', description: 'Bir bakanın ihale yolsuzluğu basına sızdı.', weight: 1,
    eligible: (s, id) => country(s, id).regime !== 'authoritarian',
    options: [
      opt('Bakanı görevden al', [{ type: 'stability', amount: -3 }, { type: 'support', amount: -3 }]),
      opt('İnkâr et', [{ type: 'support', amount: -4 }, { type: 'chain', kind: 'scandalGrows', delay: 120, chance: 0.5 }], 'yeni belgeler çıkabilir'),
    ],
  },
  protests: {
    kind: 'protests', label: 'Kitlesel protestolar', description: 'Hükümete öfkelenen kalabalıklar meydanları doldurdu.', weight: 1,
    eligible: (s, id) => country(s, id).support < 40,
    options: [
      opt('Diyalog', [{ type: 'taxCut', points: 2 }, { type: 'support', amount: 6 }]),
      opt('Sert müdahale', [{ type: 'stability', amount: 4 }, { type: 'support', amount: -10 }, { type: 'relation', target: 'democracies', amount: -5 }, { type: 'chain', kind: 'unrestReturns', delay: 90 }], 'öfke geri dönebilir'),
    ],
  },
  electionPromises: {
    kind: 'electionPromises', label: 'Seçim vaatleri', description: 'Seçim yaklaşıyor; parti kurmayları cömert bir paket istiyor.', weight: 1,
    eligible: (s, id) => country(s, id).regime === 'democracy' && daysToElection(s, id) >= 60 && daysToElection(s, id) <= 240 && holdsElections(s, id),
    options: [
      opt('Popülist paket', [{ type: 'debt', gdpShare: 0.02 }, { type: 'support', amount: 10 }, { type: 'chain', kind: 'billsArrive', delay: 'afterElection' }], 'faturası seçimden sonra'),
      opt('Sorumlu bütçe', [{ type: 'support', amount: -2 }]),
    ],
  },
  corruptionRing: {
    kind: 'corruptionRing', label: 'Yolsuzluk ağı', description: 'Devlet ihalelerini yöneten bir çıkar ağı ortaya çıktı.', weight: 1,
    eligible: (s, id) => country(s, id).regime !== 'democracy',
    options: [opt('Soruşturma', [{ type: 'stability', amount: -4 }, { type: 'growth', rate: 0.005, days: 730 }]), opt('Göz yum', [{ type: 'growth', rate: -0.008, days: 730 }])],
  },
  reformMovement: {
    kind: 'reformMovement', label: 'Reform hareketi', description: 'Öğrenciler ve aydınlar siyasi açılım istiyor.', weight: 1,
    eligible: (s, id) => country(s, id).regime === 'authoritarian',
    options: [opt('Aç', [{ type: 'support', amount: 8 }, { type: 'stability', amount: -6 }]), opt('Bastır', [{ type: 'support', amount: -8 }, { type: 'stability', amount: 3 }])],
  },
  nationalPride: {
    kind: 'nationalPride', label: 'Ulusal başarı', description: 'Milli takım ya da bilim insanları dünyada büyük bir başarı kazandı.', weight: 1, options: [],
    eligible: always,
    effects: [{ type: 'support', amount: 6 }],
  },
  brainDrain: {
    kind: 'brainDrain', label: 'Beyin göçü', description: 'Genç ve eğitimli nüfus fırsat için yurt dışına gidiyor.', weight: 1, options: [],
    eligible: (s, id) => country(s, id).unemployment >= 10 || country(s, id).support < 35,
    effects: [{ type: 'growth', rate: -0.007, days: 730 }],
  },

  // ── Zincir olayları ──
  opecRetaliation: {
    kind: 'opecRetaliation', label: 'OPEC misillemesi', description: 'Kesintiye uymayan ülkeye karşı diğer üreticiler piyasayı petrole boğdu.', weight: 0, chainOnly: true, options: [], eligible: always,
    effects: [{ type: 'energyShock', amount: -0.15 }, { type: 'growth', rate: -0.01, days: 180 }],
  },
  subsidyBill: {
    kind: 'subsidyBill', label: 'Sübvansiyon faturası', description: 'Enerji sübvansiyonlarının bedeli bütçeye yansıdı.', weight: 0, chainOnly: true, options: [], eligible: always,
    effects: [{ type: 'debt', gdpShare: 0.01 }, { type: 'support', amount: -3 }],
  },
  strikeWave: {
    kind: 'strikeWave', label: 'Grev dalgası', description: 'Bastırılan grev başka sektörlere yayıldı.', weight: 0, chainOnly: true, options: [], eligible: always,
    effects: [{ type: 'gdp', pct: -0.005 }, { type: 'unemployment', amount: 1 }, { type: 'support', amount: -4 }],
  },
  scandalGrows: {
    kind: 'scandalGrows', label: 'Skandal büyüyor', description: 'İnkâr edilen skandalda yeni belgeler ortaya çıktı.', weight: 0, chainOnly: true, options: [], eligible: always,
    effects: [{ type: 'support', amount: -12 }, { type: 'stability', amount: -4 }],
  },
  unrestReturns: {
    kind: 'unrestReturns', label: 'Huzursuzluk geri döndü', description: 'Bastırılan protestolar daha büyük kalabalıklarla geri geldi.', weight: 0, chainOnly: true, options: [], eligible: always,
    effects: [{ type: 'stability', amount: -6 }, { type: 'support', amount: -5 }],
  },
  billsArrive: {
    kind: 'billsArrive', label: 'Faturalar geldi', description: 'Seçim vaatlerinin bedeli bütçeyi zorluyor.', weight: 0, chainOnly: true, options: [], eligible: always,
    effects: [{ type: 'debt', gdpShare: 0.01 }, { type: 'growth', rate: -0.005, days: 365 }],
  },
};

/** Olayın çekilme ağırlığı: oyuncu ülkesi için `playerWeight` varsa o. */
export function eventWeight(kind: EventKind, isPlayer: boolean): number {
  const def = EVENTS[kind];
  return isPlayer && def.playerWeight !== undefined ? def.playerWeight : def.weight;
}
