import { UI_SCALES, type Settings } from '../game/settings';
import { h } from './dom';

export interface SettingsModalOptions {
  desktop: boolean; // masaüstü sürümünde pencere ayarları ve çıkış etkin
  onChange(next: Settings): void;
  onClose(): void;
  onQuit(): void;
}

/** Ayarlar penceresi: değişiklikler anında bildirilir (kaydetme ve uygulama çağıranın işidir). */
export function createSettingsModal(initial: Settings, opts: SettingsModalOptions): HTMLElement {
  let current = { ...initial };
  const emit = (patch: Partial<Settings>) => {
    current = { ...current, ...patch };
    opts.onChange(current);
  };

  const fullscreen = h('input', { type: 'checkbox', name: 'fullscreen' });
  fullscreen.checked = current.fullscreen;
  fullscreen.disabled = !opts.desktop;
  fullscreen.addEventListener('change', () => emit({ fullscreen: fullscreen.checked }));

  const uiScale = h('select', { name: 'uiScale' });
  for (const s of UI_SCALES) {
    const o = h('option', { value: String(s), text: `%${Math.round(s * 100)}` });
    o.selected = s === current.uiScale;
    uiScale.append(o);
  }
  uiScale.disabled = !opts.desktop;
  uiScale.addEventListener('change', () => emit({ uiScale: Number(uiScale.value) }));

  const volumeValue = h('span', { className: 'mono', text: `%${Math.round(current.volume * 100)}` });
  const volume = h('input', { type: 'range', name: 'volume', min: 0, max: 100, step: 5 });
  volume.value = String(Math.round(current.volume * 100));
  volume.addEventListener('input', () => {
    volumeValue.textContent = `%${volume.value}`;
    emit({ volume: Number(volume.value) / 100 });
  });

  const muted = h('input', { type: 'checkbox', name: 'muted' });
  muted.checked = current.muted;
  muted.addEventListener('change', () => emit({ muted: muted.checked }));

  const row = (label: string, control: HTMLElement, extra?: HTMLElement) =>
    h('label', { className: 'settings-row' }, [h('span', { text: label }), h('span', { className: 'settings-control' }, extra ? [control, extra] : [control])]);

  const close = h('button', { className: 'btn-subtle', text: 'Kapat' });
  close.addEventListener('click', () => opts.onClose());

  const footer: HTMLElement[] = [];
  if (opts.desktop) {
    const quit = h('button', { className: 'btn-danger', text: 'Oyundan çık' });
    quit.addEventListener('click', () => opts.onQuit());
    footer.push(quit);
  }

  const overlay = h('div', { className: 'overlay settings-overlay' }, [
    h('div', { className: 'dialog settings-dialog', role: 'dialog', 'aria-label': 'Ayarlar' }, [
      h('div', { className: 'dialog-head' }, [h('div', {}, [h('h2', { text: 'Ayarlar' }), h('p', { className: 'hint', text: 'Esc ile açılır ve kapanır' })]), close]),
      h('h3', { text: 'Görüntü' }),
      row('Tam ekran (F11)', fullscreen),
      row('Arayüz ölçeği', uiScale),
      ...(opts.desktop ? [] : [h('p', { className: 'hint', text: 'Tam ekran ve arayüz ölçeği: Yalnızca masaüstü sürümünde. Tarayıcıda yakınlaştırmayı kullan.' })]),
      h('h3', { text: 'Ses' }),
      row('Ses seviyesi', volume, volumeValue),
      row('Sessiz', muted),
      ...(footer.length > 0 ? [h('div', { className: 'settings-footer' }, footer)] : []),
    ]),
  ]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) opts.onClose();
  });
  return overlay;
}
