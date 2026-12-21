import { computeRankings, type HistorySample } from '../game/history';
import { getRelation, hasTreaty, relationLabel } from '../sim/diplomacy/relations';
import { quality, strength } from '../sim/military/forces';
import { topModels } from '../sim/military/models';
import { REGIME_LABELS, RESOURCE_LABELS } from '../sim/identity';
import { DOCTRINES } from '../sim/military/units';
import { isAtWar } from '../sim/military/war';
import { TECH_IDS } from '../sim/tech/catalog';
import { techScore } from '../sim/tech/engine';
import { UNIT_TYPES, type GameState, type ModelBranch } from '../sim/types';
import { h } from './dom';
import { formatDate, formatDecimal, formatInt, formatMoney } from './format';
import { createSparkline } from './sparkline';

export function createCountryPanel(handlers: { onFocusPlayer(): void }): {
  el: HTMLElement;
  update(state: GameState, selectedId: string | null, history: HistorySample[]): void;
} {
  const el = h('section', { className: 'panel country-panel' });

  return {
    el,
    update(state, selectedId, history) {
      const country = selectedId ? (state.countries[selectedId] ?? null) : null;
      if (!country) {
        el.replaceChildren(h('p', { className: 'hint', text: 'İncelemek için haritada bir ülkeye tıkla.' }));
        return;
      }

      const rankings = computeRankings(state);
      const rank = rankings.find((r) => r.id === country.id);
      const player = state.playerId;
      const isPlayer = player === country.id;

      const headerRight: HTMLElement[] = [];
      if (!isPlayer && player && state.countries[player]) {
        const backBtn = h('button', { className: 'btn-subtle btn-xs', text: 'Ülkeme Dön' });
        backBtn.addEventListener('click', () => handlers.onFocusPlayer());
        headerRight.push(backBtn);
      }

      const metaParts: string[] = [];
      if (rank) metaParts.push(`#${rank.powerRank} Güç · #${rank.gdpRank} GSYİH · #${rank.militaryRank} Ordu`);
      metaParts.push(REGIME_LABELS[country.regime]);
      metaParts.push(country.coastal ? 'Deniz kıyısı' : 'Kara ülkesi');
      if (!isPlayer && player && state.countries[player]) {
        const rel = getRelation(state, player, country.id);
        const status = isAtWar(state, player, country.id)
          ? 'Savaşta'
          : hasTreaty(state, player, country.id, 'alliance')
            ? 'Müttefik'
            : hasTreaty(state, player, country.id, 'trade')
              ? 'Ticaret ortağı'
              : relationLabel(rel);
        metaParts.push(`${status} (${Math.round(rel)})`);
      }

      const featured = UNIT_TYPES.filter((u): u is ModelBranch => u !== 'infantry' && (country.forces[u] ?? 0) > 0)
        .map((u) => topModels(country, u, 1, state.customModels)[0])
        .filter((m) => m !== undefined)
        .map((m) => m.name)
        .join(' · ');

      const debtPct = country.gdp > 0 ? Math.round((country.debt / country.gdp) * 100) : 0;
      const rows: [string, string, string?][] = [
        ['GSYİH', formatMoney(country.gdp)],
        ['Nüfus', formatInt(country.population)],
        ['İstikrar', `${formatDecimal(country.stability)} / 100`, country.stability < 35 ? 'neg' : country.stability >= 70 ? 'pos' : ''],
        ['İşsizlik', `%${formatDecimal(country.unemployment)}`, country.unemployment > 15 ? 'neg' : ''],
        ['Borç', `${formatMoney(country.debt)} (%${debtPct})`, debtPct > 100 ? 'neg' : ''],
        ['Asker / Güç', `${formatInt(country.troops)} · ${formatInt(strength(country, state.customModels))} (×${formatDecimal(quality(country))})`],
        ...(featured ? [['Öne çıkan silahlar', featured] as [string, string]] : []),
        ['Teknoloji', `%${Math.round(techScore(country))} · ${country.techs.length}/${TECH_IDS.length}`],
        ['Doktrin', DOCTRINES[country.doctrine].short],
        ['Ana ihracat', country.exports.map((r) => RESOURCE_LABELS[r]).join(' · ')],
        ['Halk desteği', `${formatDecimal(country.support)} / 100`, country.support < 35 ? 'neg' : country.support >= 60 ? 'pos' : ''],
        ...(country.nextElection !== null ? [['Sonraki seçim', formatDate(country.nextElection)] as [string, string]] : []),
      ];

      const trendsBlock: HTMLElement[] = [];
      if (isPlayer && history.length > 0) {
        const gdpVals = [...history.map((s) => s.gdp), country.gdp];
        const treasuryVals = [...history.map((s) => s.treasury), country.treasury];
        const stabVals = [...history.map((s) => s.stability), country.stability];
        trendsBlock.push(
          h('div', { className: 'spark-row' }, [
            createSparkline({ label: 'GSYİH', values: gdpVals, formattedCurrent: formatMoney(country.gdp), strokeColor: '#e5a93c' }),
            createSparkline({ label: 'Hazine', values: treasuryVals, formattedCurrent: formatMoney(country.treasury), strokeColor: '#4caf7d' }),
            createSparkline({ label: 'İstikrar', values: stabVals, formattedCurrent: formatDecimal(country.stability), strokeColor: '#4b94d6' }),
          ]),
        );
      }

      el.replaceChildren(
        h('div', { className: 'country-head' }, [
          h('div', {}, [
            h('h2', { text: country.name }),
            h('p', { className: 'country-meta', text: metaParts.join(' · ') }),
          ]),
          ...headerRight,
        ]),
        h(
          'dl',
          { className: 'stat-grid' },
          rows.map(([k, v, cls]) =>
            h('div', { className: 'stat-cell' }, [
              h('dt', { text: k }),
              h('dd', { className: cls ?? '', text: v }),
            ]),
          ),
        ),
        ...trendsBlock,
      );
    },
  };
}
