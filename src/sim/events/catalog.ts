import { isAtWar } from '../military/war';
import type { EventKind, GameState } from '../types';

export interface EventOption {
  label: string;
}

export interface EventDef {
  kind: EventKind;
  label: string;
  description: string;
  weight: number;
  eligible(state: GameState, id: string): boolean;
  options: EventOption[]; // ilk seçenek yapay zekânın seçimidir; boşsa karar sorulmaz
}

const always = () => true;
const neighborsOf = (state: GameState, id: string) => (state.neighbors[id] ?? []).filter((n) => state.countries[n]);

/** Mülteci kaynağı olabilecek komşular: savaşta ya da istikrarı 30'un altında. */
export function refugeeSources(state: GameState, id: string): string[] {
  return neighborsOf(state, id).filter((n) => state.countries[n].stability < 30 || Object.values(state.wars).some((w) => w.attacker === n || w.defender === n) || isAtWar(state, id, n));
}

export const EVENTS: Record<EventKind, EventDef> = {
  earthquake: {
    kind: 'earthquake', label: 'Deprem', description: 'Büyük bir deprem şehirleri yıktı.', weight: 1, eligible: always,
    options: [{ label: 'Uluslararası yardım iste (borç +GSYİH %0,5, istikrar +3)' }, { label: 'Kendi kaynaklarınla onar (hazine −GSYİH %1, etki yarıya iner)' }, { label: 'Bir şey yapma' }],
  },
  crisis: {
    kind: 'crisis', label: 'Ekonomik kriz', description: 'Bankacılık sistemi sarsıldı, piyasalar çöküyor.', weight: 1, eligible: always,
    options: [{ label: 'Teşvik paketi (borç +GSYİH %3, büyüme −%1/yıl)' }, { label: 'Kemer sıkma (istikrar −8, büyüme −%2/yıl)' }],
  },
  boom: { kind: 'boom', label: 'Ekonomik patlama', description: 'Yatırımlar ve ihracat rekor kırıyor.', weight: 1, eligible: always, options: [] },
  govCrisis: {
    kind: 'govCrisis', label: 'Hükümet krizi', description: 'Koalisyon dağıldı, sokaklar karışık.', weight: 1, eligible: always,
    options: [{ label: 'Erken seçim (istikrar +5, büyüme −%1/yıl, 90 gün)' }, { label: 'Sıkıyönetim (istikrar +10, komşularla ilişki −10)' }],
  },
  coup: {
    kind: 'coup', label: 'Darbe', description: 'Ordunun bir kısmı yönetime el koydu.', weight: 1, options: [],
    // istikrarsızlıkta ya da halkın desteğini yitirmiş otoriter yönetimde
    eligible: (s, id) => s.countries[id].stability < 35 || (s.countries[id].regime === 'authoritarian' && s.countries[id].support < 30),
  },
  border: {
    kind: 'border', label: 'Sınır olayı', description: 'Sınırda silahlı bir çatışma çıktı.', weight: 4, eligible: (s, id) => neighborsOf(s, id).length > 0,
    options: [{ label: 'Sert karşılık ver (ilişki −60, istikrar +5; savaşa dönüşebilir)' }, { label: 'Özür dile (ilişki −15, istikrar −3)' }],
  },
  discovery: { kind: 'discovery', label: 'Kaynak keşfi', description: 'Büyük bir enerji yatağı bulundu; komşular kıskanıyor.', weight: 1, eligible: always, options: [] },
  refugees: {
    kind: 'refugees', label: 'Mülteci dalgası', description: 'Komşudaki kaos yüz binleri sınıra yığdı.', weight: 1, eligible: (s, id) => refugeeSources(s, id).length > 0,
    options: [{ label: 'Sınırı kapat (kaynakla ilişki −15)' }, { label: 'Kabul et (kaynakla ilişki +15, istikrar −5)' }],
  },
  pandemic: {
    kind: 'pandemic', label: 'Salgın', description: 'Hızla yayılan bir hastalık hastaneleri doldurdu.', weight: 1, eligible: always,
    options: [{ label: 'Hayat devam etsin (istikrar etkisi iki katı)' }, { label: 'Karantina (büyüme −%3/yıl daha, istikrar etkisi yok)' }],
  },
  rapprochement: {
    kind: 'rapprochement', label: 'Diplomatik yakınlaşma', description: 'Liderler bir zirvede yakınlaştı.', weight: 2,
    eligible: (s, id) => Object.keys(s.countries).some((c) => c !== id), options: [],
  },
  tech: { kind: 'tech', label: 'Teknoloji atılımı', description: 'Yerli bir buluş verimliliği artırdı.', weight: 1, eligible: always, options: [] },
};
