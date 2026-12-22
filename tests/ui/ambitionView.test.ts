// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { runTile } from '../../src/game/tileCommands';
import type { GameState } from '../../src/sim/types';
import { createCountryCard } from '../../src/ui/countryCard';
import { ambitionWorld, at, patch, withAmbition } from '../sim/ambition/world';

const base = at(at(patch(ambitionWorld(), 'OYN', { diplomaticCapital: 60 }), 'MER', 'ZAY', -60), 'MER', 'OYN', 10);
const secret = withAmbition(base, 'MER', { kind: 'dominate', target: 'ZAY' });
const known = withAmbition(base, 'MER', { kind: 'dominate', target: 'ZAY', known: true });

const setup = (first: GameState) => {
  let state = first;
  let clock = 0;
  const card = createCountryCard({
    details: document.createElement('section'),
    now: () => (clock += 1000),
    onClose: () => {},
    onDetails: () => {},
    onCommand: (c) => {
      state = runTile(state, c as never).state;
      card.update(state, 'MER');
    },
  });
  document.body.replaceChildren(card.el);
  card.update(state, 'MER');
  const visible = (sel: string) => [...card.el.querySelectorAll<HTMLElement>(sel)].filter((x) => !x.closest('[hidden]'));
  return { card, visible, row: () => visible('.ambition-row')[0] as HTMLButtonElement, tile: (id: string) => visible(`[data-key="tile-${id}"]`)[0], show: (s: GameState, id = 'MER') => card.update((state = s), id), now: () => state };
};
/** Ekrandaki ve erişilebilirlik ağacındaki bütün yazılar. */
const everything = (el: HTMLElement) => [el.textContent, ...[el, ...el.querySelectorAll<HTMLElement>('*')].flatMap((x) => [...x.attributes].filter((a) => a.name !== 'class' && a.name !== 'd').map((a) => a.value))].join(' ');

describe('kartta niyet satırı', () => {
  it('gizliyken "?" ve "Niyeti gizli"; tür ve hedef hiçbir yazıda yok, açılan görünümde de', () => {
    const { card, row, visible } = setup(secret);
    expect(row().textContent).toContain('Niyeti gizli');
    expect(row().textContent).toContain('?');
    const other = setup(withAmbition(base, 'MER', { kind: 'contain', target: 'GUC' }));
    expect(everything(other.row())).toBe(everything(row()));
    row().click();
    expect(visible('.ambition-view')).toHaveLength(1);
    expect(everything(visible('.ambition-view')[0])).not.toMatch(/ZAY|Boyun|dominate|Güç/);
    expect(card.el.classList.contains('is-sub')).toBe(true);
  });

  it('bilinen niyet: ad, hedefin bayrağı ve dolan halka; hedefi yoksa ve kendi ülkende satır yok', () => {
    const { row, show } = setup(known);
    expect(row().textContent).toContain('Boyun eğdirmek');
    expect(row().querySelector('.country-flag')!.getAttribute('aria-label')).toBe('ZAY bayrağı');
    expect(row().getAttribute('aria-label')).toMatch(/^Niyeti: Boyun eğdirmek, hedefi ZAY, yüzde \d+$/);
    show(base);
    expect(row()).toBeUndefined();
    show(known, 'OYN');
    expect(row()).toBeUndefined();
  });

  it('basınca açılır, geri tuşuyla kapanır ve odak satıra döner', () => {
    const { card, row, visible } = setup(known);
    row().focus();
    row().click();
    expect(row()).toBeUndefined();
    expect(visible('.ambition-view')[0].textContent).toContain('Güç');
    expect(visible('.ambition-view')[0].contains(document.activeElement)).toBe(true);
    expect(card.back()).toBe(true);
    expect(document.activeElement).toBe(row());
    expect(card.back()).toBe(false);
  });

  it('öğren tek tıkla açar; ifşa özetten geçer ve aynı görünüme döner', () => {
    const { row, tile, visible, now, card } = setup(secret);
    row().click();
    tile('probe').focus();
    tile('probe').click();
    expect(now().ambitions!.active.MER.known).toBe(true);
    expect((document.activeElement as HTMLElement).dataset.key).toBe('tile-expose'); // basılan karo gitti, odak kaybolmaz
    expect(visible('.ambition-view')[0].textContent).toContain('Boyun eğdirmek');
    tile('expose').click();
    expect(visible('.outcome')[0].textContent).toContain('ZAY +10');
    expect(card.back()).toBe(true);
    expect(visible('.ambition-view')).toHaveLength(1);
    tile('expose').click();
    visible('.action-choice button').find((b) => b.textContent === 'İfşa et')!.click();
    expect(now().ambitions!.active.MER.exposed).toBe(now().day);
    expect(visible('.ambition-view')).toHaveLength(1);
  });

  it('ülke değişince ya da hedef bitince görünüm kapanır', () => {
    const { row, visible, show } = setup(known);
    row().click();
    show(known, 'GUC');
    expect(visible('.ambition-view')).toHaveLength(0);
    show(known);
    row().click();
    show(base);
    expect(visible('.ambition-view')).toHaveLength(0);
    expect(visible('.tile').length).toBeGreaterThan(3);
  });

  it('openAmbition: danışman kartı ülkeyi niyet görünümüyle açar; niyeti yoksa ana görünüm kalır', () => {
    const { card, visible, show } = setup(known);
    card.openAmbition();
    expect(visible('.ambition-view')).toHaveLength(1);
    card.back();
    visible('.card-more')[0].click();
    card.openAmbition();
    expect(visible('.ambition-view')).toHaveLength(1);
    show(base, 'GUC');
    card.openAmbition();
    expect(visible('.ambition-view')).toHaveLength(0);
  });
});
