// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { Advice, AdviceAction } from '../../src/game/advisor';
import { createAdvisorCard } from '../../src/ui/advisorCard';

const A: Advice = { id: 'stability', severity: 'critical', title: 'İstikrar çöküyor', text: 'İstikrar 30', action: { kind: 'tab', tab: 'economy' } };
const B: Advice = { id: 'research', severity: 'opportunity', title: 'Boş Ar-Ge yuvası', text: 'Bir araştırma başlat', action: { kind: 'tab', tab: 'tech' } };

describe('danışman kartı', () => {
  beforeEach(() => localStorage.clear());

  it('önerileri listeler; tıklama eylemi çağırır', () => {
    const got: AdviceAction[] = [];
    const card = createAdvisorCard({ onAction: (a) => got.push(a) });
    card.update([A, B]);
    const items = card.el.querySelectorAll('.advice-item');
    expect(items).toHaveLength(2);
    expect(card.el.textContent).toContain('İstikrar çöküyor');
    (items[1] as HTMLElement).click();
    expect(got).toEqual([{ kind: 'tab', tab: 'tech' }]);
  });

  it('aynı öneri kümesinde düğümler yeniden kurulmaz, yalnız metin güncellenir', () => {
    const card = createAdvisorCard({ onAction() {} });
    card.update([A, B]);
    const first = card.el.querySelector('.advice-item');
    card.update([{ ...A, text: 'İstikrar 29' }, B]);
    expect(card.el.querySelector('.advice-item')).toBe(first);
    expect(card.el.textContent).toContain('İstikrar 29');
    card.update([B]);
    expect(card.el.querySelector('.advice-item')).not.toBe(first);
  });

  it('katlanır; öneri yoksa sakin bir satır gösterir', () => {
    const card = createAdvisorCard({ onAction() {} });
    card.update([A]);
    const toggle = card.el.querySelector<HTMLButtonElement>('.advisor-toggle')!;
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(card.el.querySelector<HTMLElement>('.advisor-body')!.hidden).toBe(true);
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    card.update([]);
    expect(card.el.textContent).toContain('Şu an acil bir konu yok');
  });
});
