import type { Speed } from '../game/loop';
import { difficultyOf } from '../sim/diplomacy/geopolitics';
import { strength } from '../sim/military/forces';
import { coalitionAgainst, threatLevelInfo } from '../sim/military/strategy';
import { warsOf } from '../sim/military/war';
import { TECH_IDS, TECHS } from '../sim/tech/catalog';
import type { GameState, StatKey } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate, formatDecimal, formatShortDate, formatInt, formatMoney, normalizeSearch } from './format';

const SPEEDS: [Speed, string][] = [
  [0, '⏸'],
  [1, '1x'],
  [2, '2x'],
  [4, '4x'],
];

export interface HudHandlers {
  onSpeed(s: Speed): void;
  onFocusPlayer(): void;
  onJumpCountry(id: string): void;
  onOpenHq(): void;
  onOpenTech(): void;
  onRankings(): void;
  onSaves(): void;
  onToggleSound(): boolean;
  onSources(): void;
  onSettings?(): void;
  onGoals?(): void;
  onTrade?(): void;
  initialMuted: boolean;
}

function deltaArrow(state: GameState, stat: StatKey): { text: string; cls: string } {
  const ch = state.lastChanges.find((c) => c.stat === stat);
  if (!ch) return { text: '', cls: '' };
  const eps = stat === 'gdp' || stat === 'treasury' || stat === 'debt' ? 0.5 : 0.005;
  if (Math.abs(ch.delta) < eps) return { text: '', cls: '' };
  const up = ch.delta > 0;
  const good = stat === 'debt' ? !up : up;
  return { text: up ? '▲' : '▼', cls: good ? 'pos' : 'neg' };
}

export function createHud(handlers: HudHandlers): {
  el: HTMLElement;
  update(state: GameState, speed: Speed, held?: boolean): void; // held: olay penceresi açık, seçili hız bekliyor
  focusSearch(): void;
  setMuted(muted: boolean): void;
} {
  const dateLong = h('span', { className: 'hud-date-long' });
  const dateShort = h('span', { className: 'hud-date-short' });
  const date = h('span', { className: 'hud-date' }, [dateLong, dateShort]);
  const buttons = SPEEDS.map(([speed, label]) => {
    const b = h('button', { className: 'hud-speed-btn', text: label, title: speed === 0 ? 'Duraklat (Boşluk)' : `${label} hız` });
    b.addEventListener('click', () => handlers.onSpeed(speed));
    return { b, speed };
  });

  const speedGroup = h('div', { className: 'hud-speed', role: 'group', 'aria-label': 'Simülasyon hızı' }, buttons.map((x) => x.b));

  const playerFlagSlot = h('span', { className: 'hud-player-flag' });
  const playerNameSpan = h('span', { className: 'hud-player-name' });
  const playerBtn = h('button', { className: 'hud-player-btn', title: 'Ülkene odaklan (Home)' }, [playerFlagSlot, playerNameSpan]);
  playerBtn.addEventListener('click', () => handlers.onFocusPlayer());
  let lastPlayerFlagId = '';

  const makeMetric = (label: string, cls: string) => {
    const val = h('span', { className: 'hud-metric-val' });
    const dir = h('span', { className: 'hud-metric-dir' });
    const wrap = h('div', { className: `hud-metric ${cls}` }, [
      h('span', { className: 'hud-metric-label', text: label }),
      h('span', { className: 'hud-metric-num' }, [val, dir]),
    ]);
    return { wrap, val, dir };
  };

  const mGdp = makeMetric('GSYİH', 'hud-m-gdp');
  const mTreasury = makeMetric('Hazine', 'hud-m-treasury');
  const mDebt = makeMetric('Borç', 'hud-m-debt');
  const mStability = makeMetric('İstikrar', 'hud-m-stability');
  const mSupport = makeMetric('Destek', 'hud-m-support');
  const mCapital = makeMetric('Sermaye', 'hud-m-capital');
  const mCredibility = makeMetric('İtibar', 'hud-m-credibility');
  const mPower = makeMetric('Güç', 'hud-m-power');
  const mEnergy = makeMetric('Enerji', 'hud-m-energy');
  const mThreat = makeMetric('Tehdit', 'hud-m-threat');
  const mExhaustion = makeMetric('Yorgunluk', 'hud-m-exhaustion');
  mSupport.wrap.title = 'Halk desteği: düşükse seçim kaybedilir, otoriter rejimde istikrar sarsılır';
  mEnergy.wrap.title = 'Dünya enerji fiyatı (1,00× = normal)';
  mCredibility.wrap.hidden = true;
  mThreat.wrap.hidden = true;
  mExhaustion.wrap.hidden = true;
  const metrics = h('div', { className: 'hud-metrics' }, [
    playerBtn,
    h('span', { className: 'hud-sep', 'aria-hidden': 'true' }),
    mGdp.wrap,
    mTreasury.wrap,
    mDebt.wrap,
    h('span', { className: 'hud-sep', 'aria-hidden': 'true' }),
    mStability.wrap,
    mSupport.wrap,
    mCapital.wrap,
    mCredibility.wrap,
    h('span', { className: 'hud-sep', 'aria-hidden': 'true' }),
    mPower.wrap,
    mEnergy.wrap,
    mThreat.wrap,
    mExhaustion.wrap,
  ]);

  // Oyun içi hızlı ülke arama
  const searchInput = h('input', {
    type: 'search',
    className: 'hud-search-input',
    placeholder: 'Ülke bul (/)',
    'aria-label': 'Haritada ülke bul',
  });
  const searchResults = h('ul', { className: 'hud-search-results' });
  searchResults.hidden = true;
  const searchBox = h('div', { className: 'hud-search' }, [searchInput, searchResults]);

  let currentState: GameState | null = null;
  let matches: { id: string; name: string; gdp: number }[] = [];

  function closeSearch(): void {
    searchResults.hidden = true;
    searchInput.value = '';
    matches = [];
  }

  function pickMatch(id: string): void {
    closeSearch();
    rightZone.classList.remove('open');
    moreBtn.setAttribute('aria-expanded', 'false');
    searchInput.blur();
    handlers.onJumpCountry(id);
  }

  function updateSearchList(): void {
    if (!currentState) return;
    const q = normalizeSearch(searchInput.value.trim());
    if (!q) {
      searchResults.hidden = true;
      matches = [];
      return;
    }
    matches = Object.values(currentState.countries)
      .filter((c) => normalizeSearch(c.name).includes(q))
      .sort((a, b) => b.gdp - a.gdp)
      .slice(0, 8)
      .map((c) => ({ id: c.id, name: c.name, gdp: c.gdp }));
    if (matches.length === 0) {
      searchResults.replaceChildren(h('li', { className: 'hud-search-empty', text: 'Eşleşen ülke yok' }));
    } else {
      searchResults.replaceChildren(
        ...matches.map((m) => {
          const li = h('li', {}, [
            h('span', { className: 'flag-inline-row' }, [
              createCountryFlag(m.id, { size: 'xs', name: m.name }),
              h('span', { text: m.name }),
            ]),
            h('span', { className: 'hud-search-sub', text: formatMoney(m.gdp) }),
          ]);
          li.addEventListener('mousedown', (e) => {
            e.preventDefault();
            pickMatch(m.id);
          });
          return li;
        }),
      );
    }
    searchResults.hidden = false;
  }

  searchInput.addEventListener('input', updateSearchList);
  searchInput.addEventListener('focus', updateSearchList);
  searchInput.addEventListener('blur', () => {
    setTimeout(() => {
      searchResults.hidden = true;
    }, 120);
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && matches.length > 0) {
      e.preventDefault();
      pickMatch(matches[0].id);
    } else if (e.key === 'Escape') {
      closeSearch();
      searchInput.blur();
    }
  });

  const hqBtn = h('button', {
    className: 'hud-action-btn hud-hq-btn',
    text: 'Ordu',
    title: 'Ordu Karargâhı ve birlik yönetimi (O)',
  });
  hqBtn.addEventListener('click', () => handlers.onOpenHq());

  const techBtn = h('button', {
    className: 'hud-action-btn hud-tech-btn mono',
    text: 'Ar-Ge',
    title: 'Teknoloji ve Ar-Ge ağacını aç (T)',
  });
  techBtn.addEventListener('click', () => handlers.onOpenTech());
  // Durum ayrıntısı ayrı parçada: dar ekranda CSS ile gizlenir ("Ar-Ge %40"), tam metin geniş ekranda görünür.
  let techLabel = '';
  const setTechLabel = (detail: string, tail = '') => {
    if (techLabel === detail + tail) return;
    techLabel = detail + tail;
    techBtn.replaceChildren('Ar-Ge', h('span', { className: 'hud-btn-detail', text: detail }), ...(tail ? [tail] : []));
  };

  const goalsBtn = h('button', { className: 'hud-action-btn hud-goals-btn', text: 'Hedefler', title: 'Zafer yolları ve gidişat (H)' });
  goalsBtn.addEventListener('click', () => handlers.onGoals?.());

  const tradeBtn = h('button', { className: 'hud-action-btn hud-trade-btn', text: 'Ticaret', title: 'Tedarikçiler, stoklar ve sana bağımlı ülkeler (B)' });
  tradeBtn.addEventListener('click', () => handlers.onTrade?.());

  const rankingsBtn = h('button', { className: 'hud-action-btn', text: 'Sıralama', title: 'Küresel güç sıralaması' });
  rankingsBtn.addEventListener('click', () => handlers.onRankings());

  const savesBtn = h('button', { className: 'hud-action-btn', text: 'Kayıt', title: 'Oyunu kaydet veya yükle' });
  savesBtn.addEventListener('click', () => handlers.onSaves());

  const soundBtn = h('button', { className: 'hud-action-btn hud-sound-btn', title: 'Arayüz seslerini aç/kapat' });
  // Dar ekranda yalnız "Ses" kalır; durum üstü çizili görünüm ve aria-pressed ile korunur.
  const setSoundLabel = (muted: boolean) => {
    soundBtn.replaceChildren('Ses', h('span', { className: 'hud-btn-detail', text: muted ? ': Kapalı' : ': Açık' }));
    soundBtn.classList.toggle('is-muted', muted);
    soundBtn.setAttribute('aria-pressed', String(!muted));
  };
  setSoundLabel(handlers.initialMuted);
  soundBtn.addEventListener('click', () => setSoundLabel(handlers.onToggleSound()));

  const settingsBtn = h('button', { className: 'hud-action-btn', text: 'Ayarlar', title: 'Görüntü ve ses ayarları (Esc)' });
  settingsBtn.addEventListener('click', () => handlers.onSettings?.());

  const sourcesBtn = h('button', { className: 'hud-action-btn hud-sources-btn', text: 'Kaynaklar' });
  sourcesBtn.addEventListener('click', () => handlers.onSources());

  const leftZone = h('div', { className: 'hud-zone-left' }, [
    date,
    speedGroup,
  ]);
  const rightZone = h('div', { className: 'hud-zone-right' }, [searchBox, goalsBtn, tradeBtn, hqBtn, techBtn, rankingsBtn, savesBtn, soundBtn, settingsBtn, sourcesBtn]);

  // Telefonda sağ bölge (arama + eylemler) "⋯" düğmesiyle açılan bir menüye dönüşür; masaüstünde düğme gizli.
  const moreBtn = h('button', { className: 'hud-more', text: '⋯', title: 'Menü', 'aria-label': 'Menü', 'aria-expanded': 'false' });
  function setMenu(open: boolean): void {
    rightZone.classList.toggle('open', open);
    moreBtn.setAttribute('aria-expanded', String(open));
  }
  moreBtn.addEventListener('click', () => setMenu(!rightZone.classList.contains('open')));
  rightZone.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) setMenu(false);
  });

  const el = h('header', { className: 'hud' }, [leftZone, metrics, moreBtn, rightZone]);

  function setDir(node: HTMLElement, arrow: { text: string; cls: string }): void {
    node.textContent = arrow.text;
    node.className = `hud-metric-dir ${arrow.cls}`;
  }

  return {
    el,
    setMuted(muted: boolean) {
      setSoundLabel(muted);
    },
    focusSearch() {
      searchInput.focus();
      searchInput.select();
    },
    update(state, speed, held = false) {
      currentState = state;
      dateLong.textContent = formatDate(state.day);
      dateShort.textContent = formatShortDate(state.day);
      for (const { b, speed: s } of buttons) b.classList.toggle('active', s === speed);
      speedGroup.classList.toggle('is-held', held);
      speedGroup.title = held ? 'Olay penceresi açık: kapanınca oyun bu hızdan sürer' : '';
      const p = state.playerId ? state.countries[state.playerId] : undefined;
      if (!p) {
        metrics.hidden = true;
        return;
      }
      metrics.hidden = false;
      playerNameSpan.textContent = p.name;
      if (lastPlayerFlagId !== p.id) {
        lastPlayerFlagId = p.id;
        playerFlagSlot.replaceChildren(createCountryFlag(p.id, { size: 'sm', name: p.name }));
      }
      mGdp.val.textContent = formatMoney(p.gdp);
      setDir(mGdp.dir, deltaArrow(state, 'gdp'));

      mTreasury.val.textContent = formatMoney(p.treasury);
      mTreasury.val.classList.toggle('neg', p.treasury <= 0);
      setDir(mTreasury.dir, deltaArrow(state, 'treasury'));

      mDebt.val.textContent = formatMoney(p.debt);
      setDir(mDebt.dir, deltaArrow(state, 'debt'));

      mStability.val.textContent = formatDecimal(p.stability);
      mStability.val.classList.toggle('neg', p.stability < 35);
      mStability.val.classList.toggle('pos', p.stability >= 70);
      setDir(mStability.dir, deltaArrow(state, 'stability'));

      mSupport.val.textContent = formatDecimal(p.support);
      mSupport.val.classList.toggle('neg', p.support < 35);
      mSupport.val.classList.toggle('pos', p.support >= 60);

      const cap = Math.floor(p.diplomaticCapital ?? 100);
      const cred = Math.round(p.credibility ?? 75);
      const loyalty = Math.round(p.blocLoyalty ?? 85);
      const diff = difficultyOf(state);
      mCapital.val.textContent = `${cap}`;
      mCapital.val.classList.toggle('neg', cap < 18);
      mCapital.val.classList.toggle('pos', cap >= 70);
      mCapital.wrap.title = `Diplomatik Sermaye: ${cap}/100 · Uluslararası İtibar: ${cred}/100 · Blok Sadakati: ${loyalty}/100 · Zorluk: ${diff.label}`;

      mCredibility.wrap.hidden = cred >= 65;
      if (!mCredibility.wrap.hidden) {
        mCredibility.val.textContent = `${cred}`;
        mCredibility.val.classList.toggle('neg', cred < 50);
        mCredibility.wrap.title = `Uluslararası itibar düşük (${cred}/100): yeni anlaşma kabul şansını ve sermaye üretimini düşürür`;
      }

      mPower.val.textContent = formatInt(strength(p, state.customModels));
      mEnergy.val.textContent = `${formatDecimal(state.energyPrice)}×`;
      mEnergy.val.classList.toggle('neg', state.energyPrice >= 1.4);

      const threat = p.threat ?? 0;
      const coalition = coalitionAgainst(state, p.id);
      mThreat.wrap.hidden = threat < 5 && !coalition;
      if (!mThreat.wrap.hidden) {
        const info = threatLevelInfo(threat);
        mThreat.val.textContent = coalition ? `${Math.round(threat)} · K${coalition.members.length}` : `${Math.round(threat)}`;
        mThreat.val.classList.toggle('neg', threat >= 45 || Boolean(coalition));
        mThreat.wrap.title = coalition
          ? `Tehdit ${Math.round(threat)} (${info.label}) — Karşı koalisyon: ${coalition.members.length} ülke`
          : `Uluslararası tehdit puanı: ${Math.round(threat)} (${info.label})`;
      }

      const exh = p.warExhaustion ?? 0;
      mExhaustion.wrap.hidden = exh < 5;
      if (!mExhaustion.wrap.hidden) {
        mExhaustion.val.textContent = `%${Math.round(exh)}`;
        mExhaustion.val.classList.toggle('neg', exh >= 30);
        mExhaustion.wrap.title = `Savaş yorgunluğu: %${Math.round(exh)} (ekonomiyi, halk desteğini ve muharebe gücünü düşürür)`;
      }

      const activeWars = warsOf(state, p.id).length;
      hqBtn.textContent = activeWars > 0 ? `Ordu (${activeWars} Savaş)` : 'Ordu';
      hqBtn.classList.toggle('is-at-war', activeWars > 0);

      const activeRes = p.research[0];
      if (activeRes) {
        const pct = Math.min(99, Math.round((activeRes.progress / Math.max(activeRes.cost, 1)) * 100));
        const extra = p.research.length > 1 ? ` +${p.research.length - 1}` : '';
        setTechLabel(`: ${TECHS[activeRes.techId].short}`, ` %${pct}${extra}`);
        techBtn.classList.remove('is-idle');
      } else if (p.techs.length >= TECH_IDS.length) {
        setTechLabel(`: ${TECH_IDS.length}/${TECH_IDS.length}`);
        techBtn.classList.remove('is-idle');
      } else {
        setTechLabel(': Boşta');
        techBtn.classList.add('is-idle');
      }
    },
  };
}
