// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { IconId } from '../../src/game/indicators';
import { createBattery, createChip, createFrontBar, createRelationGauge, createRing, createSegmentBar, createSteps } from '../../src/ui/gauges';
import { ACTIONS, CONCEPTS, createIcon, ICONS } from '../../src/ui/icons';

describe('simge seti', () => {
  it('her kavramın ve eylemin adı ve çizimi vardır, çizimler birbirinden farklıdır', () => {
    const named = [...CONCEPTS, ...ACTIONS];
    for (const id of Object.keys(ICONS) as IconId[]) expect(ICONS[id].paths.length).toBeGreaterThan(0);
    expect(new Set(named.map((c) => ICONS[c].paths.join())).size).toBe(named.length);
    expect(new Set(named.map((c) => ICONS[c].label)).size).toBe(named.length);
  });

  it('mallar, büyüme, istihdam ve siber dalın kendi simgesi vardır; enerjinin adı tekildir', () => {
    expect(['growth', 'jobs', 'food', 'industry', 'chips', 'cyber'].every((id) => (CONCEPTS as readonly string[]).includes(id))).toBe(true);
    expect(ICONS.energy.label).toBe('Enerji');
  });

  it('simge ekran okuyucudan gizlidir: adını taşıyan öğe söyler', () => {
    const icon = createIcon('army', 'buyuk');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.getAttribute('class')).toBe('icon buyuk');
    expect(icon.querySelectorAll('path')).toHaveLength(ICONS.army.paths.length);
  });
});

describe('göstergeler', () => {
  it('halka değeri, tonu ve yönü yazar; değer aynıysa düğüme dokunmaz', async () => {
    const ring = createRing('stability', 'İstikrar');
    ring.update({ fill: 0.6, text: '60', tone: 'mid', trend: 1 });
    expect(ring.el.textContent).toContain('60');
    expect(ring.el.getAttribute('aria-label')).toBe('İstikrar: 60, yükseliyor');
    expect(ring.el.classList.contains('tone-mid')).toBe(true);
    const changes: MutationRecord[] = [];
    const seen = new MutationObserver((m) => changes.push(...m));
    seen.observe(ring.el, { attributes: true, childList: true, characterData: true, subtree: true });
    ring.update({ fill: 0.6, text: '60', tone: 'mid', trend: 1 });
    await Promise.resolve();
    expect(changes).toHaveLength(0);
    ring.update({ fill: 0.3, text: '30', tone: 'bad', trend: -1 });
    expect(ring.el.getAttribute('aria-label')).toBe('İstikrar: 30, düşüyor');
    expect([...ring.el.classList].filter((c) => c.startsWith('tone-'))).toEqual(['tone-bad']);
  });

  it('halka doluluğu 0–1 dışına taşmaz, sayı olmayan değer boş gösterilir', () => {
    const ring = createRing('money', 'Hazine');
    for (const [given, shown] of [[1.7, '1'], [-2, '0'], [NaN, '0']] as const) {
      ring.update({ fill: given, text: '—', tone: 'bad' });
      expect(ring.el.style.getPropertyValue('--fill')).toBe(shown);
    }
  });

  it('çubuk on bölmedir; dolu bölmeleri, kelimeyi ve okunur adı gösterir', () => {
    const bar = createSegmentBar('army', 'Ordu');
    bar.update({ segments: 7, word: 'Güçlü', tone: 'good' });
    expect(bar.el.querySelectorAll('.seg')).toHaveLength(10);
    expect(bar.el.querySelectorAll('.seg.on')).toHaveLength(7);
    expect(bar.el.getAttribute('aria-label')).toBe('Ordu: 10 üzerinden 7, Güçlü');
    bar.update({ segments: 2, word: 'Zayıf', tone: 'bad' });
    expect(bar.el.querySelectorAll('.seg.on')).toHaveLength(2);
    expect(bar.el.textContent).toBe('Zayıf');
  });

  it('ilişki göstergesi −100 ile +100 arasını soldan sağa yerleştirir', () => {
    const g = createRelationGauge();
    g.update(-100);
    expect(g.el.style.getPropertyValue('--at')).toBe('0%');
    g.update(43);
    expect(g.el.style.getPropertyValue('--at')).toBe('71.5%');
    expect(g.el.textContent).toContain('+43');
    g.update(-8);
    expect(g.el.textContent).toContain('−8');
  });

  it('rozet simgesinin adını da okutur', () => {
    const chip = createChip({ icon: 'capital', text: '10', tone: 'cost' });
    expect(chip.getAttribute('aria-label')).toBe('Diplomatik sermaye 10');
    expect(chip.className).toBe('chip chip-cost');
  });

  it('adımlar: dörtte biri dolu, adı okunur', () => {
    const steps = createSteps('Sanayi');
    steps.update({ done: 1, total: 4 });
    expect(steps.el.querySelectorAll('.step')).toHaveLength(4);
    expect(steps.el.querySelectorAll('.step.on')).toHaveLength(1);
    expect(steps.el.getAttribute('aria-label')).toBe('Sanayi: 1/4');
  });

  it('cephe çubuğu üstünlüğü ortadan iki yana gösterir', () => {
    const bar = createFrontBar();
    bar.update({ advantage: 12, text: '%12 lehine' });
    expect(bar.el.getAttribute('aria-label')).toBe('Cephe: %12 lehine');
    expect(bar.el.classList.contains('tone-good')).toBe(true);
    expect(bar.el.style.getPropertyValue('--at')).toBe('56%');
    bar.update({ advantage: -40, text: '%40 aleyhine' });
    expect(bar.el.style.getPropertyValue('--at')).toBe('30%');
    expect(bar.el.classList.contains('tone-bad')).toBe(true);
    expect(bar.el.textContent).toBe('%40 aleyhine');
  });
});

describe('stok pili', () => {
  const setup = () => {
    const got: number[] = [];
    const b = createBattery({ icon: 'energy', label: 'Enerji', max: 180, step: 5, onTarget: (d) => got.push(d) });
    document.body.replaceChildren(b.el);
    return { b, got };
  };
  const view = { stock: 45, target: 60, text: '45 gün', tone: 'good' as const, editable: true };

  it('dolu bölüm stoku, çizgi hedefi gösterir; çizgi çekilince hedef bildirilir', () => {
    const { b, got } = setup();
    b.update(view);
    expect(b.el.style.getPropertyValue('--fill')).toBe('0.25');
    expect(Number(b.el.style.getPropertyValue('--target'))).toBeCloseTo(1 / 3);
    expect(b.input.value).toBe('60');
    expect(b.input.getAttribute('aria-label')).toBe('Enerji stok hedefi');
    expect(b.input.getAttribute('aria-valuetext')).toBe('60 gün');
    expect(b.el.textContent).toBe('45 gün');
    b.input.value = '90';
    b.input.dispatchEvent(new Event('input'));
    expect(got).toEqual([90]);
    expect(b.el.style.getPropertyValue('--target')).toBe('0.5');
    expect(b.input.getAttribute('aria-valuetext')).toBe('90 gün');
  });

  it('çekilirken gelen günlük yenileme hedefi ezmez; bırakınca durumdaki değer yazılır', () => {
    const { b } = setup();
    b.update(view);
    b.input.focus();
    b.input.value = '90';
    b.input.dispatchEvent(new Event('input'));
    b.update({ ...view, stock: 44 });
    expect(b.input.value).toBe('90');
    expect(b.el.style.getPropertyValue('--target')).toBe('0.5');
    b.input.blur();
    expect(b.input.value).toBe('60');
  });

  it('düzenlenemeyen pilde çizgi yoktur; doluluk 0–1 dışına taşmaz', () => {
    const { b } = setup();
    b.update({ ...view, stock: 400, editable: false });
    expect(b.input.hidden).toBe(true);
    expect(b.el.style.getPropertyValue('--fill')).toBe('1');
  });
});
