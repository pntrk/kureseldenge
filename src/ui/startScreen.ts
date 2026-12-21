import { geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import type { SaveRecord } from '../game/storage';
import type { MapCountry } from '../map/geo';
import { DIFFICULTY_IDS, DIFFICULTY_PROFILES } from '../sim/diplomacy/geopolitics';
import { quality, strength } from '../sim/military/forces';
import { DOCTRINES, UNITS } from '../sim/military/units';
import { TECH_IDS } from '../sim/tech/catalog';
import { techScore } from '../sim/tech/engine';
import { UNIT_TYPES, type Country, type DifficultyId } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate, formatDecimal, formatInt, formatMoney, normalizeSearch } from './format';
import { createSceneBanner } from './visualAssets';

type SortKey = 'gdp' | 'military' | 'population' | 'name';

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'gdp', label: 'GSYİH' },
  { key: 'military', label: 'Ordu Gücü' },
  { key: 'population', label: 'Nüfus' },
  { key: 'name', label: 'Alfabetik' },
];

const SVG_NS = 'http://www.w3.org/2000/svg';
const SPHERE: GeoPermissibleObjects = { type: 'Sphere' };

function createPreviewMap(map: MapCountry[]): { el: SVGSVGElement; highlight(id: string): void } {
  const w = 520;
  const hPx = 260;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${hPx}`);
  svg.setAttribute('class', 'start-map-svg');
  svg.setAttribute('aria-hidden', 'true');

  const projection = geoNaturalEarth1().fitExtent(
    [
      [8, 8],
      [w - 8, hPx - 8],
    ],
    SPHERE,
  );
  const pathGen = geoPath(projection);

  const ocean = document.createElementNS(SVG_NS, 'path');
  ocean.setAttribute('d', pathGen(SPHERE) ?? '');
  ocean.setAttribute('class', 'start-map-ocean');
  svg.appendChild(ocean);

  const byId = new Map<string, SVGPathElement[]>();
  for (const m of map) {
    const d = pathGen(m.feature);
    if (!d) continue;
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('class', m.countryId ? 'start-map-land' : 'start-map-unplayable');
    svg.appendChild(p);
    if (m.countryId) {
      const arr = byId.get(m.countryId) ?? [];
      arr.push(p);
      byId.set(m.countryId, arr);
    }
  }

  let activeId: string | null = null;
  return {
    el: svg,
    highlight(id: string) {
      if (activeId) {
        for (const p of byId.get(activeId) ?? []) p.classList.remove('active');
      }
      activeId = id;
      for (const p of byId.get(id) ?? []) {
        p.classList.add('active');
        svg.appendChild(p); // seçili ülkeyi üst katmana al
      }
    },
  };
}

export interface StartScreenOptions {
  countries: Country[];
  neighbors: Record<string, string[]>;
  mapFeatures: MapCountry[];
  latestSave: SaveRecord | null;
  onStart(id: string, difficulty?: DifficultyId): void;
  onResumeSave(save: SaveRecord): void;
  onOpenSaves(): void;
  onSources(): void;
  onSettings?(): void;
}

export function createStartScreen(opts: StartScreenOptions): HTMLElement {
  const { countries, neighbors, mapFeatures, latestSave } = opts;
  const byId = new Map(countries.map((c) => [c.id, c]));

  // Küresel sıralamaları önceden hesapla
  const gdpRanks = new Map<string, number>();
  [...countries].sort((a, b) => b.gdp - a.gdp).forEach((c, i) => gdpRanks.set(c.id, i + 1));
  const milRanks = new Map<string, number>();
  [...countries].sort((a, b) => strength(b) - strength(a)).forEach((c, i) => milRanks.set(c.id, i + 1));
  const popRanks = new Map<string, number>();
  [...countries].sort((a, b) => b.population - a.population).forEach((c, i) => popRanks.set(c.id, i + 1));

  let sortKey: SortKey = 'gdp';
  let query = '';
  let difficulty: DifficultyId = 'realistic';
  let focusedId = byId.has('TUR') ? 'TUR' : [...countries].sort((a, b) => b.gdp - a.gdp)[0]?.id ?? '';

  const previewMap = createPreviewMap(mapFeatures);
  // Telefonda seçim özeti alttan açılan bir sayfadır: listeden seçim açar, "Kapat" kapatır. Masaüstünde etkisi yok.
  const shell = h('section', { className: 'start-shell' });
  const openBriefing = () => shell.classList.add('briefing-open');
  const closeBtn = h('button', { className: 'briefing-close btn-subtle', text: 'Kapat', 'aria-label': 'Ülke özetini kapat' });
  closeBtn.addEventListener('click', () => shell.classList.remove('briefing-open'));
  const briefingEl = h('div', { className: 'start-briefing-body' });

  const searchInput = h('input', {
    type: 'search',
    className: 'start-search',
    placeholder: 'Ülke adı ara…',
    'aria-label': 'Ülke ara',
  });

  const sortButtons = SORT_OPTIONS.map((opt) => {
    const b = h('button', { className: 'seg-btn', text: opt.label });
    b.addEventListener('click', () => {
      sortKey = opt.key;
      renderList();
    });
    return { key: opt.key, el: b };
  });

  const listEl = h('ul', { className: 'start-country-list' });

  function sortedFiltered(): Country[] {
    const q = normalizeSearch(query.trim());
    const filtered = q ? countries.filter((c) => normalizeSearch(c.name).includes(q)) : [...countries];
    filtered.sort((a, b) => {
      if (sortKey === 'gdp') return b.gdp - a.gdp;
      if (sortKey === 'military') return strength(b) - strength(a);
      if (sortKey === 'population') return b.population - a.population;
      return a.name.localeCompare(b.name, 'tr');
    });
    return filtered;
  }

  function renderBriefing(): void {
    const c = byId.get(focusedId);
    if (!c) {
      briefingEl.replaceChildren(h('p', { className: 'hint', text: 'İncelemek için soldan bir ülke seçin.' }));
      return;
    }
    previewMap.highlight(c.id);
    const nbIds = (neighbors[c.id] ?? []).filter((n) => byId.has(n));
    const nbNames = nbIds.slice(0, 8).map((n) => byId.get(n)!.name);
    const moreNb = nbIds.length > 8 ? ` +${nbIds.length - 8} diğer` : '';
    const debtRatio = c.gdp > 0 ? (c.debt / c.gdp) * 100 : 0;

    const startBtn = h('button', { className: 'btn-primary start-cta', text: `${c.name} Yönetimini Devral` });
    startBtn.addEventListener('click', () => opts.onStart(c.id, difficulty));

    const diffButtons = DIFFICULTY_IDS.map((did) => {
      const prof = DIFFICULTY_PROFILES[did];
      const b = h('button', {
        className: `seg-btn ${difficulty === did ? 'active' : ''}`,
        text: prof.label,
        title: prof.summary,
      });
      b.addEventListener('click', () => {
        difficulty = did;
        renderBriefing();
      });
      return b;
    });
    const diffBox = h('div', { className: 'briefing-difficulty' }, [
      h('div', { className: 'briefing-diff-head' }, [
        h('span', { className: 'briefing-nb-label', text: 'Küresel Zorluk ve Siyasi Denge' }),
        h('div', { className: 'seg-group', role: 'group', 'aria-label': 'Zorluk seviyesi' }, diffButtons),
      ]),
      h('p', { className: 'hint briefing-diff-desc', text: DIFFICULTY_PROFILES[difficulty].summary }),
    ]);

    const geoSummary =
      nbIds.length > 0
        ? `${nbIds.length} komşu · ${c.coastal ? 'Deniz kıyısı' : 'Kara ülkesi'}`
        : c.coastal
          ? 'Ada / Deniz ülkesi'
          : 'Kara sınırı yok';
    const forceLine = UNIT_TYPES.map((u) =>
      u === 'navy' && !c.coastal ? `${UNITS[u].short} —` : `${UNITS[u].short} ${formatInt(Math.floor(c.forces[u]))}`,
    ).join(' · ');

    briefingEl.replaceChildren(
      h('div', { className: 'briefing-header' }, [
        h('div', { className: 'briefing-title-row' }, [
          createCountryFlag(c.id, { size: 'lg', name: c.name }),
          h('div', { className: 'briefing-title-copy' }, [
            h('h2', { text: c.name }),
            h('p', {
              className: 'briefing-ranks',
              text: `#${gdpRanks.get(c.id)} GSYİH · #${milRanks.get(c.id)} Ordu · #${popRanks.get(c.id)} Nüfus · ${DOCTRINES[c.doctrine].short}`,
            }),
          ]),
        ]),
      ]),
      h('dl', { className: 'briefing-grid' }, [
        h('div', {}, [h('dt', { text: 'Yıllık GSYİH' }), h('dd', { text: formatMoney(c.gdp) })]),
        h('div', {}, [h('dt', { text: 'Nüfus' }), h('dd', { text: formatInt(c.population) })]),
        h('div', {}, [h('dt', { text: 'Askeri Güç' }), h('dd', { text: formatInt(strength(c)) })]),
        h('div', {}, [h('dt', { text: 'Ordu / Kalite' }), h('dd', { text: `${formatInt(c.troops)} · ×${formatDecimal(quality(c))}` })]),
        h('div', {}, [h('dt', { text: 'Teknoloji (Ar-Ge)' }), h('dd', { text: `%${Math.round(techScore(c))} (${c.techs.length}/${TECH_IDS.length})` })]),
        h('div', {}, [h('dt', { text: 'İstikrar' }), h('dd', { text: `${formatDecimal(c.stability)} / 100` })]),
        h('div', {}, [h('dt', { text: 'Kamu Borcu' }), h('dd', { text: `${formatMoney(c.debt)} (%${Math.round(debtRatio)})` })]),
        h('div', {}, [h('dt', { text: 'Coğrafya' }), h('dd', { text: geoSummary })]),
      ]),
      h('div', { className: 'briefing-neighbors' }, [
        h('span', { className: 'briefing-nb-label', text: 'Kuvvet Yapısı: ' }),
        h('span', { className: 'briefing-nb-list mono', text: forceLine }),
      ]),
      h('div', { className: 'briefing-neighbors' }, [
        h('span', { className: 'briefing-nb-label', text: 'Komşular: ' }),
        h('span', { className: 'briefing-nb-list', text: nbNames.length > 0 ? `${nbNames.join(', ')}${moreNb}` : 'Kara komşusu yok' }),
      ]),
      diffBox,
      h('div', { className: 'briefing-actions' }, [startBtn]),
    );
  }

  function renderList(): void {
    for (const b of sortButtons) b.el.classList.toggle('active', b.key === sortKey);
    const items = sortedFiltered();
    if (items.length === 0) {
      listEl.replaceChildren(h('li', { className: 'start-list-empty', text: 'Aramanızla eşleşen ülke bulunamadı.' }));
      return;
    }
    listEl.replaceChildren(
      ...items.map((c, idx) => {
        const secondary =
          sortKey === 'military'
            ? `Güç ${formatInt(strength(c))}`
            : sortKey === 'population'
              ? `${formatInt(c.population)} kişi`
              : formatMoney(c.gdp);
        const li = h('li', { className: c.id === focusedId ? 'selected' : '' }, [
          h('span', { className: 'start-row-rank', text: `${idx + 1}` }),
          h('span', { className: 'start-row-identity' }, [
            createCountryFlag(c.id, { size: 'xs', name: c.name }),
            h('strong', { className: 'start-row-name', text: c.name }),
          ]),
          h('span', { className: 'start-row-stat', text: secondary }),
        ]);
        li.tabIndex = 0;
        li.addEventListener('click', () => {
          focusedId = c.id;
          renderList();
          renderBriefing();
          openBriefing();
        });
        li.addEventListener('dblclick', () => opts.onStart(c.id, difficulty));
        li.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            if (focusedId === c.id) opts.onStart(c.id, difficulty);
            else {
              focusedId = c.id;
              renderList();
              renderBriefing();
              openBriefing();
            }
          }
        });
        return li;
      }),
    );
  }

  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    const filtered = sortedFiltered();
    if (filtered.length > 0 && !filtered.some((c) => c.id === focusedId)) {
      focusedId = filtered[0].id;
      renderBriefing();
    }
    renderList();
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && focusedId) {
      e.preventDefault();
      opts.onStart(focusedId, difficulty);
    }
  });

  const resumeStrip: HTMLElement[] = [];
  if (latestSave) {
    const resumeBtn = h('button', { className: 'btn-primary', text: 'Devam Et' });
    resumeBtn.addEventListener('click', () => opts.onResumeSave(latestSave));
    const manageBtn = h('button', { text: 'Tüm Kayıtlar' });
    manageBtn.addEventListener('click', () => opts.onOpenSaves());
    resumeStrip.push(
      h('div', { className: 'start-resume' }, [
        h('div', { className: 'start-resume-info' }, [
          h('strong', { text: `Son Kayıt: ${latestSave.summary.playerName}` }),
          h('span', {
            className: 'hint',
            text: `${formatDate(latestSave.summary.day)} · GSYİH ${formatMoney(latestSave.summary.gdp)} · İstikrar ${formatDecimal(latestSave.summary.stability)}`,
          }),
        ]),
        h('div', { className: 'start-resume-actions' }, [resumeBtn, manageBtn]),
      ]),
    );
  }

  const sourcesBtn = h('button', { className: 'text-link-btn', text: 'Veri Kaynakları' });
  sourcesBtn.addEventListener('click', () => opts.onSources());
  const settingsBtn = h('button', { className: 'text-link-btn', text: 'Ayarlar' });
  settingsBtn.addEventListener('click', () => opts.onSettings?.());

  renderList();
  renderBriefing();

  const heroHeader = createSceneBanner({
    scene: 'hero',
    className: 'start-hero-banner',
    kicker: 'JEOPOLİTİK STRATEJİ VE DİPLOMASİ SİMÜLASYONU',
    title: 'Küresel Denge',
    subtitle: `${countries.length} gerçek devlet · Ekonomi, çok taraflı diplomasi, ittifaklar ve modern harekât komutanlığı`,
    rightNode: h('div', { className: 'start-hero-meta' }, [
      h('span', { className: 'start-hero-source-note mono', text: 'Dünya Bankası Açık Verileri' }),
      sourcesBtn,
      settingsBtn,
    ]),
  });

  shell.append(
    heroHeader,
    ...resumeStrip,
    h('div', { className: 'start-grid' }, [
      h('div', { className: 'start-roster' }, [
        h('div', { className: 'start-roster-controls' }, [
          searchInput,
          h('div', { className: 'seg-group', role: 'group', 'aria-label': 'Sıralama ölçütü' }, sortButtons.map((b) => b.el)),
        ]),
        listEl,
      ]),
      h('aside', { className: 'start-briefing' }, [
        closeBtn,
        h('div', { className: 'start-map-frame' }, [previewMap.el]),
        briefingEl,
      ]),
    ]),
  );
  return shell;
}
