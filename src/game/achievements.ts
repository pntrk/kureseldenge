import { getStore, type DesktopBridge, type KeyValueStore } from '../platform/desktop';
import type { GameState, VictoryPath } from '../sim/types';
import { imposedTerms, nuclearRuin } from './warEnd';

/** Steam başarımları; kimlikler Steamworks'teki API adlarıyla aynıdır (docs/steam.md). */
export const ACHIEVEMENTS: readonly { id: string; name: string; description: string }[] = [
  { id: 'FIRST_TREATY', name: 'İlk Anlaşma', description: 'İlk uluslararası anlaşmanı imzala.' },
  { id: 'FIRST_ANNEX', name: 'İlk İlhak', description: 'Bir ülkeyi ilhak et.' },
  { id: 'DEFENSE_INDUSTRY', name: 'Yerli Savunma Sanayii', description: 'Kendi yerli silah modelini geliştir.' },
  { id: 'DECADE', name: 'On Yıl', description: 'Ülkeni on yıl ayakta tut.' },
  { id: 'TOP_TEN_ECONOMY', name: 'İlk 10 Ekonomi', description: 'Dünyanın en büyük 10 ekonomisi arasına gir.' },
  { id: 'PEACEMAKER', name: 'Barışçı', description: 'Bir savaşı barışla sonlandır.' },
  { id: 'ECONOMIC_VICTORY', name: 'Ekonomik Yükseliş', description: 'Oyunu ekonomik yükseliş yoluyla kazan.' },
  { id: 'HEGEMONY_VICTORY', name: 'Hegemonya', description: 'Oyunu hegemonya yoluyla kazan.' },
  { id: 'PEACE_VICTORY', name: 'Barış Mimarı', description: 'Oyunu barış mimarı yoluyla kazan.' },
];

/** prev → next geçişinde yeni koşulu sağlanan, henüz açılmamış başarımlar (ACHIEVEMENTS sırasıyla). */
/** GSYİH sıralaması (1 = en büyük); ülke yoksa sonsuz. */
function gdpRank(state: GameState, id: string): number {
  const me = state.countries[id];
  if (!me) return Infinity;
  return 1 + Object.values(state.countries).filter((c) => c.gdp > me.gdp).length;
}

export function newAchievements(prev: GameState, next: GameState, unlocked: ReadonlySet<string>): string[] {
  const player = next.playerId;
  if (!player || !next.countries[player]) return [];
  const wonNow = (path: VictoryPath) => next.victory?.achieved?.path === path && !prev.victory?.achieved;
  const met: Record<string, boolean> = {
    FIRST_TREATY: Object.values(next.treaties).some((t) => (t.a === player || t.b === player) && t.since >= 0), // oyundan önceki antlaşmalar sayılmaz
    FIRST_ANNEX: Object.entries(next.annexed).some(([victim, owner]) => owner === player && prev.annexed[victim] !== player),
    DEFENSE_INDUSTRY: Object.values(next.customModels ?? {}).some((m) => Array.isArray(m?.origins) && m.origins.includes(player)),
    DECADE: next.day >= 3650,
    // "Arasına gir": ilk 10 içinde başlayan ülke hemen almaz; dışarıdan giriş gerekir.
    TOP_TEN_ECONOMY: gdpRank(next, player) <= 10 && gdpRank(prev, player) > 10,
    PEACEMAKER: !nuclearRuin(prev, next) && Object.entries(prev.wars).some(([key, w]) => {
      if (w.attacker !== player && w.defender !== player) return false;
      const enemy = w.attacker === player ? w.defender : w.attacker;
      return !(key in next.wars) && next.countries[enemy] !== undefined && imposedTerms(prev, next, enemy).length === 0; // yenilgi barış sayılmaz
    }),
    ECONOMIC_VICTORY: wonNow('economic'),
    HEGEMONY_VICTORY: wonNow('hegemony'),
    PEACE_VICTORY: wonNow('peace'),
  };
  return ACHIEVEMENTS.map((a) => a.id).filter((id) => met[id] && !unlocked.has(id));
}

/**
 * Kazanılmış başarımları Steam'e yeniden bildirir (oturum başında): Steam kapalıyken kazanılanlar
 * böylece kaybolmaz. Steam tekrarları yok sayar; Steam yoksa ya da hata verirse sessizce geçilir.
 */
export function syncUnlocked(unlocked: ReadonlySet<string>, steam: DesktopBridge['steam'] | null | undefined): void {
  try {
    if (!steam?.available()) return;
    for (const a of ACHIEVEMENTS) if (unlocked.has(a.id)) steam.unlock(a.id);
  } catch {
    // Steam'e ulaşılamazsa oyun etkilenmez.
  }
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
