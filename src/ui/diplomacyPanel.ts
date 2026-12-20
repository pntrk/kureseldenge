import { getRelation, hasTreaty, isSanctioning, relationLabel, treatyKey } from '../sim/diplomacy/relations';
import { TREATY_NAMES, type ProposalResult } from '../sim/diplomacy/treaties';
import type { GameState, TreatyType } from '../sim/types';
import { h } from './dom';
import { formatDate, formatScore, roundParts } from './format';

export interface DiplomacyHandlers {
  onPropose(target: string, type: TreatyType): ProposalResult;
  onCancel(target: string, type: TreatyType): void;
  onSanction(target: string, on: boolean): void;
  onAid(target: string): void;
}

const TYPES: TreatyType[] = ['trade', 'nonAggression', 'alliance'];
const PROPOSE_LABELS: Record<TreatyType, string> = {
  trade: 'Ticaret anlaşması öner',
  nonAggression: 'Saldırmazlık paktı öner',
  alliance: 'İttifak öner',
};

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);

function button(text: string, onClick: () => void): HTMLButtonElement {
  const b = h('button', { text });
  b.addEventListener('click', onClick);
  return b;
}

function listOrNone(items: HTMLElement[]): HTMLElement {
  return items.length > 0 ? h('ul', {}, items) : h('p', { className: 'hint', text: 'Yok' });
}

/** Nedenleri, toplamları puanla tutarlı olacak şekilde yuvarlayarak listeler. */
export function reasonItems(reasons: { label: string; amount: number }[]): HTMLElement[] {
  const shown = roundParts(reasons.map((r) => r.amount));
  return reasons.map((r, i) => h('li', { text: `${r.label} ${shown[i] > 0 ? '+' : ''}${formatScore(shown[i])}` }));
}

export function createDiplomacyPanel(handlers: DiplomacyHandlers): {
  el: HTMLElement;
  update(state: GameState, selectedId: string | null): void;
} {
  const el = h('section', { className: 'panel diplomacy-panel' });
  let last: { state: GameState; selectedId: string | null } | null = null;
  let result: { target: string; type: TreatyType; value: ProposalResult } | null = null;
  let resultVersion = 0;
  let structure = '';
  let relationText: HTMLElement | null = null;

  const relationLine = (state: GameState, player: string, target: string) => {
    const relation = getRelation(state, player, target);
    return `İlişki: ${Math.round(relation)} (${relationLabel(relation)})`;
  };

  /** Düğmeleri yeniden kurmayı gerektiren her şey; ilişki sayısı dahil değil (o yalnızca metin olarak güncellenir). */
  function signature(state: GameState, player: string, selectedId: string | null): string {
    const own = (k: string) => k.includes(player);
    const treaties = Object.entries(state.treaties).filter(([k]) => own(k)).map(([k, t]) => `${k}@${t.since}`);
    const sanctions = Object.keys(state.sanctions).filter(own);
    const canAid = (state.countries[player]?.treasury ?? 0) > 0;
    return [selectedId, player, resultVersion, canAid, ...treaties.sort(), ...sanctions.sort()].join(';');
  }

  function renderPlayer(state: GameState, player: string): void {
    const name = (id: string) => state.countries[id]?.name ?? id;
    const treaties = Object.values(state.treaties)
      .filter((t) => t.a === player || t.b === player)
      .map((t) => h('li', { text: `${name(t.a === player ? t.b : t.a)} — ${TREATY_NAMES[t.type]}` }));
    const sanctions = Object.values(state.sanctions)
      .filter((s) => s.by === player || s.target === player)
      .map((s) => h('li', { text: s.by === player ? `${name(s.target)} (sen uyguluyorsun)` : `${name(s.by)} (sana uyguluyor)` }));
    el.replaceChildren(
      h('h2', { text: 'Diplomasi' }),
      h('p', { className: 'hint', text: 'Bir ülkeyle ilişki kurmak için haritada ona tıkla.' }),
      h('h3', { text: 'Anlaşmaların' }),
      listOrNone(treaties),
      h('h3', { text: 'Yaptırımların' }),
      listOrNone(sanctions),
    );
  }

  function aidButton(state: GameState, player: string, target: string): HTMLButtonElement {
    const b = button('Yardım gönder', () => handlers.onAid(target));
    if ((state.countries[player]?.treasury ?? 0) <= 0) {
      b.disabled = true;
      b.title = 'Hazinen boş: yardım gönderilemez.';
    }
    return b;
  }

  function renderOther(state: GameState, player: string, target: string): void {
    const country = state.countries[target];
    const existing = TYPES.filter((t) => hasTreaty(state, player, target, t));
    const treatyItems = existing.map((t) => {
      const since = state.treaties[treatyKey(t, player, target)].since;
      return h('li', {}, [`${capitalize(TREATY_NAMES[t])} (${formatDate(since)}'den beri) `, button('İptal et', () => handlers.onCancel(target, t))]);
    });
    const status: HTMLElement[] = [];
    if (isSanctioning(state, player, target)) status.push(h('p', { className: 'neg', text: 'Bu ülkeye yaptırım uyguluyorsun.' }));
    if (isSanctioning(state, target, player)) status.push(h('p', { className: 'neg', text: 'Bu ülke sana yaptırım uyguluyor.' }));

    const sanctioning = isSanctioning(state, player, target);
    const actions = [
      ...TYPES.filter((t) => !existing.includes(t)).map((t) =>
        button(PROPOSE_LABELS[t], () => {
          result = { target, type: t, value: handlers.onPropose(target, t) };
          resultVersion++;
          if (last) update(last.state, last.selectedId);
        }),
      ),
      button(sanctioning ? 'Yaptırımı kaldır' : 'Yaptırım uygula', () => handlers.onSanction(target, !sanctioning)),
      aidButton(state, player, target),
    ];

    const outcome: HTMLElement[] = [];
    if (result && result.target === target) {
      const r = result.value;
      outcome.push(
        h('div', { className: `proposal ${r.accepted ? 'pos' : 'neg'}` }, [
          h('strong', { text: `${capitalize(TREATY_NAMES[result.type])}: ${r.accepted ? 'Kabul edildi' : `Reddedildi (puan ${formatScore(r.score)} / gereken ${r.threshold})`}` }),
          h('ul', {}, reasonItems(r.reasons)),
        ]),
      );
    }

    relationText = h('p', { text: relationLine(state, player, target) });
    el.replaceChildren(
      h('h2', { text: country?.name ?? target }),
      relationText,
      ...status,
      h('h3', { text: 'Aranızdaki anlaşmalar' }),
      listOrNone(treatyItems),
      h('div', { className: 'actions' }, actions),
      ...((state.countries[player]?.treasury ?? 0) <= 0 ? [h('p', { className: 'hint', text: 'Hazinen boş: yardım gönderilemez.' })] : []),
      ...outcome,
    );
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
      if (isOther) renderOther(state, player, selectedId!);
      else renderPlayer(state, player);
    } else if (isOther && relationText) {
      relationText.textContent = relationLine(state, player, selectedId!);
    }
  }

  return { el, update };
}
