import { techOpens } from '../game/parts';
import { TECH_BRANCHES, TECH_IDS, TECH_MAX, techCost, TECHS } from '../sim/tech/catalog';
import { chipSpeed } from '../sim/trade/effects';
import { canStartResearch, dailyResearchPoints, maxResearchSlots, techScore } from '../sim/tech/engine';
import type { GameState, TechId } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDecimal } from './format';
import { createIcon } from './icons';
import { createSceneBanner, createTechBranchIcon } from './visualAssets';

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
  const flagSlot = h('div', { className: 'tech-flag-slot' });

  function render(): void {
    const state = getState();
    const me = state.playerId ? state.countries[state.playerId] : null;
    if (!me) return;
    const rate = dailyResearchPoints(me) * chipSpeed(state, me.id);
    const slots = maxResearchSlots(me);
    flagSlot.replaceChildren(createCountryFlag(me.id, { size: 'md', name: me.name }));
    subText.textContent = `${me.name} · +${formatDecimal(rate)} Ar-Ge puanı/gün · ${me.research.length}/${slots} aktif yuva · ${me.techs.length}/${TECH_MAX} tamamlandı (%${Math.round(techScore(me))})`;

    columnsWrap.replaceChildren(
      ...TECH_BRANCHES.map((branch) => {
        const nodes = TECH_IDS.map((id) => TECHS[id])
          .filter((t) => t.branch === branch.id)
          .sort((a, b) => a.tier - b.tier);

        const doneInBranch = nodes.filter((n) => me.techs.includes(n.id)).length;
        const colProgFill = h('div', { className: 'tech-col-bar-fill' });
        colProgFill.style.width = `${((doneInBranch / Math.max(nodes.length, 1)) * 100).toFixed(1)}%`;
        colProgFill.style.backgroundColor = branch.color;

        const iconWrap = h('span', { className: 'tech-col-icon' }, [createTechBranchIcon(branch.id)]);
        iconWrap.style.color = branch.color;

        const colHead = h('div', { className: 'tech-col-head-wrap' }, [
          h('div', { className: 'tech-col-head' }, [
            h('span', { className: 'tech-col-title' }, [iconWrap, h('strong', { text: branch.label })]),
            h('span', { className: 'mono hint', text: `${doneInBranch}/${nodes.length - nodes.filter((n) => n.rival).length / 2}` }),
          ]),
          h('div', { className: 'tech-col-bar-track' }, [colProgFill]),
        ]);

        const cardEls: HTMLElement[] = [];
        nodes.forEach((def, idx) => {
          const done = me.techs.includes(def.id);
          const active = me.research.find((r) => r.techId === def.id);
          const blocked = canStartResearch(me, def.id);
          const statusCls = done ? 'is-done' : active ? 'is-active' : !blocked ? 'is-ready' : 'is-locked';

          // Bağ yalnız gerçekten bir öncekinden gelen teknolojide çizilir
          if (idx > 0 && def.prereq === nodes[idx - 1].id) {
            const prevDone = me.techs.includes(nodes[idx - 1].id);
            const connCls = done || active ? 'is-lit' : prevDone ? 'is-ready' : '';
            const conn = h('div', { className: `tech-connector ${connCls}`, 'aria-hidden': 'true' });
            if (connCls) conn.style.setProperty('--branch-color', branch.color);
            cardEls.push(conn);
          }

          const opens = techOpens(state, def.id);
          const footerNodes: HTMLElement[] = [];
          if (done) {
            footerNodes.push(h('span', { className: 'pos mono', text: 'Tamamlandı' }));
          } else if (active) {
            const pct = Math.min(100, (active.progress / Math.max(active.cost, 1)) * 100);
            const perSlot = rate / Math.max(me.research.length, 1);
            const eta = Math.max(1, Math.ceil((active.cost - active.progress) / Math.max(perSlot, 0.05)));
            const bar = h('div', { className: 'tech-bar-fill' });
            bar.style.width = `${pct.toFixed(1)}%`;
            bar.style.backgroundColor = branch.color;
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
            const est = Math.max(1, Math.ceil(techCost(me, def.id) / Math.max(rate / Math.max(1, me.research.length + 1), 0.05)));
            const startBtn = h('button', { className: 'btn-xs btn-primary', text: `Araştır (~${est}g)` });
            startBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              handlers.onStartResearch(def.id);
              render();
            });
            footerNodes.push(h('span', { className: 'mono hint', text: `${techCost(me, def.id)} puan` }), startBtn);
          } else {
            footerNodes.push(h('span', { className: 'hint', text: blocked }));
          }

          const nodeCard = h('div', { className: `tech-node ${statusCls}` }, [
            h('div', { className: 'tech-node-head' }, [
              h('span', { className: 'tech-tier mono', text: `Kademe ${def.tier}` }),
              ...(def.rival ? [h('span', { className: 'tech-rival', title: 'Yol ayrımı: ikisinden yalnız biri seçilir', text: `Ya bu ya ${TECHS[def.rival].short}` })] : []),
              h('strong', { text: def.name }),
            ]),
            h('p', { className: 'tech-node-summary', text: def.summary }),
            ...(opens.length > 0 ? [h('p', { className: 'tech-node-opens', title: done ? 'Kendi silahlarına kattıkları' : 'Kendi silahlarında açacakları' }, [createIcon('forge'), opens.join(', ')])] : []),
            h('p', { className: 'tech-node-desc hint', text: def.description }),
            h('div', { className: 'tech-node-foot' }, footerNodes),
          ]);
          nodeCard.style.setProperty('--branch-color', branch.color);
          cardEls.push(nodeCard);
        });

        const colEl = h('div', { className: 'tech-col' }, [colHead, ...cardEls]);
        colEl.style.setProperty('--branch-color', branch.color);
        return colEl;
      }),
    );
  }

  const closeBtn = h('button', { className: 'btn-subtle', text: 'Kapat' });
  closeBtn.addEventListener('click', handlers.onClose);

  const heroBanner = createSceneBanner({
    scene: 'tech',
    className: 'modal-scene-banner tech-hero-banner',
    kicker: 'STRATEJİK BİLİM VE AR-GE MERKEZİ',
    title: 'Ulusal Teknoloji ve Ar-Ge Ağacı',
    leftNode: flagSlot,
    rightNode: closeBtn,
  });

  const dialog = h('div', { className: 'dialog dialog-xl tech-dialog' }, [
    heroBanner,
    h('div', { className: 'hq-subbar' }, [subText]),
    columnsWrap,
  ]);

  const overlay = h('div', { className: 'overlay' }, [dialog]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) handlers.onClose();
  });

  render();
  return { el: overlay, refresh: render };
}
