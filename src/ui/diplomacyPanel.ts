import {
  ARMS_PACKAGES,
  armsPackagePrice,
  evaluateArmsBuy,
  evaluateArmsExport,
  TRADABLE_UNITS,
  type TradableUnit,
} from '../sim/diplomacy/arms';
import { getRelation, hasTreaty, isSanctioning, relationLabel, treatyKey } from '../sim/diplomacy/relations';
import { evaluateProposal, TREATY_NAMES, type ProposalResult } from '../sim/diplomacy/treaties';
import { UNITS } from '../sim/military/units';
import type { GameState, TreatyType } from '../sim/types';
import { h } from './dom';
import { formatDate, formatMoney, formatScore, roundParts } from './format';

export interface DiplomacyHandlers {
  onPropose(target: string, type: TreatyType): ProposalResult;
  onCancel(target: string, type: TreatyType): void;
  onSanction(target: string, on: boolean): void;
  onAid(target: string): void;
  onBuyArms(seller: string, unitType: TradableUnit): ProposalResult;
  onExportArms(buyer: string, unitType: TradableUnit): ProposalResult;
  onJumpCountry?(id: string): void;
}

const TYPES: TreatyType[] = ['trade', 'nonAggression', 'alliance'];
const PROPOSE_LABELS: Record<TreatyType, string> = {
  trade: 'Ticaret anlaşması',
  nonAggression: 'Saldırmazlık paktı',
  alliance: 'İttifak',
};

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);

function button(text: string, onClick: () => void, cls = ''): HTMLButtonElement {
  const b = h('button', { text, className: cls });
  b.addEventListener('click', onClick);
  return b;
}

function listOrNone(items: HTMLElement[]): HTMLElement {
  return items.length > 0 ? h('ul', { className: 'clean-list' }, items) : h('p', { className: 'hint', text: 'Yok' });
}

/** Nedenleri, toplamları puanla tutarlı olacak şekilde yuvarlayarak listeler. */
export function reasonItems(reasons: { label: string; amount: number }[]): HTMLElement[] {
  const shown = roundParts(reasons.map((r) => r.amount));
  return reasons.map((r, i) =>
    h('li', { className: 'reason-row' }, [
      h('span', { text: r.label }),
      h('span', { className: `mono ${shown[i] > 0 ? 'pos' : shown[i] < 0 ? 'neg' : ''}`, text: `${shown[i] > 0 ? '+' : ''}${formatScore(shown[i])}` }),
    ]),
  );
}

export function createDiplomacyPanel(handlers: DiplomacyHandlers): {
  el: HTMLElement;
  update(state: GameState, selectedId: string | null): void;
} {
  const el = h('section', { className: 'panel diplomacy-panel' });
  let last: { state: GameState; selectedId: string | null } | null = null;
  let result: { target: string; title: string; value: ProposalResult } | null = null;
  let armsMode: 'buy' | 'export' = 'buy';
  let resultVersion = 0;
  let structure = '';
  let relationText: HTMLElement | null = null;
  let relationFill: HTMLElement | null = null;
  let previewNodes: { type: TreatyType; badge: HTMLElement }[] = [];

  function updateRelationGauge(state: GameState, player: string, target: string): void {
    const rel = getRelation(state, player, target);
    if (relationText) {
      relationText.textContent = `${Math.round(rel)} · ${relationLabel(rel)}`;
      relationText.className = `mono ${rel >= 20 ? 'pos' : rel <= -20 ? 'neg' : ''}`;
    }
    if (relationFill) {
      const pct = ((rel + 100) / 200) * 100;
      const start = Math.min(50, pct);
      const width = Math.abs(pct - 50);
      relationFill.style.left = `${start}%`;
      relationFill.style.width = `${width}%`;
      relationFill.className = `rel-bar-fill ${rel >= 0 ? 'pos' : 'neg'}`;
    }
    for (const p of previewNodes) {
      const ev = evaluateProposal(state, player, target, p.type);
      if (ev.blocked) {
        p.badge.textContent = 'Engelli';
        p.badge.className = 'btn-hint neg';
      } else if (ev.accepted) {
        p.badge.textContent = 'Kabul edilir';
        p.badge.className = 'btn-hint pos';
      } else {
        const gap = Math.ceil(ev.threshold - ev.score);
        p.badge.textContent = `Ret (−${gap})`;
        p.badge.className = 'btn-hint neg';
      }
    }
  }

  function signature(state: GameState, player: string, selectedId: string | null): string {
    const own = (k: string) => k.includes(player);
    const treaties = Object.entries(state.treaties).filter(([k]) => own(k)).map(([k, t]) => `${k}@${t.since}`);
    const sanctions = Object.keys(state.sanctions).filter(own);
    const wars = Object.keys(state.wars).filter(own);
    const canAid = (state.countries[player]?.treasury ?? 0) > 0;
    const armsCd = selectedId
      ? `${state.cooldowns[`arms:${player}>${selectedId}`] ?? 0}:${state.cooldowns[`arms:${selectedId}>${player}`] ?? 0}`
      : '';
    return [selectedId, player, armsMode, resultVersion, canAid, armsCd, ...treaties.sort(), ...sanctions.sort(), ...wars.sort()].join(';');
  }

  function jumpButton(label: string, id: string): HTMLElement {
    if (!handlers.onJumpCountry) return h('span', { text: label });
    const b = h('button', { className: 'link-inline', text: label });
    b.addEventListener('click', () => handlers.onJumpCountry?.(id));
    return b;
  }

  function renderPlayer(state: GameState, player: string): void {
    const name = (id: string) => state.countries[id]?.name ?? id;
    const treaties = Object.values(state.treaties)
      .filter((t) => t.a === player || t.b === player)
      .map((t) => {
        const other = t.a === player ? t.b : t.a;
        return h('li', { className: 'list-row' }, [
          jumpButton(name(other), other),
          h('span', { className: 'hint', text: capitalize(TREATY_NAMES[t.type]) }),
        ]);
      });
    const sanctions = Object.values(state.sanctions)
      .filter((s) => s.by === player || s.target === player)
      .map((s) => {
        const other = s.by === player ? s.target : s.by;
        return h('li', { className: 'list-row' }, [
          jumpButton(name(other), other),
          h('span', { className: 'neg', text: s.by === player ? 'Uyguluyorsun' : 'Sana uygulanıyor' }),
        ]);
      });
    el.replaceChildren(
      h('p', { className: 'hint', text: 'Bir ülkeyle diplomasi veya silah ticareti yürütmek için haritada seç.' }),
      h('h3', { text: `Aktif Anlaşmalar (${treaties.length})` }),
      listOrNone(treaties),
      h('h3', { text: `Yaptırımlar (${sanctions.length})` }),
      listOrNone(sanctions),
    );
  }

  function aidButton(state: GameState, player: string, target: string): HTMLButtonElement {
    const b = button('Mali yardım gönder', () => handlers.onAid(target));
    if ((state.countries[player]?.treasury ?? 0) <= 0) {
      b.disabled = true;
      b.title = 'Hazinen boş: yardım gönderilemez.';
    }
    return b;
  }

  function renderOther(state: GameState, player: string, target: string): void {
    const me = state.countries[player];
    const them = state.countries[target];
    const existing = TYPES.filter((t) => hasTreaty(state, player, target, t));
    const treatyItems = existing.map((t) => {
      const since = state.treaties[treatyKey(t, player, target)].since;
      return h('li', { className: 'list-row' }, [
        h('span', {}, [h('strong', { text: capitalize(TREATY_NAMES[t]) }), h('span', { className: 'hint', text: ` · ${formatDate(since)}` })]),
        button('İptal', () => handlers.onCancel(target, t), 'btn-xs btn-danger-subtle'),
      ]);
    });

    const status: HTMLElement[] = [];
    if (isSanctioning(state, player, target)) status.push(h('p', { className: 'status-note neg', text: 'Bu ülkeye yaptırım uyguluyorsun.' }));
    if (isSanctioning(state, target, player)) status.push(h('p', { className: 'status-note neg', text: 'Bu ülke sana yaptırım uyguluyor.' }));

    previewNodes = [];
    const proposalActions = TYPES.filter((t) => !existing.includes(t)).map((t) => {
      const badge = h('span', { className: 'btn-hint' });
      previewNodes.push({ type: t, badge });
      const b = h('button', { className: 'action-row-btn' }, [h('span', { text: `${PROPOSE_LABELS[t]} öner` }), badge]);
      b.addEventListener('click', () => {
        result = { target, title: capitalize(TREATY_NAMES[t]), value: handlers.onPropose(target, t) };
        resultVersion++;
        if (last) update(last.state, last.selectedId);
      });
      return b;
    });

    const sanctioning = isSanctioning(state, player, target);
    const otherActions = [
      button(sanctioning ? 'Yaptırımı kaldır' : 'Yaptırım uygula', () => handlers.onSanction(target, !sanctioning), sanctioning ? '' : 'btn-danger-subtle'),
      aidButton(state, player, target),
    ];

    // Savunma Sanayii ve Silah Ticareti bölümü
    const buyTab = button(
      'Silah Satın Al',
      () => {
        armsMode = 'buy';
        structure = '';
        if (last) update(last.state, last.selectedId);
      },
      `seg-btn ${armsMode === 'buy' ? 'active' : ''}`,
    );
    const exportTab = button(
      'Silah İhraç Et',
      () => {
        armsMode = 'export';
        structure = '';
        if (last) update(last.state, last.selectedId);
      },
      `seg-btn ${armsMode === 'export' ? 'active' : ''}`,
    );

    const armsButtons = TRADABLE_UNITS.map((unitType) => {
      const pkg = ARMS_PACKAGES[unitType];
      const seller = armsMode === 'buy' ? them : me;
      const price = seller ? armsPackagePrice(seller, unitType, state.customModels) : 0;
      const ev = armsMode === 'buy' ? evaluateArmsBuy(state, player, target, unitType) : evaluateArmsExport(state, player, target, unitType);
      const statusText = ev.blocked
        ? 'Uygun değil'
        : ev.accepted
          ? `${formatMoney(price)} · Kabul`
          : `${formatMoney(price)} · Ret`;
      const b = h('button', { className: 'action-row-btn' }, [
        h('span', { text: pkg.label }),
        h('span', { className: `btn-hint ${ev.accepted ? 'pos' : 'neg'}`, text: statusText }),
      ]);
      b.title = ev.reasons.map((r) => r.label).join(' · ');
      b.addEventListener('click', () => {
        const res = armsMode === 'buy' ? handlers.onBuyArms(target, unitType) : handlers.onExportArms(target, unitType);
        result = {
          target,
          title: `${armsMode === 'buy' ? 'Silah Alımı' : 'Silah İhracatı'} (${UNITS[unitType].short})`,
          value: res,
        };
        resultVersion++;
        if (last) update(last.state, last.selectedId);
      });
      return b;
    });

    const outcome: HTMLElement[] = [];
    if (result && result.target === target) {
      const r = result.value;
      outcome.push(
        h('div', { className: `proposal ${r.accepted ? 'pos' : 'neg'}` }, [
          h('strong', { text: `${result.title}: ${r.accepted ? 'Kabul edildi' : `Reddedildi (${formatScore(r.score)} / ${r.threshold})`}` }),
          h('ul', { className: 'clean-list' }, reasonItems(r.reasons)),
        ]),
      );
    }

    relationText = h('span', { className: 'mono' });
    relationFill = h('div', { className: 'rel-bar-fill' });
    const relationGauge = h('div', { className: 'rel-box' }, [
      h('div', { className: 'rel-head' }, [h('span', { text: 'İkili İlişki' }), relationText]),
      h('div', { className: 'rel-track' }, [h('div', { className: 'rel-zero' }), relationFill]),
    ]);

    el.replaceChildren(
      relationGauge,
      ...status,
      h('h3', { text: 'Mevcut Anlaşmalar' }),
      listOrNone(treatyItems),
      ...(proposalActions.length > 0 ? [h('h3', { text: 'Anlaşma Teklifleri' }), h('div', { className: 'action-stack' }, proposalActions)] : []),
      h('h3', { text: 'Savunma Sanayii ve Silah Ticareti' }),
      h('div', { className: 'seg-group arms-seg' }, [buyTab, exportTab]),
      h('div', { className: 'action-stack' }, armsButtons),
      h('h3', { text: 'Diplomatik Hamleler' }),
      h('div', { className: 'actions' }, otherActions),
      ...((state.countries[player]?.treasury ?? 0) <= 0 ? [h('p', { className: 'hint', text: 'Hazinen boş: yardım gönderilemez.' })] : []),
      ...outcome,
    );
    updateRelationGauge(state, player, target);
  }

  function update(state: GameState, selectedId: string | null): void {
    if (last?.selectedId !== selectedId) result = null;
    last = { state, selectedId };
    const player = state.playerId;
    if (!player) {
      el.replaceChildren();
      structure = '';
      return;
    }
    const isOther = Boolean(selectedId && selectedId !== player && state.countries[selectedId]);
    const sig = signature(state, player, selectedId);
    if (sig !== structure) {
      structure = sig;
      relationText = null;
      relationFill = null;
      previewNodes = [];
      if (isOther) renderOther(state, player, selectedId!);
      else renderPlayer(state, player);
    } else if (isOther) {
      updateRelationGauge(state, player, selectedId!);
    }
  }

  return { el, update };
}
