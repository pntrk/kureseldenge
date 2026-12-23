import { TECHS } from '../sim/tech/catalog';
import type { GameState } from '../sim/types';
import type { AdviceAction } from './advisor';
import type { IconId } from './indicators';
import { noticesBetween } from './notifications';

/** Kısa bir sahneyle kutlanan an. */
export interface Moment {
  icon: IconId;
  kicker: string;
  title: string;
  text: string;
  countryId?: string;
  action?: AdviceAction;
  notice?: string; // yerini aldığı bildirimin kimliği
}

/** Oyuncunun güzel anları: biten araştırma, öncelik, ittifak, zafer eşiği. Savaşları büyük savaş afişi anlatır. */
export function momentsBetween(prev: GameState, next: GameState): Moment[] {
  const me = next.playerId;
  if (!me || prev === next) return [];
  const out: Moment[] = [];
  const [was, is] = [prev.countries[me]?.techs, next.countries[me]?.techs];
  if (was && is && was !== is)
    for (const t of is.filter((x) => !was.includes(x))) out.push({ icon: 'tech', kicker: 'Araştırma bitti', title: TECHS[t].name, text: TECHS[t].description, action: { kind: 'tab', tab: 'tech' } });
  for (const n of noticesBetween(prev, next)) {
    if (n.tone !== 'good') continue;
    if (n.id.startsWith('priority-')) out.push({ icon: 'goal', kicker: 'Öncelik tamamlandı', title: n.title.replace(/^[^:]*: /, ''), text: n.text, action: { kind: 'goals' }, notice: n.id });
    else if (n.id.startsWith('milestone-')) out.push({ icon: 'ranking', kicker: 'Zafer yolu', title: n.title, text: n.text, action: { kind: 'goals' }, notice: n.id });
    else if (n.id.startsWith('treaty-alliance')) out.push({ icon: 'alliance', kicker: 'Yeni müttefik', title: next.countries[n.countryId!]?.name ?? 'İttifak', text: 'Saldırıya uğrayan, ötekinin yardımını bekler.', countryId: n.countryId!, notice: n.id });
  }
  return out;
}
