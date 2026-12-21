// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { ownerOf } from '../../src/map/renderer';
import { MODELS } from '../../src/data/models';
import { createGame } from '../../src/sim/game';
import { formatInt } from '../../src/ui/format';
import { declareWar, warKey } from '../../src/sim/military/war';
import { createGameOver, showGameOver } from '../../src/ui/gameOver';
import { createMilitaryPanel, type MilitaryHandlers } from '../../src/ui/militaryPanel';
import { makeCountry } from '../helpers';

const handlers = (calls: string[], over: Partial<MilitaryHandlers> = {}): MilitaryHandlers => ({
  onOrderUnits: (u, n, m) => calls.push(m ? `order:${u}:${n}:${m}` : `order:${u}:${n}`),
  onAssignGroup: (gid, t) => calls.push(`assign:${gid}:${t}`),
  onOpenHq: (tab) => calls.push(`hq:${tab}`),
  onOpenWarRoom: (e) => calls.push(`room:${e}`),
  onDeclareWar: (t) => calls.push(`war:${t}`),
  onPeace: (t) => {
    calls.push(`peace:${t}`);
    return { accepted: false, score: -5, threshold: 0, reasons: [{ label: 'Cephe durumu', amount: -5 }] };
  },
  onSetStance: (e, st) => calls.push(`stance:${e}:${st}`),
  ...over,
});

const setup = () => {
  const calls: string[] = [];
  const g = createGame(
    [makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' }), makeCountry({ id: 'JPN', name: 'Japonya' })],
    'TUR',
    { TUR: ['GRC'], GRC: ['TUR'], JPN: [] },
  );
  const panel = createMilitaryPanel(handlers(calls));
  const button = (text: string) => [...panel.el.querySelectorAll('button')].find((b) => b.textContent === text);
  return { calls, g, panel, button };
};

describe('askeri panel', () => {
  it('ordu özeti, birlik üretimi, grup ataması ve karargâh', () => {
    const { calls, g, panel, button } = setup();
    panel.update(g, null);
    expect(panel.el.textContent).toContain('Yedek / Cephede400.000 / 0');
    expect(panel.el.textContent).toContain('Kuvvet Envanteri');
    expect(panel.el.textContent).toContain('Kıyı yok');
    button('+50.000 asker')!.click();
    button('Zırhlı')!.click();
    button('+200 araç')!.click();
    const sel = panel.el.querySelector<HTMLSelectElement>('select.quick-select')!;
    sel.value = 'GRC';
    sel.dispatchEvent(new Event('change'));
    button('Ordu Karargâhını Aç (O)')!.click();
    const groupId = g.armyGroups[0].id;
    expect(calls).toEqual(['order:infantry:50000', 'order:armor:200:altay', `assign:${groupId}:GRC`, 'hq:groups']);
    expect(button('Deniz')!.disabled).toBe(true);
  });

  it('ilk yıl barış koruması gösterilir, sonra kaybolur', () => {
    const { g, panel } = setup();
    panel.update(g, null);
    const grace = () => panel.el.querySelector<HTMLElement>('p.hint')!;
    expect(grace().textContent).toContain('İlk yıl barış koruması');
    expect(grace().textContent).toContain('1 Ocak 2026');
    panel.update({ ...g, day: 365 }, null);
    expect(grace().hidden).toBe(true);
  });

  it('üretim düğmesi sınıra takılan siparişin gerçek maliyetini gösterir', () => {
    const { panel } = setup();
    const tiny = createGame([makeCountry({ id: 'TUR', name: 'Türkiye', population: 2e6, gdp: 2e10, troops: 10_000 })], 'TUR', { TUR: [] });
    panel.update(tiny, null);
    expect(panel.el.textContent).toContain('(maks 20.000)');
  });

  it('savaş ilanı iki adımlı onay ister', () => {
    const { calls, g, panel, button } = setup();
    panel.update(g, 'GRC');
    button('Savaş ilan et')!.click();
    expect(calls).toEqual([]);
    button('Vazgeç')!.click();
    button('Savaş ilan et')!.click();
    button('Evet, savaş ilan et')!.click();
    expect(calls).toEqual(['war:GRC']);
  });

  it('onay adımında ilk düğme Vazgeç’tir (çift tıklama yanlışlıkla savaş ilan ettirmez)', () => {
    const { g, panel, button } = setup();
    panel.update(g, 'GRC');
    button('Savaş ilan et')!.click();
    expect(panel.el.querySelector('.actions button')!.textContent).toBe('Vazgeç');
  });

  it('kabul edilen barış sonucu savaş bittikten sonra da gösterilir (seçili ülkede ve kendi görünümünde)', () => {
    for (const view of ['GRC', null] as const) {
      const g = createGame([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' })], 'TUR', { TUR: ['GRC'], GRC: ['TUR'] });
      let current = declareWar(g, 'GRC', 'TUR');
      const panel = createMilitaryPanel(
        handlers([], {
          onPeace: () => {
            current = { ...current, wars: {} };
            panel.update(current, view);
            return { accepted: true, score: 5, threshold: 0, reasons: [{ label: 'Savaş süresi', amount: 5 }] };
          },
        }),
      );
      panel.update(current, view);
      [...panel.el.querySelectorAll('button')].find((b) => b.textContent === 'Barış öner')!.click();
      expect(panel.el.textContent).toContain('Barış: Kabul edildi');
    }
  });

  it('komşu olmayana savaş düğmesi yok, nedeni yazılı; birlik karşılaştırması gösterilir', () => {
    const { g, panel, button } = setup();
    panel.update(g, 'JPN');
    expect(button('Savaş ilan et')).toBeUndefined();
    expect(button('Denizaşırı savaş ilan et')).toBeUndefined();
    expect(panel.el.textContent).toContain('Ortak kara sınırı yok');
    expect(panel.el.textContent).toContain('Birlik Karşılaştırması');
  });

  it('savaşta cephe durumu, duruş, harekât odası ve barış sonucu', () => {
    const { calls, g, panel, button } = setup();
    const w = declareWar(g, 'GRC', 'TUR');
    panel.update({ ...w, wars: { [warKey('GRC', 'TUR')]: { ...w.wars[warKey('GRC', 'TUR')], control: 35 } } }, 'GRC');
    expect(panel.el.textContent).toContain('%35 aleyhine');
    expect(button('Savunma')!.classList.contains('active')).toBe(true);
    button('Taarruz')!.click();
    button('Harekât Odasını Aç')!.click();
    button('Barış öner')!.click();
    expect(calls).toEqual(['stance:GRC:assault', 'room:GRC', 'peace:GRC']);
    expect(panel.el.textContent).toContain('Reddedildi');
  });

  it('yapı değişmezse düğmeler korunur, canlı değerler güncellenir', () => {
    const { g, panel, button } = setup();
    panel.update(g, null);
    const b = button('+10.000 asker');
    panel.update({ ...g, day: 3, countries: { ...g.countries, TUR: { ...g.countries.TUR, troops: 410_000 } } }, null);
    expect(button('+10.000 asker')).toBe(b);
    expect(panel.el.textContent).toContain('410.000 / 0');
  });

  it('oyuncu ilhak edilmişse panel çökmez', () => {
    const { g, panel } = setup();
    const { TUR: _gone, ...rest } = g.countries;
    expect(() => panel.update({ ...g, countries: rest }, null)).not.toThrow();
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
    const button = (text: string) => [...panel.el.querySelectorAll('button')].find((b) => b.textContent === text);
    return { calls, g, panel, button };
  };
  const rowOf = (el: HTMLElement, name: string) =>
    [...el.querySelectorAll<HTMLElement>('.model-row')].find((r) => r.querySelector('.model-name')?.textContent === name);

  it('zırhlı seçilince TUR için Altay listede seçili, Leopard 2A7 kilitli ve gerekçeli', () => {
    const { g, panel, button } = turSetup();
    panel.update(g, null);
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
    panel.update(g, null);
    button('Zırhlı')!.click();
    rowOf(panel.el, 'M60T')!.click();
    expect(rowOf(panel.el, 'M60T')!.classList.contains('active')).toBe(true);
    button('+200 araç')!.click();
    expect(calls).toEqual(['order:armor:200:m60t']);
    // güncelleme seçimi korur
    panel.update(g, null);
    expect(rowOf(panel.el, 'M60T')!.classList.contains('active')).toBe(true);
  });

  it('kilitli satıra tıklamak seçimi değiştirmez', () => {
    const { g, panel, button } = turSetup();
    panel.update(g, null);
    button('Zırhlı')!.click();
    rowOf(panel.el, 'Leopard 2A7')!.click();
    expect(rowOf(panel.el, 'Altay')!.classList.contains('active')).toBe(true);
  });

  it('envanter hücresinde en çok tutulan modeller görünür', () => {
    const { g, panel } = turSetup();
    panel.update(g, null);
    expect(panel.el.querySelector('.branch-models')).not.toBeNull();
  });

  it('yalnız envanter adedi değişince panel yeniden kurulmaz; adet metni güncellenir', () => {
    const { g, panel, button } = turSetup();
    panel.update(g, null);
    button('Zırhlı')!.click();
    const list = panel.el.querySelector('.model-list');
    const tur = g.countries.TUR;
    const [topId, topCount] = Object.entries(tur.inventory).filter(([id]) => id in MODELS && MODELS[id].branch === 'armor').sort((a, b) => b[1] - a[1])[0];
    const fewer = Math.floor(topCount) - 7;
    const next = { ...g, day: g.day + 1, countries: { ...g.countries, TUR: { ...tur, inventory: { ...tur.inventory, [topId]: fewer + 0.4 }, forces: { ...tur.forces, armor: tur.forces.armor - 6.6 } } } };
    panel.update(next, null);
    expect(panel.el.querySelector('.model-list')).toBe(list);
    expect(panel.el.querySelector('.branch-models')!.textContent).toContain(`${MODELS[topId].name} ×${formatInt(fewer)}`);
  });

  it('model satırı üreticiyi ve gücü gösterir (Genel / Güç ×1,35)', () => {
    const { g, panel, button } = turSetup();
    panel.update(g, null);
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
