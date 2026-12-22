import { PERSONALITIES, personalityOf } from '../sim/personality';
import { RECENT_HISTORY_SAMPLES, computeRankings, type HistorySample } from '../game/history';
import { blocsOf } from '../sim/diplomacy/actions';
import { getRelation, hasTreaty, relationLabel } from '../sim/diplomacy/relations';
import { quality, strength } from '../sim/military/forces';
import { topModels } from '../sim/military/models';
import { coalitionAgainst, TERRAIN_DEFS, threatLevelInfo, vassalsOf } from '../sim/military/strategy';
import { REGIME_LABELS, RESOURCE_LABELS } from '../sim/identity';
import { DOCTRINES } from '../sim/military/units';
import { isAtWar } from '../sim/military/war';
import { TECH_IDS } from '../sim/tech/catalog';
import { techScore } from '../sim/tech/engine';
import { UNIT_TYPES, type GameState, type GoodId, type ModelBranch } from '../sim/types';
import { mutualDependency, type GoodNeed } from '../sim/trade/view';
import { h } from './dom';
import { createBlocEmblem, createCountryFlag } from './emblems';
import { formatDate, formatDecimal, formatInt, formatMoney, formatShare } from './format';
import { createSparkline } from './sparkline';
import { createSceneBanner } from './visualAssets';

const GOOD_IN: Record<GoodId, string> = { energy: 'enerjide', food: 'gıdada', industry: 'sanayi ürününde', chips: 'çipte' };
const MIN_TIE = 0.01;

/** Oyuncuyla karşılıklı ihtiyaç: her yönde en yüksek mal; iki yön de %1'in altındaysa satır yok. */
function tradeTie(state: GameState, player: string, other: string): [string, string][] {
  const { aOnB, bOnA } = mutualDependency(state, player, other);
  const side = (who: string, need: GoodNeed | null) => (need && need.need >= MIN_TIE ? [`${who} ${GOOD_IN[need.good]} ${formatShare(need.need)}`] : []);
  const parts = [...side('sen ona', aOnB), ...side('o sana', bOnA)].join(', ');
  return parts ? [['Karşılıklı ihtiyaç', `${parts[0].toLocaleUpperCase('tr')}${parts.slice(1)} bağımlı`]] : [];
}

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
      metaParts.push(TERRAIN_DEFS[country.terrain ?? 'plains'].label);
      metaParts.push(country.coastal ? 'Deniz kıyısı' : 'Kara ülkesi');
      if (country.overlordId && state.countries[country.overlordId]) {
        metaParts.push(`${state.countries[country.overlordId].name} uydusu`);
      }
      if (!isPlayer && player && state.countries[player]) {
        const rel = getRelation(state, player, country.id);
        const status = isAtWar(state, player, country.id)
          ? 'Savaşta'
          : country.overlordId === player
            ? 'Bağlı Uydu'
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
      const threatVal = Math.round(country.threat ?? 0);
      const threatInfo = threatLevelInfo(threatVal);
      const exhVal = Math.round(country.warExhaustion ?? 0);
      const vassals = vassalsOf(state, country.id);
      const coalition = coalitionAgainst(state, country.id);
      const demilUntil = country.demilitarizedUntil ?? 0;

      const countryBlocs = blocsOf(state, country.id);
      const rows: [string, string, string?][] = [
        ['GSYİH', formatMoney(country.gdp)],
        ['Nüfus', formatInt(country.population)],
        ['İstikrar', `${formatDecimal(country.stability)} / 100`, country.stability < 35 ? 'neg' : country.stability >= 70 ? 'pos' : ''],
        ['İşsizlik', `%${formatDecimal(country.unemployment)}`, country.unemployment > 15 ? 'neg' : ''],
        ['Borç', `${formatMoney(country.debt)} (%${debtPct})`, debtPct > 100 ? 'neg' : ''],
        ['Asker / Güç', `${formatInt(country.troops)} · ${formatInt(strength(country, state.customModels))} (×${formatDecimal(quality(country))})`],
        ...(featured ? [['Öne çıkan silahlar', featured] as [string, string]] : []),
        ['Teknoloji', `%${Math.round(techScore(country))} · ${country.techs.length}/${TECH_IDS.length}`],
        ['Doktrin / Arazi', `${DOCTRINES[country.doctrine].short} · ${TERRAIN_DEFS[country.terrain ?? 'plains'].label}`],
        ...(!isPlayer && state.personalities ? [['Tutum', PERSONALITIES[personalityOf(state, country.id)].name] as [string, string]] : []),
        ...(!isPlayer && player ? tradeTie(state, player, country.id) : []),
        ['Ana ihracat', country.exports.map((r) => RESOURCE_LABELS[r]).join(' · ')],
        ...(countryBlocs.length > 0 ? [['Bölgesel blok', countryBlocs.map((b) => b.short).join(' · '), 'pos'] as [string, string, string]] : []),
        ['Halk desteği', `${formatDecimal(country.support)} / 100`, country.support < 35 ? 'neg' : country.support >= 60 ? 'pos' : ''],
        ...(threatVal >= 5 ? [['Tehdit puanı', `${threatVal} · ${threatInfo.label}`, threatInfo.tone === 'neg' ? 'neg' : ''] as [string, string, string]] : []),
        ...(exhVal >= 5 ? [['Savaş yorgunluğu', `%${exhVal}`, exhVal >= 30 ? 'neg' : ''] as [string, string, string]] : []),
        ...(vassals.length > 0 ? [['Bağlı uydular', `${vassals.length} devlet`, 'pos'] as [string, string, string]] : []),
        ...(coalition ? [['Karşı koalisyon', `${coalition.members.length} ülke`, 'neg'] as [string, string, string]] : []),
        ...(demilUntil > state.day ? [['Silahsızlandırma', `${formatDate(demilUntil)} tarihine dek`, 'neg'] as [string, string, string]] : []),
        ...(country.nextElection !== null ? [['Sonraki seçim', formatDate(country.nextElection)] as [string, string]] : []),
      ];

      const trendsBlock: HTMLElement[] = [];
      if (isPlayer && history.length > 0) {
        const lastYear = history.slice(-RECENT_HISTORY_SAMPLES); // kıvılcım grafikleri son yılı gösterir; uzun dönem Hedefler penceresinde
        const gdpVals = [...lastYear.map((s) => s.gdp), country.gdp];
        const treasuryVals = [...lastYear.map((s) => s.treasury), country.treasury];
        const stabVals = [...lastYear.map((s) => s.stability), country.stability];
        trendsBlock.push(
          h('div', { className: 'spark-row' }, [
            createSparkline({ label: 'GSYİH', values: gdpVals, formattedCurrent: formatMoney(country.gdp), strokeColor: '#e5a93c' }),
            createSparkline({ label: 'Hazine', values: treasuryVals, formattedCurrent: formatMoney(country.treasury), strokeColor: '#4caf7d' }),
            createSparkline({ label: 'İstikrar', values: stabVals, formattedCurrent: formatDecimal(country.stability), strokeColor: '#4b94d6' }),
          ]),
        );
      }

      const blocBadges =
        countryBlocs.length > 0
          ? [
              h(
                'div',
                { className: 'country-bloc-strip' },
                countryBlocs.map((b) =>
                  h('span', { className: 'country-bloc-chip', title: b.name }, [
                    createBlocEmblem(b.kind, 'sm'),
                    h('span', { text: b.short }),
                  ]),
                ),
              ),
            ]
          : [];

      const headerBanner = createSceneBanner({
        scene: 'briefing',
        compact: true,
        className: 'country-banner',
        leftNode: createCountryFlag(country.id, { size: 'lg', name: country.name }),
        title: country.name,
        subtitle: metaParts.join(' · '),
        rightNode: headerRight.length > 0 ? h('div', { className: 'country-banner-actions' }, headerRight) : undefined,
      });

      el.replaceChildren(
        headerBanner,
        ...blocBadges,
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
