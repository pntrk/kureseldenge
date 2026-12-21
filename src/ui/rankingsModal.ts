import { computeRankings, sortRankings, type RankingMetric } from '../game/history';
import type { GameState } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDecimal, formatInt, formatMoney, normalizeSearch } from './format';

const METRICS: { id: RankingMetric; label: string }[] = [
  { id: 'power', label: 'Toplam Güç' },
  { id: 'gdp', label: 'GSYİH' },
  { id: 'military', label: 'Askeri Güç' },
  { id: 'population', label: 'Nüfus' },
  { id: 'stability', label: 'İstikrar' },
];

export function createRankingsModal(
  state: GameState,
  handlers: {
    onSelectCountry(id: string): void;
    onClose(): void;
  },
): HTMLElement {
  const allRanked = computeRankings(state);
  let metric: RankingMetric = 'power';
  let query = '';

  const search = h('input', {
    type: 'search',
    className: 'modal-search',
    placeholder: 'Sıralamada ülke ara…',
    'aria-label': 'Sıralamada ülke ara',
  });

  const metricButtons = METRICS.map((m) => {
    const b = h('button', { className: 'seg-btn', text: m.label });
    b.addEventListener('click', () => {
      metric = m.id;
      renderBody();
    });
    return { id: m.id, el: b };
  });

  const tbody = h('tbody');

  function renderBody(): void {
    for (const b of metricButtons) b.el.classList.toggle('active', b.id === metric);
    const q = normalizeSearch(query.trim());
    const sorted = sortRankings(allRanked, metric).filter((r) => !q || normalizeSearch(r.country.name).includes(q));
    if (sorted.length === 0) {
      tbody.replaceChildren(h('tr', {}, [h('td', { colspan: '6', className: 'table-empty', text: 'Eşleşen ülke bulunamadı.' })]));
      return;
    }
    tbody.replaceChildren(
      ...sorted.map((r) => {
        const rankNum =
          metric === 'gdp'
            ? r.gdpRank
            : metric === 'military'
              ? r.militaryRank
              : metric === 'population'
                ? r.populationRank
                : metric === 'stability'
                  ? r.stabilityRank
                  : r.powerRank;
        const isMe = r.id === state.playerId;
        const tr = h('tr', { className: isMe ? 'is-player' : '' }, [
          h('td', { className: 'mono num', text: `#${rankNum}` }),
          h('td', { className: 'rank-name' }, [
            h('span', { className: 'flag-inline-row' }, [
              createCountryFlag(r.id, { size: 'xs', name: r.country.name }),
              h('span', { text: isMe ? `${r.country.name} (Sen)` : r.country.name }),
            ]),
          ]),
          h('td', { className: 'mono num', text: formatMoney(r.country.gdp) }),
          h('td', { className: 'mono num', text: formatInt(r.militaryStrength) }),
          h('td', { className: 'mono num', text: formatInt(r.country.population) }),
          h('td', {
            className: `mono num ${r.country.stability < 35 ? 'neg' : r.country.stability >= 70 ? 'pos' : ''}`,
            text: formatDecimal(r.country.stability),
          }),
        ]);
        tr.addEventListener('click', () => {
          handlers.onClose();
          handlers.onSelectCountry(r.id);
        });
        return tr;
      }),
    );
  }

  search.addEventListener('input', () => {
    query = search.value;
    renderBody();
  });

  const closeBtn = h('button', { className: 'btn-subtle', text: 'Kapat' });
  closeBtn.addEventListener('click', handlers.onClose);

  const playerRank = allRanked.find((r) => r.id === state.playerId);
  const subtitle = playerRank
    ? `${playerRank.country.name}: #${playerRank.powerRank} Genel Güç · #${playerRank.gdpRank} GSYİH · #${playerRank.militaryRank} Ordu`
    : `${allRanked.length} aktif devlet`;

  const dialog = h('div', { className: 'dialog dialog-wide rankings-dialog' }, [
    h('div', { className: 'dialog-head' }, [
      h('div', {}, [h('h2', { text: 'Küresel Güç Sıralaması' }), h('p', { className: 'hint', text: subtitle })]),
      closeBtn,
    ]),
    h('div', { className: 'rankings-toolbar' }, [
      h('div', { className: 'seg-group' }, metricButtons.map((b) => b.el)),
      search,
    ]),
    h('div', { className: 'table-scroll' }, [
      h('table', { className: 'data-table' }, [
        h('thead', {}, [
          h('tr', {}, [
            h('th', { className: 'num', text: 'Sıra' }),
            h('th', { text: 'Ülke' }),
            h('th', { className: 'num', text: 'GSYİH' }),
            h('th', { className: 'num', text: 'Askeri Güç' }),
            h('th', { className: 'num', text: 'Nüfus' }),
            h('th', { className: 'num', text: 'İstikrar' }),
          ]),
        ]),
        tbody,
      ]),
    ]),
  ]);

  const overlay = h('div', { className: 'overlay' }, [dialog]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) handlers.onClose();
  });

  renderBody();
  return overlay;
}
