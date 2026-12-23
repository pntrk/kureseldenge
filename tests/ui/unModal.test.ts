// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { declareWar } from '../../src/sim/military/war';
import type { GameState } from '../../src/sim/types';
import { openDraft, resolveDraft } from '../../src/sim/un/agenda';
import { castVote, lobby } from '../../src/sim/un/player';
import { arcPlaces, createUnModal, type UnModalOptions } from '../../src/ui/unModal';
import { quiet, realStart } from '../realStart';

const war = (player: string): GameState => declareWar(quiet(realStart(player)), 'ERI', 'DJI');
const tabled = (player: string) => openDraft(war(player), 'SOM', 'condemn', 'ERI', 'DJI');
function open(state: GameState, extra: Partial<UnModalOptions> = {}) {
  let clock = 0;
  const calls = { onRaise: vi.fn(), onLobby: vi.fn(), onVote: vi.fn(), onStand: vi.fn(), onCountry: vi.fn(), onClose: vi.fn() };
  const modal = createUnModal(state, { ...calls, now: () => clock, ...extra });
  document.body.replaceChildren(modal.el);
  const press = (key: string, wait = 1000) => {
    clock += wait;
    modal.el.querySelector<HTMLButtonElement>(`[data-key="${key}"]`)!.click();
  };
  return { ...calls, ...modal, press, text: () => modal.el.textContent ?? '' };
}

describe('Konsey penceresi', () => {
  it('on beş koltuk, dokuzuncu bölmede çizgi, sonuç ve kalan gün', () => {
    const m = open(tabled('TUR'));
    expect(m.el.querySelectorAll('.un-seat')).toHaveLength(15);
    expect(m.el.querySelectorAll('.un-star')).toHaveLength(5);
    expect([...m.el.querySelectorAll('.un-cell')].findIndex((c) => c.classList.contains('is-goal'))).toBe(8);
    expect(m.text()).toContain('Geçiyor');
    expect(m.text()).toContain('21 gün');
    expect(m.el.querySelector('.un-ballot')).toBeNull();
  });

  it('koltuğa basınca nedenler ve kulis; kulisten sonra kilit', () => {
    const s = tabled('TUR');
    const m = open(s);
    m.press('seat-PAN');
    expect(m.el.querySelectorAll('.un-reasons li').length).toBeGreaterThan(0);
    m.press('lobby--1');
    expect(m.onLobby).toHaveBeenCalledWith('PAN', -1);
    m.update(lobby(s, 'PAN', -1));
    expect(m.el.querySelector<HTMLButtonElement>('[data-key="lobby--1"]')!.disabled).toBe(true);
    expect(m.text()).toContain('Kulis yapıldı');
    m.press('seat-PAN');
    expect(m.el.querySelector('.un-detail')).toBeNull();
  });

  it('üye oyuncu oy verir, seçtiği oy işaretlenir; daimî üyede düğme "Veto et" der', () => {
    const s = tabled('PAK');
    const m = open(s);
    m.press('vote-no');
    expect(m.onVote).toHaveBeenCalledWith('no');
    m.update(castVote(s, 'no'));
    expect(m.el.querySelector('[data-key="vote-no"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(open(tabled('USA')).text()).toContain('Veto et');
  });

  it('masa boşken tasarı getirilir; ülke kartından gelen konu öndedir', () => {
    const m = open(realStart('TUR'), { target: 'IRN' });
    expect(m.text()).toContain('Tasarı getir');
    const first = open(war('TUR'));
    first.press('raise-ERI-condemn');
    expect(first.onRaise).toHaveBeenCalledWith('ERI', 'condemn');
    expect(open(war('TUR')).el.querySelectorAll('.un-topic')).toHaveLength(1);
  });

  it('pencere açılırken ve masa değişirken gelen basış sayılmaz', () => {
    const s = war('TUR');
    const m = open(s);
    m.press('raise-ERI-condemn', 100);
    expect(m.onRaise).not.toHaveBeenCalled();
    m.press('raise-ERI-condemn');
    m.update(openDraft(s, 'TUR', 'condemn', 'ERI', 'DJI'));
    m.press('seat-PAN', 100);
    expect(m.el.querySelector('.un-detail')).toBeNull();
  });

  it('gün geçince yalnız halka yenilenir; koltuklar yerinde kalır', () => {
    const s = tabled('TUR');
    const m = open(s);
    const seat = m.el.querySelector('.un-seat');
    m.update({ ...s, day: s.day + 1 });
    expect(m.el.querySelector('.un-seat')).toBe(seat);
    expect(m.text()).toContain('20 gün');
  });

  it('son kararlar ve adaylık', () => {
    const m = open(resolveDraft(openDraft(realStart('TUR'), 'DNK', 'condemn', 'RUS', 'UKR')));
    expect(m.el.querySelector('.un-result')!.textContent).toMatch(/Rusya.*Genel Kurul \d+–\d+.*Veto/);
    m.press('stand');
    expect(m.onStand).toHaveBeenCalledOnce();
  });

  it('koltuk yerleri eşit aralıklı ve bakışımlıdır', () => {
    const p = arcPlaces(10, { rx: 43.5, ry: 80 });
    expect(p[0].x + p[9].x).toBeCloseTo(100, 0);
    expect(p[0].y).toBeCloseTo(0);
    expect(p[4].y).toBeCloseTo(p[5].y, 0);
    expect(arcPlaces(0, { rx: 1, ry: 1 })).toEqual([]);
  });

  it('kulisten ve tasarıdan sonra odak pencerede kalır', () => {
    const m = open(tabled('TUR'));
    m.press('seat-USA');
    m.el.querySelector<HTMLElement>('[data-key="lobby-1"]')!.focus();
    m.update(lobby(tabled('TUR'), 'USA', 1));
    expect((document.activeElement as HTMLElement).dataset.key).toBe('seat-USA');
    const calm = open(war('TUR'));
    calm.el.querySelector<HTMLElement>('[data-key="raise-ERI-condemn"]')!.focus();
    calm.update(tabled('TUR'));
    expect(calm.el.contains(document.activeElement)).toBe(true);
  });

  it('nedenlerin küçük günlük oynaması düğmeleri yeniden kurmaz', () => {
    const s = tabled('TUR');
    const m = open(s);
    const seat = m.el.querySelector('[data-key="seat-USA"]');
    m.update({ ...s, day: s.day + 1, countries: { ...s.countries, ERI: { ...s.countries.ERI, threat: s.countries.ERI.threat + 0.01 } } });
    expect(m.el.querySelector('[data-key="seat-USA"]')).toBe(seat);
  });

  it('masadaki kararın etkisi ve vetonun bedeli yazılıdır', () => {
    expect(open(tabled('TUR')).el.querySelector('.un-effects')!.textContent).toContain('−10');
    const usa = open(tabled('USA'));
    expect(usa.el.querySelector('.un-veto-cost')!.textContent).toContain('−3');
    expect(open(war('TUR')).el.querySelectorAll('.un-legend li')).toHaveLength(3);
  });
});
