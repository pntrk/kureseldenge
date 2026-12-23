import { EVENTS } from '../sim/events/catalog';
import type { EventKind } from '../sim/types';
import type { EventNotice } from './notifications';
import type { PauseLevel } from './settings';

type NoticeKind = EventNotice['kind'];

const GRAVE: ReadonlySet<NoticeKind> = new Set<NoticeKind>(['coup', 'nuclearDisaster']);
const BAD: ReadonlySet<NoticeKind> = new Set<NoticeKind>([...GRAVE, 'tradeCut', 'stockOut', 'touristFlight', 'brainDrain']);

/** Seçenek sunmayan olay oyunu durdurup penceresini açsın mı; durdurmayan bildirim olarak görünür. */
export const stopsGame = (kind: NoticeKind, level: PauseLevel): boolean => level === 'all' || GRAVE.has(kind);

export const EVENT_TOAST_MS = 10_000;

/** Oyunu durdurmayan olayın bildirimi; tıklanınca penceresi açılır. */
export function eventToast(n: EventNotice): { tone: 'alert' | 'good'; title: string; text: string; durationMs: number } {
  const bad = BAD.has(n.kind) || EVENTS[n.kind as EventKind]?.chainOnly;
  const [first = n.description, ...more] = n.effects.split('\n').filter(Boolean);
  return { tone: bad ? 'alert' : 'good', title: n.label, text: more.length > 0 ? `${first} (+${more.length})` : first, durationMs: EVENT_TOAST_MS };
}
