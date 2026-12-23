// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { ownerOf } from '../../src/map/renderer';
import { createGame } from '../../src/sim/game';
import { createOccupation } from '../../src/sim/military/strategy';
import { declareWar, warKey } from '../../src/sim/military/war';
import type { Country, GameState } from '../../src/sim/types';
import { createGameOver, showGameOver } from '../../src/ui/gameOver';
import { createMilitaryPanel, type MilitaryHandlers } from '../../src/ui/militaryPanel';
import { imposeSanction } from '../../src/sim/diplomacy/treaties';
import { makeCountry } from '../helpers';
import { realStart } from '../realStart';
import { visibleText } from './visible';

const handlers = (calls: string[], over: Partial<MilitaryHandlers> = {}): MilitaryHandlers => ({
  onOrderUnits: (u, n, m) => calls.push(m ? `order:${u}:${n}:${m}` : `order:${u}:${n}`),
  onSupplier: () => {}, onResearch: () => {}, onStock: () => {}, onModernize: (m) => calls.push(`yenile:${m}`), onLean: (x) => calls.push(`kıs:${x}`), onRaiseArmy: () => calls.push("pay"), onRetire: (i) => calls.push(`azalt:${i}`), onAssignGroup: (gid, t) => calls.push(`assign:${gid}:${t}`),
  onOpenHq: (tab) => calls.push(`hq:${tab}`),
  onOpenWarRoom: (e) => calls.push(`room:${e}`),
  onOpenPeaceTable: (e) => calls.push(`masa:${e}`),
  onSetOccupationPolicy: (id, p) => calls.push(`isgal:${id}:${p}`),
  onSetStance: (e, st) => calls.push(`stance:${e}:${st}`),
  onStartNuclear() {},
  onAbandonNuclear() {},
  onOpenProgramModal: () => calls.push('program'),
  onCancelProgram: (id) => calls.push(`iptal:${id}`),
  onUpgradeModel: (id) => calls.push(`gelistir:${id}`),
  onJumpCountry: (id) => calls.push(`git:${id}`),
  ...over,
});

const NAMES: Record<string, string> = { TUR: 'Türkiye', GRC: 'Yunanistan', BGR: 'Bulgaristan', SYR: 'Suriye', JPN: 'Japonya' };
const world = (me: Partial<Country> = {}): GameState => ({
  ...createGame(Object.entries(NAMES).map(([id, name]) => makeCountry({ id, name, ...(id === 'TUR' ? me : {}) })), 'TUR', { TUR: ['GRC', 'BGR', 'SYR'], GRC: ['TUR'], BGR: ['TUR'], SYR: ['TUR'], JPN: [] }),
  blocs: {},
});
const attacked = (g: GameState, ...by: string[]) => by.reduce((s, id) => declareWar(s, id, 'TUR'), g);
const setup = (state: GameState) => {
  const calls: string[] = [];
  const clock = { t: 1000 };
  const panel = createMilitaryPanel(handlers(calls, { now: () => clock.t }));
  document.body.replaceChildren(panel.el);
  panel.update(state);
  const shown = (root: ParentNode = panel.el) => [...root.querySelectorAll('button')].filter((b) => !b.closest('[hidden]'));
  const button = (text: string, root?: ParentNode) => shown(root).find((b) => b.textContent!.trim() === text) ?? shown(root).find((b) => b.textContent!.includes(text));
  const press = (text: string, root?: ParentNode) => {
    clock.t += 1000;
    button(text, root)!.click();
  };
  const front = (name: string) => [...panel.el.querySelectorAll<HTMLElement>('.front')].find((f) => f.textContent!.includes(name))!;
  return { calls, clock, panel, button, press, front, text: () => visibleText(panel.el) };
};
const words = (text: string) => (text.match(/\p{L}{2,}/gu) ?? []).length;

describe('askeri panel', () => {
  it('barışta ve iki savaşta ilk görünüm en çok 45 kelime', () => {
    const t = setup(world());
    expect(words(t.text())).toBeLessThanOrEqual(45);
    expect(t.panel.el.querySelectorAll('.force-row')).toHaveLength(5);
    expect(t.panel.el.querySelectorAll('.front')).toHaveLength(0);
    t.panel.update({ ...attacked(world(), 'GRC', 'BGR'), day: 100 });
    expect(t.panel.el.querySelectorAll('.front')).toHaveLength(2);
    expect(words(t.text())).toBeLessThanOrEqual(45);
  });

  it('duruş, harekât ve barış düğmeleri doğru düşmanla çağrılır; ad haritaya götürür', () => {
    const t = setup(attacked(world(), 'GRC', 'BGR'));
    const front = t.front('Bulgaristan');
    expect(t.button('Savunma', front)!.getAttribute('aria-pressed')).toBe('true');
    for (const text of ['Taarruz', 'Harekât', 'Barış', 'Bulgaristan']) t.press(text, front);
    expect(t.calls).toEqual(['stance:BGR:assault', 'room:BGR', 'masa:BGR', 'git:BGR']);
  });

  it('dört savaşta hepsi listelenir, en kötüsü önde', () => {
    const base = world();
    let g = attacked({ ...base, neighbors: { ...base.neighbors, JPN: ['TUR'], TUR: [...base.neighbors.TUR, 'JPN'] } }, 'GRC', 'BGR', 'SYR', 'JPN');
    const key = warKey('SYR', 'TUR');
    g = { ...g, wars: { ...g.wars, [key]: { ...g.wars[key], control: 35 } } };
    const t = setup(g);
    const fronts = [...t.panel.el.querySelectorAll('.front')];
    expect(fronts).toHaveLength(4);
    expect(fronts[0].textContent).toContain('Suriye');
    expect(fronts[0].textContent).toContain('%35 aleyhine');
  });

  it('gün geçince cephelerin sırası değişirse elin altına gelen düğme hemen basılmaz', () => {
    const g = attacked(world(), 'GRC', 'BGR');
    const t = setup(g);
    const second = [...t.panel.el.querySelectorAll('.front')][1].textContent!.includes('Bulgaristan') ? 'BGR' : 'GRC';
    const key = warKey(second, 'TUR');
    t.clock.t += 1000;
    t.panel.update({ ...g, wars: { ...g.wars, [key]: { ...g.wars[key], control: 40 } } });
    t.clock.t += 100;
    t.button('Taarruz', t.panel.el.querySelector('.front')!)!.click();
    expect(t.calls).toEqual([]);
  });

  it('karolar ve altlık: program penceresi, karargâh', () => {
    const t = setup(world());
    t.press('Yerli program');
    t.press('Karargâh');
    expect(t.calls).toEqual(['program', 'hq:groups']);
  });

  it('Üretim karosu ve kuvvet satırı üretimi açar; geri dönünce ana görünüm gelir', () => {
    const t = setup(world());
    t.press('Üretim');
    t.press('Piyade');
    t.press('+50.000 asker');
    expect(t.panel.back()).toBe(true);
    expect(t.panel.back()).toBe(true);
    expect(t.panel.back()).toBe(false);
    t.press('Zırhlı');
    t.press('Altay');
    t.press('+200 araç');
    t.press('Geri');
    t.press('Geri');
    expect(t.panel.el.querySelector('.force-row')!.closest('[hidden]')).toBeNull();
    expect(t.calls).toEqual(['order:infantry:50000', 'order:armor:200:altay']);
  });

  it('kuvvet satırına çift tıklama sipariş vermez; Geri’ye çift tıklama karargâhı açmaz', () => {
    const t = setup(world());
    t.press('Piyade');
    t.clock.t += 150;
    t.button('+10.000')!.click();
    expect(t.calls).toEqual([]);
    t.press('Geri');
    t.clock.t += 150;
    t.button('Karargâh')!.click();
    expect(t.calls).toEqual([]);
  });

  it('reset açık üretimi ve iptal onayını kapatır', () => {
    const t = setup(world());
    t.press('Üretim');
    t.panel.reset();
    expect(t.panel.el.querySelector('.army-main')!.closest('[hidden]')).toBeNull();
    expect(t.panel.back()).toBe(false);
  });

  it('gün sayan uyarı değişince öteki uyarı düğmesi aynı düğüm kalır', () => {
    const g = attacked(world(), 'GRC');
    const t = setup({ ...g, day: 10 });
    const front = t.button('Cephe boş')!;
    front.focus();
    t.panel.update({ ...g, day: 11 });
    expect(t.text()).toMatch(/Koruma \d+ gün/);
    expect(t.button('Cephe boş')).toBe(front);
    expect(document.activeElement).toBe(front);
  });

  it('kapalı Ayrıntı boştur; açılınca güç, yedek, koruma ve gruplar', () => {
    const t = setup(world());
    expect(t.panel.el.querySelector('.details-body')!.childElementCount).toBe(0);
    t.press('Ayrıntı');
    for (const part of ['Kalite', 'Yedek 400.000', 'Cephede 0', '1 Ocak 2026', 'M60T ×', 'Merkez Yedek']) expect(t.text().replace(/\s+/g, ' ')).toContain(part);
    t.press('Yeni grup');
    expect(t.calls).toEqual(['hq:groups']);
  });

  it('grup ataması Ayrıntı’dan çalışır; gün geçince seçim listesi aynı düğüm kalır, sayılar değişir', () => {
    const g = world();
    const t = setup(g);
    t.press('Ayrıntı');
    const sel = t.panel.el.querySelector<HTMLSelectElement>('select.quick-select')!;
    sel.value = 'GRC';
    sel.dispatchEvent(new Event('change'));
    expect(t.calls).toEqual([`assign:${g.armyGroups[0].id}:GRC`]);
    const order = { countryId: 'TUR', unitType: 'infantry' as const, count: 7000, arrives: 60 };
    t.panel.update({ ...g, day: 3, recruitment: [order], countries: { ...g.countries, TUR: { ...g.countries.TUR, troops: 410_000 } } });
    expect(t.panel.el.querySelector('select.quick-select')).toBe(sel);
    expect(t.text()).toContain('410.000');
    expect(t.text()).toContain('+7.000 Piyade');
  });

  it('boş cephe uyarısı grup atamasını açar', () => {
    const t = setup(attacked(world(), 'GRC'));
    t.press('Cephe boş');
    expect(t.panel.el.querySelector('select.quick-select')).not.toBeNull();
  });

  it('işgal politikası Ayrıntı’dan değişir', () => {
    const t = setup({ ...world(), occupations: { IRQ: createOccupation('IRQ', 'Irak', 'TUR', 300, 1e11, 4e7) } });
    t.press('Ayrıntı');
    expect(t.text()).toContain('Direniş');
    t.press('Sıkıyönetim');
    expect(t.calls).toEqual(['isgal:IRQ:harsh']);
  });

  it('yapı değişmezse düğmeler korunur, canlı değerler güncellenir', () => {
    const g = attacked(world(), 'GRC');
    const t = setup(g);
    const row = t.panel.el.querySelector('.force-row')!;
    const stance = t.button('Taarruz')!;
    const tur = g.countries.TUR;
    t.panel.update({ ...g, day: 3, countries: { ...g.countries, TUR: { ...tur, forces: { ...tur.forces, infantry: 1234 } } } });
    expect(t.panel.el.querySelector('.force-row')).toBe(row);
    expect(t.button('Taarruz')).toBe(stance);
    expect(row.textContent).toContain('1.234');
  });

  it('silahsızlanma Ayrıntı’da bitiş günüyle yazar', () => {
    const t = setup(world({ demilitarizedUntil: 400 }));
    expect(t.text()).toContain('Silahsız 400 gün');
    t.press('Ayrıntı');
    expect(t.text()).toContain('yalnız piyade eğitilebilir');
  });

  it('oyuncu ilhak edilmişse panel çökmez', () => {
    const t = setup(world());
    const g = world();
    const { TUR: _gone, ...rest } = g.countries;
    expect(() => t.panel.update({ ...g, countries: rest })).not.toThrow();
  });
});

describe('harita sahibi ve oyun sonu', () => {
  it('oyun sonu arka planı kilitler', () => {
    const root = document.createElement('div');
    const game = document.createElement('div');
    root.append(game);
    showGameOver(root, game, 'Ülken X tarafından ilhak edildi', () => {});
    expect(game.hasAttribute('inert')).toBe(true);
    expect(root.textContent).toContain('ilhak edildi');
  });

  it('ownerOf ve oyun sonu ekranı', () => {
    const g = createGame([makeCountry({ id: 'A' })], 'A');
    expect(ownerOf({ ...g, annexed: { B: 'A' } }, 'B')).toBe('A');
    expect(ownerOf(g, 'A')).toBe('A');
    let restarted = false;
    const el = createGameOver('Ülken Yunanistan tarafından ilhak edildi', () => (restarted = true));
    expect(el.textContent).toContain('ilhak edildi');
    [...el.querySelectorAll('button')].find((b) => b.textContent === 'Yeni oyun')!.click();
    expect(restarted).toBe(true);
  });
});

describe('filo görünümü', () => {
  it('karodan açılır; hazırlığı, nedeni ve modernizasyonu gösterir', () => {
    const start = realStart('TUR');
    const cut = imposeSanction(start, 'USA', 'TUR');
    const s = { ...cut, countries: { ...cut.countries, TUR: { ...cut.countries.TUR, treasury: 1e12, readiness: { 'f-16-b70': 0.88 } } } };
    const t = setup(s);
    t.press('Filo');
    const card = [...t.panel.el.querySelectorAll<HTMLElement>('.fleet-card')].find((c) => c.textContent!.includes('F-16'))!;
    expect(card.textContent).toContain('%88');
    expect(card.textContent).toContain('yedek parça vermiyor (yaptırım)');
    expect(card.classList.contains('is-warn')).toBe(true);
    t.press('Modernize et', card);
    expect(t.calls).toContain('yenile:f-16-b70');
    t.press('Geri');
    expect(t.panel.el.querySelector('.fleet-view')!.closest('[hidden]')).not.toBeNull();
  });

  it('Gider karosu maaş ve bakımı açar; geri tuşu ana görünüme döner', () => {
    const t = setup(realStart('TUR'));
    t.press('Gider');
    expect(t.panel.el.querySelector('.army-cost')!.textContent).toContain('Bütçedeki pay');
    t.press('Bakımı kıs');
    expect(t.calls).toContain('kıs:true');
    expect(t.panel.back()).toBe(true);
    expect(t.panel.el.querySelector('.army-cost-view')!.closest('[hidden]')).not.toBeNull();
  });
});
