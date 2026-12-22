import {
  coalitionAgainst,
  computeGarrisonNeeded,
  evaluatePeaceOption,
  PEACE_OPTION_IDS,
  PEACE_OPTIONS,
  threatLevelInfo,
  warScoreFor,
} from '../sim/military/strategy';
import { warKey } from '../sim/military/war';
import { isArmed } from '../sim/nuclear/shield';
import type { GameState, PeaceOptionId } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate, formatInt } from './format';
import { createSceneBanner } from './visualAssets';

export interface PeaceModalHandlers {
  onSettle(enemyId: string, option: PeaceOptionId): void;
  onClose(): void;
}

export function createPeaceModal(
  getState: () => GameState,
  enemyId: string,
  handlers: PeaceModalHandlers,
): { el: HTMLElement; refresh(): void } {
  const titleEl = h('h2');
  const subEl = h('p', { className: 'hint mono' });
  const bodyEl = h('div', { className: 'peace-body' });
  let lastSig = '';

  function render(force = false): void {
    const state = getState();
    const meId = state.playerId;
    const me = meId ? state.countries[meId] : null;
    const enemy = state.countries[enemyId];
    const war = meId ? state.wars[warKey(meId, enemyId)] : undefined;

    if (!me || !enemy || !war) {
      titleEl.textContent = 'Barış Masası';
      subEl.textContent = 'Bu cephedeki çatışma sona erdi.';
      bodyEl.replaceChildren(h('p', { className: 'hint', text: 'Barış antlaşması imzalandı veya savaş sonlandı.' }));
      return;
    }

    const score = Math.round(warScoreFor(state, war, me.id));
    const sig = `${state.day}|${score}|${Math.round(me.threat)}|${Math.round(me.warExhaustion)}`;
    if (!force && sig === lastSig) return;
    lastSig = sig;

    const isAtt = war.attacker === me.id;
    const myLoss = isAtt ? war.attackerCasualties ?? 0 : war.defenderCasualties ?? 0;
    const enLoss = isAtt ? war.defenderCasualties ?? 0 : war.attackerCasualties ?? 0;
    const activeCoalition = coalitionAgainst(state, me.id);
    const garrisonCost = computeGarrisonNeeded(enemy.population, 66, 12, 'balanced');

    titleEl.replaceChildren(
      h('span', { className: 'war-versus-title' }, [
        createCountryFlag(me.id, { size: 'md', name: me.name }),
        h('span', { text: me.name }),
        h('span', { className: 'war-versus-sep mono', text: '—' }),
        createCountryFlag(enemy.id, { size: 'md', name: enemy.name }),
        h('span', { text: `${enemy.name} Barış Masası` }),
      ]),
    );
    subEl.textContent = `Zafer Puanı: %${score} · Başlangıç ${formatDate(war.since)} · Zayiat: Sen −${formatInt(myLoss)} / Düşman −${formatInt(enLoss)}`;

    const scoreFill = h('div', { className: 'peace-score-fill' });
    scoreFill.style.width = `${Math.max(0, Math.min(100, score))}%`;

    const summaryBar = h('div', { className: 'peace-summary' }, [
      h('div', { className: 'peace-summary-head' }, [
        h('span', { text: score >= 100 ? isArmed(state, enemy.id) ? 'Kesin Zafer — Nükleer güç: ilhak ve uydu kapalı' : 'Kesin Zafer — Tüm koşullar açık' : 'Müzakere Gücü (Zafer Puanı)' }),
        h('strong', { className: `mono ${score >= 70 ? 'pos' : score >= 35 ? '' : 'neg'}`, text: `%${score} / %100` }),
      ]),
      h('div', { className: 'peace-score-track' }, [scoreFill]),
      h('p', {
        className: 'hint mono',
        text: `Mevcut Tehdit: ${Math.round(me.threat)} (${threatLevelInfo(me.threat).label})${activeCoalition ? ` · Karşı Koalisyon: ${activeCoalition.members.length} ülke` : ''}`,
      }),
    ]);

    const cards = PEACE_OPTION_IDS.map((optId) => {
      const def = PEACE_OPTIONS[optId];
      const check = evaluatePeaceOption(state, me.id, enemy.id, optId);
      const threatDelta = check.threatGain;
      const projectedThreat = Math.min(100, Math.round((me.threat ?? 0) + threatDelta));

      const metaParts: string[] = [];
      if (optId === 'whitePeace') {
        metaParts.push('Koşulsuz ateşkes · 3 yıl barış');
      } else {
        metaParts.push(`Gereken Zafer: %${def.minScore}`);
      }
      if (optId === 'demilitarize' && isArmed(state, enemy.id)) metaParts.push('nükleer silahını da alır');
      if (threatDelta > 0) {
        metaParts.push(`Tehdit +${threatDelta} → ${projectedThreat}`);
      } else {
        metaParts.push('Tehdit artışı yok');
      }
      if (optId === 'annex') {
        metaParts.push(`Garnizon yükü +${formatInt(garrisonCost)} · Başlangıç direnişi %66`);
      } else if (optId === 'vassal') {
        metaParts.push('Gelir %5 GSYİH haraç · Direniş yok');
      }

      const warnLines: HTMLElement[] = [];
      if (optId === 'annex' && projectedThreat >= 50) {
        warnLines.push(
          h('p', {
            className: 'status-note neg',
            text: 'Uyarı: Tam ilhak uluslararası koalisyon ve toplu yaptırım riskini kritik düzeye çıkarır.',
          }),
        );
      }
      if (!check.available && check.reason) {
        warnLines.push(h('p', { className: 'hint neg', text: check.reason }));
      }

      const signBtn = h('button', {
        className: check.available ? (optId === 'annex' ? 'btn-danger' : 'btn-primary') : 'btn-subtle',
        text: check.available ? 'Antlaşmayı İmzala' : check.barred ? 'Kapalı' : `Yetersiz (%${score}/%${def.minScore})`,
      });
      signBtn.disabled = !check.available;
      signBtn.addEventListener('click', () => {
        handlers.onSettle(enemy.id, optId);
        handlers.onClose();
      });

      return h('div', { className: `peace-option-card ${check.available ? 'is-available' : 'is-locked'}` }, [
        h('div', { className: 'peace-option-head' }, [
          h('div', {}, [
            h('strong', { text: def.label }),
            h('p', { className: 'peace-option-desc', text: def.summary }),
          ]),
          signBtn,
        ]),
        h('p', { className: 'hint mono peace-option-meta', text: metaParts.join(' · ') }),
        ...warnLines,
      ]);
    });

    bodyEl.replaceChildren(summaryBar, h('div', { className: 'peace-option-list' }, cards));
  }

  const closeBtn = h('button', { className: 'btn-subtle', text: 'Kapat' });
  closeBtn.addEventListener('click', handlers.onClose);

  const summitBanner = createSceneBanner({
    scene: 'peace',
    compact: true,
    className: 'modal-scene-banner peace-banner',
    kicker: 'BARIŞ ANTLAŞMASI VE DİPLOMATİK MÜZAKERE',
    rightNode: closeBtn,
  });

  const dialog = h('div', { className: 'dialog dialog-lg peace-dialog' }, [
    summitBanner,
    h('div', { className: 'dialog-head peace-head-compact' }, [h('div', {}, [titleEl, subEl])]),
    bodyEl,
  ]);

  const overlay = h('div', { className: 'overlay' }, [dialog]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) handlers.onClose();
  });

  render(true);
  return { el: overlay, refresh: () => render(false) };
}
