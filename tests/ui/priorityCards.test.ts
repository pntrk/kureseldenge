// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createBriefing } from '../../src/ui/briefingDialog';
import { createGoalsModal } from '../../src/ui/goalsModal';
import { createPriorityCards } from '../../src/ui/priorityCards';
import { swapPriority } from '../../src/sim/priorities/engine';
import { realStart } from '../realStart';

const btn = (root: Element, key: string) => root.querySelector<HTMLButtonElement>(`[data-key="${key}"]`)!;

describe('öncelik kartları', () => {
  it('üç kart; "Nasıl?" doğru yeri açar, "Değiştir" önceliğin türünü verir', () => {
    const state = realStart('UKR');
    const onHow = vi.fn();
    const onSwap = vi.fn();
    let t = 0;
    const cards = createPriorityCards({ onHow, onSwap, now: () => t });
    cards.update(state);
    expect(cards.el.querySelectorAll('.priority')).toHaveLength(3);
    const first = cards.el.querySelector('.priority')!;
    expect(first.textContent).toContain('Savaşı bitir');
    expect(first.querySelector('[role="progressbar"]')!.getAttribute('aria-label')).toBe('Savaşı bitir: Rusya');
    btn(cards.el, 'how-endWar').click();
    expect(onHow).toHaveBeenCalledWith({ kind: 'country', id: 'RUS' });
    t = 1000;
    const { kind } = state.priorities!.active[1];
    btn(cards.el, `swap-${kind}`).click();
    expect(onSwap).toHaveBeenCalledWith(kind);
  });

  it('kart tamamlanıp sıra kayınca, yeni yerine gelen karta denk gelen basış sayılmaz', () => {
    const state = realStart('UKR');
    const onSwap = vi.fn();
    let t = 0;
    const cards = createPriorityCards({ onHow: vi.fn(), onSwap, now: () => t });
    document.body.append(cards.el);
    cards.update(state);
    const [first, second] = state.priorities!.active;
    btn(cards.el, `swap-${first.kind}`).focus();
    t = 5000;
    cards.update({ ...state, priorities: { ...state.priorities!, active: state.priorities!.active.slice(1) } });
    expect(document.activeElement).toBe(btn(cards.el, `swap-${second.kind}`)); // odak kaybolmaz
    t += 100;
    btn(cards.el, `swap-${second.kind}`).click();
    expect(onSwap).not.toHaveBeenCalled();
    t += 500;
    btn(cards.el, `swap-${second.kind}`).click();
    expect(onSwap).toHaveBeenCalledWith(second.kind);
    cards.el.remove();
  });

  it('değiştirdikten sonra düğmeler kilitlenir, nedeni yazar; aynı durumda yeniden çizilmez, odak kalır', () => {
    const state = realStart('UKR');
    const cards = createPriorityCards({ onHow: vi.fn(), onSwap: vi.fn() });
    document.body.append(cards.el);
    cards.update(state);
    const { kind } = state.priorities!.active[1];
    btn(cards.el, `swap-${kind}`).focus();
    const node = cards.el.firstElementChild;
    cards.update({ ...state });
    expect(cards.el.firstElementChild).toBe(node);
    const swapped = swapPriority(state, kind);
    cards.update(swapped);
    const locked = btn(cards.el, `swap-${swapped.priorities!.active[1].kind}`);
    expect(locked.getAttribute('aria-disabled')).toBe('true');
    expect(locked.getAttribute('aria-label')).toContain('90 gün sonra');
    expect(document.activeElement).toBe(locked);
    cards.el.remove();
  });

  it('Hedefler penceresinin başında durur; öncelik yoksa bölüm gizlidir', () => {
    const on = { onClose: vi.fn(), onHow: vi.fn(), onSwap: vi.fn() };
    const modal = createGoalsModal(realStart('UKR'), [], on);
    const section = modal.el.querySelector<HTMLElement>('.priorities')!;
    expect(section.hidden).toBe(false);
    expect(section.compareDocumentPosition(modal.el.querySelector('.goals')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const { priorities: _, ...old } = realStart('UKR');
    modal.update(old as never, []);
    expect(section.hidden).toBe(true);
  });
});

describe('karşılama', () => {
  it('ülkeyi ve üç önceliği tanıtır; tek düğmeyle başlar', () => {
    const onStart = vi.fn();
    const el = createBriefing(realStart('JPN'), onStart);
    expect(el.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe('Göreve başlarken');
    expect(el.querySelectorAll('.priority')).toHaveLength(3);
    expect(el.querySelector('[data-key^="swap"], [data-key^="how"]')).toBeNull();
    expect(el.textContent).toContain('Japonya');
    el.querySelector<HTMLButtonElement>('.briefing-start')!.click();
    expect(onStart).toHaveBeenCalledOnce();
  });
});
