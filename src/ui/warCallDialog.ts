import { difficultyOf } from '../sim/diplomacy/geopolitics';
import type { GameState } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate } from './format';
import { createSceneBanner } from './visualAssets';

const REASON_LABELS = {
  alliance: 'Savunma İttifakı Yükümlülüğü',
  guarantee: 'Bağımsızlık Garantisi Yükümlülüğü',
  bloc: 'Çok Taraflı Savunma Bloğu (Madde 5)',
  vassal: 'Uydu Devlet Koruma Yükümlülüğü',
} as const;

/** Müttefik / garanti / savunma bloğu üyesi saldırıya uğradığında oyuncuya zorunlu karar sunar. */
export function createWarCallDialog(state: GameState, onChoose: (honor: boolean) => void): HTMLElement {
  const call = state.pendingWarCall;
  if (!call) return h('div');

  const name = (id: string) => state.countries[id]?.name ?? id;
  const diff = difficultyOf(state);
  const credHit = Math.round(35 * diff.credibilityPenaltyMult);
  const stabHit = Math.round(6 * diff.backlashMult);
  const suppHit = Math.round(8 * diff.backlashMult);

  const kicker = call.blocName ? `${REASON_LABELS[call.reason]} · ${call.blocName}` : REASON_LABELS[call.reason];

  const banner = createSceneBanner({
    scene: 'crisis',
    compact: true,
    className: 'modal-scene-banner warcall-banner',
    leftNode: createCountryFlag(call.allyId, { size: 'lg', name: name(call.allyId) }),
    kicker: `${formatDate(call.day)} · ${kicker}`,
    title: `Acil Savaş Çağrısı: ${name(call.allyId)} Saldırı Altında`,
  });

  const partiesStrip = h('div', { className: 'warcall-parties' }, [
    h('span', { className: 'flag-inline-row' }, [
      createCountryFlag(call.attackerId, { size: 'sm', name: name(call.attackerId) }),
      h('strong', { className: 'neg', text: name(call.attackerId) }),
    ]),
    h('span', { className: 'mono hint', text: 'SALDIRI →' }),
    h('span', { className: 'flag-inline-row' }, [
      createCountryFlag(call.allyId, { size: 'sm', name: name(call.allyId) }),
      h('strong', { className: 'pos', text: name(call.allyId) }),
    ]),
  ]);

  const honorBtn = h('button', { className: 'btn-primary warcall-choice-btn' }, [
    h('strong', { text: `Çağrıya Uy — ${name(call.attackerId)} ile Savaşa Gir` }),
    h('span', {
      className: 'hint',
      text:
        call.reason === 'bloc'
          ? `Müttefikini korursun · İtibar +8 · Blok sadakati +12 · ${name(call.allyId)} ilişkisi +14`
          : `Müttefikini korursun · İtibar +8 · ${name(call.allyId)} ilişkisi +14 · Savaş yükü üstlenilir`,
    }),
  ]);
  honorBtn.addEventListener('click', () => onChoose(true));

  const refuseBtn = h('button', { className: 'btn-danger-subtle warcall-choice-btn' }, [
    h('strong', { text: 'Çağrıyı Reddet — Savaş Dışı Kal' }),
    h('span', {
      className: 'hint',
      text: `${call.reason === 'bloc' ? 'Savunma bloğundan ayrılırsın' : 'Savunma bağı kopar'} · İtibar −${credHit} · İstikrar −${stabHit} · Halk desteği −${suppHit} · Tüm müttefiklerle ilişki −15`,
    }),
  ]);
  refuseBtn.addEventListener('click', () => onChoose(false));

  return h('div', { className: 'overlay decision warcall-overlay' }, [
    h('div', { className: 'dialog warcall-dialog' }, [
      banner,
      partiesStrip,
      h('p', {
        text: `${name(call.attackerId)}, koruma sözü verdiğin ${name(call.allyId)} ülkesine savaş ilan etti. Savunma taahhüdünü yerine getirip savaşa mı katılacaksın, yoksa müttefikini yalnız bırakıp uluslararası itibar çöküşünü mü göze alacaksın?`,
      }),
      h('div', { className: 'warcall-options' }, [honorBtn, refuseBtn]),
    ]),
  ]);
}
