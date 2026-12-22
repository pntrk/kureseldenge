import type { GameState } from '../sim/types';

/**
 * Oyuncunun `enemy` ile savaşı prev → next arasında bittiyse ona dayatılan koşullar; yenilgi değilse boş.
 * Savaşın kaydı silindiğinden yenilgi, barışın oyuncuya bıraktığı izden okunur.
 */
export function imposedTerms(prev: GameState, next: GameState, enemy: string): string[] {
  const me = next.playerId;
  const [before, after] = me ? [prev.countries[me], next.countries[me]] : [];
  if (!before || !after) return [];
  const terms: string[] = [];
  if ((after.demilitarizedUntil ?? 0) > (before.demilitarizedUntil ?? 0)) terms.push('ordun silahsızlandırıldı, beş yıl ağır silah yok');
  const owed = new Set((prev.reparations ?? []).map((r) => r.id));
  if ((next.reparations ?? []).some((r) => r.payer === me && r.receiver === enemy && !owed.has(r.id))) terms.push('üç yıl savaş tazminatı ödeyeceksin');
  if (after.overlordId === enemy && before.overlordId !== enemy) terms.push('uydu devleti oldun');
  return terms;
}

/** Bu arada nükleer silah kullanıldı mı? Böyle biten savaş ne zaferdir ne barış. */
export const nuclearRuin = (prev: GameState, next: GameState): boolean => next.nuclear?.fallout !== undefined && next.nuclear.fallout !== prev.nuclear?.fallout;

/** Oyuncunun bir savaşı bitince ekranın üstünde çıkan şerit. */
export function warEndBanner(prev: GameState, next: GameState, enemy: string, enemyName: string): { tone: 'alert' | 'victory'; kicker: string; title: string; detail: string } {
  if (nuclearRuin(prev, next)) return { tone: 'alert', kicker: 'Nükleer Felaket', title: 'Kazananı Olmayan Savaş', detail: `${enemyName} ile savaş, iki ülke de yıkılınca durdu.` };
  const terms = imposedTerms(prev, next, enemy);
  if (terms.length > 0) return { tone: 'alert', kicker: 'Ağır Yenilgi', title: `${enemyName} Karşısında Yenildin`, detail: `Barışın bedeli: ${terms.join(', ')}.` };
  return next.annexed[enemy] === next.playerId
    ? { tone: 'victory', kicker: 'Cephe Zaferi', title: `${enemyName} Cephesinde Kesin Zafer`, detail: 'Bölge kontrol altına alındı; cephedeki ordu grupları merkeze döndü.' }
    : { tone: 'victory', kicker: 'Çatışma Sona Erdi', title: `${enemyName} ile Savaş Sonlandı`, detail: 'Silahlar sustu; ordu grupları yeniden konuşlandırmaya hazır.' };
}
