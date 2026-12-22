import { describe, expect, it } from 'vitest';
import { drawTradeLayer, straitMarks, tradeFill } from '../../src/map/tradeLayer';
import { annex } from '../../src/sim/military/combat';
import { stepTrade } from '../../src/sim/trade/flow';
import { tradeLines, type TradeLine } from '../../src/sim/trade/view';
import type { GameState, StraitId } from '../../src/sim/types';
import { realWorld } from '../realWorld';
import { close, setSupply } from '../sim/trade/world';

const g = realWorld();

/** Çağrıları yazan sahte çizim yüzeyi. */
function fakeCtx() {
  const calls: { name: string; args: unknown[]; style: unknown; dash: number[] }[] = [];
  const props: Record<string, unknown> = {};
  let dash: number[] = [];
  const ctx = new Proxy(props, {
    get: (_t, name: string) => {
      if (name in props) return props[name];
      return (...args: unknown[]) => {
        if (name === 'setLineDash') dash = args[0] as number[];
        calls.push({ name, args, style: props.strokeStyle, dash });
        return name === 'measureText' ? { width: 10 } : undefined;
      };
    },
    set: (_t, name: string, value) => {
      props[name] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

const POINTS: Record<string, [number, number]> = { JPN: [100, 0], QAT: [0, 0], IRQ: [0, 10] };
const STRAITS: Partial<Record<StraitId, [number, number]>> = { hormuz: [20, 30], malacca: [60, 40] };
const paint = (lines: TradeLine[], marks: ReturnType<typeof straitMarks> = [], focus = 'JPN') => {
  const { ctx, calls } = fakeCtx();
  drawTradeLayer(ctx, { focus, lines, marks, at: (id) => POINTS[id] ?? null, strait: (id) => STRAITS[id] ?? null, k: 2, phase: 0 });
  return calls;
};
const line = (seller: string, patch: Partial<TradeLine> = {}): TradeLine => ({ seller, good: 'energy', need: 0.1, land: false, status: 'open', straits: [], ...patch });

describe('ticaret yolları', () => {
  it('satıcı başına bir yol: geçitler geliş yönünde, paya göre azalan, en çok 12', () => {
    const lines = tradeLines(g, 'JPN');
    expect(lines.length).toBeGreaterThan(3);
    expect(lines.length).toBeLessThanOrEqual(12);
    expect(lines.map((l) => l.need)).toEqual([...lines.map((l) => l.need)].sort((a, b) => b - a));
    expect(new Set(lines.map((l) => l.seller)).size).toBe(lines.length);
    expect(lines.every((l) => l.need >= 0.02)).toBe(true);
    expect(lines.find((l) => l.seller === 'QAT')).toMatchObject({ good: 'energy', status: 'open', land: false, straits: ['hormuz', 'malacca'] });
    expect(tradeLines(g, 'JPN', 2)).toEqual(lines.slice(0, 2));
  });

  it('kapalı geçitten geçen yol kesik yazılır, geçitleri kalır; çip havadan gelir', () => {
    const lines = tradeLines(stepTrade({ ...close(g, 'hormuz', 'IRN'), day: 1 }), 'JPN');
    expect(lines.find((l) => l.seller === 'QAT')).toMatchObject({ status: 'cut', straits: ['hormuz', 'malacca'] });
    const chips = tradeLines(g, 'DEU', 40).filter((l) => l.good === 'chips');
    expect(chips.length).toBeGreaterThan(0);
    expect(chips.every((l) => l.straits.length === 0)).toBe(true);
  });

  it('ticareti olmayan, ilhak edilmiş ya da bilinmeyen ülkede boştur', () => {
    const { trade: _none, ...bare } = g;
    expect(tradeLines(bare as GameState, 'JPN')).toEqual([]);
    expect(tradeLines(g, 'YOK')).toEqual([]);
    expect(tradeLines(annex(g, 'TUR', 'GEO'), 'GEO')).toEqual([]);
    const alone = setSupply(g, 'JPN', { energy: { self: 1, shares: {} }, food: { self: 1, shares: {} }, industry: { self: 1, shares: {} }, chips: { self: 1, shares: {} } });
    expect(tradeLines(alone, 'JPN')).toEqual([]);
    expect(paint([], straitMarks(bare as GameState, 'trade'), 'YOK').length).toBeGreaterThan(0);
  });
});

describe('geçit simgeleri', () => {
  it('Ticaret modunda yedisi, ötekilerde yalnız açık olmayanlar', () => {
    expect(straitMarks(g, 'trade').map((m) => m.status)).toEqual(Array(7).fill('open'));
    expect(straitMarks(g, 'political')).toEqual([]);
    expect(straitMarks(close(g, 'hormuz', 'IRN'), 'political')).toEqual([{ strait: 'hormuz', status: 'closed' }]);
    expect(straitMarks(close(g, 'hormuz', 'IRN', { JPN: 'war' }), 'gdp')).toEqual([{ strait: 'hormuz', status: 'limited' }]);
  });

  it('her durum ayrı biçimle çizilir; izdüşümü olmayan geçit atlanır', () => {
    const shapes = (['open', 'limited', 'closed', 'forced'] as const).map((status) => paint([], [{ strait: 'hormuz', status }]).map((c) => `${c.name}(${c.args.join()})`).join(' '));
    expect(new Set(shapes).size).toBe(4); // renk dışında, biçimle de ayrılırlar
    expect(paint([], [{ strait: 'panama', status: 'closed' }]).some((c) => c.name === 'arc')).toBe(false);
    expect(paint([], [{ strait: 'hormuz', status: 'closed' }]).some((c) => c.name === 'fillText' && c.args[0] === 'Hürmüz')).toBe(true);
  });
});

describe('yol çizimi', () => {
  it('yol geçit noktalarından geçip odakta biter', () => {
    const ends = paint([line('QAT', { straits: ['hormuz', 'malacca'] })]).filter((c) => c.name === 'quadraticCurveTo').map((c) => c.args.slice(2));
    expect(ends).toEqual([[20, 30], [60, 40], [100, 0]]);
  });

  it('kesik yol kesikli, kara yolu düzdür; yeri bilinmeyen satıcı atlanır', () => {
    const cut = paint([line('QAT', { status: 'cut' })]).find((c) => c.name === 'stroke')!;
    const open = paint([line('QAT')]).find((c) => c.name === 'stroke')!;
    expect(cut.dash.length).toBeGreaterThan(0);
    expect(open.dash).toEqual([]);
    expect(cut.style).not.toBe(open.style);
    const land = paint([line('IRQ', { land: true })]);
    expect(land.some((c) => c.name === 'lineTo')).toBe(true);
    expect(land.some((c) => c.name === 'quadraticCurveTo')).toBe(false);
    expect(paint([line('YOK')]).some((c) => c.name === 'stroke')).toBe(false);
    expect(paint([line('QAT')], [], 'YOK').some((c) => c.name === 'stroke')).toBe(false);
  });
});

it('bağımlılık rengi 0dan %30a koyudan altına gider', () => {
  expect(tradeFill(0)).not.toBe(tradeFill(0.1));
  expect(tradeFill(0.3)).toBe('#e5a93c');
  expect(tradeFill(0.9)).toBe(tradeFill(0.3));
});
