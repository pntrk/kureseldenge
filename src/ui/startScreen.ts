import { geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { startBrief } from '../game/startBrief';
import type { SaveRecord } from '../game/storage';
import type { MapCountry } from '../map/geo';
import { DIFFICULTY_IDS, DIFFICULTY_PROFILES } from '../sim/diplomacy/geopolitics';
import { quality, strength } from '../sim/military/forces';
import { DOCTRINES, UNITS } from '../sim/military/units';
import { TECH_IDS } from '../sim/tech/catalog';
import { techScore } from '../sim/tech/engine';
import { UNIT_TYPES, type Country, type DifficultyId, type GameState } from '../sim/types';
import { h, keepFocus } from './dom';
import { createCountryFlag } from './emblems';
import type { IconId } from '../game/indicators';
import { createIcon } from './icons';
import { formatDate, formatDecimal, formatInt, formatMoney, normalizeSearch } from './format';
import { createSceneBanner } from './visualAssets';

type SortKey = 'gdp' | 'military' | 'population' | 'name';

const MAX_FLAGS = 9;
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

/** Oyunun kurulacağı dünya: gerçek ilişkilerle Ocak 2025 ya da herkesin yeni tanıştığı karışık dünya. */
export type WorldKind = 'real' | 'mixed';

const WORLDS: { kind: WorldKind; label: string; hint: string }[] = [
  { kind: 'real', label: 'Gerçek dünya (2025)', hint: 'İttifaklar, yaptırımlar ve süren savaş Ocak 2025’teki gibi.' },
  { kind: 'mixed', label: 'Karışık dünya', hint: 'Antlaşma ve yaptırım yok; dostlukları oyun kurar.' },
];

export interface StartScreenOptions {
  countries: Country[];
  neighbors: Record<string, string[]>;
  mapFeatures: MapCountry[];
  latestSave: SaveRecord | null;
  /** Gerçek dünyanın oyuncusuz ilk günü: seçilen ülkenin dost ve rakipleri buradan okunur. */
  preview?(): GameState;
  onStart(id: string, difficulty?: DifficultyId, world?: WorldKind): void;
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
  const popRanks = new Map<string, number>();
  [...countries].sort((a, b) => b.population - a.population).forEach((c, i) => popRanks.set(c.id, i + 1));

  let sortKey: SortKey = 'gdp';
  let query = '';
  let difficulty: DifficultyId = 'realistic';
  let world: WorldKind = 'real';
  let previewState: GameState | null = null;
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
      if (sortKey === 'military') return military().power.get(b.id)! - military().power.get(a.id)!;
      if (sortKey === 'population') return b.population - a.population;
      return a.name.localeCompare(b.name, 'tr');
    });
    return filtered;
  }

  const flags = (ids: readonly string[]) => ids.map((id) => createCountryFlag(id, { size: 'xs', name: byId.get(id)?.name ?? id }));
  const names = (ids: readonly string[]) => ids.map((id) => byId.get(id)?.name ?? id).join(', ');
  const tieRow = (icon: IconId, label: string, ids: readonly string[] = [], tone = '') =>
    ids.length === 0 ? null : h('div', { className: `brief-ties-row ${tone}`.trim(), role: 'img', 'aria-label': `${label}: ${names(ids)}` }, [createIcon(icon), h('span', { className: 'briefing-nb-label', text: label }), h('span', { className: 'brief-ties-flags' }, [...flags(ids.slice(0, MAX_FLAGS)), ...(ids.length > MAX_FLAGS ? [h('small', { text: `+${ids.length - MAX_FLAGS}` })] : [])])]);

  /** Seçili dünya gerçekse onun ilk günü; bir kez kurulur. */
  const realState = (): GameState | null => (world === 'real' && opts.preview ? (previewState ??= opts.preview()) : null);

  /** Ülkelerin seçili dünyadaki askerî gücü ve sırası; dünya değişince yeniden hesaplanır. */
  let armies: { world: WorldKind; power: Map<string, number>; rank: Map<string, number> } | null = null;
  function military(): NonNullable<typeof armies> {
    if (armies?.world === world) return armies;
    const real = realState();
    const power = new Map(countries.map((c) => [c.id, strength(real?.countries[c.id] ?? c)]));
    const rank = new Map([...power].sort((a, b) => b[1] - a[1]).map(([id], i) => [id, i + 1]));
    armies = { world, power, rank };
    return armies;
  }

  /** Seçilen ülkenin dünyadaki yeri bayraklarla; dost, rakip, savaş ve kalkan yalnız gerçek dünyada bilinir, boş satır çizilmez. */
  function ties(id: string, near: readonly string[]): HTMLElement {
    const real = realState();
    const b = real ? startBrief(real, id) : null;
    const rows = [
      tieRow('war', 'Savaşta', b?.war, 'tone-bad'),
      tieRow('relation', 'Dostlar', b?.friends),
      tieRow('sanction', 'Rakipler', b?.rivals),
      tieRow('nuclear', b?.shield?.own ? 'Nükleer güç' : 'Nükleer şemsiye', b?.shield ? [b.shield.by] : []),
      tieRow('access', 'Komşular', near),
    ];
    return h('div', { className: 'brief-ties' }, rows.filter((r) => r !== null));
  }

  function renderBriefing(): void {
    const real = realState();
    const c = real?.countries[focusedId] ?? byId.get(focusedId);
    if (!c) {
      briefingEl.replaceChildren(h('p', { className: 'hint', text: 'İncelemek için soldan bir ülke seçin.' }));
      return;
    }
    previewMap.highlight(c.id);
    const nbIds = (neighbors[c.id] ?? []).filter((n) => byId.has(n));
    const debtRatio = c.gdp > 0 ? (c.debt / c.gdp) * 100 : 0;

    const startBtn = h('button', { className: 'btn-primary start-cta', text: `${c.name} Yönetimini Devral` });
    startBtn.addEventListener('click', () => opts.onStart(c.id, difficulty, world));

    const diffButtons = DIFFICULTY_IDS.map((did) => {
      const prof = DIFFICULTY_PROFILES[did];
      const b = h('button', {
        className: `seg-btn ${difficulty === did ? 'active' : ''}`,
        text: prof.label,
        title: prof.summary,
        'aria-pressed': String(difficulty === did),
        'data-key': `difficulty-${did}`,
      });
      b.addEventListener('click', () => {
        difficulty = did;
        renderBriefing();
      });
      return b;
    });
    const worldChoice = h('div', { className: 'briefing-difficulty' }, [
      h('div', { className: 'briefing-diff-head' }, [
        h('span', { className: 'briefing-nb-label', text: 'Dünya' }),
        h(
          'div',
          { className: 'seg-group', role: 'group', 'aria-label': 'Başlangıç dünyası' },
          WORLDS.map((w) => {
            const b = h('button', { className: `seg-btn ${world === w.kind ? 'active' : ''}`, text: w.label, 'aria-pressed': String(world === w.kind), 'data-key': `world-${w.kind}` });
            b.addEventListener('click', () => {
              world = w.kind;
              if (sortKey === 'military') renderList();
              renderBriefing();
            });
            return b;
          }),
        ),
      ]),
      h('p', { className: 'hint briefing-diff-desc', text: WORLDS.find((w) => w.kind === world)!.hint }),
    ]);
    const choices = h('div', { className: 'briefing-difficulty' }, [
      h('div', { className: 'briefing-diff-head' }, [
        h('span', { className: 'briefing-nb-label', text: 'Zorluk' }),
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
    const parts = [
      h('div', { className: 'briefing-header' }, [
        h('div', { className: 'briefing-title-row' }, [
          createCountryFlag(c.id, { size: 'lg', name: c.name }),
          h('div', { className: 'briefing-title-copy' }, [
            h('h2', { text: c.name }),
            h('p', {
              className: 'briefing-ranks',
              text: `#${gdpRanks.get(c.id)} GSYİH · #${military().rank.get(c.id)} Ordu · #${popRanks.get(c.id)} Nüfus · ${DOCTRINES[c.doctrine].short}`,
            }),
          ]),
        ]),
      ]),
      worldChoice,
      ties(c.id, nbIds),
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
      choices,
      h('div', { className: 'briefing-actions' }, [startBtn]),
    ];
    keepFocus(briefingEl, () => briefingEl.replaceChildren(...parts));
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
            ? `Güç ${formatInt(military().power.get(c.id)!)}`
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
        li.addEventListener('dblclick', () => opts.onStart(c.id, difficulty, world));
        li.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            if (focusedId === c.id) opts.onStart(c.id, difficulty, world);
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
      opts.onStart(focusedId, difficulty, world);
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
