import { h } from './dom';
import { WAR_EVENT_IMAGES } from './unitVisuals';

export type WarBannerTone = 'alert' | 'breakthrough' | 'victory';

export interface WarBannerPayload {
  tone: WarBannerTone;
  kicker: string;
  title: string;
  detail: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface WarBannerController {
  el: HTMLElement;
  show(payload: WarBannerPayload): void;
  hide(): void;
  destroy(): void;
}

/**
 * Savaş ilanı, kritik cephe kırılması (±%50) ve barış/zafer anlarında
 * haritanın alt ortasında belirip otomatik kapanan sinematik savaş bildirim şeridi.
 */
export function createWarBanner(): WarBannerController {
  const el = h('div', { className: 'war-banner-host', role: 'status', 'aria-live': 'polite' });
  el.hidden = true;
  let hideTimer = 0;

  function clearTimer(): void {
    if (hideTimer) {
      window.clearTimeout(hideTimer);
      hideTimer = 0;
    }
  }

  function hide(): void {
    clearTimer();
    el.classList.remove('is-visible');
    el.hidden = true;
    el.replaceChildren();
  }

  function show(payload: WarBannerPayload): void {
    clearTimer();
    const imgSrc = payload.tone === 'victory' ? WAR_EVENT_IMAGES.victory : WAR_EVENT_IMAGES.alert;
    const img = h('img', {
      className: 'war-banner-bg',
      src: imgSrc,
      alt: '',
      referrerpolicy: 'no-referrer',
    });
    img.addEventListener('error', () => {
      img.style.display = 'none';
    });

    const closeBtn = h('button', { className: 'btn-xs war-banner-close', text: 'Kapat', 'aria-label': 'Bildirimi kapat' });
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      hide();
    });

    const actions: HTMLElement[] = [];
    if (payload.actionLabel && payload.onAction) {
      const actBtn = h('button', { className: 'btn-xs btn-primary', text: payload.actionLabel });
      actBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const fn = payload.onAction;
        hide();
        fn?.();
      });
      actions.push(actBtn);
    }
    actions.push(closeBtn);

    const card = h('div', { className: `war-banner-card is-${payload.tone}` }, [
      img,
      h('div', { className: 'war-banner-scrim' }),
      h('div', { className: 'war-banner-body' }, [
        h('div', { className: 'war-banner-copy' }, [
          h('span', { className: 'war-banner-kicker mono', text: payload.kicker }),
          h('strong', { className: 'war-banner-title', text: payload.title }),
          h('span', { className: 'war-banner-detail', text: payload.detail }),
        ]),
        h('div', { className: 'war-banner-actions' }, actions),
      ]),
    ]);

    el.replaceChildren(card);
    el.hidden = false;
    // Bir kare sonra görünür sınıfını ekleyerek yumuşak giriş geçişini tetikle
    requestAnimationFrame(() => {
      el.classList.add('is-visible');
    });

    hideTimer = window.setTimeout(() => {
      hide();
    }, 5400);
  }

  return {
    el,
    show,
    hide,
    destroy: clearTimer,
  };
}
