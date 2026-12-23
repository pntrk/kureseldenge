// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FinderGoal } from '../../src/game/finder';
import type { GaugeStory } from '../../src/game/causes';
import type { Gauge } from '../../src/game/indicators';
import { recordMove } from '../../src/game/journal';
import { guideSeen, markGuideSeen } from '../../src/game/settings';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { createFinder } from '../../src/ui/finder';
import { createGaugePop } from '../../src/ui/gaugePop';
import { createRing } from '../../src/ui/gauges';
import { createGuide, type GuideStep } from '../../src/ui/guide';
import { createChronicle, createJournalPanel } from '../../src/ui/journalPanel';
import { createToastHost } from '../../src/ui/toasts';
import { realStart } from '../realStart';

const start = realStart('TUR');
const rows = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('[role="option"]')];
const press = (el: HTMLElement, key: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  localStorage.clear();
});

describe('Bul', () => {
  const mount = () => {
    const goals: FinderGoal[] = [];
    const finder = createFinder((g) => goals.push(g));
    document.body.append(finder.button, finder.el);
    finder.setState(start, null);
    finder.open();
    const input = finder.el.querySelector('input')!;
    const type = (text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
    };
    return { finder, goals, input, type };
  };

  it('boşken pencerelerin kısa yolunu gösterir; oklar ve Enter ile seçilir, sonra kapanır', () => {
    const { finder, goals, input } = mount();
    expect(rows(finder.el).length).toBeGreaterThanOrEqual(8);
    press(input, 'ArrowDown');
    expect(rows(finder.el)[1].getAttribute('aria-selected')).toBe('true');
    expect(input.getAttribute('aria-activedescendant')).toBe(rows(finder.el)[1].id);
    press(input, 'Enter');
    expect(goals).toEqual([{ kind: 'open', action: { kind: 'finance' } }]);
    expect(finder.el.hidden).toBe(true);
  });

  it('ülkesiz eylemde ülkeyi sorar, kapanmaz', () => {
    const { finder, goals, input, type } = mount();
    type('yaptırım');
    const fill = rows(finder.el).find((r) => r.dataset.id === 'fill-sanction')!;
    fill.click();
    expect(finder.el.hidden).toBe(false);
    expect(goals).toEqual([]);
    type(`${input.value}rusya`);
    press(input, 'Enter');
    expect(goals).toEqual([expect.objectContaining({ kind: 'act', target: 'RUS' })]);
  });

  it('bulamayınca ne yazılabileceğini söyler; Escape kapatır', () => {
    const { finder, input, type } = mount();
    type('qqqq');
    expect(finder.el.textContent).toContain('Bulunamadı');
    press(input, 'Enter');
    press(input, 'Escape');
    expect(finder.el.hidden).toBe(true);
  });
});

describe('neden kutusu', () => {
  const gauge = { id: 'support', icon: 'people', label: 'Destek', text: '47', hint: 'Halk desteği', tone: 'warn', fill: 0.47, trend: null, panel: 'economy' } as unknown as Gauge;
  const story: GaugeStory = { heading: 'Halk neye bakıyor', lines: [{ label: 'İşsizlik', text: '−3,1', good: false }], outlook: 'Yavaşça 43 düzeyine iniyor.', remedies: [{ icon: 'people', label: 'Sosyal harcamayı artır', action: { kind: 'tab', tab: 'economy' } }], past: [50, 49, 47] };

  it('nedeni, gidişatı ve çareyi gösterir; çare ilgili yere götürür', () => {
    const onRemedy = vi.fn();
    const pop = createGaugePop({ onOpen: () => {}, onRemedy });
    pop.update(gauge, story);
    for (const text of ['İşsizlik', '−3,1', '43 düzeyine', 'Sosyal harcamayı artır']) expect(pop.el.textContent).toContain(text);
    expect(pop.el.querySelector('polyline')).not.toBeNull();
    pop.el.querySelector<HTMLButtonElement>('.gauge-remedy')!.click();
    expect(onRemedy).toHaveBeenCalledWith(story.remedies[0].action);
  });

  it('gün geçince çare düğmesi yerinde kalır; tek ölçüm varken çizgi yoktur', () => {
    const pop = createGaugePop({ onOpen: () => {}, onRemedy: () => {} });
    pop.update(gauge, story);
    const button = pop.el.querySelector('.gauge-remedy');
    pop.update({ ...gauge, text: '46' }, { ...story, remedies: [...story.remedies], past: [47] });
    expect(pop.el.querySelector('.gauge-remedy')).toBe(button);
    expect(pop.el.querySelector<HTMLElement>('.gauge-chart')!.hidden).toBe(true);
  });

  it('çare yoksa başlığı da görünmez', () => {
    const pop = createGaugePop({ onOpen: () => {}, onRemedy: () => {} });
    pop.update(gauge, { ...story, remedies: [] });
    expect([...pop.el.querySelectorAll('h4')].find((x) => x.textContent === 'Ne yapabilirsin?')!.hidden).toBe(true);
  });

  it('belirgin değişim halkadan yükselir ve sonra kalkar', () => {
    vi.useFakeTimers();
    const ring = createRing('stability', 'İstikrar');
    ring.bump(-4, false);
    expect(ring.el.querySelector('.ring-float.neg')!.textContent).toBe('−4');
    vi.advanceTimersByTime(2000);
    expect(ring.el.querySelector('.ring-float')).toBeNull();
  });
});

describe('hamle defteri ekranı', () => {
  const moved = recordMove(start, imposeSanction(start, 'TUR', 'RUS'), { key: 'sanction', icon: 'sanction', label: 'Yaptırım', target: 'RUS' });

  it('hamleyi, gününü ve o günden beri değişeni gösterir; ülkeye götürür', () => {
    const picked: string[] = [];
    const panel = createJournalPanel({ onSelectCountry: (id) => picked.push(id) });
    panel.update(start);
    expect(panel.el.querySelector<HTMLElement>('.journal-empty')!.hidden).toBe(false);
    panel.update(moved);
    expect(panel.el.querySelector<HTMLElement>('.journal-empty')!.hidden).toBe(true);
    expect(panel.el.querySelector('li')!.textContent).toContain('bugün');
    expect(panel.el.querySelectorAll('li .chip').length).toBeGreaterThan(0);
    panel.el.querySelector<HTMLButtonElement>('button.journal-name')!.click();
    expect(picked).toEqual(['RUS']);
  });

  it('gün geçince satır yerinde kalır, yaşı ve rozetleri yenilenir', () => {
    const panel = createJournalPanel({ onSelectCountry: () => {} });
    panel.update(moved);
    const [row, name] = [panel.el.querySelector('li'), panel.el.querySelector('.journal-name')];
    panel.update({ ...moved, day: moved.day + 12, countries: { ...moved.countries, TUR: { ...moved.countries.TUR, stability: 5 } } });
    expect(panel.el.querySelector('li')).toBe(row);
    expect(panel.el.querySelector('.journal-name')).toBe(name);
    expect(row!.textContent).toContain('12 gün önce');
    expect(row!.querySelectorAll('.chip').length).toBeGreaterThan(1);
  });

  it('yeni hamle üste eklenir, tanınmayan simge çökertmez', () => {
    const panel = createJournalPanel({ onSelectCountry: () => {} });
    panel.update(moved);
    const row = panel.el.querySelector('li');
    panel.update({ ...moved, moves: [{ ...moved.moves![0], key: 'x', label: 'Yeni', icon: 'toString' }, ...moved.moves!] });
    expect([...panel.el.querySelectorAll('li')].map((l) => l === row)).toEqual([false, true]);
  });

  it('haberler ve hamleler arasında geçer', () => {
    const [log, journal] = [document.createElement('div'), document.createElement('div')];
    const onShow = vi.fn();
    const c = createChronicle({ log, journal, onShow });
    expect([log.hidden, journal.hidden]).toEqual([false, true]);
    c.el.querySelectorAll('button')[1].click();
    expect([log.hidden, journal.hidden, c.current]).toEqual([true, false, 'journal']);
    expect(onShow).toHaveBeenCalledWith('journal');
  });

  it('bildirim etkileri rozetle gösterir', () => {
    const toasts = createToastHost();
    toasts.push({ tone: 'good', title: 'Rusya yaptırım altında', text: '', chips: [{ icon: 'relation', text: '−30', tone: 'bad' }] });
    expect(toasts.el.querySelector('.toast-chips')!.textContent).toContain('−30');
  });
});

describe('ilk adımlar', () => {
  const step = (id: GuideStep['id'], over: Partial<GuideStep> = {}): GuideStep => ({ id, icon: 'look', title: id, text: '…', ...over });

  it('yalnız sırası gelen iş yapılınca ilerler; ekranda olmayan düğmeyi atlar; sonunda biter', () => {
    const onEnd = vi.fn();
    const guide = createGuide({ steps: [step('gauge'), step('card', { target: () => null }), step('country')], onEnd });
    document.body.append(guide.el);
    expect(guide.close()).toBe(false);
    guide.start();
    guide.did('country');
    expect(guide.step).toBe('gauge');
    guide.did('gauge');
    expect(guide.step).toBe('country');
    guide.el.querySelector<HTMLButtonElement>('.guide-next')!.click();
    expect(guide.step).toBeNull();
    expect(guide.el.hidden).toBe(true);
    expect(onEnd).toHaveBeenCalledWith(true);
  });

  it('kapatılınca bir daha kendiliğinden açılmaması için yazılır', () => {
    expect(guideSeen()).toBe(false);
    markGuideSeen();
    expect(guideSeen()).toBe(true);
  });
});
