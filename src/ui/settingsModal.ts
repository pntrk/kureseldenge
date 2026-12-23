import type { IconId } from '../game/indicators';
import { UI_SCALES, type PauseLevel, type Settings } from '../game/settings';
import { h } from './dom';
import { ACTIONS, CONCEPTS, createIcon, ICONS } from './icons';

const PAUSES: [PauseLevel, string][] = [
  ['important', 'Yalnız önemli'],
  ['all', 'Hepsi'],
];

const iconKey = (ids: readonly IconId[]) => h('div', { className: 'icon-key' }, ids.map((c) => h('div', {}, [createIcon(c), ICONS[c].label])));

/** Oyun içi klavye kısayolları (Ayarlar penceresinde listelenir). */
const SHORTCUTS: [string, string][] = [
  ['Boşluk', 'Duraklat / devam et'],
  ['1–9, 0', 'Harita modları'],
  ['E', 'Ekonomi'],
  ['D', 'Diplomasi'],
  ['B', 'Ticaret'],
  ['H', 'Hedefler'],
  ['O', 'Ordu karargâhı'],
  ['T', 'Teknoloji ağacı'],
  ['/', 'Bul: ülke, pencere, eylem'],
  ['N', 'Sıradaki önemli ana sar'],
  ['Q', 'Hızlı eylem çarkı (haritada sağ tık)'],
  ['Home', 'Kendi ülkene odaklan'],
  ['Esc', 'Açık olanı kapat / Ayarlar'],
  ['F11', 'Tam ekran (masaüstü)'],
];

export interface SettingsModalOptions {
  desktop: boolean; // masaüstü sürümünde pencere ayarları ve çıkış etkin
  confirmQuit?: boolean; // oyun içinde: çıkış onay ister (kaydedilmemiş ilerleme uyarısı)
  onChange(patch: Partial<Settings>): void; // yalnızca değişen alan
  onClose(): void;
  onQuit(): void;
  onSources?(): void; // verilirse "Veri kaynakları" düğmesi
  onSaves?(): void; // oyun içinde: kayıt penceresini açar
  offers?: { delegated: boolean; onChange(): void }; // oyun içinde: teklifleri danışman mı yürütür
  fx?: { on: boolean; onChange(on: boolean): void }; // oyun içinde: harita ve arayüz canlandırmaları (oturumluk)
}

/**
 * Ayarlar penceresi: değişiklikler anında bildirilir (kaydetme ve uygulama çağıranın işidir).
 * Yalnızca değişen alan bildirilir; pencere açıkken başka yoldan (F11) değişen ayar geri alınmaz.
 */
export function createSettingsModal(initial: Settings, opts: SettingsModalOptions): HTMLElement {
  const current = initial;
  const emit = (patch: Partial<Settings>) => opts.onChange(patch);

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

  const pauses = h('select', { name: 'pauses' });
  for (const [value, text] of PAUSES) {
    const o = h('option', { value, text });
    o.selected = value === current.pauses;
    pauses.append(o);
  }
  pauses.addEventListener('change', () => emit({ pauses: pauses.value as PauseLevel }));

  const offers = h('select', { name: 'offers' });
  for (const [value, text] of [['auto', 'Danışman yürütür'], ['ask', 'Bana sor']]) {
    const o = h('option', { value, text });
    o.selected = (value === 'auto') === (opts.offers?.delegated ?? true);
    offers.append(o);
  }
  offers.addEventListener('change', () => opts.offers?.onChange());

  const row = (label: string, control: HTMLElement, extra?: HTMLElement) =>
    h('label', { className: 'settings-row' }, [h('span', { text: label }), h('span', { className: 'settings-control' }, extra ? [control, extra] : [control])]);

  const savesBtn = h('button', { className: 'btn-subtle', text: 'Kaydet / yükle' });
  savesBtn.addEventListener('click', () => opts.onSaves?.());

  const fx = h('input', { type: 'checkbox', name: 'fx' });
  fx.checked = opts.fx?.on ?? false;
  fx.addEventListener('change', () => opts.fx?.onChange(fx.checked));

  const sourcesBtn = h('button', { className: 'btn-subtle', text: 'Veri kaynakları' });
  sourcesBtn.addEventListener('click', () => opts.onSources?.());

  const close = h('button', { className: 'btn-subtle', text: 'Kapat' });
  close.addEventListener('click', () => opts.onClose());

  const footer = h('div', { className: 'settings-footer' });
  let confirming = false;
  const renderFooter = () => {
    if (confirming) {
      const cancel = h('button', { className: 'btn-subtle', text: 'Vazgeç' });
      cancel.addEventListener('click', () => {
        confirming = false;
        renderFooter();
      });
      const go = h('button', { className: 'btn-danger', text: 'Oyundan çık' });
      go.addEventListener('click', () => opts.onQuit());
      footer.replaceChildren(h('span', { className: 'hint', text: 'Kaydedilmemiş ilerleme kaybolabilir: ' }), cancel, go);
      return;
    }
    const quit = h('button', { className: 'btn-danger', text: 'Oyundan çık' });
    quit.addEventListener('click', () => {
      if (!opts.confirmQuit) return opts.onQuit();
      confirming = true;
      renderFooter();
    });
    footer.replaceChildren(quit);
  };
  if (opts.desktop) renderFooter();

  const overlay = h('div', { className: 'overlay settings-overlay' }, [
    h('div', { className: 'dialog settings-dialog', role: 'dialog', 'aria-label': 'Ayarlar' }, [
      h('div', { className: 'dialog-head' }, [h('div', {}, [h('h2', { text: 'Ayarlar' }), h('p', { className: 'hint', text: 'Esc ile açılır ve kapanır' })]), close]),
      h('h3', { text: 'Oyun' }),
      ...(opts.onSaves ? [h('div', { className: 'settings-row' }, [h('span', { text: 'Kayıtlar' }), savesBtn])] : []),
      ...(opts.offers ? [row('Gelen teklifler', offers)] : []),
      row('Oyunu durduran olaylar', pauses),
      h('p', { className: 'hint', text: 'Kararın gereken olaylar her zaman durdurur. Ötekiler bildirim olarak görünür; basınca ayrıntısı açılır.' }),
      h('h3', { text: 'Görüntü' }),
      row('Tam ekran (F11)', fullscreen),
      row('Arayüz ölçeği', uiScale),
      ...(opts.fx ? [row('Canlandırmalar', fx)] : []),
      ...(opts.desktop ? [] : [h('p', { className: 'hint', text: 'Tam ekran ve arayüz ölçeği: Yalnızca masaüstü sürümünde. Tarayıcıda yakınlaştırmayı kullan.' })]),
      h('h3', { text: 'Ses' }),
      row('Ses seviyesi', volume, volumeValue),
      row('Sessiz', muted),
      ...(opts.onSources ? [h('h3', { text: 'Bilgi' }), h('div', { className: 'settings-row' }, [h('span', { text: 'Oyunun kullandığı açık veriler' }), sourcesBtn])] : []),
      h('details', { className: 'settings-section' }, [
        h('summary', { text: 'Göstergeler' }),
        iconKey(CONCEPTS),
        h('h4', { text: 'Eylemler' }),
        iconKey(ACTIONS),
      ]),
      h('h3', { text: 'Kısayollar' }),
      h(
        'dl',
        { className: 'shortcut-list' },
        SHORTCUTS.flatMap(([key, what]) => [h('dt', { className: 'shortcut-key', text: key }), h('dd', { text: what })]),
      ),
      ...(opts.desktop ? [footer] : []),
    ]),
  ]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) opts.onClose();
  });
  return overlay;
}

/** Pencere açıkken başka yoldan (F11) değişen tam ekranı açık ayarlar penceresine yansıtır. */
export function syncSettingsDialog(root: ParentNode, settings: Settings): void {
  const box = root.querySelector<HTMLInputElement>('.settings-dialog input[name="fullscreen"]');
  if (box) box.checked = settings.fullscreen;
}
