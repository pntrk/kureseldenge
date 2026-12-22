import { STANCE_DEFS } from '../sim/military/units';
import { warsOf } from '../sim/military/war';
import { nextRedLine } from '../sim/nuclear/standoff';
import type { GameState } from '../sim/types';
import { h } from './dom';
import { formatInt } from './format';
import { THEATER_IMAGES } from './unitVisuals';

export interface WarStripHandlers {
  onOpenWarRoom(enemyId: string): void;
}

interface WarCardRefs {
  enemyId: string;
  el: HTMLButtonElement;
  statusEl: HTMLElement;
  metaEl: HTMLElement;
  fillEl: HTMLElement;
  lineEl: HTMLElement;
  trackEl: HTMLElement;
}

export function createWarStrip(handlers: WarStripHandlers): {
  el: HTMLElement;
  update(state: GameState): void;
} {
  const el = h('div', { className: 'war-strip', role: 'region', 'aria-label': 'Aktif cepheler' });
  el.hidden = true;
  let sig = '';
  let cards: WarCardRefs[] = [];

  return {
    el,
    update(state) {
      const me = state.playerId;
      if (!me || !state.countries[me]) {
        el.hidden = true;
        return;
      }
      const wars = warsOf(state, me).sort((a, b) => a.since - b.since);
      if (wars.length === 0) {
        if (!el.hidden) {
          el.hidden = true;
          el.replaceChildren();
          cards = [];
          sig = '';
        }
        return;
      }
      el.hidden = false;

      const nextSig = wars.map((w) => `${w.attacker}|${w.defender}:${w.kind}`).join(';');
      if (nextSig !== sig) {
        sig = nextSig;
        cards = wars.map((w) => {
          const enemyId = w.attacker === me ? w.defender : w.attacker;
          const enemyName = state.countries[enemyId]?.name ?? enemyId;
          const statusEl = h('span', { className: 'mono war-strip-pct' });
          const metaEl = h('span', { className: 'war-strip-meta mono' });
          const fillEl = h('div', { className: 'war-bar-fill' });
          const lineEl = h('div', { className: 'war-redline' });
          const trackEl = h('div', { className: 'war-track' }, [h('div', { className: 'war-zero' }), fillEl, lineEl]);
          const bgImg = h('img', {
            className: 'war-strip-bg',
            src: w.kind === 'naval' ? THEATER_IMAGES.naval : THEATER_IMAGES.land,
            alt: '',
            referrerpolicy: 'no-referrer',
          });
          bgImg.addEventListener('error', () => {
            bgImg.style.display = 'none';
          });
          const btn = h('button', { className: `war-strip-card is-${w.kind}`, title: `${enemyName} Cephe Harekât Odasını ve canlı savaş sahnesini aç` }, [
            bgImg,
            h('div', { className: 'war-strip-scrim' }),
            h('div', { className: 'war-strip-content' }, [
              h('div', { className: 'war-strip-top' }, [
                h('strong', { className: 'war-strip-name', text: enemyName }),
                statusEl,
              ]),
              trackEl,
              metaEl,
            ]),
          ]);
          btn.addEventListener('click', () => handlers.onOpenWarRoom(enemyId));
          return { enemyId, el: btn, statusEl, metaEl, fillEl, lineEl, trackEl };
        });
        el.replaceChildren(...cards.map((c) => c.el));
      }

      for (const card of cards) {
        const w = wars.find((x) => (x.attacker === me ? x.defender : x.attacker) === card.enemyId);
        if (!w) continue;
        const isAtt = w.attacker === me;
        const adv = isAtt ? w.control : -w.control;
        const delta = (w.lastBreakdown?.dailyDelta ?? 0) * (isAtt ? 1 : -1);
        const arrow = delta > 0.04 ? ' ▲' : delta < -0.04 ? ' ▼' : '';
        const pctLabel = Math.abs(adv) < 0.5 ? 'Dengede' : `%${Math.round(Math.abs(adv))} ${adv > 0 ? 'lehine' : 'aleyhine'}`;
        card.statusEl.textContent = `${pctLabel}${arrow}`;
        card.statusEl.className = `mono war-strip-pct ${adv > 0.5 ? 'pos' : adv < -0.5 ? 'neg' : ''}`;

        const pct = ((adv + 100) / 200) * 100;
        const start = Math.min(50, pct);
        card.fillEl.style.left = `${start}%`;
        card.fillEl.style.width = `${Math.abs(pct - 50)}%`;
        card.fillEl.className = `war-bar-fill ${adv >= 0 ? 'pos' : 'neg'} ${Math.abs(delta) > 0.05 ? 'is-live' : ''}`;

        const red = nextRedLine(state, w, card.enemyId);
        card.lineEl.hidden = red === null;
        if (red !== null) card.lineEl.style.left = `${50 + red / 2}%`;

        const myStance = STANCE_DEFS[isAtt ? w.attackerStance : w.defenderStance].label;
        const days = Math.max(1, state.day - w.since);
        const bd = w.lastBreakdown;
        const dailyLoss = bd ? Math.round(bd.attackerLoss + bd.defenderLoss) : 0;
        const lossPart = dailyLoss >= 10 ? ` · −${formatInt(dailyLoss)}/gün` : '';
        card.metaEl.textContent = `${myStance} · ${days}. gün${lossPart}`;
      }
    },
  };
}
