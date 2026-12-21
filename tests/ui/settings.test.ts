// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from '../../src/game/settings';
import { createSettingsModal } from '../../src/ui/settingsModal';

const open = (desktop: boolean) => {
  const changes: Settings[] = [];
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
    expect(changes.at(-1)).toEqual({ ...DEFAULT_SETTINGS, volume: 0.4 });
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
    expect(changes.at(-1)?.uiScale).toBe(1.25);
    const fs = byName<HTMLInputElement>('fullscreen');
    fs.checked = true;
    fs.dispatchEvent(new Event('change'));
    expect(changes.at(-1)).toMatchObject({ fullscreen: true, uiScale: 1.25 });
    button('Kapat')!.click();
    button('Oyundan çık')!.click();
    expect(calls).toEqual(['close', 'quit']);
  });

  it('sessiz onay kutusu', () => {
    const { changes, byName } = open(false);
    const m = byName<HTMLInputElement>('muted');
    m.checked = true;
    m.dispatchEvent(new Event('change'));
    expect(changes.at(-1)?.muted).toBe(true);
  });
});
