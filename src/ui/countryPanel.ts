import { financeRows } from '../game/finance';
import { PERSONALITIES, personalityOf } from '../sim/personality';
import { RECENT_HISTORY_SAMPLES, computeRankings, type HistorySample } from '../game/history';
import { countryBars, type PowerBar } from '../game/indicators';
import { blocsOf } from '../sim/diplomacy/actions';
import { analyzeDiplomaticAction, difficultyOf, nationalInterestProfile } from '../sim/diplomacy/geopolitics';
import { getRelation, hasTreaty, isGuaranteeing, isSanctioning, relationLabel, treatyKey } from '../sim/diplomacy/relations';
import { ALL_TREATY_TYPES, TREATY_SPECS } from '../sim/diplomacy/treaties';
import { holdsElections } from '../sim/elections/engine';
import { quality, strength } from '../sim/military/forces';
import { topModels } from '../sim/military/models';
import { coalitionAgainst, TERRAIN_DEFS, threatLevelInfo, truceUntil, vassalsOf } from '../sim/military/strategy';
import { REGIME_LABELS, RESOURCE_LABELS } from '../sim/identity';
import { DOCTRINES, UNITS } from '../sim/military/units';
import { isAtWar } from '../sim/military/war';
import { TECH_MAX } from '../sim/tech/catalog';
import { techScore } from '../sim/tech/engine';
import { UNIT_TYPES, type GameState, type GoodId, type ModelBranch } from '../sim/types';
import { mutualDependency, type GoodNeed } from '../sim/trade/view';
import { h } from './dom';
import { createBlocEmblem } from './emblems';
import { formatDate, formatDecimal, formatInt, formatMoney, formatShare, sinceText } from './format';
import { createSegmentBar } from './gauges';
import { createSparkline } from './sparkline';
import { createUnitVisual } from './unitVisuals';

const GOOD_IN: Record<GoodId, string> = { energy: 'enerjide', food: 'gıdada', industry: 'sanayi ürününde', chips: 'çipte' };
const MIN_TIE = 0.01;

/** Oyuncuyla karşılıklı ihtiyaç: her yönde en yüksek mal; iki yön de %1'in altındaysa satır yok. */
function tradeTie(state: GameState, player: string, other: string): [string, string][] {
  const { aOnB, bOnA } = mutualDependency(state, player, other);
  const side = (who: string, need: GoodNeed | null) => (need && need.need >= MIN_TIE ? [`${who} ${GOOD_IN[need.good]} ${formatShare(need.need)}`] : []);
  const parts = [...side('sen ona', aOnB), ...side('o sana', bOnA)].join(', ');
  return parts ? [['Karşılıklı ihtiyaç', `${parts[0].toLocaleUpperCase('tr')}${parts.slice(1)} bağımlı`]] : [];
}

type Row = [string, string, string?];

/** Oyuncuyla aradaki bağlar: garanti, ateşkes, yaptırım, koalisyon ve imzalı anlaşmalar. */
function tieRows(state: GameState, player: string, id: string): Row[] {
  const rows: Row[] = [];
  const guard = [isGuaranteeing(state, player, id) && 'Sen koruyorsun', isGuaranteeing(state, id, player) && 'Seni koruyor'].filter(Boolean);
  if (guard.length > 0) rows.push(['Garanti', guard.join(' · '), 'pos']);
  const truce = truceUntil(state, player, id);
  if (truce > state.day) rows.push(['Ateşkes', `${formatDate(truce)} tarihine dek`]);
  const sanctions = [isSanctioning(state, player, id) && 'Sen uyguluyorsun', isSanctioning(state, id, player) && 'Sana uyguluyor'].filter(Boolean);
  if (sanctions.length > 0) rows.push(['Yaptırım', sanctions.join(' · '), 'neg']);
  if (coalitionAgainst(state, player)?.members.includes(id)) rows.push(['Koalisyon', 'Sana karşı', 'neg']);
  const punishers = analyzeDiplomaticAction(state, player, id, 'trade').secondarySanctioners;
  if (punishers.length > 0) rows.push(['Yaptırım riski', `${punishers.map((x) => x.name).join(', ')} ticareti cezalandırır`, 'neg']);
  for (const type of ALL_TREATY_TYPES) {
    if (hasTreaty(state, player, id, type)) rows.push([TREATY_SPECS[type].label, sinceText(state.treaties[treatyKey(type, player, id)].since, formatDate), 'pos']);
  }
  return rows;
}

function unitComparison(state: GameState, player: string, id: string): HTMLElement {
  const [mine, theirs] = [state.countries[player], state.countries[id]];
  return h('div', { className: 'unit-compare' }, [
    h('div', { className: 'unit-compare-head' }, [h('span', { text: 'Birlikler' }), h('span', { text: 'Sen' }), h('span', { text: 'O' })]),
    ...UNIT_TYPES.map((u) =>
      h('div', { className: 'unit-compare-row' }, [
        h('span', { className: 'unit-inline-label' }, [createUnitVisual(u, { variant: 'mini' }), h('span', { text: UNITS[u].short })]),
        h('span', { className: 'mono', text: formatInt(Math.floor(mine.forces[u])) }),
        h('span', { className: 'mono', text: formatInt(Math.floor(theirs.forces[u])) }),
      ]),
    ),
  ]);
}

/** Ülke kartının "Ayrıntı" bölümü: sayısal satırlar, bloklar ve son yılın çizgileri; başka ülkede güç çubukları, birlikler ve aradaki bağlar. */
export function createCountryPanel(): {
  el: HTMLElement;
  update(state: GameState, id: string, history: HistorySample[]): void;
} {
  const el = h('section', { className: 'panel country-panel' });
  const bars = new Map<PowerBar['id'], ReturnType<typeof createSegmentBar>>();
  const barsOf = (state: GameState, id: string) =>
    countryBars(state, id).map((b) => {
      let bar = bars.get(b.id);
      if (!bar) bars.set(b.id, (bar = createSegmentBar(b.icon, b.label)));
      bar.update(b);
      return bar.el;
    });

  return {
    el,
    update(state, id, history) {
      const country = state.countries[id];
      if (!country) return;

      const rank = computeRankings(state).find((r) => r.id === id);
      const player = state.playerId;
      const isPlayer = player === country.id;

      const versus = !isPlayer && state.countries[player ?? ''] ? player : null;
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
      const profile = nationalInterestProfile(state, id);
      metaParts.push(profile.axisLabel, profile.energyLabel);
      if (isPlayer) metaParts.push(`Zorluk: ${difficultyOf(state).label}`);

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
      const rows: Row[] = [
        ...(versus ? tieRows(state, versus, id) : []),
        ['GSYİH', formatMoney(country.gdp)],
        ['Nüfus', formatInt(country.population)],
        ['İstikrar', `${formatDecimal(country.stability)} / 100`, country.stability < 35 ? 'neg' : country.stability >= 70 ? 'pos' : ''],
        ['İşsizlik', `%${formatDecimal(country.unemployment)}`, country.unemployment > 15 ? 'neg' : ''],
        ['Borç', `${formatMoney(country.debt)} (%${debtPct})`, debtPct > 100 ? 'neg' : ''],
        ...financeRows(state, country.id),
        ['Asker / Güç', `${formatInt(country.troops)} · ${formatInt(strength(country, state.customModels))} (×${formatDecimal(quality(country))})`],
        ...(featured ? [['Öne çıkan silahlar', featured] as [string, string]] : []),
        ['Teknoloji', `%${Math.round(techScore(country))} · ${country.techs.length}/${TECH_MAX}`],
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
        ...(country.nextElection !== null ? [['Sonraki seçim', holdsElections(state, country.id) ? formatDate(country.nextElection) : 'savaş bitince'] as [string, string]] : []),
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

      el.replaceChildren(
        h('p', { className: 'country-meta', text: metaParts.join(' · ') }),
        ...(versus ? [h('div', { className: 'card-bars' }, barsOf(state, id))] : []),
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
        ...(versus ? [unitComparison(state, versus, id)] : []),
        ...trendsBlock,
      );
    },
  };
}
