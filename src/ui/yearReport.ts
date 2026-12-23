import { GRADES, reportTitle, yearReportView } from '../game/yearReport';
import type { GameState, YearReport } from '../sim/types';
import { h, keepFocus } from './dom';
import { createCountryFlag } from './emblems';
import { createIcon } from './icons';

/** Geçen yılın raporu: harf notu, altı gösterge ve dünyada olanlar. Oyun kapatılana dek bekler. */
export function createYearReport(state: GameState, report: YearReport, onClose: () => void): HTMLElement {
  const v = yearReportView(state, report);
  const me = state.countries[state.playerId!];
  const close = h('button', { type: 'button', className: 'btn-primary year-close', text: 'Devam et' });
  close.addEventListener('click', onClose);
  const tiles = v.tiles.map((t) =>
    h('div', { className: `year-tile tone-${t.tone}` }, [createIcon(t.icon), h('strong', { text: t.value }), h('span', { className: 'year-change', text: t.change }), h('small', { text: t.label })]),
  );
  const world = v.world.map((w) => h('li', {}, [createIcon(w.icon), h('span', { className: 'year-flags' }, w.flags.map((f) => createCountryFlag(f.id, { size: 'sm', name: f.name }))), h('span', { text: w.text })]));
  return h('div', { className: 'overlay decision year-overlay' }, [
    h('div', { className: 'dialog year-report', role: 'dialog', 'aria-modal': 'true', 'aria-label': v.title }, [
      h('div', { className: 'year-head' }, [
        h('span', { className: `year-grade tone-${v.tone}`, role: 'img', 'aria-label': `Yılın notu: ${v.grade}`, text: v.grade }),
        h('div', {}, [
          h('span', { className: 'year-title' }, [...(me ? [createCountryFlag(me.id, { size: 'sm', name: me.name })] : []), v.title]),
          h('h2', { text: v.headline }),
          ...(v.note ? [h('p', { className: 'hint', text: v.note })] : []),
        ]),
      ]),
      h('div', { className: 'year-tiles' }, tiles),
      ...(world.length > 0 ? [h('h3', { text: 'Dünyada' }), h('ul', { className: 'clean-list year-world' }, world)] : []),
      close,
    ]),
  ]);
}

/** Karne: biten yılların harf notları, eskiden yeniye. */
export function createReportCard(onOpen: (report: YearReport) => void): { el: HTMLElement; update(state: GameState): void } {
  const list = h('div', { className: 'year-card' });
  const el = h('section', { className: 'year-section' }, [h('h3', { text: 'Karne' }), list]);
  el.hidden = true;
  let shown = '';
  return {
    el,
    update(state) {
      const reports = state.yearbook?.reports ?? [];
      const key = reports.map((r) => r.year + r.grade).join();
      if (key === shown) return;
      shown = key;
      el.hidden = reports.length === 0;
      keepFocus(list, () =>
        list.replaceChildren(
          ...[...reports].reverse().map((r) => {
            const b = h('button', { type: 'button', className: `year-mark tone-${GRADES[r.grade].tone}`, 'data-key': `year-${r.year}`, 'aria-label': `${reportTitle(r)}: not ${r.grade}` }, [h('small', { text: String(r.year) }), h('strong', { text: r.grade })]);
            b.addEventListener('click', () => onOpen(r));
            return b;
          }),
        ),
      );
    },
  };
}
