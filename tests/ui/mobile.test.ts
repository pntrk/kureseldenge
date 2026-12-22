// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createBottomSheet, type SheetDetent } from '../../src/ui/bottomSheet';
import { createMobileMenu } from '../../src/ui/mobileMenu';
import { createMobileNav } from '../../src/ui/mobileNav';
import { createDrawer } from '../../src/ui/drawer';
import { createMobileShell } from '../../src/ui/mobileShell';

const pointer = (el: Element, type: string, clientY: number) => el.dispatchEvent(new MouseEvent(type, { clientY, bubbles: true }));
const drag = (handle: Element, from: number, to: number) => {
  pointer(handle, 'pointerdown', from);
  pointer(handle, 'pointerup', to);
};

describe('alt sayfa', () => {
  it('durumları sınıfla gösterir, aynı duruma geçişte tekrar bildirmez', () => {
    const seen: SheetDetent[] = [];
    const s = createBottomSheet({ onDetent: (d) => seen.push(d) });
    expect(s.detent).toBe('closed');
    s.setDetent('half');
    expect(s.el.className).toContain('sheet-half');
    s.setDetent('half');
    expect(seen).toEqual(['half']);
  });

  it('tutamaç sürüklemesi kademe değiştirir, küçük hareket dokunma sayılır', () => {
    const s = createBottomSheet({});
    const handle = s.el.querySelector('.sheet-handle')!;
    s.setDetent('half');
    drag(handle, 500, 400);
    expect(s.detent).toBe('full');
    drag(handle, 400, 500);
    expect(s.detent).toBe('half');
    drag(handle, 400, 500);
    expect(s.detent).toBe('closed');
    s.setDetent('half');
    drag(handle, 500, 503);
    expect(s.detent).toBe('full');
    drag(handle, 500, 497);
    expect(s.detent).toBe('half');
  });

  it('sayfa içindeki pointer ve tekerlek olayları dışarı taşmaz', () => {
    const s = createBottomSheet({});
    const host = document.createElement('div');
    host.append(s.el);
    let leaked = 0;
    host.addEventListener('pointerdown', () => leaked++);
    host.addEventListener('wheel', () => leaked++);
    const inner = document.createElement('button');
    s.body.append(inner);
    pointer(inner, 'pointerdown', 10);
    inner.dispatchEvent(new Event('wheel', { bubbles: true }));
    expect(leaked).toBe(0);
  });
});

describe('alt sekme çubuğu', () => {
  const items = [
    { id: 'economy', label: 'Ekonomi', icon: 'money' as const },
    { id: 'military', label: 'Ordu', icon: 'army' as const },
  ];

  it('sekmeleri sırasıyla gösterir, seçimi bildirir ve aktif olanı işaretler', () => {
    const picked: string[] = [];
    const nav = createMobileNav({ items, onSelect: (id) => picked.push(id) });
    const btns = [...nav.el.querySelectorAll<HTMLButtonElement>('button.mnav-btn')];
    expect(btns.map((b) => b.textContent)).toEqual(['Ekonomi', 'Ordu']);
    btns[1].click();
    expect(picked).toEqual(['military']);
    nav.setActive('military');
    expect(btns.filter((b) => b.classList.contains('active'))).toEqual([btns[1]]);
    expect(btns[1].getAttribute('aria-pressed')).toBe('true');
    nav.setActive(null);
    expect(btns.some((b) => b.classList.contains('active'))).toBe(false);
  });
});

describe('telefon menüsü', () => {
  it('işleri sunar, seçimi bildirip kapanır; close yalnız açıkken true', () => {
    const picked: string[] = [];
    const items = ['Ülkem', 'Hedefler', 'Haberler', 'Harita modu', 'Ülke ara', 'Sıralama', 'Ayarlar'].map((label) => ({ id: label, label, icon: 'home' as const }));
    const menu = createMobileMenu({ items, onSelect: (id) => picked.push(id) });
    document.body.append(menu.el);
    expect(menu.el.hidden).toBe(true);
    expect(menu.close()).toBe(false);
    menu.toggle();
    expect(menu.el.hidden).toBe(false);
    expect([...menu.el.querySelectorAll('button')].map((b) => b.textContent)).toEqual(items.map((i) => i.label));
    menu.el.querySelectorAll('button')[2].click();
    expect(picked).toEqual(['Haberler']);
    expect(menu.el.hidden).toBe(true);
    menu.toggle();
    expect(menu.close()).toBe(true);
    menu.toggle();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(menu.el.hidden).toBe(true);
    menu.el.remove();
  });
});

describe('mobil kabuk', () => {
  const setup = () => {
    const mk = (id: string) => Object.assign(document.createElement('section'), { id });
    const panels = {
      country: mk('country'),
      economy: mk('economy'),
      diplomacy: mk('diplomacy'),
      military: mk('military'),
      tech: mk('tech'),
      log: mk('log'),
    };
    const side = document.createElement('aside');
    const tabsEl = document.createElement('div');
    const logHost = document.createElement('footer');
    tabsEl.append(panels.economy, panels.diplomacy, panels.military, panels.tech);
    side.append(panels.country, tabsEl);
    logHost.append(panels.log);
    let detached = 0;
    const shown: string[] = [];
    const shell = createMobileShell({ panels, onDetach: () => detached++, onShow: (tab) => shown.push(tab), onTrade: () => shown.push('ticaret penceresi') });
    const sheetBody = () => shell.el.querySelector('.sheet-body')!;
    const ids = (el: Element) => [...el.children].map((c) => c.id);
    return { panels, side, tabsEl, logHost, shell, sheetBody, ids, shown, detached: () => detached };
  };

  it('panel açılınca haber verir, kapanınca vermez', () => {
    const t = setup();
    t.shell.attach();
    t.shell.show('economy');
    t.shell.show('economy'); // aynı sekme kapatır
    t.shell.show('log');
    expect(t.shown).toEqual(['economy', 'log']);
  });

  it('detach paneli eski yerine ve sırasına koyar', () => {
    const t = setup();
    t.shell.attach();
    t.shell.show('economy');
    expect(t.panels.economy.parentElement).toBe(t.sheetBody());
    t.shell.show('log');
    t.shell.detach();
    expect(t.ids(t.side)).toEqual(['country', '']);
    expect(t.side.children[1]).toBe(t.tabsEl);
    expect(t.ids(t.tabsEl)).toEqual(['economy', 'diplomacy', 'military', 'tech']);
    expect(t.ids(t.logHost)).toEqual(['log']);
    expect(t.sheetBody().children.length).toBe(0);
    expect(t.shell.attached).toBe(false);
    expect(t.detached()).toBe(1);
  });

  it('aynı sekmeye tekrar dokunmak sayfayı kapatır; başka sekme öncekini yerine koyar', () => {
    const t = setup();
    t.shell.attach();
    t.shell.show('economy');
    t.shell.show('military');
    expect(t.panels.economy.parentElement).toBe(t.tabsEl);
    expect(t.ids(t.tabsEl)).toEqual(['economy', 'diplomacy', 'tech']);
    expect(t.panels.military.parentElement).toBe(t.sheetBody());
    t.shell.show('military');
    expect(t.shell.current).toBeNull();
    expect(t.shell.el.querySelector('.sheet')!.className).toContain('sheet-closed');
  });

  it('ülke seçimi: hangi sayfa açık olursa olsun Ülke açılır; Ülke açıkken açık kalır', () => {
    const t = setup();
    t.shell.attach();
    t.shell.onCountrySelected();
    expect(t.shell.current).toBe('country');
    expect(t.shell.el.querySelector('.sheet')!.className).toContain('sheet-half');
    t.shell.onCountrySelected();
    expect(t.shell.current).toBe('country');
    t.shell.show('diplomacy');
    t.shell.onCountrySelected();
    expect(t.shell.current).toBe('country');
  });

  it('alt çubuk beş düğmedir; rozet gösterir; Ticaret pencereyi açar, sayfayı açmaz', () => {
    const t = setup();
    t.shell.attach();
    const btns = [...t.shell.el.querySelectorAll<HTMLButtonElement>('.mnav-btn')];
    expect(btns.map((b) => b.querySelector('.mnav-label')!.textContent)).toEqual(['Ekonomi', 'Diplomasi', 'Ordu', 'Ar-Ge', 'Ticaret']);
    t.shell.setBadges({ economy: 0, diplomacy: 4, military: 0, tech: 1, trade: 0, goals: 0 });
    expect(btns.map((b) => { const x = b.querySelector<HTMLElement>('.badge')!; return x.hidden ? '' : x.textContent; })).toEqual(['', '4', '', '1', '']);
    btns[4].click();
    expect(t.shown).toEqual(['ticaret penceresi']);
    expect(t.shell.current).toBeNull();
  });

  it('masaüstüne dönünce açık panel çekmeceye, kart ve günlük yerine döner; boş yüzey kalmaz', () => {
    const mk = () => document.createElement('section');
    const drawerPanels = { economy: mk(), diplomacy: mk(), military: mk(), tech: mk() };
    const drawer = createDrawer({ panels: drawerPanels, onChange() {} });
    drawer.open('economy');
    const [country, log] = [mk(), mk()];
    const [side, foot] = [mk(), mk()];
    side.append(country);
    foot.append(log);
    const shell = createMobileShell({ panels: { ...drawerPanels, country, log }, onTrade() {}, onDetach: () => drawer.restore() });
    shell.attach();
    for (const tab of ['military', 'country', 'log', 'tech'] as const) shell.show(tab);
    shell.detach();
    expect(side.contains(country) && foot.contains(log)).toBe(true);
    expect(Object.values(drawerPanels).every((p) => drawer.el.contains(p))).toBe(true);
    expect(Object.entries(drawerPanels).filter(([, p]) => !p.hidden).map(([id]) => id)).toEqual([drawer.current]);
  });

  it('open açık paneli kapatmaz; başka panel açıkken istenen panele geçer', () => {
    const t = setup();
    t.shell.attach();
    t.shell.open('economy');
    t.shell.open('economy');
    expect(t.shell.current).toBe('economy');
    t.shell.open('country');
    expect(t.shell.current).toBe('country');
  });

  it('yarım açık sayfa haritanın altını kapatır; kapalı ve tam sayfa pay bırakmaz', () => {
    const t = setup();
    Object.defineProperty(t.shell.el.querySelector('.sheet')!, 'offsetHeight', { value: 420 });
    t.shell.attach();
    expect(t.shell.covers).toBe(0);
    t.shell.open('country');
    expect(t.shell.covers).toBe(420);
    drag(t.shell.el.querySelector('.sheet-handle')!, 500, 400);
    expect(t.shell.covers).toBe(0);
  });

  it('bağlanmadan show etkisizdir', () => {
    const t = setup();
    t.shell.show('economy');
    expect(t.panels.economy.parentElement).toBe(t.tabsEl);
    expect(t.shell.current).toBeNull();
  });

  it('gizli panel gösterilince görünür olur; sürükleyerek kapatmak sekmeyi temizler', () => {
    const t = setup();
    t.shell.attach();
    t.panels.economy.hidden = true;
    t.shell.show('economy');
    expect(t.panels.economy.hidden).toBe(false);
    const handle = t.shell.el.querySelector('.sheet-handle')!;
    drag(handle, 400, 500);
    expect(t.shell.current).toBeNull();
    expect(t.shell.el.querySelector('.mnav-btn.active')).toBeNull();
  });
});
