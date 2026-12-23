// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { MenuId, PanelId } from '../../src/game/indicators';
import { createDrawer } from '../../src/ui/drawer';
import { measureInsets } from '../../src/ui/insets';
import { createSideMenu } from '../../src/ui/sideMenu';

const NONE: Record<MenuId, number> = { economy: 0, diplomacy: 0, military: 0, tech: 0, trade: 0, goals: 0 };

describe('sol menü', () => {
  it('menü altı düğmedir; rozet sayısı görünür ve okunur, sıfırda gizlenir', () => {
    const picked: MenuId[] = [];
    const menu = createSideMenu({ onSelect: (id) => picked.push(id) });
    const buttons = [...menu.el.querySelectorAll('button')];
    expect(buttons.map((b) => b.querySelector('.menu-label')!.textContent)).toEqual(['Ekonomi', 'Diplomasi', 'Ordu', 'Ar-Ge', 'Ticaret', 'Hedefler']);
    menu.setBadges({ ...NONE, diplomacy: 4 });
    const badge = buttons[1].querySelector<HTMLElement>('.badge')!;
    expect(badge.hidden).toBe(false);
    expect(badge.textContent).toBe('4');
    expect(buttons[1].getAttribute('aria-label')).toBe('Diplomasi, 4 yeni ya da bekleyen iş');
    expect(buttons[0].querySelector<HTMLElement>('.badge')!.hidden).toBe(true);
    expect(buttons[0].getAttribute('aria-label')).toBe('Ekonomi');
    menu.setBadges(NONE);
    expect(badge.hidden).toBe(true);
    buttons[4].click();
    expect(picked).toEqual(['trade']);
  });

  it('açık panelin düğmesi işaretlenir', () => {
    const menu = createSideMenu({ onSelect: () => {} });
    menu.setActive('military');
    const pressed = () => [...menu.el.querySelectorAll('button')].map((b) => b.getAttribute('aria-pressed'));
    expect(pressed()).toEqual(['false', 'false', 'true', 'false', 'false', 'false']);
    menu.setActive(null);
    expect(pressed()).not.toContain('true');
  });
});

describe('panel çekmecesi', () => {
  const setup = () => {
    const panels = Object.fromEntries((['economy', 'diplomacy', 'military', 'tech'] as const).map((id) => [id, document.createElement('section')])) as Record<PanelId, HTMLElement>;
    const changes: (PanelId | null)[] = [];
    const drawer = createDrawer({ panels, onChange: (id) => changes.push(id) });
    const visible = () => (drawer.el.hidden ? 0 : Object.values(panels).filter((p) => !p.hidden).length);
    return { panels, changes, drawer, visible };
  };

  it('aynı düğme paneli kapatır, başka düğme değiştirir', () => {
    const { changes, drawer, visible } = setup();
    expect(visible()).toBe(0);
    drawer.toggle('economy');
    expect(visible()).toBe(1);
    drawer.toggle('military');
    expect(visible()).toBe(1);
    expect(drawer.current).toBe('military');
    expect(drawer.el.querySelector('h2')!.textContent).toBe('Ordu');
    drawer.toggle('military');
    expect(visible()).toBe(0);
    expect(changes).toEqual(['economy', 'military', null]);
  });

  it('kapalıyken close false, açıkken true döner; başlıktaki düğme de kapatır', () => {
    const { changes, drawer } = setup();
    expect(drawer.close()).toBe(false);
    drawer.open('tech');
    drawer.open('tech'); // açık paneli yeniden açmak kapatmaz
    expect(changes).toEqual(['tech']);
    expect(drawer.close()).toBe(true);
    drawer.open('tech');
    drawer.el.querySelector<HTMLButtonElement>('.drawer-close')!.click();
    expect(drawer.current).toBeNull();
    expect(changes).toEqual(['tech', null, 'tech', null]);
  });

  it('telefondan dönen panellerden yalnız açık olan görünür', () => {
    const { panels, drawer, visible } = setup();
    drawer.open('economy');
    for (const p of Object.values(panels)) p.hidden = false; // telefon sayfası paneli görünür bırakır
    drawer.restore();
    expect(visible()).toBe(1);
    expect(panels.economy.hidden).toBe(false);
  });
});

describe('kenar payları', () => {
  const box = (left: number, top: number, width: number, height: number, hidden = false) => {
    const el = document.createElement('div');
    el.hidden = hidden;
    el.getBoundingClientRect = () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => '' });
    return el;
  };

  it('kenar payı görünür parçalardan ölçülür', () => {
    const area = box(0, 0, 1440, 900);
    expect(
      measureInsets(area, [
        { el: box(14, 92, 78, 420), side: 'left' },
        { el: box(104, 92, 380, 742), side: 'left' },
        { el: box(1134, 92, 292, 500), side: 'right' },
        { el: box(14, 12, 1412, 64, true), side: 'top' },
        { el: box(0, 0, 0, 0), side: 'bottom' },
      ]),
    ).toEqual({ top: 0, right: 306, bottom: 0, left: 484 });
  });

  it('haritanın dışında duran parça pay bırakmaz', () => {
    const area = box(0, 48, 390, 700);
    expect(measureInsets(area, [{ el: box(0, 0, 390, 48), side: 'top' }])).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });
});
