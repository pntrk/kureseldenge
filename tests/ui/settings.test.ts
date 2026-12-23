// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from '../../src/game/settings';
import { ACTIONS, CONCEPTS, ICONS } from '../../src/ui/icons';
import { createSettingsModal, syncSettingsDialog } from '../../src/ui/settingsModal';

const open = (desktop: boolean) => {
  const changes: Partial<Settings>[] = [];
  const calls: string[] = [];
  const el = createSettingsModal(DEFAULT_SETTINGS, {
    desktop,
    onChange: (s) => changes.push(s),
    onClose: () => calls.push('close'),
    onQuit: () => calls.push('quit'),
  });
  const byName = <T extends HTMLElement>(name: string) => el.querySelector<T>(`[name="${name}"]`)!;
  const button = (text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === text);
  return { el, changes, calls, byName, button };
};

describe('ayarlar penceresi', () => {
  it('ses kaydırıcısı değeri orana çevirir', () => {
    const { changes, byName } = open(false);
    const volume = byName<HTMLInputElement>('volume');
    volume.value = '40';
    volume.dispatchEvent(new Event('input'));
    expect(changes).toEqual([{ volume: 0.4 }]); // yalnızca değişen alan: açıkken F11 ile değişen tam ekran geri alınmaz
  });

  it('web sürümünde tam ekran ve ölçek kapalı, çıkış düğmesi yok', () => {
    const { el, byName, button } = open(false);
    expect(byName<HTMLInputElement>('fullscreen').disabled).toBe(true);
    expect(byName<HTMLSelectElement>('uiScale').disabled).toBe(true);
    expect(button('Oyundan çık')).toBeUndefined();
    expect(el.textContent).toContain('Yalnızca masaüstü sürümünde');
  });

  it('masaüstünde ölçek ve tam ekran değişir, çıkış ve kapat çalışır', () => {
    const { changes, calls, byName, button } = open(true);
    const scale = byName<HTMLSelectElement>('uiScale');
    scale.value = '1.25';
    scale.dispatchEvent(new Event('change'));
    expect(changes.at(-1)).toEqual({ uiScale: 1.25 });
    const fs = byName<HTMLInputElement>('fullscreen');
    fs.checked = true;
    fs.dispatchEvent(new Event('change'));
    expect(changes.at(-1)).toEqual({ fullscreen: true });
    button('Kapat')!.click();
    button('Oyundan çık')!.click();
    expect(calls).toEqual(['close', 'quit']);
  });

  it('oyunu durduran olaylar seçilir', () => {
    const { changes, byName } = open(false);
    const s = byName<HTMLSelectElement>('pauses');
    expect(s.value).toBe('important');
    s.value = 'all';
    s.dispatchEvent(new Event('change'));
    expect(changes).toEqual([{ pauses: 'all' }]);
  });

  it('teklifleri kimin yürüteceği oyun içinde seçilir', () => {
    let n = 0;
    const el = createSettingsModal(DEFAULT_SETTINGS, { desktop: false, onChange: () => {}, onClose: () => {}, onQuit: () => {}, offers: { delegated: true, onChange: () => n++ } });
    const s = el.querySelector<HTMLSelectElement>('[name="offers"]')!;
    expect(s.value).toBe('auto');
    s.value = 'ask';
    s.dispatchEvent(new Event('change'));
    expect(n).toBe(1);
    expect(open(false).el.querySelector('[name="offers"]')).toBeNull();
  });

  it('sessiz onay kutusu', () => {
    const { changes, byName } = open(false);
    const m = byName<HTMLInputElement>('muted');
    m.checked = true;
    m.dispatchEvent(new Event('change'));
    expect(changes.at(-1)?.muted).toBe(true);
  });

  it('oyun içinde çıkış iki adımlıdır ve kaydedilmemiş ilerleme uyarısı gösterir', () => {
    const calls: string[] = [];
    const el = createSettingsModal(DEFAULT_SETTINGS, { desktop: true, confirmQuit: true, onChange() {}, onClose() {}, onQuit: () => calls.push('quit') });
    const button = (text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === text);
    button('Oyundan çık')!.click();
    expect(calls).toEqual([]);
    expect(el.textContent).toContain('Kaydedilmemiş ilerleme kaybolabilir');
    button('Vazgeç')!.click();
    expect(el.textContent).not.toContain('Kaydedilmemiş ilerleme kaybolabilir');
    button('Oyundan çık')!.click();
    button('Oyundan çık')!.click();
    expect(calls).toEqual(['quit']);
  });

  it('dışarıdan (F11) değişen tam ekran açık pencereye yansır', () => {
    const { el, byName } = open(true);
    document.body.append(el);
    syncSettingsDialog(document, { ...DEFAULT_SETTINGS, fullscreen: true });
    expect(byName<HTMLInputElement>('fullscreen').checked).toBe(true);
    el.remove();
  });

  it('veri kaynakları ayarlardan da açılır; işleyici verilmezse düğme yok', () => {
    const calls: string[] = [];
    const el = createSettingsModal(DEFAULT_SETTINGS, { desktop: false, onChange: () => {}, onClose: () => {}, onQuit: () => {}, onSources: () => calls.push('sources') });
    [...el.querySelectorAll('button')].find((b) => b.textContent === 'Veri kaynakları')!.click();
    expect(calls).toEqual(['sources']);
    expect([...open(false).el.querySelectorAll('button')].some((b) => b.textContent === 'Veri kaynakları')).toBe(false);
  });

  it('oyun içinde Kayıt ve Efekt ayarlardan yönetilir; işleyici verilmezse görünmez', () => {
    const calls: unknown[] = [];
    const el = createSettingsModal(DEFAULT_SETTINGS, { desktop: false, onChange: () => {}, onClose: () => {}, onQuit: () => {}, onSaves: () => calls.push('kayıt'), fx: { on: true, onChange: (on) => calls.push(on) } });
    [...el.querySelectorAll('button')].find((b) => b.textContent === 'Kaydet / yükle')!.click();
    const fx = el.querySelector<HTMLInputElement>('[name="fx"]')!;
    expect(fx.checked).toBe(true);
    fx.checked = false;
    fx.dispatchEvent(new Event('change'));
    expect(calls).toEqual(['kayıt', false]);
    const plain = open(false);
    expect(plain.byName('fx')).toBeNull();
    expect(plain.button('Kaydet / yükle')).toBeUndefined();
  });

  it('Göstergeler bölümü bütün kavramları ve eylemleri adıyla gösterir', () => {
    const { el } = open(false);
    const key = el.querySelector('.icon-key')!;
    expect(key.closest('details')!.open).toBe(false);
    expect(key.children).toHaveLength(CONCEPTS.length);
    for (const c of CONCEPTS) expect(key.textContent).toContain(ICONS[c].label);
    const actions = el.querySelectorAll('.icon-key')[1];
    expect([...actions.children].map((x) => x.textContent)).toEqual(ACTIONS.map((a) => ICONS[a].label));
  });

  it('kısayollar listelenir', () => {
    const { el } = open(false);
    expect(el.textContent).toContain('Kısayollar');
    for (const key of ['Boşluk', '1–9, 0', 'E', 'D', 'H', 'O', 'T', '/', 'Home', 'Esc', 'F11']) expect([...el.querySelectorAll('.shortcut-key')].map((k) => k.textContent)).toContain(key);
    expect(el.textContent).toContain('Hedefler');
  });
});
