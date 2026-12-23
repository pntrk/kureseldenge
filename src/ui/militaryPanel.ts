import { armyAlerts, armyBar, armyTiles, forceRows, frontRows, type ArmyCommand, type ForceRow, type FrontRow } from '../game/forces';
import type { Tile } from '../game/tiles';
import { DOCTRINES, STANCE_DEFS, UNITS } from '../sim/military/units';
import type { FrontStance, GameState, ModelBranch, ModelId, OccupationPolicy, PartId, TechId, UnitType } from '../sim/types';
import type { HqTab } from './armyHqModal';
import { createDetails } from './details';
import { h, syncChildren } from './dom';
import { createCountryFlag } from './emblems';
import { formatInt } from './format';
import { createChip, createFrontBar, createSegmentBar } from './gauges';
import { createDeterrenceView } from './deterrenceView';
import { createArmyCostView } from './armyCostView';
import type { ArmyItem } from '../sim/military/armyBudget';
import { createFleetView } from './fleetView';
import { createMilitaryDetails } from './militaryDetails';
import { createPressGuard } from './pressGuard';
import { createProductionView } from './productionView';
import { createTileGrid } from './tiles';
import { createUnitVisual } from './unitVisuals';
import { createViews } from './views';

export interface MilitaryHandlers {
  onOrderUnits(unitType: UnitType, count: number, modelId?: ModelId): void;
  onSupplier(part: PartId, seller: string): void;
  onResearch(tech: TechId): void;
  onStock(target: 0 | 90 | 180): void;
  onModernize(model: ModelId): void;
  onLean(lean: boolean): void;
  onRaiseArmy(): void;
  onRetire(item: ArmyItem): void;
  onAssignGroup(groupId: string, targetId: string | null): void;
  onOpenHq(tab?: HqTab): void;
  onOpenWarRoom(enemyId: string): void;
  onOpenPeaceTable(enemyId: string): void;
  onSetOccupationPolicy(regionId: string, policy: OccupationPolicy): void;
  onSetStance(enemy: string, stance: FrontStance): void;
  onOpenProgramModal(branch?: ModelBranch): void;
  onCancelProgram(programId: string): void;
  onUpgradeModel(modelId: ModelId): void;
  onJumpCountry(id: string): void;
  onStartNuclear(): void;
  onAbandonNuclear(): void;
  now?: () => number;
}

const STANCES: readonly FrontStance[] = ['assault', 'balanced', 'defense'];
const WON = 99.5; // düşman çöktü: masada her şey istenebilir

/** Ordu paneli: gücün, cephelerin, beş kuvvet ve iki karo. Listeler "Ayrıntı"dadır. */
export function createMilitaryPanel(handlers: MilitaryHandlers): {
  el: HTMLElement;
  update(state: GameState): void;
  /** Açık onayı ya da alt görünümü kapatır; yoksa `false`. */
  back(): boolean;
  /** Panel kapanınca: yeniden açılışta ilk görünüm gelsin. */
  reset(): void;
  /** Üretim görünümünü ilk adımıyla açar. */
  openProduction(): void;
  openFleet(): void;
  openCost(): void;
} {
  const now = handlers.now ?? (() => performance.now());
  const guard = createPressGuard(now);
  let since = -Infinity; // cephelerin yer değiştirdiği ya da üretimden dönülen an
  let last: GameState | null = null;
  let order: string | null = null;

  const button = (text: string, className: string, run: () => void) => {
    const b = h('button', { className, type: 'button', text });
    b.addEventListener('click', () => guard.accept(since) && run());
    return b;
  };

  const army = createSegmentBar('army', 'Ordu');
  const doctrine = h('span', { className: 'army-doctrine' });
  const alerts = h('div', { className: 'army-alerts' });
  let alertViews = new Map<string, { el: HTMLElement; text: string; tone: string }>();

  function createFront(enemy: string, name: string) {
    const bar = createFrontBar();
    const flagName = button('', 'front-name', () => handlers.onJumpCountry(enemy));
    const naval = h('small', { text: 'Denizaşırı' });
    flagName.replaceChildren(createCountryFlag(enemy, { size: 'sm' }), h('strong', { text: name }), naval);
    const stances = STANCES.map((id) => ({ id, el: button(STANCE_DEFS[id].label, 'seg-btn', () => handlers.onSetStance(enemy, id)) }));
    const peace = button('', 'btn-secondary', () => handlers.onOpenPeaceTable(enemy));
    const el = h('article', { className: 'front', 'aria-label': `${name} cephesi` }, [
      flagName,
      bar.el,
      h('div', { className: 'seg-group', role: 'group', 'aria-label': 'Duruş' }, stances.map((s) => s.el)),
      h('div', { className: 'front-actions' }, [button('Harekât', 'btn-secondary', () => handlers.onOpenWarRoom(enemy)), peace]),
    ]);
    return {
      el,
      update(f: FrontRow) {
        const won = f.advantage >= WON;
        bar.update(f);
        naval.hidden = !f.naval;
        const text = `${won ? 'Zafer: barış' : 'Barış'} %${f.score}`;
        if (peace.textContent !== text) peace.textContent = text;
        peace.className = won ? 'btn-primary' : 'btn-secondary';
        for (const s of stances) {
          s.el.classList.toggle('active', s.id === f.stance);
          s.el.setAttribute('aria-pressed', String(s.id === f.stance));
        }
      },
    };
  }
  const fronts = h('div', { className: 'fronts' });
  let frontViews = new Map<string, ReturnType<typeof createFront>>();

  function createForce(unit: UnitType) {
    const name = UNITS[unit].short;
    const bar = createSegmentBar('army', name);
    const count = h('span', { className: 'force-count' });
    const el = button('', 'force-row', () => {
      production.open(unit);
      views.show('production');
    });
    el.replaceChildren(createUnitVisual(unit, { variant: 'mini' }), h('span', { className: 'force-name', text: name }), bar.el, count);
    return {
      unit,
      el,
      update(r: ForceRow) {
        bar.update(r);
        el.disabled = r.locked;
        const text = r.locked ? '' : formatInt(r.count);
        if (count.textContent !== text) count.textContent = text;
        const label = `${name}: ${r.word}${r.locked ? '' : `, 10 üzerinden ${r.segments}, ${text} ${UNITS[unit].unitLabel}`}`;
        if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
      },
    };
  }

  const list = createMilitaryDetails(handlers);
  const details = createDetails((body) => {
    if (!last) return;
    list.update(last);
    if (body.childElementCount === 0) body.append(list.el);
  });
  const forces = (['infantry', 'armor', 'air', 'navy', 'drones'] as const).map(createForce);
  const tiles = createTileGrid<ArmyCommand>({ onPress: press });

  function press(tile: Tile<ArmyCommand>): void {
    if (!guard.accept(since)) return;
    if (tile.command?.kind === 'program') handlers.onOpenProgramModal();
    else if (tile.command?.kind === 'deterrence') {
      deterrence.reset();
      views.show('deterrence');
    }
    else if (tile.command?.kind === 'fleet') views.show('fleet');
    else if (tile.command?.kind === 'cost') openCost();
    else if (tile.command?.kind === 'produce') {
      production.open();
      views.show('production');
    } else details.set(true); // yuvalar dolu: süren programlar
  }

  const main = h('div', { className: 'army-main' }, [
    h('div', { className: 'army-head' }, [army.el, doctrine]),
    alerts,
    fronts,
    h('div', { className: 'forces' }, forces.map((f) => f.el)),
    tiles.el,
    h('div', { className: 'panel-foot' }, [button('Karargâh', 'btn-secondary', () => handlers.onOpenHq('groups')), details.button]),
    details.body,
  ]);
  const production = createProductionView({
    onOrder: (c) => handlers.onOrderUnits(c.unit, c.count, c.model),
    onSupplier: handlers.onSupplier,
    onResearch: handlers.onResearch,
    onStock: handlers.onStock,
    onHq: () => handlers.onOpenHq('production'),
    onClose: () => {
      views.back();
      since = now();
    },
    now,
  });
  const deterrence = createDeterrenceView({
    onStart: handlers.onStartNuclear,
    onAbandon: handlers.onAbandonNuclear,
    onClose: () => {
      views.back();
      since = now();
    },
    now,
  });
  const fleet = createFleetView({
    onModernize: handlers.onModernize,
    onClose: () => {
      views.back();
      since = now();
    },
    now,
  });
  const cost = createArmyCostView({
    onLean: handlers.onLean,
    onRaise: handlers.onRaiseArmy,
    onRetire: handlers.onRetire,
    onClose: () => {
      views.back();
      since = now();
    },
    now,
  });
  function openCost(): void {
    views.show('cost');
    cost.reset();
  }
  const views = createViews({ main, production: production.el, fleet: fleet.el, cost: cost.el, deterrence: deterrence.el }, 'main');
  const el = h('section', { className: 'panel military-panel' }, [views.el]);

  /** Uyarılar kalıcıdır: gün sayanı değişince ötekilerin düğmesi yerinde kalır. */
  function drawAlerts(state: GameState): void {
    const next: typeof alertViews = new Map();
    for (const a of armyAlerts(state)) {
      let view = alertViews.get(a.icon);
      if (!view) {
        const { opens } = a;
        const el = opens
          ? button('', 'alert-button', () => {
              if (opens === 'fleet') return views.show('fleet');
              details.set(true);
              list.reveal(opens);
            })
          : h('span');
        view = { el, text: '', tone: '' };
      }
      if (view.text !== a.text || view.tone !== a.tone) {
        view.el.replaceChildren(createChip(a));
        Object.assign(view, { text: a.text, tone: a.tone });
      }
      next.set(a.icon, view);
    }
    alertViews = next;
    alerts.hidden = next.size === 0;
    syncChildren(alerts, [...next.values()].map((v) => v.el));
  }

  return {
    el,
    openFleet() {
      views.show('fleet');
    },
    openCost,
    openProduction() {
      production.open();
      views.show('production');
    },
    back: () => (views.current === 'production' ? production.back() || views.back() : views.current === 'deterrence' || views.current === 'fleet' || views.current === 'cost' ? views.back() : details.open && list.back()),
    reset() {
      views.show('main');
      list.back();
    },
    update(state) {
      last = state;
      const me = state.countries[state.playerId ?? ''];
      el.hidden = !me;
      if (!me) return;
      production.update(state);
      deterrence.update(state);
      fleet.update(state);
      cost.update(state);
      army.update(armyBar(state)!);
      doctrine.textContent = DOCTRINES[me.doctrine].short;
      drawAlerts(state);

      const rows = frontRows(state);
      const next = rows.map((r) => r.enemy).join();
      if (order !== null && next !== order) since = now();
      order = next;
      const views: typeof frontViews = new Map();
      for (const r of rows) {
        const view = frontViews.get(r.enemy) ?? createFront(r.enemy, state.countries[r.enemy]?.name ?? r.enemy);
        view.update(r);
        views.set(r.enemy, view);
      }
      frontViews = views;
      fronts.hidden = rows.length === 0;
      syncChildren(fronts, [...views.values()].map((v) => v.el));

      const byUnit = new Map(forceRows(state).map((r) => [r.unit, r]));
      for (const f of forces) f.update(byUnit.get(f.unit)!);
      tiles.update(armyTiles(state));
      details.update();
    },
  };
}
