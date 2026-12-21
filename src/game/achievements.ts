import { getStore, type KeyValueStore } from '../platform/desktop';
import type { GameState } from '../sim/types';

/** Steam başarımları; kimlikler Steamworks'teki API adlarıyla aynıdır (docs/steam.md). */
export const ACHIEVEMENTS: readonly { id: string; name: string; description: string }[] = [
  { id: 'FIRST_TREATY', name: 'İlk Anlaşma', description: 'İlk uluslararası anlaşmanı imzala.' },
  { id: 'FIRST_ANNEX', name: 'İlk İlhak', description: 'Bir ülkeyi ilhak et.' },
  { id: 'DEFENSE_INDUSTRY', name: 'Yerli Savunma Sanayii', description: 'Kendi yerli silah modelini geliştir.' },
  { id: 'DECADE', name: 'On Yıl', description: 'Ülkeni on yıl ayakta tut.' },
  { id: 'TOP_TEN_ECONOMY', name: 'İlk 10 Ekonomi', description: 'Dünyanın en büyük 10 ekonomisi arasına gir.' },
  { id: 'PEACEMAKER', name: 'Barışçı', description: 'Bir savaşı barışla sonlandır.' },
];

/** prev → next geçişinde yeni koşulu sağlanan, henüz açılmamış başarımlar (ACHIEVEMENTS sırasıyla). */
export function newAchievements(prev: GameState, next: GameState, unlocked: ReadonlySet<string>): string[] {
  const player = next.playerId;
  if (!player || !next.countries[player]) return [];
  const me = next.countries[player];
  const met: Record<string, boolean> = {
    FIRST_TREATY: Object.values(next.treaties).some((t) => t.a === player || t.b === player),
    FIRST_ANNEX: Object.entries(next.annexed).some(([victim, owner]) => owner === player && prev.annexed[victim] !== player),
    DEFENSE_INDUSTRY: Object.values(next.customModels).some((m) => m.origins.includes(player)),
    DECADE: next.day >= 3650,
    TOP_TEN_ECONOMY: Object.values(next.countries).filter((c) => c.gdp > me.gdp).length < 10,
    PEACEMAKER: Object.entries(prev.wars).some(([key, w]) => {
      if (w.attacker !== player && w.defender !== player) return false;
      const enemy = w.attacker === player ? w.defender : w.attacker;
      return !(key in next.wars) && next.countries[enemy] !== undefined;
    }),
  };
  return ACHIEVEMENTS.map((a) => a.id).filter((id) => met[id] && !unlocked.has(id));
}

const UNLOCKED_KEY = 'kuresel-denge:achievements';

export function loadUnlocked(store: KeyValueStore = getStore()): Set<string> {
  try {
    const raw = JSON.parse(store.get(UNLOCKED_KEY) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function saveUnlocked(unlocked: ReadonlySet<string>, store: KeyValueStore = getStore()): void {
  store.set(UNLOCKED_KEY, JSON.stringify([...unlocked]));
}
