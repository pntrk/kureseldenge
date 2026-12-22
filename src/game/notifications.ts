import { TREATY_SPECS } from '../sim/diplomacy/treaties';
import { EVENTS } from '../sim/events/catalog';
import type { EventKind, GameState } from '../sim/types';
import { VICTORY_NAMES } from '../sim/victory';

export type NoticeTone = 'alert' | 'good' | 'info';

export interface GameNotice {
  id: string;
  tone: NoticeTone;
  title: string;
  text: string;
  countryId?: string; // tıklanınca gidilecek ülke
}

export interface EventNotice {
  kind: EventKind;
  countryId: string;
  countryName: string;
  day: number;
  label: string;
  description: string;
  effects: string; // günlükteki etki özeti (boş olabilir)
}

/** Oyuncu ülkesinde olan ve seçenek sunmayan yeni olaylar: okunması için bilgi penceresinde gösterilir (saf). */
export function playerEventNotices(prev: GameState, next: GameState): EventNotice[] {
  const player = next.playerId;
  if (!player || prev.recentEvents === next.recentEvents) return [];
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

/** İki durum arasındaki farktan oyuncuyu ilgilendiren olayları çıkarır (saf). */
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
      if (after && after.since === w.since) continue;
      const enemy = w.attacker === player ? w.defender : w.attacker;
      out.push({
        id: `war-end-${key}@${w.since}`,
        tone: 'good',
        title: 'Savaş sona erdi',
        text: next.countries[enemy] ? `${nameOf(prev, next, enemy)} ile savaş sona erdi.` : `${nameOf(prev, next, enemy)} ile savaş, ülkenin haritadan silinmesiyle bitti.`,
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

  const before = prev.victory?.streaks;
  const after = next.victory?.streaks;
  if (after && !next.victory?.achieved) {
    if ((before?.economic ?? 0) === 0 && after.economic > 0) {
      out.push({ id: 'milestone-economic', tone: 'good', title: `${VICTORY_NAMES.economic}: hedefe ulaştın`, text: 'Dünya ekonomisindeki payın hedefte. Bir yıl koru, zafer senin.' });
    }
    if ((before?.peace ?? 0) === 0 && after.peace > 0) {
      out.push({ id: 'milestone-peace', tone: 'good', title: `${VICTORY_NAMES.peace}: koşul sağlandı`, text: 'On ülkeyle anlaşman var ve savaşta değilsin. Bir yıl böyle sürdür.' });
    }
  }
  return out;
}
