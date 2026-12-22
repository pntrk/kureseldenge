import { TECH_BRANCHES, TECH_IDS, TECHS } from '../sim/tech/catalog';
import { chipSpeed } from '../sim/trade/effects';
import { canStartResearch, dailyResearchPoints, maxResearchSlots, techScore } from '../sim/tech/engine';
import type { GameState, TechId } from '../sim/types';
import { h } from './dom';
import { formatDecimal } from './format';
import { createSceneBanner, createTechBranchIcon } from './visualAssets';

export interface TechPanelHandlers {
  onStartResearch(techId: TechId): void;
  onCancelResearch(techId: TechId): void;
  onOpenTree(): void;
}

export function createTechPanel(handlers: TechPanelHandlers): {
  el: HTMLElement;
  update(state: GameState): void;
} {
  const el = h('section', { className: 'panel tech-panel' });
  let lastSig = '';
  let progressBars: { techId: TechId; fill: HTMLElement; meta: HTMLElement }[] = [];
  let rateText: HTMLElement | null = null;
  let scoreText: HTMLElement | null = null;

  function renderFull(state: GameState): void {
    const me = state.playerId ? state.countries[state.playerId] : null;
    if (!me) {
      el.replaceChildren();
      return;
    }
    const slots = maxResearchSlots(me);
    const rate = dailyResearchPoints(me) * chipSpeed(state, me.id);
    const available = TECH_IDS.filter((id) => !canStartResearch(me, id));

    rateText = h('span', { className: 'mono', text: `+${formatDecimal(rate)} puan/gün` });
    scoreText = h('span', { className: 'mono', text: `${me.techs.length} / ${TECH_IDS.length} (%${Math.round(techScore(me))})` });

    const treeBtn = h('button', { className: 'btn-primary tech-open-btn', text: 'Teknoloji Ağacını Aç' });
    treeBtn.addEventListener('click', () => handlers.onOpenTree());

    const labBanner = createSceneBanner({
      scene: 'tech',
      compact: true,
      className: 'tech-panel-banner',
      kicker: 'ULUSAL AR-GE MERKEZİ',
      title: `${me.techs.length}/${TECH_IDS.length} Teknoloji · %${Math.round(techScore(me))}`,
    });

    // 4 dal için kompakt görsel ilerleme şeridi
    const branchMini = h(
      'div',
      { className: 'tech-branch-mini-grid' },
      TECH_BRANCHES.map((branch) => {
        const total = TECH_IDS.filter((id) => TECHS[id].branch === branch.id).length;
        const doneCount = TECH_IDS.filter((id) => TECHS[id].branch === branch.id && me.techs.includes(id)).length;
        const pct = total > 0 ? (doneCount / total) * 100 : 0;
        const fill = h('div', { className: 'tech-mini-bar-fill' });
        fill.style.width = `${pct.toFixed(1)}%`;
        fill.style.backgroundColor = branch.color;
        const iconWrap = h('span', { className: 'tech-mini-icon' }, [createTechBranchIcon(branch.id)]);
        iconWrap.style.color = branch.color;
        return h('div', { className: 'tech-branch-mini' }, [
          h('div', { className: 'tech-branch-mini-head' }, [
            iconWrap,
            h('span', { text: branch.label }),
            h('span', { className: 'mono hint', text: `${doneCount}/${total}` }),
          ]),
          h('div', { className: 'tech-mini-track' }, [fill]),
        ]);
      }),
    );

    progressBars = [];
    const activeBlocks =
      me.research.length > 0
        ? me.research.map((r) => {
            const def = TECHS[r.techId];
            const branch = TECH_BRANCHES.find((b) => b.id === def.branch)!;
            const fill = h('div', { className: 'tech-bar-fill' });
            fill.style.backgroundColor = branch.color;
            const meta = h('span', { className: 'mono hint' });
            const cancelBtn = h('button', { className: 'btn-xs btn-subtle', text: 'İptal' });
            cancelBtn.addEventListener('click', () => handlers.onCancelResearch(r.techId));
            const iconWrap = h('span', { className: 'tech-mini-icon' }, [createTechBranchIcon(def.branch)]);
            iconWrap.style.color = branch.color;
            progressBars.push({ techId: r.techId, fill, meta });
            return h('div', { className: 'tech-active-card' }, [
              h('div', { className: 'tech-active-head' }, [
                h('span', { className: 'tech-active-title' }, [iconWrap, h('strong', { text: def.name })]),
                cancelBtn,
              ]),
              h('p', { className: 'hint tech-active-sum', text: def.summary }),
              h('div', { className: 'tech-track' }, [fill]),
              meta,
            ]);
          })
        : [h('p', { className: 'hint', text: 'Aktif araştırma yok. Aşağıdan bir proje başlat veya teknoloji ağacını aç.' })];

    const quickNodes =
      available.length > 0
        ? h(
            'div',
            { className: 'tech-quick-list' },
            available.slice(0, 6).map((tid) => {
              const def = TECHS[tid];
              const branch = TECH_BRANCHES.find((b) => b.id === def.branch)!;
              const estDays = Math.ceil(def.cost / Math.max(rate / Math.max(1, me.research.length + 1), 0.1));
              const iconWrap = h('span', { className: 'tech-mini-icon' }, [createTechBranchIcon(def.branch)]);
              iconWrap.style.color = branch.color;
              const b = h('button', { className: 'tech-quick-btn' }, [
                h('div', { className: 'tech-quick-top' }, [
                  h('span', { className: 'tech-active-title' }, [iconWrap, h('strong', { text: def.short })]),
                  h('span', { className: 'mono hint', text: `${branch.label} · ~${estDays}g` }),
                ]),
                h('span', { className: 'hint tech-quick-desc', text: def.summary }),
              ]);
              b.addEventListener('click', () => handlers.onStartResearch(tid));
              return b;
            }),
          )
        : [
            h('p', {
              className: 'hint',
              text: me.techs.length === TECH_IDS.length ? 'Tüm teknolojiler tamamlandı.' : 'Araştırma yuvası dolu.',
            }),
          ];

    el.replaceChildren(
      labBanner,
      h('div', { className: 'tech-summary-box' }, [
        h('div', { className: 'tech-summary-row' }, [h('span', { className: 'hint', text: 'Ar-Ge Hızı' }), rateText]),
        h('div', { className: 'tech-summary-row' }, [h('span', { className: 'hint', text: 'Tamamlanan' }), scoreText]),
        h('div', { className: 'tech-summary-row' }, [
          h('span', { className: 'hint', text: 'Aktif Yuva' }),
          h('span', { className: 'mono', text: `${me.research.length} / ${slots}` }),
        ]),
        branchMini,
        treeBtn,
      ]),
      h('h3', { text: 'Devam Eden Araştırmalar' }),
      ...activeBlocks,
      h('h3', { text: 'Hızlı Başlat' }),
      ...(Array.isArray(quickNodes) ? quickNodes : [quickNodes]),
    );
  }

  function updateLive(state: GameState): void {
    const me = state.playerId ? state.countries[state.playerId] : null;
    if (!me) return;
    const rate = dailyResearchPoints(me) * chipSpeed(state, me.id);
    const perSlot = rate / Math.max(me.research.length, 1);
    if (rateText) rateText.textContent = `+${formatDecimal(rate)} puan/gün`;
    if (scoreText) scoreText.textContent = `${me.techs.length} / ${TECH_IDS.length} (%${Math.round(techScore(me))})`;

    for (const item of progressBars) {
      const r = me.research.find((x) => x.techId === item.techId);
      if (!r) continue;
      const pct = Math.min(100, (r.progress / Math.max(r.cost, 1)) * 100);
      const remDays = Math.max(1, Math.ceil((r.cost - r.progress) / Math.max(perSlot, 0.05)));
      item.fill.style.width = `${pct.toFixed(1)}%`;
      item.meta.textContent = `%${Math.round(pct)} · ${Math.floor(r.progress)}/${r.cost} puan · ~${remDays} gün`;
    }
  }

  return {
    el,
    update(state) {
      const me = state.playerId ? state.countries[state.playerId] : null;
      const sig = me ? [me.id, me.techs.join(','), me.research.map((r) => r.techId).join(',')].join('|') : 'none';
      if (sig !== lastSig) {
        lastSig = sig;
        renderFull(state);
      }
      updateLive(state);
    },
  };
}
