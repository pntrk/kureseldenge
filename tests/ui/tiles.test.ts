// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { Tile } from '../../src/game/tiles';
import { createPressGuard, SETTLE_MS } from '../../src/ui/pressGuard';
import { createTileGrid } from '../../src/ui/tiles';

const tile = (id: string, extra: Partial<Tile> = {}): Tile => ({
  id,
  icon: 'trade',
  label: 'Ticaret',
  cost: { icon: 'capital', text: '8', tone: 'cost' },
  effects: [{ icon: 'money', text: '▲', tone: 'good' }],
  state: 'ready',
  note: '',
  reasons: [],
  hint: 'Ticaret anlaşması',
  command: { kind: 'treaty', target: 'GRC', type: 'trade' },
  confirm: false,
  ...extra,
});
const setup = () => {
  const got: string[] = [];
  const grid = createTileGrid({ onPress: (t) => got.push(`${t.id}:${t.state}`) });
  document.body.replaceChildren(grid.el);
  return { grid, got, buttons: () => [...grid.el.querySelectorAll('button')] };
};

describe('karolar', () => {
  it('hazır karo bedelini ve etkisini, kilitli karo nedenini gösterir', () => {
    const { grid, got, buttons } = setup();
    grid.update([tile('trade'), tile('alliance', { state: 'refused', label: 'İttifak', note: '12 puan eksik' }), tile('war', { state: 'locked', label: 'Savaş', note: 'ateşkes 40 gün' })]);
    const [a, b, c] = buttons();
    expect(a.querySelectorAll('.chip')).toHaveLength(2);
    expect(b.textContent).toContain('12 puan eksik');
    expect(b.querySelectorAll('.chip')).toHaveLength(0); // yer nedene kalır
    expect(c.className).toContain('is-locked');
    expect(c.disabled).toBe(false); // nedenler açılabilsin
    expect(a.getAttribute('aria-label')).toBe('Ticaret, Diplomatik sermaye 8, Para ▲');
    expect(b.getAttribute('aria-label')).toBe('İttifak, reddedilir: 12 puan eksik');
    expect(c.getAttribute('aria-label')).toBe('Savaş, kilitli: ateşkes 40 gün');
    c.click();
    expect(got).toEqual(['war:locked']);
  });

  it('yapılmış karo "var" işareti taşır, bedel ve etki göstermez', () => {
    const { grid, buttons } = setup();
    grid.update([tile('trade', { state: 'active' })]);
    expect(buttons()[0].querySelector('.tile-mark')!.textContent).toBe('✓ var');
    expect(buttons()[0].querySelectorAll('.chip')).toHaveLength(0);
    expect(buttons()[0].getAttribute('aria-label')).toBe('Ticaret, var');
  });

  it('en çok üç etki rozeti gösterir', () => {
    const { grid, buttons } = setup();
    grid.update([tile('trade', { cost: null, effects: Array.from({ length: 5 }, () => ({ icon: 'money' as const, text: '▲', tone: 'good' as const })) })]);
    expect(buttons()[0].querySelectorAll('.chip')).toHaveLength(3);
  });

  it('güncellemede düğüm ve odak korunur; sıradan çıkan karo kalkar', () => {
    const { grid, got, buttons } = setup();
    grid.update([tile('trade'), tile('envoy', { label: 'Elçi' })]);
    const [, envoy] = buttons();
    envoy.focus();
    grid.update([tile('envoy', { label: 'Elçi', state: 'locked', note: 'elçi yuvası dolu' })]);
    expect(buttons()).toEqual([envoy]);
    expect(document.activeElement).toBe(envoy);
    expect(envoy.textContent).toContain('elçi yuvası dolu');
    envoy.click();
    expect(got).toEqual(['envoy:locked']); // basış güncel karoyu bildirir
  });

  it('başka komut türü taşıyan karo da basınca kendi komutunu bildirir', () => {
    const got: { tech: string }[] = [];
    const grid = createTileGrid<{ tech: string }>({ onPress: (t) => got.push(t.command!) });
    grid.update([{ ...tile('x'), command: { tech: 'ind_ports' } }]);
    grid.el.querySelector('button')!.click();
    expect(got).toEqual([{ tech: 'ind_ports' }]);
  });

  it('karo değişmediyse düğüme dokunulmaz', async () => {
    const { grid } = setup();
    grid.update([tile('trade')]);
    const changes: MutationRecord[] = [];
    const seen = new MutationObserver((m) => changes.push(...m));
    seen.observe(grid.el, { attributes: true, childList: true, characterData: true, subtree: true });
    grid.update([tile('trade')]);
    await Promise.resolve();
    expect(changes).toHaveLength(0);
  });
});

describe('çift tıklama koruması', () => {
  it('bir basıştan sonra ve yeni gelen parçada 400 ms boyunca basış sayılmaz', () => {
    let t = 1000;
    const guard = createPressGuard(() => t);
    expect(guard.accept()).toBe(true);
    t += SETTLE_MS - 1;
    expect(guard.accept()).toBe(false);
    t += 1;
    expect(guard.accept()).toBe(true);
    t += 1000;
    expect(guard.accept(t - 100)).toBe(false); // parça 100 ms önce geldi
    expect(guard.accept(t - SETTLE_MS)).toBe(true);
  });
});
