// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { IconId } from '../../src/game/indicators';
import { createChip, createRelationGauge, createRing, createSegmentBar } from '../../src/ui/gauges';
import { ACTIONS, CONCEPTS, createIcon, ICONS } from '../../src/ui/icons';

describe('simge seti', () => {
  it('her kavramın ve eylemin adı ve çizimi vardır, çizimler birbirinden farklıdır', () => {
    const named = [...CONCEPTS, ...ACTIONS];
    for (const id of Object.keys(ICONS) as IconId[]) expect(ICONS[id].paths.length).toBeGreaterThan(0);
    expect(new Set(named.map((c) => ICONS[c].paths.join())).size).toBe(named.length);
    expect(new Set(named.map((c) => ICONS[c].label)).size).toBe(named.length);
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
});
