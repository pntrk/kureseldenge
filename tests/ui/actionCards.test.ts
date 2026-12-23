// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { ActionCard } from '../../src/game/actionCards';
import { createActionCards } from '../../src/ui/actionCards';

const card = (id: string, extra: Partial<ActionCard> = {}): ActionCard => ({
  id,
  severity: 'opportunity',
  icon: 'offer',
  title: id,
  flags: [],
  chips: [],
  note: '',
  hint: `${id} cümlesi`,
  main: { label: 'Yap', command: { kind: 'research', tech: 'eco_digital' }, blocked: null },
  look: { kind: 'tab', tab: 'tech' },
  ...extra,
});
const offers = card('proposals', { title: '4 teklif bekliyor', flags: ['GRC', 'BGR'], chips: [{ icon: 'tech', text: '▲', tone: 'good' }], look: { kind: 'tab', tab: 'diplomacy' }, main: { label: 'Hepsini kabul et', command: { kind: 'acceptOffers', ids: ['a'] }, blocked: null } });
const research = card('research', { note: 'Dijital' });
const unrest = card('stability', { severity: 'critical', look: null });

type Cards = ReturnType<typeof createActionCards>;
const main = (c: Cards, i: number) => c.el.querySelectorAll<HTMLButtonElement>('.action-main')[i];
const setup = () => {
  const clock = { t: 1000 };
  const got: unknown[] = [];
  const c = createActionCards({ now: () => clock.t, onCommand: (x) => got.push(x.kind), onLook: (a) => got.push(a), onSnooze: (x) => got.push(x.id) });
  const show = (...cards: ActionCard[]) => {
    c.update(cards);
    clock.t += 1000;
  };
  return { c, got, show, clock };
};

describe('eylem kartları', () => {
  it('kartı çizer: başlık, bayraklar, rozetler, ana düğme ve bak; kritik kartta sonra yok', () => {
    const { c, show } = setup();
    show(unrest, offers);
    const [first, second] = c.el.querySelectorAll<HTMLElement>('.action-card');
    expect(second.querySelector('h3')!.textContent).toBe('4 teklif bekliyor');
    expect(second.title).toBe('proposals cümlesi');
    expect(second.querySelectorAll('.action-flags > *')).toHaveLength(2);
    expect(second.querySelectorAll('.chip')).toHaveLength(1);
    expect(second.querySelector('.action-main')!.textContent).toBe('Hepsini kabul et');
    expect(second.querySelector<HTMLElement>('.action-look')!.hidden).toBe(false);
    expect(second.querySelector('.action-later')).not.toBeNull();
    expect(first.className).toContain('sev-critical');
    expect(first.querySelector<HTMLElement>('.action-look')!.hidden).toBe(true);
    expect(first.querySelector<HTMLElement>('.action-later')!.hidden).toBe(true);
  });

  it('ana düğme komutu, bak öneriyi, sonra kimliği bildirir', () => {
    const { c, got, show, clock } = setup();
    show(offers);
    main(c, 0).click();
    clock.t += 400;
    c.el.querySelector<HTMLButtonElement>('.action-look')!.click();
    clock.t += 400;
    c.el.querySelector<HTMLButtonElement>('.action-later')!.click();
    expect(got).toEqual(['acceptOffers', { kind: 'tab', tab: 'diplomacy' }, 'proposals']);
  });

  it('kapalı komutun düğmesi disabled olur ve blocked metnini gösterir', () => {
    const { c, show } = setup();
    show(card('trade-GRC', { main: { ...offers.main, blocked: '6 sermaye eksik' } }));
    expect(main(c, 0).disabled).toBe(true);
    expect(main(c, 0).textContent).toBe('6 sermaye eksik');
    show(card('trade-GRC'));
    expect(main(c, 0).disabled).toBe(false);
    expect(main(c, 0).textContent).toBe('Yap');
  });

  it('ikinci tıklama, yerine kayan karta işlemez', () => {
    const { c, got, show, clock } = setup();
    show(offers, research);
    main(c, 0).click();
    c.update([research]);
    main(c, 0).click();
    expect(got).toEqual(['acceptOffers']);
    clock.t += 400;
    main(c, 0).click();
    expect(got).toEqual(['acceptOffers', 'research']);
  });

  it('ikinci tıklama, aynı kartın değişen komutuna da işlemez', () => {
    const { c, got, show, clock } = setup();
    show(offers);
    main(c, 0).click();
    c.update([{ ...offers, main: { label: 'İncele', command: { kind: 'open', action: { kind: 'goals' } }, blocked: null } }]);
    main(c, 0).click();
    expect(got).toEqual(['acceptOffers']);
    clock.t += 400;
    main(c, 0).click();
    expect(got).toEqual(['acceptOffers', 'open']);
  });

  it('metin değişince düğüm ve odak korunur, güncel komut çalışır', () => {
    const { c, got, show } = setup();
    document.body.replaceChildren(c.el);
    show(offers);
    const before = main(c, 0);
    before.focus();
    c.update([{ ...offers, title: '3 teklif bekliyor', main: { label: 'İncele', command: { kind: 'open', action: { kind: 'goals' } }, blocked: null } }]);
    expect(main(c, 0)).toBe(before);
    expect(document.activeElement).toBe(before);
    expect(c.el.querySelector('h3')!.textContent).toBe('3 teklif bekliyor');
    before.click();
    expect(got).toEqual(['open']);
  });

  it('kartlarda sıra numarası vardır; tek kartta gizlidir', () => {
    const { c, show } = setup();
    const counts = () => [...c.el.querySelectorAll<HTMLElement>('.action-count')].map((x) => (x.hidden ? '' : x.textContent));
    show(offers, research);
    expect(counts()).toEqual(['1/2', '2/2']);
    show(research);
    expect(counts()).toEqual(['']);
  });

  it('kart yoksa kap gizlidir', () => {
    const { c, show } = setup();
    expect(c.el.hidden).toBe(true);
    show(offers);
    expect(c.el.hidden).toBe(false);
    show();
    expect(c.el.hidden).toBe(true);
  });

  it('odaktaki kart kalkınca odak sıradaki kartın ana düğmesine geçer; kart kalmadıysa taşınmaz', () => {
    const { c, show } = setup();
    document.body.replaceChildren(c.el);
    show(unrest, offers, research);
    main(c, 1).focus();
    show(unrest, research);
    expect(document.activeElement).toBe(main(c, 1));
    show(unrest);
    expect(document.activeElement).toBe(main(c, 0));
    show();
    expect(document.activeElement).toBe(document.body);
  });

  it('odak kartların dışındaysa kart kalkınca yerinde kalır', () => {
    const { c, show } = setup();
    const outside = document.createElement('button');
    document.body.replaceChildren(c.el, outside);
    show(offers, research);
    outside.focus();
    show(research);
    expect(document.activeElement).toBe(outside);
  });
});
