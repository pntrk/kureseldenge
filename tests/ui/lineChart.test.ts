// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createLineChart } from '../../src/ui/lineChart';

const opts = { label: 'GSYİH', formatY: (v: number) => `${v} $`, formatX: (d: number) => `gün ${d}` };

describe('çizgi grafik', () => {
  it('her nokta için bir çizgi komutu ve biçimli eksen etiketleri', () => {
    const svg = createLineChart([{ x: 0, y: 10 }, { x: 7, y: 30 }, { x: 14, y: 20 }, { x: 21, y: 50 }, { x: 28, y: 40 }], opts);
    expect(svg.classList.contains('line-chart')).toBe(true);
    const d = svg.querySelector('.line-chart-line')!.getAttribute('d')!;
    expect(d.match(/[ML]/g)).toHaveLength(5);
    const labels = [...svg.querySelectorAll('.line-chart-label')].map((t) => t.textContent);
    for (const text of ['50 $', '10 $', 'gün 0', 'gün 28']) expect(labels).toContain(text);
    expect(svg.getAttribute('aria-label')).toBe('GSYİH: 40 $');
  });

  it('noktasız ve tek noktalı veride çökmez', () => {
    expect(createLineChart([], opts).textContent).toContain('Veri yok');
    const one = createLineChart([{ x: 3, y: 5 }], opts);
    expect(one.querySelector('.line-chart-line')!.getAttribute('d')!.match(/[ML]/g)).toHaveLength(1);
    expect(one.querySelector('.line-chart-line')!.getAttribute('d')).not.toContain('NaN');
  });
});
