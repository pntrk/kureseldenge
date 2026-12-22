// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { playerEventNotices } from '../../src/game/notifications';
import { applyEvent } from '../../src/sim/events/apply';
import { createGame } from '../../src/sim/game';
import { createEventNotice } from '../../src/ui/eventNotice';
import { sceneForEvent } from '../../src/ui/visualAssets';
import { createWarBanner } from '../../src/ui/warBanner';
import { makeCountry } from '../helpers';

const game = () => createGame([makeCountry({ id: 'P', name: 'Oyuncu' }), makeCountry({ id: 'A' })], 'P', { P: ['A'], A: ['P'] });

describe('olay bilgi penceresi', () => {
  it('oyuncu ülkesinin seçeneksiz olayı bildirilir; kararlı ve yabancı olaylar bildirilmez', () => {
    const g = game();
    const next = applyEvent(applyEvent(applyEvent(g, 'boom', 'P', null, 0), 'crisis', 'P', null, 0), 'boom', 'A', null, 0);
    const list = playerEventNotices(g, next);
    expect(list.map((n) => n.kind)).toEqual(['boom']);
    expect(list[0].effects).toContain('büyüme +%3/yıl');
    expect(playerEventNotices(next, { ...next })).toEqual([]);
  });

  it('pencere olayı ve etkisini anlatır, düğme kapatır', () => {
    const g = game();
    const [n] = playerEventNotices(g, applyEvent(g, 'nationalPride', 'P', null, 0));
    const onClose = vi.fn();
    const el = createEventNotice(n, onClose);
    expect(el.textContent).toContain('Ulusal başarı');
    expect(el.textContent).toContain('destek +6');
    el.querySelector('button')!.click();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('kesinti penceresi malları satır satır yazar, ekonomi görselini kullanır', () => {
    const el = createEventNotice({ kind: 'tradeCut', countryId: 'P', countryName: 'Oyuncu', day: 3, label: 'Tedarik kesintisi', description: 'Açıklama', effects: 'Enerji satırı\nGıda satırı' }, () => {});
    expect([...el.querySelectorAll('.event-notice-effects li')].map((li) => li.textContent)).toEqual(['Enerji satırı', 'Gıda satırı']);
    expect(sceneForEvent('tradeCut')).toBe('economy');
    expect(sceneForEvent('stockOut')).toBe('economy');
  });
});

describe('savaş afişi görünürlüğü', () => {
  afterEach(() => vi.useRealTimers());
  const payload = { tone: 'alert' as const, kicker: 'k', title: 't', detail: 'd' };

  it('açılınca true, süre dolunca ya da kapatılınca bir kez false bildirir', () => {
    vi.useFakeTimers();
    const seen: boolean[] = [];
    const b = createWarBanner((v) => seen.push(v));
    b.show(payload);
    b.show(payload);
    vi.advanceTimersByTime(6000);
    b.hide();
    expect(seen).toEqual([true, false]);
    b.show(payload);
    expect(b.visible).toBe(true);
    b.el.querySelector<HTMLElement>('.war-banner-close')!.click();
    expect(seen).toEqual([true, false, true, false]);
  });
});
