// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createBottomSheet, type SheetDetent } from '../../src/ui/bottomSheet';
import { createMobileNav } from '../../src/ui/mobileNav';

const pointer = (el: Element, type: string, clientY: number) => el.dispatchEvent(new MouseEvent(type, { clientY, bubbles: true }));
const drag = (handle: Element, from: number, to: number) => {
  pointer(handle, 'pointerdown', from);
  pointer(handle, 'pointerup', to);
};

describe('alt sayfa', () => {
  it('durumları sınıfla gösterir, aynı duruma geçişte tekrar bildirmez', () => {
    const seen: SheetDetent[] = [];
    const s = createBottomSheet({ onDetent: (d) => seen.push(d) });
    expect(s.detent).toBe('closed');
    s.setDetent('half');
    expect(s.el.className).toContain('sheet-half');
    s.setDetent('half');
    expect(seen).toEqual(['half']);
  });

  it('tutamaç sürüklemesi kademe değiştirir, küçük hareket dokunma sayılır', () => {
    const s = createBottomSheet({});
    const handle = s.el.querySelector('.sheet-handle')!;
    s.setDetent('half');
    drag(handle, 500, 400);
    expect(s.detent).toBe('full');
    drag(handle, 400, 500);
    expect(s.detent).toBe('half');
    drag(handle, 400, 500);
    expect(s.detent).toBe('closed');
    s.setDetent('half');
    drag(handle, 500, 503);
    expect(s.detent).toBe('full');
    drag(handle, 500, 497);
    expect(s.detent).toBe('half');
  });

  it('sayfa içindeki pointer ve tekerlek olayları dışarı taşmaz', () => {
    const s = createBottomSheet({});
    const host = document.createElement('div');
    host.append(s.el);
    let leaked = 0;
    host.addEventListener('pointerdown', () => leaked++);
    host.addEventListener('wheel', () => leaked++);
    const inner = document.createElement('button');
    s.body.append(inner);
    pointer(inner, 'pointerdown', 10);
    inner.dispatchEvent(new Event('wheel', { bubbles: true }));
    expect(leaked).toBe(0);
  });
});

describe('alt sekme çubuğu', () => {
  const items = [
    { id: 'country', label: 'Ülke' },
    { id: 'economy', label: 'Ekonomi' },
    { id: 'diplomacy', label: 'Diplomasi' },
    { id: 'military', label: 'Askeri' },
    { id: 'tech', label: 'Ar-Ge' },
    { id: 'log', label: 'Günlük' },
  ];

  it('sekmeleri sırasıyla gösterir, seçimi bildirir ve aktif olanı işaretler', () => {
    const picked: string[] = [];
    const nav = createMobileNav({ items, onSelect: (id) => picked.push(id) });
    const btns = [...nav.el.querySelectorAll<HTMLButtonElement>('button.mnav-btn')];
    expect(btns.map((b) => b.textContent)).toEqual(['Ülke', 'Ekonomi', 'Diplomasi', 'Askeri', 'Ar-Ge', 'Günlük']);
    btns[1].click();
    expect(picked).toEqual(['economy']);
    nav.setActive('economy');
    expect(btns.filter((b) => b.classList.contains('active'))).toEqual([btns[1]]);
    expect(btns[1].getAttribute('aria-pressed')).toBe('true');
    nav.setActive(null);
    expect(btns.some((b) => b.classList.contains('active'))).toBe(false);
  });
});
