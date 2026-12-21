import { TECH_BRANCHES, TECH_IDS, TECHS } from '../sim/tech/catalog';
import { canStartResearch, dailyResearchPoints, maxResearchSlots, techScore } from '../sim/tech/engine';
import type { GameState, TechId } from '../sim/types';
import { h } from './dom';
import { formatDecimal } from './format';

export function createTechModal(
  getState: () => GameState,
  handlers: {
    onStartResearch(techId: TechId): void;
    onCancelResearch(techId: TechId): void;
    onClose(): void;
  },
): { el: HTMLElement; refresh(): void } {
  const columnsWrap = h('div', { className: 'tech-tree-grid' });
  const subText = h('p', { className: 'hint mono' });

  function render(): void {
    const state = getState();
    const me = state.playerId ? state.countries[state.playerId] : null;
    if (!me) return;
    const rate = dailyResearchPoints(me);
    const slots = maxResearchSlots(me);
    subText.textContent = `${me.name} · +${formatDecimal(rate)} Ar-Ge puanı/gün · ${me.research.length}/${slots} aktif yuva · ${me.techs.length}/${TECH_IDS.length} tamamlandı (%${Math.round(techScore(me))})`;

    columnsWrap.replaceChildren(
      ...TECH_BRANCHES.map((branch) => {
        const nodes = TECH_IDS.map((id) => TECHS[id])
          .filter((t) => t.branch === branch.id)
          .sort((a, b) => a.tier - b.tier);

        const colHead = h('div', { className: 'tech-col-head' }, [
          h('strong', { text: branch.label }),
          h('span', { className: 'mono hint', text: `${nodes.filter((n) => me.techs.includes(n.id)).length}/4` }),
        ]);

        const cardEls: HTMLElement[] = [];
        nodes.forEach((def, idx) => {
          if (idx > 0) cardEls.push(h('div', { className: 'tech-connector', 'aria-hidden': 'true' }));
          const done = me.techs.includes(def.id);
          const active = me.research.find((r) => r.techId === def.id);
          const blocked = canStartResearch(me, def.id);
          const statusCls = done ? 'is-done' : active ? 'is-active' : !blocked ? 'is-ready' : 'is-locked';

          const footerNodes: HTMLElement[] = [];
          if (done) {
            footerNodes.push(h('span', { className: 'pos mono', text: 'Tamamlandı' }));
          } else if (active) {
            const pct = Math.min(100, (active.progress / Math.max(active.cost, 1)) * 100);
            const perSlot = rate / Math.max(me.research.length, 1);
            const eta = Math.max(1, Math.ceil((active.cost - active.progress) / Math.max(perSlot, 0.05)));
            const bar = h('div', { className: 'tech-bar-fill' });
            bar.style.width = `${pct.toFixed(1)}%`;
            const cancelBtn = h('button', { className: 'btn-xs btn-subtle', text: 'İptal' });
            cancelBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              handlers.onCancelResearch(def.id);
              render();
            });
            footerNodes.push(
              h('div', { className: 'tech-node-progress' }, [
                h('div', { className: 'tech-track' }, [bar]),
                h('div', { className: 'tech-node-foot-row' }, [
                  h('span', { className: 'mono', text: `%${Math.round(pct)} · ~${eta} gün` }),
                  cancelBtn,
                ]),
              ]),
            );
          } else if (!blocked) {
            const est = Math.max(1, Math.ceil(def.cost / Math.max(rate / Math.max(1, me.research.length + 1), 0.05)));
            const startBtn = h('button', { className: 'btn-xs btn-primary', text: `Araştır (~${est}g)` });
            startBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              handlers.onStartResearch(def.id);
              render();
            });
            footerNodes.push(h('span', { className: 'mono hint', text: `${def.cost} puan` }), startBtn);
          } else {
            footerNodes.push(h('span', { className: 'hint', text: blocked }));
          }

          cardEls.push(
            h('div', { className: `tech-node ${statusCls}` }, [
              h('div', { className: 'tech-node-head' }, [
                h('span', { className: 'tech-tier mono', text: `Kademe ${def.tier}` }),
                h('strong', { text: def.name }),
              ]),
              h('p', { className: 'tech-node-summary', text: def.summary }),
              h('p', { className: 'tech-node-desc hint', text: def.description }),
              h('div', { className: 'tech-node-foot' }, footerNodes),
            ]),
          );
        });

        return h('div', { className: 'tech-col' }, [colHead, ...cardEls]);
      }),
    );
  }

  const closeBtn = h('button', { className: 'btn-subtle', text: 'Kapat' });
  closeBtn.addEventListener('click', handlers.onClose);

  const dialog = h('div', { className: 'dialog dialog-xl tech-dialog' }, [
    h('div', { className: 'dialog-head' }, [
      h('div', {}, [h('h2', { text: 'Ulusal Teknoloji ve Ar-Ge Ağacı' }), subText]),
      closeBtn,
    ]),
    columnsWrap,
  ]);

  const overlay = h('div', { className: 'overlay' }, [dialog]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) handlers.onClose();
  });

  render();
  return { el: overlay, refresh: render };
}
