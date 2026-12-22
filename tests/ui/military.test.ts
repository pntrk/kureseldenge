// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { ownerOf } from '../../src/map/renderer';
import { MODELS } from '../../src/data/models';
import { createGame } from '../../src/sim/game';
import { createOccupation } from '../../src/sim/military/strategy';
import { formatInt } from '../../src/ui/format';
import { declareWar, warKey } from '../../src/sim/military/war';
import type { Country, GameState } from '../../src/sim/types';
import { createGameOver, showGameOver } from '../../src/ui/gameOver';
import { createMilitaryPanel, type MilitaryHandlers } from '../../src/ui/militaryPanel';
import { makeCountry } from '../helpers';
import { visibleText } from './visible';

const handlers = (calls: string[], over: Partial<MilitaryHandlers> = {}): MilitaryHandlers => ({
  onOrderUnits: (u, n, m) => calls.push(m ? `order:${u}:${n}:${m}` : `order:${u}:${n}`),
  onAssignGroup: (gid, t) => calls.push(`assign:${gid}:${t}`),
  onOpenHq: (tab) => calls.push(`hq:${tab}`),
  onOpenWarRoom: (e) => calls.push(`room:${e}`),
  onOpenPeaceTable: (e) => calls.push(`masa:${e}`),
  onSetOccupationPolicy: (id, p) => calls.push(`isgal:${id}:${p}`),
  onSetStance: (e, st) => calls.push(`stance:${e}:${st}`),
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

describe('askeri panel: model seçimi', () => {
  const turSetup = () => {
    const calls: string[] = [];
    const g = createGame(
      [makeCountry({ id: 'TUR', name: 'Türkiye', coastal: true, techs: [] }), makeCountry({ id: 'GRC', name: 'Yunanistan' })],
      'TUR',
      { TUR: ['GRC'], GRC: ['TUR'] },
    );
    const panel = createMilitaryPanel(handlers(calls));
    panel.update(g);
    panel.el.querySelector<HTMLButtonElement>('.details-toggle')!.click();
    const button = (text: string) => [...panel.el.querySelectorAll('button')].find((b) => b.textContent === text);
    return { calls, g, panel, button };
  };
  const rowOf = (el: HTMLElement, name: string) =>
    [...el.querySelectorAll<HTMLElement>('.model-row')].find((r) => r.querySelector('.model-name')?.textContent === name);

  it('zırhlı seçilince TUR için Altay listede seçili, Leopard 2A7 kilitli ve gerekçeli', () => {
    const { g, panel, button } = turSetup();
    expect(panel.el.querySelector('.model-list')).toBeNull(); // piyade: model yok
    button('Zırhlı')!.click();
    const altay = rowOf(panel.el, 'Altay')!;
    expect(altay.classList.contains('active')).toBe(true);
    expect(altay.classList.contains('is-locked')).toBe(false);
    expect(altay.querySelectorAll('.trait-badge').length).toBeGreaterThan(0);
    expect(altay.textContent).toContain('3. nesil');
    const leo = rowOf(panel.el, 'Leopard 2A7')!;
    expect(leo.classList.contains('is-locked')).toBe(true);
    expect(leo.title + leo.textContent).toContain('Yalnızca');
    expect(panel.el.querySelectorAll('.model-row.is-locked').length).toBeLessThanOrEqual(6);
  });

  it('model satırına tıklayıp sipariş verince onOrderUnits(armor, n, seçilen model) çağrılır', () => {
    const { calls, g, panel, button } = turSetup();
    panel.update(g);
    button('Zırhlı')!.click();
    rowOf(panel.el, 'M60T')!.click();
    expect(rowOf(panel.el, 'M60T')!.classList.contains('active')).toBe(true);
    button('+200 araç')!.click();
    expect(calls).toEqual(['order:armor:200:m60t']);
    // güncelleme seçimi korur
    panel.update(g);
    expect(rowOf(panel.el, 'M60T')!.classList.contains('active')).toBe(true);
  });

  it('kilitli satıra tıklamak seçimi değiştirmez', () => {
    const { g, panel, button } = turSetup();
    panel.update(g);
    button('Zırhlı')!.click();
    rowOf(panel.el, 'Leopard 2A7')!.click();
    expect(rowOf(panel.el, 'Altay')!.classList.contains('active')).toBe(true);
  });

  it('envanter hücresinde en çok tutulan modeller görünür', () => {
    const { g, panel } = turSetup();
    panel.update(g);
    expect(panel.el.querySelector('.branch-models')).not.toBeNull();
  });

  it('yalnız envanter adedi değişince panel yeniden kurulmaz; adet metni güncellenir', () => {
    const { g, panel, button } = turSetup();
    panel.update(g);
    button('Zırhlı')!.click();
    const list = panel.el.querySelector('.model-list');
    const tur = g.countries.TUR;
    const [topId, topCount] = Object.entries(tur.inventory).filter(([id]) => id in MODELS && MODELS[id].branch === 'armor').sort((a, b) => b[1] - a[1])[0];
    const fewer = Math.floor(topCount) - 7;
    const next = { ...g, day: g.day + 1, countries: { ...g.countries, TUR: { ...tur, inventory: { ...tur.inventory, [topId]: fewer + 0.4 }, forces: { ...tur.forces, armor: tur.forces.armor - 6.6 } } } };
    panel.update(next);
    expect(panel.el.querySelector('.model-list')).toBe(list);
    expect(panel.el.querySelector('.branch-models')!.textContent).toContain(`${MODELS[topId].name} ×${formatInt(fewer)}`);
  });

  it('model satırı üreticiyi ve gücü gösterir (Genel / Güç ×1,35)', () => {
    const { g, panel, button } = turSetup();
    panel.update(g);
    button('Zırhlı')!.click();
    const altay = rowOf(panel.el, 'Altay')!;
    expect(altay.textContent).toContain('TUR');
    expect(altay.textContent).toContain('Güç ×1,35');
    const generic = rowOf(panel.el, MODELS['generic-armor'].name)!;
    expect(generic.textContent).toContain('Genel');
    expect(generic.textContent).toContain('Güç ×0,63');
    button('Hava')!.click();
    expect(rowOf(panel.el, 'F-35')!.textContent).toContain('USA');
    expect(rowOf(panel.el, 'F-35')!.textContent).toContain('Güç ×1,8');
  });
});
