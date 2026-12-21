import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate, formatInt, formatMoney } from './format';
import { createSceneBanner } from './visualAssets';

export interface GameOverSummary {
  outcome?: 'victory' | 'defeat';
  victoryName?: string; // kazanılan zafer yolunun adı
  countryId?: string;
  countryName?: string;
  day?: number;
  peakGdp?: number;
  treatiesCount?: number;
  annexedCount?: number;
  techCount?: number;
}

export function createGameOver(text: string, onRestart: () => void, summary?: GameOverSummary, onContinue?: () => void): HTMLElement {
  const isVictory = summary?.outcome === 'victory';
  const canContinue = isVictory && onContinue !== undefined;
  const restart = h('button', { className: canContinue ? 'btn-subtle game-over-cta' : 'btn-primary game-over-cta', text: canContinue ? 'Ana menüye dön' : 'Yeni oyun' });
  restart.addEventListener('click', onRestart);
  const keepPlaying = h('button', { className: 'btn-primary game-over-cta', text: 'Oynamaya devam et' });

  const flagNode = summary?.countryId
    ? createCountryFlag(summary.countryId, { size: 'lg', name: summary.countryName })
    : undefined;

  const banner = createSceneBanner({
    scene: isVictory ? 'victory' : 'defeat',
    className: `modal-scene-banner game-over-banner ${isVictory ? 'is-victory' : 'is-defeat'}`,
    kicker: isVictory ? 'KÜRESEL DÖNEM TAMAMLANDI' : 'TARİHİ DÖNEM SONA ERDİ',
    title: isVictory ? (summary?.victoryName ? `Zafer: ${summary.victoryName}` : 'Küresel Liderlik ve Zafer') : 'Oyun Bitti',
    subtitle: summary?.countryName ? `${summary.countryName} · ${summary.day !== undefined ? formatDate(summary.day) : ''}` : undefined,
    leftNode: flagNode,
  });

  const statsNodes: HTMLElement[] = [];
  if (summary) {
    const days = summary.day ?? 0;
    const years = (days / 365).toFixed(1).replace('.', ',');
    const items: { label: string; value: string }[] = [
      { label: 'Yönetilen Süre', value: `${formatInt(days)} gün (${years} yıl)` },
      ...(summary.peakGdp ? [{ label: 'Zirve GSYİH', value: formatMoney(summary.peakGdp) }] : []),
      ...(summary.techCount !== undefined ? [{ label: 'Tamamlanan Teknoloji', value: `${summary.techCount}` }] : []),
      ...(summary.treatiesCount !== undefined || summary.annexedCount !== undefined
        ? [
            {
              label: 'Diplomatik & Bölgesel İz',
              value: `${summary.treatiesCount ?? 0} anlaşma · ${summary.annexedCount ?? 0} bölge`,
            },
          ]
        : []),
    ];
    if (items.length > 0) {
      statsNodes.push(
        h(
          'div',
          { className: 'game-over-stats' },
          items.map((it) =>
            h('div', { className: 'game-over-stat-cell' }, [
              h('span', { className: 'hint', text: it.label }),
              h('strong', { className: 'mono', text: it.value }),
            ]),
          ),
        ),
      );
    }
  }

  const overlay = h('div', { className: 'overlay game-over' }, [
    h('div', { className: 'dialog game-over-dialog' }, [
      banner,
      h('div', { className: 'game-over-body' }, [
        h('p', { className: 'game-over-text', text }),
        ...statsNodes,
        h('div', { className: 'game-over-actions' }, canContinue ? [keepPlaying, restart] : [restart]),
      ]),
    ]),
  ]);
  keepPlaying.addEventListener('click', () => {
    overlay.remove();
    onContinue?.();
  });
  return overlay;
}

/**
 * Kaplama açıkken oyun kısayolları (Boşluk, Esc, H, O, T…) arka plandaki oyuna ulaşmaz; F11 serbest kalır.
 * Kaplamanın içindeki tuşlar düğmelere gider ama oyuna sızmaz. Döndürülen işlev engeli kaldırır; kaplama
 * başka bir yolla silinirse engel ilk tuşta kendiliğinden kalkar.
 */
function guardShortcuts(overlay: HTMLElement): () => void {
  const passes = (e: KeyboardEvent) => e.key === 'F11';
  const outside = (e: KeyboardEvent) => {
    if (!overlay.isConnected) {
      release();
      return;
    }
    if (passes(e) || (e.target instanceof Node && overlay.contains(e.target))) return;
    e.stopImmediatePropagation();
  };
  const inside = (e: KeyboardEvent) => {
    if (!passes(e)) e.stopPropagation();
  };
  function release(): void {
    window.removeEventListener('keydown', outside, true);
    overlay.removeEventListener('keydown', inside);
  }
  window.addEventListener('keydown', outside, true);
  overlay.addEventListener('keydown', inside);
  return release;
}

/** Oyun sonu ekranını gösterir ve arka plandaki oyunu etkileşime ve klavye kısayollarına kapatır. */
export function showGameOver(
  root: HTMLElement,
  game: HTMLElement,
  text: string,
  onRestart: () => void,
  summary?: GameOverSummary,
  onContinue?: () => void, // zaferde: kaplamayı kaldırıp oyunu sürdürür
): void {
  game.setAttribute('inert', '');
  let release = () => {};
  const restart = () => {
    release();
    onRestart();
  };
  const resume = onContinue
    ? () => {
        release();
        game.removeAttribute('inert');
        onContinue();
      }
    : undefined;
  const overlay = createGameOver(text, restart, summary, resume);
  root.append(overlay);
  release = guardShortcuts(overlay);
}
