import { materialRows, stockView, type StockChoice } from '../game/materials';
import { partRows, partWord, type PartRow } from '../game/parts';
import { modelDef } from '../sim/military/models';
import { PART_COST, PART_DAYS, PART_NAMES, type PartStatus } from '../sim/military/parts';
import type { GameState, ModelId, PartId, TechId } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { createIcon } from './icons';

const toneOf = (p: PartStatus): PartRow['tone'] => (p.own ? 'own' : p.supplier ? 'foreign' : 'missing');

/** Modelin dört parçası tek satırda: yeşil yerli, mavi dışarıdan (bayrağıyla), kırmızı yok. Basınca parçalar açılır. */
export function createPartStrip(onPress: () => void): { el: HTMLButtonElement; update(state: GameState, parts: PartStatus[]): void } {
  const el = h('button', { className: 'part-strip', type: 'button' });
  el.addEventListener('click', onPress);
  let shown = '';
  return {
    el,
    update(state, parts) {
      el.hidden = parts.length === 0;
      const key = JSON.stringify(parts);
      if (key === shown) return;
      shown = key;
      const say = (p: PartStatus) => `${partWord(p.part)} ${p.own ? 'yerli' : p.supplier ? state.countries[p.supplier].name : 'yok'}`;
      el.setAttribute('aria-label', `Parçalar: ${parts.map(say).join(', ')}`);
      el.title = parts.map(say).join(' · ');
      el.replaceChildren(
        ...parts.map((p) => h('span', { className: `part-dot is-${toneOf(p)}` }, [createIcon(p.part), ...(p.supplier ? [createCountryFlag(p.supplier, { size: 'sm' })] : [])])),
        h('span', { className: 'part-strip-more' }, ['Parçalar', createIcon('chevron')]),
      );
    },
  };
}

export interface PartsPaneHandlers {
  press(): boolean; // çift tıklamayı eleyen kapı
  onSupplier(part: PartId, seller: string): void;
  onResearch(tech: TechId): void;
  onStock(target: StockChoice['target']): void;
}

/** Modelin parçaları: nereden geliyor, kim satabilir, nasıl yerlileşir. */
export function createPartsPane(o: PartsPaneHandlers): { el: HTMLElement; update(state: GameState, model: ModelId): void } {
  const title = h('h4', { className: 'action-title' });
  const list = h('div', { className: 'part-cards' });
  const el = h('div', { className: 'parts-pane' }, [title, h('p', { className: 'hint', text: `Dışarıdan gelen her parça fiyatı %${PART_COST * 100}, süreyi %${PART_DAYS * 100} artırır; satıcıyla bağ koparsa sipariş bekler.` }), list]);
  const materials = h('div', { className: 'material-row' });
  const stockDays = h('span', { className: 'part-state' });
  const stockButtons = h('div', { className: 'seg-group', role: 'group', 'aria-label': 'Savunma stoku' });
  const stock = h('div', { className: 'part-card stock-card' }, [
    h('div', { className: 'part-head' }, [h('span', { className: 'part-dot' }, [createIcon('supply')]), h('strong', { text: 'Savunma stoku' }), stockDays]),
    h('p', { className: 'hint', text: 'Çip ve kritik mineral kesilince ileri üretim önce stoktan sürer.' }),
    stockButtons,
  ]);
  el.append(h('h4', { className: 'action-title', text: 'Malzeme' }), materials, stock);
  let shown = '';
  let shownMaterials = '';

  const drawMaterials = (state: GameState, model: ModelId) => {
    const def = modelDef(model, state.customModels);
    const rows = def ? materialRows(state, def.branch, model) : [];
    const view = stockView(state);
    stock.hidden = !view || (def?.generation ?? 1) < 2;
    if (view) stockDays.textContent = view.days > 0 ? `${view.days} gün dolu` : 'Boş';
    const key = JSON.stringify([rows.map((r) => [r.id, Math.round(r.missing * 100), r.note]), view?.choices]);
    if (key === shownMaterials) return;
    shownMaterials = key;
    materials.replaceChildren(...rows.map((r) => h('span', { className: `part-dot is-${r.missing > 0 ? 'missing' : 'own'}` }, [createIcon(r.icon), r.missing > 0 ? `${r.label} −%${Math.round(r.missing * 100)}${r.note ? ` (${r.note})` : ''}` : r.label])));
    const focus = stockButtons.contains(document.activeElement) ? document.activeElement!.getAttribute('data-key') : null;
    stockButtons.replaceChildren(
      ...(view?.choices ?? []).map((c) => {
        const b = h('button', { className: `seg-btn stock-choice${c.chosen ? ' active' : ''}`, type: 'button', 'aria-pressed': String(c.chosen), 'data-key': `stock-${c.target}` }, [h('strong', { text: c.label }), h('small', { text: c.cost })]);
        b.addEventListener('click', () => !c.chosen && o.press() && o.onStock(c.target));
        return b;
      }),
    );
    if (focus) stockButtons.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
  };

  const card = (r: PartRow): HTMLElement => {
    const sellers = r.suppliers.map((s) => {
      const b = h('button', { className: 'part-seller', type: 'button', title: `${s.name}: ilişki ${Math.round(s.relation)}`, 'aria-pressed': String(s.chosen), 'data-key': `${r.part}-${s.id}` }, [createCountryFlag(s.id, { size: 'sm' }), s.name]);
      b.addEventListener('click', () => !s.chosen && o.press() && o.onSupplier(r.part, s.id));
      return b;
    });
    const research = r.tech
      ? h('button', { className: 'btn-secondary part-research', type: 'button', 'data-key': `${r.part}-tech`, title: r.tech.block || `${r.tech.label} araştırmasını başlat` }, [createIcon('tech'), r.tech.ready ? `Araştır: ${r.tech.label}` : `${r.tech.label} (${r.tech.block.toLocaleLowerCase('tr')})`])
      : null;
    if (research && r.tech) {
      const { id, ready } = r.tech;
      research.disabled = !ready;
      research.addEventListener('click', () => o.press() && o.onResearch(id));
    }
    return h('div', { className: `part-card is-${r.tone}` }, [
      h('div', { className: 'part-head' }, [
        h('span', { className: `part-dot is-${r.tone}` }, [createIcon(r.part)]),
        h('strong', { text: PART_NAMES[r.part] }),
        h('span', { className: 'part-state', text: r.tone === 'own' ? 'Yerli' : r.tone === 'foreign' ? 'Dışarıdan' : 'Yok' }),
      ]),
      ...(r.tone === 'missing' ? [h('p', { className: 'part-note', text: r.note })] : []),
      ...(sellers.length > 0 ? [h('div', { className: 'part-sellers', role: 'group', 'aria-label': `${PART_NAMES[r.part]} tedarikçisi` }, sellers)] : []),
      ...(research ? [research] : []),
    ]);
  };

  return {
    el,
    update(state, model) {
      drawMaterials(state, model);
      const rows = partRows(state, model);
      const key = JSON.stringify([model, rows.map((r) => ({ ...r, suppliers: r.suppliers.map((s) => [s.id, s.chosen]) }))]);
      if (key === shown) return;
      shown = key;
      const focus = el.contains(document.activeElement) ? document.activeElement!.getAttribute('data-key') : null;
      title.replaceChildren(createIcon('forge'), h('span', { text: `${modelDef(model, state.customModels)?.name ?? ''} parçaları` }));
      list.replaceChildren(...rows.map(card));
      if (focus) (list.querySelector<HTMLElement>(`[data-key="${focus}"]`) ?? list.querySelector('button'))?.focus({ preventScroll: true });
    },
  };
}
