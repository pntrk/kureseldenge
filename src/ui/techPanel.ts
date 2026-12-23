import { BRANCH_ICONS, labOf, researchTiles, type Lab, type ResearchCommand } from '../game/research';
import type { Tile } from '../game/tiles';
import { TECH_BRANCHES, TECH_IDS, TECH_MAX, TECHS } from '../sim/tech/catalog';
import type { GameState, TechId } from '../sim/types';
import { createDetails } from './details';
import { h, syncChildren } from './dom';
import { formatDecimal } from './format';
import { createRing, createSteps } from './gauges';
import { createIcon } from './icons';
import { createPressGuard } from './pressGuard';
import { createTileGrid } from './tiles';
import { createViews } from './views';

export interface TechPanelHandlers {
  onStartResearch(techId: TechId): void;
  onCancelResearch(techId: TechId): void;
  onOpenTree(): void;
  now?: () => number;
}

/** Ar-Ge paneli: yuvalar, öneriler ve dört dal. Dolu yuvaya basmak iptal görünümünü açar. */
export function createTechPanel(handlers: TechPanelHandlers): {
  el: HTMLElement;
  update(state: GameState): void;
  /** Alt görünümü kapatır; ana görünümdeyse `false`. */
  back(): boolean;
  /** Panel kapanınca: yeniden açılışta ilk görünüm gelsin. */
  reset(): void;
} {
  const now = handlers.now ?? (() => performance.now());
  const guard = createPressGuard(now);
  let since = -Infinity; // yuvaların kendiliğinden değiştiği an
  let last: GameState | null = null;
  let filled: string | null = null;
  let open: TechId | null = null; // iptal görünümündeki araştırma

  const button = (text: string, className: string, run: () => void) => {
    const b = h('button', { className, type: 'button', text });
    b.addEventListener('click', () => guard.accept(since) && run());
    return b;
  };
  const start = (t: Tile<ResearchCommand>) => {
    if (t.command && guard.accept(since)) handlers.onStartResearch(t.command.tech);
  };

  const slots = h('div', { className: 'lab-slots' });
  let rings = new Map<TechId, ReturnType<typeof createRing>>();
  const createSlot = (tech: TechId) => {
    const ring = createRing(BRANCH_ICONS[TECHS[tech].branch], TECHS[tech].short);
    ring.el.addEventListener('click', () => {
      if (!guard.accept(since)) return;
      open = tech;
      drawCancel();
      views.show('cancel');
    });
    return ring;
  };
  const emptySlot = () => h('div', { className: 'lab-empty' }, [h('span', { className: 'lab-empty-dial' }, [createIcon('tech')]), h('strong', { text: 'Boş yuva' })]);

  const suggestions = createTileGrid<ResearchCommand>({ onPress: start });
  const done = h('p', { className: 'lab-done', text: 'Bütün teknolojiler tamam' });
  const branches = TECH_BRANCHES.map((b) => {
    const steps = createSteps(b.label);
    const el = h('div', { className: 'lab-branch' }, [createIcon(BRANCH_ICONS[b.id]), h('span', { text: b.label }), steps.el]);
    el.style.setProperty('--tone', b.color);
    return { id: b.id, el, steps };
  });
  const tree = button('Teknoloji ağacı', 'btn-primary', () => handlers.onOpenTree());

  const facts = h('dl', { className: 'details-list' });
  const full = h('p', { className: 'hint', text: 'Yuvalar dolu' });
  const every = createTileGrid<ResearchCommand>({ onPress: start });
  const details = createDetails((body) => {
    const lab = last && labOf(last);
    if (!last || !lab) return;
    const count = lab.branches.reduce((n, b) => n + b.done, 0);
    const lines: [string, string][] = [
      ['Hız', `${formatDecimal(lab.rate)} puan/gün`],
      ['Tamamlanan', `${count}/${TECH_MAX} · %${Math.round(lab.score)}`],
      ['Yuva', `${lab.slots.filter(Boolean).length}/${lab.slots.length}`],
      ...lab.branches.map((b, i): [string, string] => [TECH_BRANCHES[i].label, `${b.done}/${b.total}`]),
    ];
    facts.replaceChildren(...lines.flatMap(([name, value]) => [h('dt', { text: name }), h('dd', { className: 'mono', text: value })]));
    const tiles = researchTiles(last);
    every.update(tiles);
    full.hidden = tiles.length > 0 || lab.allDone;
    if (body.childElementCount === 0) body.append(facts, h('h3', { text: 'Başlatılabilir' }), full, every.el);
  });

  const main = h('div', { className: 'lab-main' }, [slots, suggestions.el, done, h('div', { className: 'lab-branches' }, branches.map((b) => b.el)), tree, details.button, details.body]);

  const cancelBody = h('div', { className: 'lab-cancel' });
  const keep = button('Vazgeç', 'btn-secondary', () => views.back());
  const stop = button('İptal et', 'btn-danger', () => {
    const tech = open;
    views.show('main');
    if (tech) handlers.onCancelResearch(tech);
  });
  const cancel = h('div', { className: 'action-view' }, [cancelBody, h('div', { className: 'action-choice' }, [keep, stop])]);
  const views = createViews({ main, cancel }, 'main');

  function drawCancel(): void {
    const me = last?.countries[last.playerId ?? ''];
    const project = me?.research.find((r) => r.techId === open);
    const slot = last && labOf(last)?.slots.find((s) => s?.tech === open);
    if (!project || !slot) return;
    const def = TECHS[project.techId];
    cancelBody.replaceChildren(
      h('h3', { className: 'action-title' }, [createIcon(BRANCH_ICONS[def.branch]), def.name]),
      h('p', { className: 'tile-hint', text: def.summary }),
      h('p', { className: 'mono', text: `${Math.floor(project.progress)}/${project.cost} puan · ~${slot.daysLeft} gün` }),
      h('p', { className: 'neg', text: 'İptalde ilerleme silinir' }),
    );
  }

  function drawSlots(lab: Lab): void {
    const next: typeof rings = new Map();
    const nodes = lab.slots.map((slot, i) => {
      if (!slot) return slots.children[i]?.classList.contains('lab-empty') ? (slots.children[i] as HTMLElement) : emptySlot();
      const ring = rings.get(slot.tech) ?? createSlot(slot.tech);
      next.set(slot.tech, ring);
      ring.update({ fill: slot.progress, text: `%${Math.round(slot.progress * 100)}`, tone: 'mid' });
      return ring.el;
    });
    rings = next;
    syncChildren(slots, nodes);
  }

  const el = h('section', { className: 'panel tech-panel' }, [views.el]);
  return {
    el,
    back: () => views.back(),
    reset: () => views.show('main'),
    update(state) {
      last = state;
      const lab = labOf(state);
      el.hidden = !lab;
      if (!lab) return;
      const key = JSON.stringify([state.playerId, lab.slots.map((s) => s?.tech ?? null)]);
      if (filled !== null && key !== filled) since = now(); // biten araştırmanın yerine başka düğme gelir
      filled = key;
      if (views.current === 'cancel' && !lab.slots.some((s) => s?.tech === open)) views.show('main');
      drawSlots(lab);
      suggestions.update(lab.suggestions);
      done.hidden = !lab.allDone;
      lab.branches.forEach((b, i) => branches[i].steps.update(b));
      details.update();
      if (views.current === 'cancel') drawCancel();
    },
  };
}
