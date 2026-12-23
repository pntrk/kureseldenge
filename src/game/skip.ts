import { EVENTS } from '../sim/events/catalog';
import { rankResearch } from '../sim/tech/choice';
import { TECHS } from '../sim/tech/catalog';
import type { GameState, IncomingProposal } from '../sim/types';
import { isSafeOffer } from './actionCards';
import { adviseFor } from './advisor';
import { noticesBetween } from './notifications';

/** Sarmanın en uzun süresi. */
export const SKIP_DAYS = 60;

export interface StopReason {
  title: string;
  countryId?: string;
}

const criticals = (state: GameState) => new Set(adviseFor(state).filter((a) => a.severity === 'critical').map((a) => a.id));

/** İki gün arasında oyuncuyu ilgilendiren ilk şey; `null`: sarma sürer. `after`: danışmanın işlerinden sonraki durum; onun hallettiği durdurmaz. */
export function stopReason(prev: GameState, next: GameState, after: GameState = next): StopReason | null {
  const me = next.playerId;
  if (!me || prev === next) return null;
  const [was, is] = [prev.countries[me], next.countries[me]];
  if (!was || !is) return { title: 'Ülkenin durumu değişti' };
  const [notice] = noticesBetween(prev, next);
  if (notice) return { title: notice.title, ...(notice.countryId ? { countryId: notice.countryId } : {}) };
  if (was.techs !== is.techs) {
    const tech = is.techs.find((t) => !was.techs.includes(t));
    if (tech && !next.auto?.research) return { title: `Araştırma bitti: ${TECHS[tech].short}` };
    // Danışman yalnız yol ayrımı kalınca başlatmaz: boş laboratuvarla sarma sürmesin
    if (tech && after.countries[me]?.research.length === 0 && rankResearch(after, me).length > 0) return { title: 'Yeni araştırmayı sen seç' };
  }
  if (prev.incomingProposals !== next.incomingProposals) {
    // Oyuncu bekleyen teklifi biliyor: aynı türden bir yenisi günü bölmez; yükümlülük getirmeyen de rozette bekler
    const kind = (p: IncomingProposal) => `${p.kind}:${p.treatyType ?? ''}`;
    const offer = after.incomingProposals.find((p) => !prev.incomingProposals.some((q) => q.id === p.id || kind(q) === kind(p)) && !isSafeOffer(after, p));
    if (offer) return { title: 'Yeni teklif', countryId: offer.from };
  }
  if (prev.recentEvents !== next.recentEvents) {
    const event = next.recentEvents.find((e) => e.countryId === me && !prev.recentEvents.includes(e));
    if (event) return { title: EVENTS[event.kind].label };
  }
  const before = criticals(prev);
  const alarm = adviseFor(next).find((a) => a.severity === 'critical' && !before.has(a.id));
  return alarm ? { title: 'Acil durum' } : null;
}
