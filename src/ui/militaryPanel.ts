import type { ProposalResult } from '../sim/diplomacy/treaties';
import { hasTreaty } from '../sim/diplomacy/relations';
import { deployedTotal, frontKey, isNeighbor, quality, reserve, strength } from '../sim/military/forces';
import { recruitableCount, recruitCost } from '../sim/military/recruit';
import { reasonItems } from './diplomacyPanel';
import { isAtWar, PLAYER_GRACE_DAYS, warKey, warsOf } from '../sim/military/war';
import type { GameState, War } from '../sim/types';
import { h } from './dom';
import { formatDate, formatDecimal, formatInt, formatMoney, formatScore } from './format';

export interface MilitaryHandlers {
  onRecruit(count: number): void;
  onDeploy(target: string, delta: number): void;
  onDeclareWar(target: string): void;
  onPeace(target: string): ProposalResult;
}

const RECRUIT_OPTIONS = [10_000, 50_000, 100_000];
const DEPLOY_STEP = 0.1;

function frontText(war: War, me: string): string {
  const advantage = war.attacker === me ? war.control : -war.control;
  if (Math.abs(advantage) < 0.5) return 'dengede';
  return `%${Math.round(Math.abs(advantage))} ${advantage > 0 ? 'lehine' : 'aleyhine'}`;
}

export function createMilitaryPanel(handlers: MilitaryHandlers): {
  el: HTMLElement;
  update(state: GameState, selectedId: string | null): void;
} {
  const el = h('section', { className: 'panel military-panel' });
  let last: { state: GameState; selectedId: string | null } | null = null;
  let structure = '';
  let confirming = false;
  let result: { target: string; value: ProposalResult } | null = null;
  let resultVersion = 0;
  let refreshers: ((state: GameState) => void)[] = [];

  const live = (make: (state: GameState) => string, tag: 'p' | 'span' = 'span'): HTMLElement => {
    const node = h(tag);
    refreshers.push((state) => (node.textContent = make(state)));
    return node;
  };
  const button = (text: string, onClick: () => void) => {
    const b = h('button', { text });
    b.addEventListener('click', onClick);
    return b;
  };
  const rerender = () => {
    if (last) {
      structure = '';
      update(last.state, last.selectedId);
    }
  };

  function resultBox(target: string): HTMLElement | null {
    if (result?.target !== target) return null;
    const r = result.value;
    return h('div', { className: `proposal ${r.accepted ? 'pos' : 'neg'}` }, [
      h('strong', { text: `Barış: ${r.accepted ? 'Kabul edildi' : `Reddedildi (puan ${formatScore(r.score)} / gereken ${r.threshold})`}` }),
      h('ul', {}, reasonItems(r.reasons)),
    ]);
  }

  function peaceBlock(target: string): HTMLElement[] {
    const box = resultBox(target);
    const propose = button('Barış öner', () => {
      result = { target, value: handlers.onPeace(target) };
      resultVersion++;
      rerender();
    });
    return box ? [propose, box] : [propose];
  }

  function renderPlayer(state: GameState, me: string): void {
    const name = (id: string) => state.countries[id]?.name ?? id;
    const neighbors = (state.neighbors[me] ?? []).filter((n) => state.countries[n]);
    const orders = state.recruitment.filter((r) => r.countryId === me);
    const wars = warsOf(state, me);
    el.replaceChildren(
      h('h2', { text: 'Ordu' }),
      live((s) => (s.day < PLAYER_GRACE_DAYS ? `Barış koruması: yapay zekâ ülkeler sana ${formatDate(PLAYER_GRACE_DAYS)} tarihine kadar savaş ilan edemez.` : ''), 'p'),
      live((s) => {
        const c = s.countries[me];
        return c ? `Asker: ${formatInt(c.troops)} · Kalite: ${formatDecimal(quality(c))} · Güç: ${formatInt(strength(c))}` : '';
      }, 'p'),
      live((s) => `Yedek: ${formatInt(reserve(s, me))} · Cephelerde: ${formatInt(deployedTotal(s, me))}`, 'p'),
      h('h3', { text: 'Asker topla (90 günde gelir)' }),
      h(
        'div',
        { className: 'recruit' },
        RECRUIT_OPTIONS.map((n) =>
          h('div', {}, [button(`+${formatInt(n)}`, () => handlers.onRecruit(n)), live((s) => {
            const c = s.countries[me];
            if (!c) return '';
            const count = recruitableCount(s, me, n);
            if (count === 0) return ' Şu an toplanamaz (nüfus sınırı ya da hazine)';
            const cost = ` Maliyet: ${formatMoney(recruitCost(c, count))}`;
            return count < n ? `${cost} (en fazla ${formatInt(count)} asker)` : cost;
          })]),
        ),
      ),
      orders.length > 0 ? h('ul', {}, orders.map((o) => h('li', { text: `${formatInt(o.count)} asker — varış: ${formatDate(o.arrives)}` }))) : h('p', { className: 'hint', text: 'Bekleyen sipariş yok' }),
      h('h3', { text: 'Cepheler' }),
      neighbors.length > 0
        ? h(
            'ul',
            {},
            neighbors.map((n) => {
              const step = () => Math.round((last?.state.countries[me]?.troops ?? 0) * DEPLOY_STEP);
              return h('li', { className: 'front' }, [
                h('span', { text: `${name(n)}: ` }),
                live((s) => `${formatInt(s.deployments[frontKey(me, n)] ?? 0)} asker`),
                button('+', () => handlers.onDeploy(n, step())),
                button('−', () => handlers.onDeploy(n, -step())),
              ]);
            }),
          )
        : h('p', { className: 'hint', text: 'Kara komşun yok.' }),
      h('h3', { text: 'Savaşlar' }),
      // Savaşı bitiren (kabul edilen) barışın sonucu, savaş listeden çıktıktan sonra da gösterilir.
      ...(result && !isAtWar(state, me, result.target) ? [h('p', { text: `${name(result.target)} ile:` }), resultBox(result.target)!] : []),
      wars.length > 0
        ? h(
            'ul',
            {},
            wars.map((w) => {
              const enemy = w.attacker === me ? w.defender : w.attacker;
              return h('li', {}, [live((s) => `${name(enemy)} — cephe: ${s.wars[warKey(me, enemy)] ? frontText(s.wars[warKey(me, enemy)], me) : '—'} `), ...peaceBlock(enemy)]);
            }),
          )
        : h('p', { className: 'hint', text: 'Yok' }),
    );
  }

  function renderOther(state: GameState, me: string, target: string): void {
    const country = state.countries[target];
    const parts: HTMLElement[] = [
      h('h2', { text: country.name }),
      live((s) => {
        const them = s.countries[target];
        const mine = s.countries[me];
        return them && mine ? `Tahmini güç: ${formatInt(strength(them))} (senin: ${formatInt(strength(mine))})` : '';
      }, 'p'),
    ];
    const settled = !isAtWar(state, me, target) ? resultBox(target) : null;
    if (settled) parts.push(settled);
    if (isAtWar(state, me, target)) {
      parts.push(live((s) => (s.wars[warKey(me, target)] ? `Cephe: ${frontText(s.wars[warKey(me, target)], me)}` : ''), 'p'), ...peaceBlock(target));
    } else if (isNeighbor(state, me, target)) {
      if (hasTreaty(state, me, target, 'nonAggression')) {
        parts.push(h('p', { className: 'hint', text: 'Saldırmazlık paktınız var: bozarsan istikrar −10, herkesle ilişki −10.' }));
      }
      if (confirming) {
        parts.push(
          // "Vazgeç" ilk sırada: savaş düğmesinin yerine gelir, çift tıklama yanlışlıkla savaş ilan ettirmez.
          h('div', { className: 'actions' }, [
            button('Vazgeç', () => {
              confirming = false;
              rerender();
            }),
            button('Emin misin? Evet, savaş ilan et', () => {
              confirming = false;
              handlers.onDeclareWar(target);
              rerender();
            }),
          ]),
        );
      } else {
        parts.push(
          button('Savaş ilan et', () => {
            confirming = true;
            rerender();
          }),
        );
      }
    } else {
      parts.push(h('p', { className: 'hint', text: 'Ortak sınırınız yok; savaş ilan edilemez.' }));
    }
    el.replaceChildren(...parts);
  }

  function signature(state: GameState, me: string, selectedId: string | null): string {
    const wars = Object.keys(state.wars).filter((k) => k.split('|').includes(me)).sort();
    const orders = state.recruitment.filter((r) => r.countryId === me).map((r) => `${r.count}@${r.arrives}`);
    const pact = selectedId ? hasTreaty(state, me, selectedId, 'nonAggression') : false;
    return [selectedId, me, confirming, resultVersion, pact, ...(state.neighbors[me] ?? []), ...wars, ...orders].join(';');
  }

  function update(state: GameState, selectedId: string | null): void {
    if (last?.selectedId !== selectedId) {
      confirming = false;
      result = null;
    }
    last = { state, selectedId };
    const me = state.playerId;
    if (!me || !state.countries[me]) {
      if (structure !== 'gone') el.replaceChildren();
      structure = 'gone';
      refreshers = [];
      return;
    }
    const sig = signature(state, me, selectedId);
    if (sig !== structure) {
      structure = sig;
      refreshers = [];
      if (selectedId && selectedId !== me && state.countries[selectedId]) renderOther(state, me, selectedId);
      else renderPlayer(state, me);
    }
    for (const refresh of refreshers) refresh(state);
  }

  return { el, update };
}
