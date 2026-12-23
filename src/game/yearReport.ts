import type { GameState, YearEvent, YearGrade, YearReport } from '../sim/types';
import type { IconId, Tone } from './indicators';

export const GRADES: Record<YearGrade, { headline: string; tone: Tone }> = {
  A: { headline: 'Parlak bir yıl', tone: 'good' },
  B: { headline: 'Güçlü bir yıl', tone: 'good' },
  C: { headline: 'Olağan bir yıl', tone: 'mid' },
  D: { headline: 'Zor bir yıl', tone: 'bad' },
  E: { headline: 'Kötü bir yıl', tone: 'bad' },
};

export interface YearTile {
  icon: IconId;
  label: string;
  value: string;
  change: string; // yönü ve büyüklüğü
  tone: Tone;
}

export interface YearReportView {
  title: string;
  grade: YearGrade;
  headline: string;
  tone: Tone;
  note: string;
  tiles: YearTile[];
  world: { icon: IconId; flags: { id: string; name: string }[]; text: string }[];
}

export const reportTitle = (r: YearReport): string => `${r.year} raporu`;

const SAME_GROWTH = 0.005;
const signed = (ratio: number) => `${ratio < 0 ? '−' : '+'}%${Math.abs(ratio * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;

/** İki tam sayı arasındaki yön; `better` artışın iyi (1) ya da kötü (−1) olduğunu söyler. */
function step(from: number, to: number, better: 1 | -1, unit = ''): Pick<YearTile, 'change' | 'tone'> {
  const d = Math.round(to) - Math.round(from);
  if (d === 0) return { change: 'değişmedi', tone: 'mid' };
  return { change: `${d > 0 ? '▲' : '▼'} ${Math.abs(d)}${unit}`, tone: d * better > 0 ? 'good' : 'bad' };
}

function tilesOf({ me }: YearReport): YearTile[] {
  const edge = me.growth - me.worldGrowth;
  const [was, is] = me.rank;
  return [
    { icon: 'growth', label: 'Ekonomi', value: signed(me.growth), change: `dünya ${signed(me.worldGrowth)}`, tone: edge > SAME_GROWTH ? 'good' : edge < -SAME_GROWTH ? 'bad' : 'mid' },
    { icon: 'ranking', label: 'GSYİH sırası', value: `${is}.`, ...step(-was, -is, 1) }, // sırada küçülmek yükselmektir
    { icon: 'stability', label: 'İstikrar', value: String(Math.round(me.stability[1])), ...step(...me.stability, 1) },
    { icon: 'people', label: 'Destek', value: String(Math.round(me.support[1])), ...step(...me.support, 1) },
    { icon: 'money', label: 'Borç', value: `%${Math.round(me.debt[1] * 100)}`, ...step(me.debt[0] * 100, me.debt[1] * 100, -1, ' puan') },
    { icon: 'offer', label: 'Antlaşma', value: String(me.treaties[1]), ...step(...me.treaties, 1) },
  ];
}

function lineOf(state: GameState, e: YearEvent): YearReportView['world'][number] {
  const at = (id: string, name?: string) => ({ id, name: state.countries[id]?.name ?? name ?? state.occupations?.[id]?.originalName ?? id });
  const me = at(e.id);
  if (e.kind === 'rise') return { icon: 'growth', flags: [me], text: `${me.name} ekonomide ${e.by} sıra atladı` };
  if (e.kind === 'government') return { icon: 'people', flags: [me], text: `${me.name} seçiminde iktidar değişti` };
  if (e.kind === 'nuclear') return { icon: 'nuclear', flags: [me], text: `${me.name} nükleer güç oldu` };
  if (e.kind === 'annexed') {
    const lost = at(e.other, e.name);
    return { icon: 'vassal', flags: [lost, me], text: `${lost.name} ilhak edildi: ${me.name}` };
  }
  const other = at(e.other);
  const [icon, how]: [IconId, string] = e.kind === 'warBegan' ? ['war', 'başladı'] : e.kind === 'warEnded' ? ['peace', 'bitti'] : ['peace', 'başladı ve bitti'];
  return { icon, flags: [me, other], text: `${me.name} – ${other.name} savaşı ${how}` };
}

const capital = (text: string) => text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1);

/** Yıl raporunun ekrandaki hâli. */
export function yearReportView(state: GameState, r: YearReport): YearReportView {
  const notes = [r.partial && 'Yılın bir bölümü', r.me.priorities > 0 && `${r.me.priorities} öncelik tamamlandı`, r.me.victory && 'oyun kazanıldı', r.me.won > 0 && (r.me.won > 1 ? `${r.me.won} savaş kazanıldı` : 'savaş kazanıldı'), r.me.lost && 'savaş kaybedildi', r.me.atWar && 'savaş sürüyor'];
  return { title: reportTitle(r), grade: r.grade, ...GRADES[r.grade], note: capital(notes.filter(Boolean).join(' · ')), tiles: tilesOf(r), world: r.world.map((e) => lineOf(state, e)) };
}
