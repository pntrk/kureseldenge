// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapCountry } from '../../src/map/geo';
import { createMapView, type MapMode, type MapView } from '../../src/map/renderer';
import type { GameState } from '../../src/sim/types';
import { tradeWorld, war } from '../sim/trade/world';

const FRAME = 16;
/** Bir kerede çizim yüzeylerine giden komutlar: hangi yüzey, hangi komut, ilk değer. */
let calls: { canvas: HTMLCanvasElement; name: string; first: unknown }[] = [];
let view: MapView | null = null;
let resized = () => {};

class FakePath {
  constructor(readonly d = '') {}
}

function fakeContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const values: Record<string, unknown> = {
    canvas,
    measureText: (text: string) => ({ width: text.length * 6 }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createPattern: () => ({}),
  };
  return new Proxy(values, {
    get: (target, name: string) =>
      name in target ? target[name] : (...args: unknown[]) => void calls.push({ canvas, name, first: args[0] }),
    set: (target, name: string, value) => ((target[name] = value), true),
  }) as unknown as CanvasRenderingContext2D;
}

beforeEach(() => {
  calls = [];
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'performance'] });
  vi.stubGlobal('Path2D', FakePath);
  vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { resized = cb; } observe() {} disconnect() {} });
  const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    if (!contexts.has(this)) contexts.set(this, fakeContext(this));
    return contexts.get(this)! as never;
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(900);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(500);
});

afterEach(() => {
  view?.destroy();
  view = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Her ülke, sıralı bir kare. */
const squares = (state: GameState): MapCountry[] =>
  Object.keys(state.countries).map((countryId, i) => {
    const x = -160 + i * 30;
    const feature: MapCountry['feature'] = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: [[[x, 0], [x, 20], [x + 20, 20], [x + 20, 0], [x, 0]]] },
    };
    return { countryId, feature, mainland: feature, geoBounds: [[x, 0], [x + 20, 20]] };
  });

function open(state: GameState, mode: MapMode = 'political') {
  const canvas = document.createElement('canvas');
  view = createMapView(canvas, squares(state), { onSelect: () => {}, onHover: () => {} });
  view.render(state, null, mode);
  return { view, canvas };
}

/** Ülke yüzeylerinin boyanma sayısı: haritanın pahalı kısmı. */
const landFills = () => calls.filter((c) => c.name === 'fill' && c.first instanceof FakePath).length;
const peace = (): GameState => ({ ...tradeWorld(), wars: {}, treaties: {}, recentEvents: [] });

describe('harita çizim yükü', () => {
  it('savaş efektleri oynarken ülkeler yeniden boyanmaz', () => {
    open(war(peace(), 'RUS', 'TUR'));
    const [painted, before] = [landFills(), calls.length];
    expect(painted).toBeGreaterThan(0);
    vi.advanceTimersByTime(1000);
    expect(calls.length).toBeGreaterThan(before);
    expect(landFills()).toBe(painted);
  });

  it('efektler saniyede yaklaşık 30 kez çizilir ve çizmeyeceği kareyi istemez', () => {
    open(war(peace(), 'RUS', 'TUR'));
    calls = [];
    const requested = vi.spyOn(globalThis, 'requestAnimationFrame');
    vi.advanceTimersByTime(1000);
    const frames = calls.filter((c) => c.name === 'clearRect').length;
    expect(frames).toBeGreaterThanOrEqual(20);
    expect(frames).toBeLessThanOrEqual(32);
    expect(requested.mock.calls.length).toBeLessThanOrEqual(frames + 1);
  });

  it('ekranda oynayan bir şey yoksa döngü durur', () => {
    open(peace());
    vi.advanceTimersByTime(200);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('dünya efekti oynar, bitince döngü yine durur; kapalıyken hiç başlamaz', () => {
    const { view } = open(peace());
    vi.advanceTimersByTime(200);
    const painted = landFills();
    view.play([{ kind: 'link', from: 'TUR', to: 'RUS', tone: 'good', label: 'Ticaret' }]);
    vi.advanceTimersByTime(500);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    expect(landFills()).toBe(painted);
    vi.advanceTimersByTime(6000);
    expect(vi.getTimerCount()).toBe(0);
    view.setFxEnabled(false);
    view.play([{ kind: 'ring', to: 'RUS', tone: 'bad' }]);
    vi.advanceTimersByTime(100);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('başka ülkelerin görünmeyen savaşı döngüyü başlatmaz, savaş görünen modda başlatır', () => {
    const state = war(peace(), 'RUS', 'DEU');
    const { view } = open(state);
    vi.advanceTimersByTime(200);
    expect(vi.getTimerCount()).toBe(0);
    view.render(state, null, 'military');
    vi.advanceTimersByTime(200);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
  });

  it('harita alanı sonradan boyut alınca efektler başlar', () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(0);
    open(war(peace(), 'RUS', 'TUR'));
    expect(landFills()).toBe(0);
    width.mockReturnValue(900);
    resized();
    expect(landFills()).toBeGreaterThan(0);
    calls = [];
    vi.advanceTimersByTime(200);
    expect(calls.length).toBeGreaterThan(0);
  });

  it('Niyetler modunda oklar durağandır: harita döngüyü başlatmaz, niyet öğrenilince yeniden boyanır', () => {
    const state: GameState = { ...peace(), ambitions: { rest: {}, active: { RUS: { kind: 'dominate', target: 'TUR', since: 0, base: 0 } } } };
    const { view } = open(state, 'intents');
    vi.advanceTimersByTime(200);
    expect(vi.getTimerCount()).toBe(0);
    const painted = landFills();
    view.render({ ...state, ambitions: { rest: {}, active: { RUS: { ...state.ambitions!.active.RUS, known: true } } } }, null, 'intents');
    expect(landFills()).toBeGreaterThan(painted);
  });

  it('gün ilerler ama harita aynı kalırsa ülkeler yeniden boyanmaz', () => {
    const state = peace();
    const { view } = open(state);
    const painted = landFills();
    view.render({ ...state, day: state.day + 1 }, null, 'political');
    expect(landFills()).toBe(painted);
  });

  it('ülke el değiştirince ve mod değişince harita yeniden boyanır', () => {
    const state = peace();
    const { view } = open(state);
    const once = landFills();
    const { IRQ: _gone, ...countries } = state.countries;
    const annexed = { ...state, countries, annexed: { ...state.annexed, IRQ: 'TUR' } };
    view.render(annexed, null, 'political');
    expect(landFills()).toBeGreaterThan(once);
    const twice = landFills();
    view.render(annexed, null, 'stability');
    expect(landFills()).toBeGreaterThan(twice);
  });

  it('fare ülkelerin üstünde gezerken ülkeler yeniden boyanmaz', () => {
    const { canvas } = open(peace());
    const painted = landFills();
    calls = [];
    for (let x = 100; x < 800; x += 50) {
      const move = new MouseEvent('mousemove');
      Object.defineProperties(move, { offsetX: { value: x }, offsetY: { value: 215 } });
      canvas.dispatchEvent(move);
      vi.advanceTimersByTime(FRAME);
    }
    expect(calls.some((c) => c.name === 'stroke' && c.first instanceof FakePath)).toBe(true); // ülke sınırı vurgulandı
    expect(painted).toBeGreaterThan(0);
    expect(landFills()).toBe(0);
  });

  it('aynı karedeki yakınlaştırma adımları haritayı bir kez boyar', () => {
    const { canvas } = open(peace());
    const once = landFills();
    calls = [];
    for (let i = 0; i < 6; i++) canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -40, clientX: 400, clientY: 200 }));
    vi.advanceTimersByTime(FRAME);
    expect(landFills()).toBeGreaterThan(0);
    expect(landFills()).toBeLessThanOrEqual(once);
  });

  it('kenar payı değişince üst katman bir kez çizilir, ülkeler yeniden boyanmaz; pusula payın içine kayar', () => {
    const { view } = open(peace());
    vi.advanceTimersByTime(FRAME);
    calls = [];
    const insets = { top: 90, right: 320, bottom: 66, left: 104 };
    view.setInsets(insets);
    view.setInsets({ ...insets });
    vi.advanceTimersByTime(FRAME * 2);
    expect(landFills()).toBe(0);
    const moves = calls.filter((c) => c.name === 'translate').map((c) => c.first);
    expect(moves.at(-1)).toBe(900 - 320 - 42);
    expect(moves.filter((x) => x === 900 - 320 - 42)).toHaveLength(1);
  });

  it('kapanan panelin yerinde boşluk kalmaz: sınır dışına düşen harita geri çekilir', () => {
    const { view } = open(peace());
    vi.stubGlobal('matchMedia', () => ({ matches: true })); // hareketsiz: hedefe hemen gider
    view.setInsets({ top: 0, right: 0, bottom: 0, left: 484 });
    view.focusCountry('TUR'); // haritanın solundaki ülke, açık panelin sağına ortalanır
    vi.advanceTimersByTime(FRAME);
    const left = () => calls.filter((c) => c.name === 'translate').map((c) => c.first as number);
    expect(Math.max(...left())).toBeGreaterThan(0);
    calls = [];
    view.setInsets({ top: 0, right: 0, bottom: 0, left: 0 });
    vi.advanceTimersByTime(FRAME * 2);
    expect(left()[0]).toBeLessThanOrEqual(0);
  });
});

describe('haritada hızlı işler ve renk geçişi', () => {
  /** Fareyle ya da parmakla basılan yer: `whereIs` gerçek çizim konumunu verir. */
  const press = (canvas: HTMLCanvasElement, type: string, [offsetX, offsetY]: [number, number], pointerType = 'touch') =>
    canvas.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { offsetX, offsetY, pointerType, isPrimary: true }));

  function openMenu() {
    const state = peace();
    const canvas = document.createElement('canvas');
    const [onMenu, onSelect] = [vi.fn(), vi.fn()];
    view = createMapView(canvas, squares(state), { onSelect, onHover: () => {}, onMenu });
    view.render(state, null, 'political');
    return { canvas, onMenu, onSelect, at: view.whereIs('RUS')! };
  }

  it('sağ tık basılan ülkenin işlerini ister; tarayıcı menüsü açılmaz', () => {
    const { canvas, onMenu, at } = openMenu();
    expect(press(canvas, 'contextmenu', at, 'mouse')).toBe(false);
    expect(onMenu).toHaveBeenCalledWith('RUS', at[0], at[1]);
    press(canvas, 'contextmenu', [at[0], 2], 'mouse'); // deniz
    expect(onMenu).toHaveBeenCalledTimes(1);
  });

  it('uzun basış bir kez açar, ardından gelen tıklama ülke seçmez', () => {
    const { canvas, onMenu, onSelect, at } = openMenu();
    press(canvas, 'pointerdown', at);
    vi.advanceTimersByTime(500);
    press(canvas, 'contextmenu', at);
    expect(onMenu).toHaveBeenCalledTimes(1);
    press(canvas, 'pointerup', at);
    press(canvas, 'click', at);
    expect(onSelect).not.toHaveBeenCalled();
    press(canvas, 'pointerdown', at);
    press(canvas, 'pointerup', at);
    press(canvas, 'click', at);
    expect(onSelect).toHaveBeenCalledWith('RUS');
  });

  it('harita oynayınca haber verir', () => {
    const canvas = document.createElement('canvas');
    const onViewChange = vi.fn();
    view = createMapView(canvas, squares(peace()), { onSelect: () => {}, onHover: () => {}, onViewChange });
    view.render(peace(), null, 'political');
    onViewChange.mockClear();
    view.zoomBy(2);
    vi.advanceTimersByTime(500);
    expect(onViewChange).toHaveBeenCalled();
  });

  it('haritayı kaydırmak ya da kısa dokunmak çarkı açmaz', () => {
    const { canvas, onMenu, at } = openMenu();
    press(canvas, 'pointerdown', at);
    press(canvas, 'pointermove', [at[0] + 20, at[1]]);
    vi.advanceTimersByTime(600);
    press(canvas, 'pointerdown', at);
    vi.advanceTimersByTime(100);
    press(canvas, 'pointerup', at);
    vi.advanceTimersByTime(600);
    expect(onMenu).not.toHaveBeenCalled();
  });

  it('mod değişince eski renkler söner; aynı modda ve canlandırma kapalıyken geçiş olmaz', () => {
    const { view } = open(peace());
    const veil = view.layers[1];
    view.render(peace(), 'TUR', 'political');
    expect(veil.classList.contains('is-fading')).toBe(false);
    view.render(peace(), null, 'gdp');
    expect(veil.classList.contains('is-fading')).toBe(true);
    veil.classList.remove('is-fading');
    view.setFxEnabled(false);
    view.render(peace(), null, 'political');
    expect(veil.classList.contains('is-fading')).toBe(false);
  });
});
