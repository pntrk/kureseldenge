import { orderTiles, unitTiles, type OrderCommand, type PickUnit } from '../game/production';
import { upkeepLine } from '../game/armyCost';
import { speedNote, type StockChoice } from '../game/materials';
import { waitingLine } from '../game/parts';
import { modelDef, TRAIT_LABELS } from '../sim/military/models';
import { bestProducible, modelParts, productionCost, productionDays } from '../sim/military/parts';
import { UNITS } from '../sim/military/units';
import type { Country, GameState, ModelBranch, ModelId, PartId, TechId, UnitType } from '../sim/types';
import { h, syncChildren } from './dom';
import { formatDate, formatInt, formatMoneyShort } from './format';
import { createIcon } from './icons';
import { modelEntries, modelPowerLabel, modelProducer, type ModelEntry } from './modelList';
import { createPartsPane, createPartStrip } from './partsPane';
import { createPressGuard } from './pressGuard';
import { createTileGrid } from './tiles';
import { createUnitVisual } from './unitVisuals';

type Tab = 'unit' | 'model' | 'count';
type Step = Tab | 'parts'; // parçalar, modelin alt görünümüdür
const STEPS: readonly Tab[] = ['unit', 'model', 'count'];
const STEP_LABELS: Record<Tab, string> = { unit: 'Kuvvet', model: 'Model', count: 'Adet' };

/** Üretim: kuvvet, model, adet. Piyadenin modeli yoktur, o adım atlanır. */
export function createProductionView(o: {
  onOrder(c: OrderCommand): void;
  onSupplier(part: PartId, seller: string): void;
  onResearch(tech: TechId): void;
  onStock(target: StockChoice['target']): void;
  onHq(): void;
  /** İlk adımda "Geri"ye basıldı. */
  onClose(): void;
  now?: () => number;
}): {
  el: HTMLElement;
  /** Baştan açar; kuvvet verilirse o adım geçilmiş sayılır. */
  open(unit?: UnitType): void;
  update(state: GameState): void;
  /** Bir adım geri; ilk adımda `false`. */
  back(): boolean;
} {
  const now = o.now ?? (() => performance.now());
  const guard = createPressGuard(now);
  let since = -Infinity; // görünümün açıldığı ya da satırların kendiliğinden değiştiği an
  let last: GameState | null = null;
  let step: Step = 'unit';
  let trail: Step[] = [];
  let unit: UnitType = 'infantry';
  const picked: Partial<Record<ModelBranch, ModelId>> = {};

  const button = (text: string, className: string, run: () => void) => {
    const b = h('button', { className, type: 'button', text });
    b.addEventListener('click', () => guard.accept(since) && run());
    return b;
  };

  const track = STEPS.map((id) => ({ id, el: button(STEP_LABELS[id], 'step-tab', () => jump(id)) }));

  const units = createTileGrid<PickUnit>({
    onPress(t) {
      if (t.state !== 'ready' || !t.command || !guard.accept(since)) return;
      unit = t.command.unit;
      go(unit === 'infantry' ? 'count' : 'model');
    },
  });

  let inspected: ModelId | null = null; // parçalarına bakılan model
  const inspect = (id: ModelId) => {
    inspected = id;
    go('parts');
  };
  const partsPane = createPartsPane({ press: () => guard.accept(since), onSupplier: o.onSupplier, onResearch: o.onResearch, onStock: o.onStock });

  const list = h('div', { className: 'model-list' });
  let rows = new Map<ModelId, ReturnType<typeof createRow>>();
  function createRow(def: ModelEntry['def']) {
    const meta = h('span', { className: 'model-meta' });
    let missing = false;
    const row = button('', 'model-row', () => {
      if (missing) return inspect(def.id);
      if (row.getAttribute('aria-disabled') === 'true') return;
      picked[def.branch] = def.id;
      go('count');
    });
    row.replaceChildren(
      h('span', { className: 'model-main' }, [h('strong', { className: 'model-name', text: def.name }), h('span', { className: 'hint', text: `${modelProducer(def)} · ${def.generation}. nesil · ${modelPowerLabel(def)}` })]),
      h('span', { className: 'model-traits' }, def.traits.map((t) => h('span', { className: 'trait-badge', text: TRAIT_LABELS[t] }))),
      meta,
    );
    const strip = createPartStrip(() => guard.accept(since) && inspect(def.id));
    const el = h('div', { className: 'model-item' }, [row, strip.el]);
    return {
      el,
      update(state: GameState, me: Country, e: ModelEntry, active: boolean) {
        const text = e.ok ? `${formatMoneyShort(productionCost(state, me.id, def.id))} · ${productionDays(state, me.id, def.id)} gün` : (e.reason ?? '');
        if (meta.textContent !== text) meta.textContent = text;
        missing = e.missing !== undefined;
        row.classList.toggle('is-locked', !e.ok);
        row.classList.toggle('active', active);
        row.setAttribute('aria-disabled', String(!e.ok && !missing));
        strip.update(state, e.parts);
      },
    };
  }

  const counts = createTileGrid<OrderCommand>({
    onPress(t) {
      if (t.state === 'ready' && t.command && guard.accept(since)) o.onOrder(t.command);
    },
  });
  const picture = h('div', { className: 'production-picture' });
  let shownPicture = '';
  const chosenParts = createPartStrip(() => {
    const me = last?.countries[last.playerId ?? ''];
    const model = last && me ? modelOf(last, me) : undefined;
    if (model && guard.accept(since)) inspect(model);
  });
  const slow = h('p', { className: 'production-slow' });
  const upkeep = h('p', { className: 'production-upkeep' });
  const coming = h('p', { className: 'production-coming' });

  const bodies: Record<Step, HTMLElement> = { unit: units.el, model: list, count: h('div', { className: 'production-count' }, [counts.el, upkeep, slow, chosenParts.el, picture, coming]), parts: partsPane.el };
  const el = h('div', { className: 'production' }, [
    h('div', { className: 'step-tabs', role: 'group', 'aria-label': 'Üretim adımları' }, track.map((t) => t.el)),
    ...Object.values(bodies),
    h('div', { className: 'panel-foot' }, [button('Geri', 'btn-secondary', () => back() || o.onClose()), button('Karargâh', 'btn-secondary', () => o.onHq())]),
  ]);

  /** Kolun seçili modeli; artık üretilemiyorsa üretilebilen en iyisi. */
  function modelOf(state: GameState, me: Country): ModelId | undefined {
    if (unit === 'infantry') return undefined;
    const want = picked[unit];
    if (want && modelEntries(state, me.id, unit).some((e) => e.ok && e.def.id === want)) return want;
    return bestProducible(state, me.id, unit);
  }

  function go(next: Step): void {
    trail.push(step);
    turn(next);
  }
  /** İzde geride kalan adıma döner. */
  function jump(to: Step): void {
    if (to === step) return;
    const at = trail.indexOf(to);
    if (at >= 0) trail = trail.slice(0, at);
    turn(to);
  }
  function back(): boolean {
    const previous = trail.pop();
    if (!previous) return false;
    turn(previous);
    return true;
  }
  function turn(next: Step): void {
    const focused = el.contains(document.activeElement);
    step = next;
    draw();
    if (focused) bodies[step].querySelector<HTMLElement>('.active, button')?.focus({ preventScroll: true });
    el.scrollIntoView?.({ block: 'nearest' });
  }

  function draw(): void {
    const me = last?.countries[last.playerId ?? ''];
    if (!last || !me) return;
    const state = last;
    const model = modelOf(state, me);
    const def = model ? modelDef(model, state.customModels) : undefined;
    const at = STEPS.indexOf(step === 'parts' ? 'model' : step);
    track.forEach(({ id, el: tab }, i) => {
      const passed = i < at;
      const text = passed && id === 'unit' ? UNITS[unit].short : passed && id === 'model' && def ? def.name : STEP_LABELS[id];
      if (tab.textContent !== text) tab.textContent = text;
      tab.hidden = id === 'model' && unit === 'infantry' && step === 'count';
      tab.disabled = i > at;
      tab.classList.toggle('is-done', passed);
      if (i === at) tab.setAttribute('aria-current', 'step');
      else tab.removeAttribute('aria-current');
    });
    for (const id of [...STEPS, 'parts'] as const) bodies[id].hidden = id !== step;
    if (step === 'parts' && inspected) partsPane.update(state, inspected);

    if (step === 'unit') units.update(unitTiles(state));
    if (step === 'model' && unit !== 'infantry') {
      const next: typeof rows = new Map();
      for (const e of modelEntries(state, me.id, unit)) {
        const row = rows.get(e.def.id) ?? createRow(e.def);
        row.update(state, me, e, e.def.id === model);
        next.set(e.def.id, row);
      }
      if (rows.size > 0 && [...next.keys()].join() !== [...rows.keys()].join()) since = now();
      rows = next;
      syncChildren(list, [...rows.values()].map((r) => r.el));
    }
    if (step === 'count') {
      counts.update(orderTiles(state, unit, model));
      const cost = upkeepLine(state, model ?? 'infantry');
      if (upkeep.textContent !== cost) upkeep.textContent = cost;
      const lag = speedNote(state, unit, model);
      slow.hidden = !lag;
      if (lag && slow.textContent !== lag.text) slow.replaceChildren(createIcon('supply'), lag.text);
      chosenParts.update(state, model ? modelParts(state, me.id, model) : []);
      const key = `${unit}:${model ?? ''}`;
      if (key !== shownPicture) {
        shownPicture = key;
        picture.replaceChildren(createUnitVisual(unit, { variant: 'preview', title: def?.name ?? UNITS[unit].label, subtitle: UNITS[unit].role }));
      }
      const mine = state.recruitment.filter((r) => r.countryId === me.id).sort((a, b) => Number(Boolean(b.waiting)) - Number(Boolean(a.waiting)) || a.arrives - b.arrives);
      const first = mine[0];
      coming.hidden = !first;
      if (first) {
        const name = (first.modelId ? modelDef(first.modelId, state.customModels)?.name : undefined) ?? UNITS[first.unitType].short;
        const wait = waitingLine(first);
        coming.classList.toggle('is-waiting', wait !== null);
        const text = `${wait ? 'Durdu' : 'Yolda'}: ${formatInt(first.count)} ${name}, ${wait ?? formatDate(Math.ceil(first.arrives))}${mine.length > 1 ? ` · ${mine.length - 1} sipariş daha` : ''}`;
        if (coming.textContent !== text) coming.replaceChildren(createIcon('later'), text);
      }
    }
  }

  return {
    el,
    back,
    open(first) {
      if (first) unit = first;
      trail = [];
      rows = new Map();
      since = now(); // satıra çift tıklamanın ikincisi karoya düşmesin
      turn(!first ? 'unit' : first === 'infantry' ? 'count' : 'model');
    },
    update(state) {
      const before = last && step === 'count' ? modelOf(last, last.countries[last.playerId ?? ''] ?? state.countries[state.playerId ?? '']) : null;
      last = state;
      const me = state.countries[state.playerId ?? ''];
      if (before && me && modelOf(state, me) !== before) since = now(); // karolar artık başka modeli sipariş eder
      draw();
    },
  };
}
