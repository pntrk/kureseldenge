import './fonts';
import { loadGameData } from './data/load';
import { sound } from './game/audio';
import { recordHistory, samplePlayer, type HistorySample } from './game/history';
import { menuBadges, type MenuId, type PanelId } from './game/indicators';
import { firstHandled, isShortcut, isTextEntry } from './game/keys';
import { GameLoop, runClock, type Speed } from './game/loop';
import { getLatestSave, saveGame, type SaveRecord } from './game/storage';
import { extractSharedBorders, joinFeatures, type MapCountry } from './map/geo';
import { createMapView, MAP_MODES, ownerOf, type HoverInfo, type MapMode } from './map/renderer';
import { NO_INSETS } from './map/viewport';
import { setSpending, setTaxRate } from './sim/actions';
import {
  applyToJoinBloc,
  createBloc,
  leaveBloc,
  proposalStillValid,
  recallEnvoy,
  respondToProposal,
} from './sim/diplomacy/actions';
import { bookOf } from './sim/finance/books';
import { EVENTS } from './sim/events/catalog';
import { resolveDecision } from './sim/events/engine';
import { advanceDays, createGame } from './sim/game';
import { settlePeace } from './sim/military/combat';
import { assignArmyGroup, createArmyGroup, dissolveArmyGroup, updateArmyGroup } from './sim/military/groups';
import { cancelProgram, startProgram, startUpgradeProgram } from './sim/military/programs';
import { setDefenseStock } from './sim/military/materials';
import { switchSupplier } from './sim/military/parts';
import { modernize } from './sim/military/upkeep';
import { retire, setLean } from './sim/military/armyBudget';
import { RAISE } from './game/armyCost';
import { orderModel, orderUnits } from './sim/military/recruit';
import { setOccupationPolicy } from './sim/military/strategy';
import { proposePeace, respondToWarCall, setDoctrine, setWarStance, warsOf } from './sim/military/war';
import { cancelResearch, startResearch } from './sim/tech/engine';
import type { DifficultyId, ElectionResult, GameState, ModelBranch } from './sim/types';
import { createArmyHqModal, type HqTab } from './ui/armyHqModal';
import { createCountryCard } from './ui/countryCard';
import { createCountryPanel } from './ui/countryPanel';
import { createDecisionDialog } from './ui/decisionDialog';
import { createDiplomacyPanel } from './ui/diplomacyPanel';
import { h } from './ui/dom';
import { createDrawer } from './ui/drawer';
import { createEconomyPanel, SPENDING_LABELS } from './ui/economyPanel';
import { formatShare } from './ui/format';
import { createEventNotice } from './ui/eventNotice';
import { showGameOver } from './ui/gameOver';
import { createHud } from './ui/hud';
import { measureInsets } from './ui/insets';
import { createLogPanel } from './ui/logPanel';
import { createNewsStrip } from './ui/newsStrip';
import { isMobileLayout, isNarrowDesktop, watchLayout } from './ui/layout';
import { createMapControls } from './ui/mapControls';
import { createMilitaryPanel } from './ui/militaryPanel';
import { createMobileMenu } from './ui/mobileMenu';
import { createMobileShell, type MobileTab } from './ui/mobileShell';
import { createPeaceModal } from './ui/peaceModal';
import { createProgramModal } from './ui/programModal';
import { createRankingsModal } from './ui/rankingsModal';
import { createSaveModal } from './ui/saveModal';
import { createSideMenu } from './ui/sideMenu';
import { createSourcesScreen } from './ui/sourcesScreen';
import { createStartScreen, type WorldKind } from './ui/startScreen';
import { createTechModal } from './ui/techModal';
import { createTechPanel } from './ui/techPanel';
import { createWarBanner, type WarBannerPayload } from './ui/warBanner';
import { createWarCallDialog } from './ui/warCallDialog';
import { createWarRoomModal } from './ui/warRoomModal';
import { createWarStrip } from './ui/warStrip';
import { createSettingsModal, syncSettingsDialog, type SettingsModalOptions } from './ui/settingsModal';
import { createBriefing } from './ui/briefingDialog';
import type { Chip } from './game/indicators';
import type { FinderCommand, FinderGoal } from './game/finder';
import type { AutoTask } from './sim/types';
import { createIcon } from './ui/icons';
import { AUTO_LOOK, AUTO_TASKS, runAuto, toggleAuto } from './game/autopilot';
import { momentsBetween } from './game/moments';
import { SKIP_DAYS, stopReason, type StopReason } from './game/skip';
import { wheelItems } from './game/wheel';
import { createMomentStage } from './ui/moment';
import { createSkipPill } from './ui/skipPill';
import { createWheel } from './ui/wheel';
import { dueMove, instantChips, markTold, moveTitle, recordMove, REVIEW_DAYS, sinceChips, type MoveInfo } from './game/journal';
import { mapEffects, reactionEffects } from './game/mapEffects';
import { cardMove, tileMove } from './game/moveInfo';
import { guideSeen, markGuideSeen } from './game/settings';
import { createGuide, firstVisible } from './ui/guide';
import { createChronicle, createJournalPanel } from './ui/journalPanel';
import { createGoalsModal, VICTORY_SUMMARY } from './ui/goalsModal';
import { createYearReport } from './ui/yearReport';
import { reportTitle } from './game/yearReport';
import { readReport, unreadReport } from './sim/yearbook';
import { GOODS, STRAIT_NAMES } from './sim/trade/goods';
import { createTradeModal, type TradeTab } from './ui/tradeModal';
import { createElectionNight } from './ui/electionNight';
import { createElectionsModal } from './ui/electionsModal';
import { createFinanceModal, type FinanceTab } from './ui/financeModal';
import type { MoveId } from './game/finance';
import { MIXES, STANCES } from './sim/finance/books';
import { forgive, printMoney, repayDebt, restructure, sellBonds, setMix, setSocial, setStance, settleLoan, startProgram as startImf } from './sim/finance/moves';
import { callElection, EARLY_DAYS, endorse, makePromise, PROMISES } from './sim/elections/player';
import { createUnModal } from './ui/unModal';
import { swapPriority } from './sim/priorities/engine';
import { UN_KINDS, UN_VOTE_DAYS } from './sim/un/agenda';
import { castVote, lobby, raiseDraft, standForCouncil } from './sim/un/player';
import { setStockTarget } from './sim/trade/flow';
import { setPreferred, startDomestic } from './sim/trade/selfReliance';
import { liftRestriction, restrictExport } from './sim/trade/restrictions';
import { createActionCards } from './ui/actionCards';
import { runCardCommand, screenCards, snoozeFor } from './game/actionCards';
import { isDelegated } from './game/delegation';
import { EVENT_TOAST_MS, eventToast, newOffers, stopsGame } from './game/interrupts';
import { runStrait } from './game/straitTiles';
import { runTile } from './game/tileCommands';
import { tableTerms } from './game/deterrence';
import { warEndBanner } from './game/warEnd';
import { respondToStandoff } from './sim/military/combat';
import { abandonNuclear, startNuclear } from './sim/nuclear/program';
import { standoffOf } from './sim/nuclear/standoff';
import { createStandoffDialog } from './ui/standoffDialog';
import { opensWindow, type StateTileCommand, type TileCommand } from './game/tiles';
import type { AdviceAction } from './game/advisor';
import { freshElection } from './game/elections';
import { noticesBetween, playerEventNotices, type EventNotice } from './game/notifications';
import { createToastHost } from './ui/toasts';
import { VICTORY_NAMES } from './sim/victory';
import { applySettings, isFullscreenKey, loadSettings, saveSettings, type Settings } from './game/settings';
import { getDesktop } from './platform/desktop';
import { ACHIEVEMENTS, loadUnlocked, newAchievements, saveUnlocked, syncUnlocked } from './game/achievements';

type GameData = Awaited<ReturnType<typeof loadGameData>>;

// Ayarlar oturumlar arasında ortak: açılışta okunur, her değişiklikte kaydedilip uygulanır.
let settings: Settings = loadSettings();
const ARMY_WARN_DAYS = 180;
const unlockedAchievements = loadUnlocked();
const updateSettings = (next: Settings) => {
  settings = next;
  saveSettings(settings);
  applySettings(settings);
};
const toggleFullscreen = () => {
  if (!getDesktop()) return;
  updateSettings({ ...settings, fullscreen: !settings.fullscreen });
  syncSettingsDialog(document, settings);
};
const settingsModal = (onClose: () => void, extra: Partial<Pick<SettingsModalOptions, 'confirmQuit' | 'onSources' | 'onSaves' | 'offers' | 'fx'>> = {}) =>
  createSettingsModal(settings, {
    desktop: getDesktop() !== null,
    ...extra,
    onChange: (patch) => updateSettings({ ...settings, ...patch }),
    onClose,
    onQuit: () => getDesktop()?.quit(),
  });

/** Sağ kenardaki harita düğmeleri sütununun kapladığı pay (piksel). */
const MAP_COLUMN = 54;
const AUTOSAVE_INTERVAL_DAYS = 30;
/** Karo komutlarından olumlu ses verenler; imzası, bitişi ya da başlangıcı zaten bildirilenler. */
const PLEASANT: ReadonlySet<TileCommand['kind']> = new Set(['treaty', 'envoy', 'guarantee', 'aid', 'techTransfer', 'buyArms', 'sellArms', 'license', 'inviteBloc', 'liftSanction']);
const ANNOUNCED: ReadonlySet<TileCommand['kind']> = new Set(['treaty', 'cancelTreaty', 'war']);
const ANNOUNCEMENTS: ReadonlySet<string> = new Set(['Anlaşma imzalandı', 'Anlaşma sona erdi']); // hamlenin rozetlerini taşıyan bildirimler
const app = document.getElementById('app')!;

let activeCleanup: (() => void) | null = null;

function teardownSession(): void {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
}

function showStartScreen(data: GameData, mapFeatures: MapCountry[]): void {
  teardownSession();
  let activeModal: HTMLElement | null = null;
  const closeModal = () => {
    activeModal?.remove();
    activeModal = null;
  };

  const openSaves = () => {
    closeModal();
    activeModal = createSaveModal({
      canSave: false,
      onLoad: (rec) => {
        sound.select();
        startGame(data, mapFeatures, rec.summary.playerId, rec);
      },
      onClose: closeModal,
    });
    app.append(activeModal);
  };

  const openSources = () => {
    closeModal();
    activeModal = createSourcesScreen(closeModal);
    app.append(activeModal);
  };

  const openSettings = () => {
    closeModal();
    activeModal = settingsModal(closeModal);
    app.append(activeModal);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (isFullscreenKey(e)) {
      e.preventDefault();
      toggleFullscreen();
      return;
    }
    if (e.key === 'Escape' && activeModal) {
      e.preventDefault();
      closeModal();
    } else if (e.key === 'Escape' && !isTextEntry(e.target)) {
      e.preventDefault();
      openSettings();
    }
  };
  window.addEventListener('keydown', onKeyDown);
  activeCleanup = () => {
    closeModal();
    window.removeEventListener('keydown', onKeyDown);
  };

  app.replaceChildren(
    createStartScreen({
      countries: data.countries,
      neighbors: data.neighbors,
      mapFeatures,
      latestSave: getLatestSave(),
      preview: () => createGame(data.countries, null, data.neighbors, data.history, data.dependencies, 1, 'realistic', { personalities: true, world: data.world }),
      onStart: (id, difficulty, world) => {
        sound.select();
        startGame(data, mapFeatures, id, undefined, difficulty ?? 'realistic', world);
      },
      onResumeSave: (rec) => {
        sound.select();
        startGame(data, mapFeatures, rec.summary.playerId, rec);
      },
      onOpenSaves: openSaves,
      onSources: openSources,
      onSettings: openSettings,
    }),
  );
}

function startGame(data: GameData, mapFeatures: MapCountry[], playerId: string, loaded?: SaveRecord, difficulty: DifficultyId = 'realistic', world: WorldKind = 'mixed'): void {
  teardownSession();

  const seed = Date.now() % 2147483647 || 1;
  let state: GameState = loaded
    ? loaded.state
    : createGame(data.countries, playerId, data.neighbors, data.history, data.dependencies, seed, difficulty, { personalities: true, ...(world === 'real' ? { world: data.world } : {}) });
  let history: HistorySample[] = loaded ? loaded.history : [];
  if (history.length === 0) {
    const initial = samplePlayer(state);
    if (initial) history = [initial];
  }

  let mapMode: MapMode = 'political';
  let selectedId: string | null = playerId;
  let resumeSpeed: Speed = 1;
  let lastAutoSaveDay = state.day;
  let lastHover: HoverInfo | null = null;
  let seenPriorities = state.priorities?.total ?? 0; // Hedefler penceresinde görülen tamamlanmış öncelik sayısı
  let disposed = false;
  let quietDeals = false; // bu adımda danışman anlaşma imzaladı

  const loop = new GameLoop({
    onDays: (days) => {
      let reason: StopReason | null = null;
      for (let left = skip ? days : 1; left > 0 && !reason; left--) {
        const before = state;
        const next = advanceDays(state, skip ? 1 : days);
        const auto = runAuto(next);
        if (skip) reason = stopReason(before, next, auto.state);
        state = auto.state;
        if (auto.done.some((x) => x.task === 'offers')) quietDeals = true;
        for (const x of auto.done) if (x.task === 'research') toasts.push({ tone: 'info', title: 'Danışman', text: x.text, onClick: () => openPanel('tech') });
        if (next.day === before.day) break; // yanıt bekleyen karar
      }
      history = recordHistory(history, state);
      tellMove();
      if (state.day - lastAutoSaveDay >= AUTOSAVE_INTERVAL_DAYS && state.playerId && state.countries[state.playerId]) {
        lastAutoSaveDay = state.day;
        saveGame('autosave', state, history);
      }
      if (skip) skip.reason = reason;
      render();
      if (!skip) return;
      if (reason || state.day - skip.day >= SKIP_DAYS) endSkip();
      else skipPill.run(state.day - skip.day, state.day);
    },
  });

  // Sıradaki ana sarma: önemli bir şey olunca önceki hıza döner
  let skip: { from: Speed; day: number; reason: StopReason | null } | null = null;
  const settleSkip = () => {
    if (!skip) return;
    const { from, day, reason } = skip;
    skip = null;
    if (reason || !loop.held) skipPill.done(state.day - day, reason);
    else skipPill.hide(); // açılan pencere zaten anlatıyor
    loop.setSpeed(gameOver ? 0 : from);
  };
  const endSkip = () => {
    settleSkip();
    render();
  };
  /** Boşluk ya da Esc: sarma durur, oyun bekler; sonraki Boşluk önceki hızla sürdürür. */
  const stopSkipping = (): boolean => {
    if (!skip) return false;
    if (skip.from) resumeSpeed = skip.from;
    skip.from = 0;
    endSkip();
    return true;
  };
  const toggleSkip = () => {
    if (skip) return endSkip();
    warBanner.hide(); // hız düğmeleri gibi: afiş okunmuş sayılır
    if (gameOver || loop.held) return;
    sound.select();
    closeQuick();
    while (countryCard.back()); // yarım kalan hamle özeti eskimesin
    skip = { from: loop.speed, day: state.day, reason: null };
    skipPill.run(0, state.day);
    setSpeed(16);
  };

  let fxEnabled = !(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

  const setSpeed = (s: Speed) => {
    loop.setSpeed(s);
    render();
  };
  /** Hız düğmelerini ve harita canlandırmasını döngünün gerçek durumuna eşitler. */
  const syncClock = () => {
    if (skip && (loop.held || modal)) settleSkip(); // açılan pencere sarmayı bitirir
    hud.update(state, loop.speed, loop.held, { history, selected: selectedId });
    mapView.setSimRunning(loop.running);
    moments.wait(loop.held || modal !== null);
    toasts.wait(dialog !== null);
  };

  let dialog: HTMLElement | null = null; // açıkken oyun bekler; aynı anda tek pencere
  let modal: HTMLElement | null = null;
  let activeModalRefresh: (() => void) | null = null;
  let activeModalCleanup: (() => void) | null = null;
  let activeModalBack: (() => boolean) | null = null;
  const dropModal = () => {
    activeModalCleanup?.();
    activeModalCleanup = null;
    modal?.remove();
    modal = null;
    activeModalRefresh = null;
    activeModalBack = null;
  };
  const closeModal = () => {
    dropModal();
    loop.release('modal'); // savaş afişinden açılan pencere kapandı: oyun kaldığı hızdan sürer
    if (!disposed) syncClock();
  };
  // Oyun içi ayarlar: kayıtlar, harita efektleri ve veri kaynakları da buradan açılır; çıkış onay ister.
  const openSettings = () =>
    openModal(
      settingsModal(closeModal, {
        confirmQuit: true,
        onSources: () => openModal(createSourcesScreen(closeModal)),
        onSaves: openSaves,
        offers: { delegated: isDelegated(state, 'offers'), onChange: () => flipAuto('offers') },
        fx: {
          on: fxEnabled,
          onChange: (on) => {
            fxEnabled = on;
            document.documentElement.classList.toggle('no-motion', !on);
            mapView.setFxEnabled(on);
          },
        },
      }),
    );
  const openSaves = () => {
    sound.click();
    openModal(
      createSaveModal({
        canSave: Boolean(state.playerId && state.countries[state.playerId]),
        onSave: (slotId) => {
          const rec = saveGame(slotId, state, history);
          if (rec) sound.save();
          return rec;
        },
        onLoad: (rec) => {
          sound.select();
          startGame(data, mapFeatures, rec.summary.playerId, rec);
        },
        onReturnToMenu: () => showStartScreen(data, mapFeatures),
        onClose: closeModal,
      }),
    );
  };
  const openRankings = () => {
    sound.click();
    openModal(createRankingsModal(state, { onSelectCountry: selectAndFocus, onClose: closeModal }));
  };

  /** `back`: Esc önce pencerenin kendi alt görünümünü kapatır. */
  const openModal = (el: HTMLElement, refresh?: () => void, cleanup?: () => void, back?: () => boolean) => {
    dropModal();
    modal = el;
    activeModalRefresh = refresh ?? null;
    activeModalCleanup = cleanup ?? null;
    activeModalBack = back ?? null;
    app.append(modal);
  };

  const act = (change: (s: GameState) => GameState) => {
    state = change(state);
    render();
  };

  let moveChips: Chip[] = []; // hamlenin etkisi: aynı anda gelen imza bildirimi de bunu gösterir
  /**
   * Oyuncunun hamlesi: deftere yazılır, tepki veren ülkeler haritada yanar. Etkisini rozetlerle döndürür; değişiklik yoksa boştur.
   * `announced`: oyun kendi bildirimini de atar (imza, bozulan anlaşma); rozetler ona konur, konduysa geriye boş döner.
   */
  const makeMove = (next: GameState, info: MoveInfo, announced = false): Chip[] => {
    const before = state;
    if (next === before) {
      render();
      return [];
    }
    const chips = instantChips(before, next, info.target ?? null);
    if (announced) moveChips = chips;
    act(() => recordMove(before, next, info));
    const told = announced && moveChips.length === 0;
    moveChips = [];
    mapView.play(reactionEffects(before, next));
    return told ? [] : chips;
  };
  /** Kendi bildirimi olmayan hamle: etkisi varsa rozetleriyle söylenir. */
  const makeQuietMove = (next: GameState, info: MoveInfo, tone: 'good' | 'info' = 'info', announced = false) => {
    const chips = makeMove(next, info, announced);
    if (chips.length > 0) toasts.push({ tone, title: moveTitle(state, { ...info, day: state.day, before: { gdp: 0, stability: 0, support: 0, credibility: 0, threat: 0 } }), text: '', chips });
  };
  /** Pencerelerden verilen kararlar: olduysa etkisi, olmadıysa yalnız tıklama sesi. */
  const decide = (title: string) => (next: GameState, ok: string, info: MoveInfo) => {
    const done = next !== state;
    if (done) sound.treaty();
    else sound.click();
    const chips = makeMove(next, info);
    if (done) toasts.push({ tone: 'good', title, text: ok, chips });
  };
  /** Süresi dolan hamlenin sonucu bir kez söylenir. */
  const tellMove = () => {
    const move = dueMove(state);
    if (!move) return;
    state = markTold(state, move);
    const chips = sinceChips(state, move);
    if (chips.length > 0) toasts.push({ tone: 'info', title: `${REVIEW_DAYS} gün sonra: ${moveTitle(state, move)}`, text: 'O günden beri değişenler', chips, onClick: () => showChronicle('journal') });
  };

  const openGoals = () => {
    sound.click();
    const goals = createGoalsModal(state, history, {
      onClose: closeModal,
      onCountry: (id) => {
        closeModal();
        selectAndFocus(id);
      },
      onHow: (action) => {
        closeModal();
        openAdvice(action);
      },
      onReport: (report) => {
        sound.click();
        if (report === unreadReport(state)) state = readReport(state);
        const el = createYearReport(state, report, openGoals);
        openModal(el, undefined, undefined, () => {
          openGoals();
          return true;
        });
        el.querySelector('button')?.focus({ preventScroll: true });
      },
      onSwap: (kind) => {
        sound.select();
        act((s) => swapPriority(s, kind));
      },
    });
    const see = () => {
      goals.update(state, history);
      seenPriorities = state.priorities?.total ?? 0; // açıkken tamamlanan da görülmüş sayılır
    };
    openModal(goals.el, see);
    see();
    render();
  };

  const openCouncil = (target?: string) => {
    sound.click();
    const change = decide('Güvenlik Konseyi');
    const council = createUnModal(state, {
      target,
      onRaise: (id, kind) => change(raiseDraft(state, id, kind), `${UN_KINDS[kind]} tasarısı masada: ${UN_VOTE_DAYS} gün sonra oylanacak`, { key: `un-${kind}`, icon: 'council', label: `${UN_KINDS[kind]} tasarısı`, target: id }),
      onLobby: (member, side) => change(lobby(state, member, side), `${state.countries[member].name} ile görüşüldü`, { key: 'lobby', icon: 'council', label: 'Kulis', target: member }),
      onVote: (vote) => {
        sound.select();
        act((s) => castVote(s, vote));
      },
      onStand: () => change(standForCouncil(state), 'Adaylığın açıklandı', { key: 'stand', icon: 'council', label: 'Konsey adaylığı' }),
      onClose: closeModal,
      onCountry: (id) => {
        closeModal();
        selectAndFocus(id);
      },
    });
    openModal(council.el, () => council.update(state));
  };

  const openFinance = (tab?: FinanceTab) => {
    sound.click();
    const change = decide('Maliye');
    const moves: Record<MoveId, [(s: GameState, id: string) => GameState, string]> = {
      bonds: [sellBonds, 'Tahvil satıldı'],
      repay: [repayDebt, 'Borç ödendi'],
      print: [printMoney, 'Para basıldı'],
      program: [startImf, 'IMF programı başladı'],
      restructure: [restructure, 'Borç yapılandırıldı'],
    };
    const loanMove = (id: number, key: string, label: string): MoveInfo => {
      const loan = state.finance?.loans.find((l) => l.id === id);
      const target = loan && (loan.from === playerId ? loan.to : loan.from);
      return { key, icon: 'credit', label, ...(target ? { target } : {}) };
    };
    const finance = createFinanceModal(state, {
      ...(tab ? { tab } : {}),
      onStance: (x) => change(setStance(state, playerId, x), `Para politikası: ${STANCES[x].name}`, { key: 'stance', icon: 'inflation', label: `Para politikası: ${STANCES[x].name}` }),
      onMix: (x) => change(setMix(state, playerId, x), `Vergi düzeni: ${MIXES[x].name}`, { key: 'mix', icon: 'money', label: `Vergi düzeni: ${MIXES[x].name}` }),
      onMove: (m) => change(moves[m][0](state, playerId), moves[m][1], { key: m, icon: m === 'print' ? 'inflation' : 'credit', label: moves[m][1] }),
      onForgive: (id) => change(forgive(state, id), 'Alacak silindi', loanMove(id, 'forgive', 'Alacak silindi')),
      onSettle: (id) => change(settleLoan(state, id), 'Kredi kapatıldı', loanMove(id, 'settle', 'Kredi kapatıldı')),
      onClose: closeModal,
      onCountry: (id) => {
        closeModal();
        selectAndFocus(id);
      },
    });
    openModal(finance.el, () => finance.update(state), undefined, finance.back);
  };

  const openElections = (target?: string) => {
    sound.click();
    const change = decide('Seçimler');
    const elections = createElectionsModal(state, {
      target,
      onPromise: (kind) => change(makePromise(state, kind), `“${PROMISES[kind].name}” sözü verildi`, { key: 'promise', icon: 'election', label: `Vaat: ${PROMISES[kind].name}` }),
      onCall: () => change(callElection(state), `Sandık ${EARLY_DAYS} gün sonra`, { key: 'election', icon: 'election', label: 'Erken seçim kararı' }),
      onEndorse: (id, side) => change(endorse(state, id, side), `${state.countries[id].name}: ${side === 1 ? 'iktidarı' : 'muhalefeti'} destekledin`, { key: 'endorse', icon: 'election', label: side === 1 ? 'İktidarına destek' : 'Muhalefetine destek', target: id }),
      onClose: closeModal,
      onCountry: (id) => {
        closeModal();
        selectAndFocus(id);
      },
    });
    openModal(elections.el, () => elections.update(state));
  };

  /** Ülkeyle ilgili bir karonun işi: durum, ses ve bildirim. */
  const runTileCommand = (c: StateTileCommand) => {
    const done = runTile(state, c);
    if (!done.ok) sound.click();
    else if (c.kind === 'war' || c.kind === 'ultimatum') sound.war();
    else if (PLEASANT.has(c.kind)) sound.treaty();
    else sound.click();
    if (done.ok && ANNOUNCED.has(c.kind)) return makeQuietMove(done.state, tileMove(c), 'info', c.kind !== 'war'); // bildirimi zaten gelir: rozetleri taşır
    const chips = makeMove(done.state, tileMove(c));
    toasts.push(done.ok ? { tone: 'good', title: done.message, text: '', chips } : { tone: 'alert', title: 'Olmadı', text: done.message });
  };

  const openTrade = (tab: TradeTab = 'supply') => {
    sound.click();
    const trade = createTradeModal(state, {
      onStockTarget: (good, days) => act((s) => setStockTarget(s, playerId, good, days)),
      onPrefer: (good, seller, on) => {
        sound.click();
        act((s) => setPreferred(s, playerId, good, seller, on));
      },
      onDomestic: (good) => {
        sound.click();
        makeMove(startDomestic(state, playerId, good), { key: `domestic-${good}`, icon: 'industry', label: `Yerli üretim: ${GOODS[good].label}` });
      },
      onRestrict: (target, good, on) => {
        sound.click();
        makeMove(on ? restrictExport(state, playerId, target, good) : liftRestriction(state, playerId, target, good), { key: `restrict-${good}`, icon: 'supply', label: `${GOODS[good].label} satışı ${on ? 'kısıtlandı' : 'açıldı'}`, target });
      },
      onStrait: (c) => {
        sound.click();
        makeMove(runStrait(state, c), { key: `${c.kind}-${c.strait}`, icon: 'access', label: `${STRAIT_NAMES[c.strait]} ${{ closeStrait: 'kapatıldı', openStrait: 'açıldı', forceStrait: 'zorla açıldı' }[c.kind]}`, ...(c.target ? { target: c.target } : {}) });
      },
      onTile: runTileCommand,
      onSelectCountry: selectAndFocus,
      onClose: closeModal,
    }, tab);
    openModal(trade.el, () => trade.update(state), undefined, trade.back);
  };

  const openTechTree = () => {
    sound.click();
    const ctrl = createTechModal(() => state, {
      onStartResearch: (techId) => {
        sound.select();
        act((s) => startResearch(s, playerId, techId));
      },
      onCancelResearch: (techId) => {
        sound.click();
        act((s) => cancelResearch(s, playerId, techId));
      },
      onClose: closeModal,
    });
    openModal(ctrl.el, ctrl.refresh);
  };

  const openProgramModal = (initialBranch?: ModelBranch) => {
    sound.click();
    const ctrl = createProgramModal(
      () => state,
      {
        onStartProgram: (opts) => {
          sound.select();
          act((s) => startProgram(s, playerId, opts));
        },
        onStartUpgrade: (modelId) => {
          sound.select();
          act((s) => startUpgradeProgram(s, playerId, modelId));
        },
        onClose: closeModal,
      },
      initialBranch,
    );
    openModal(ctrl.el, ctrl.refresh);
  };

  const openArmyHq = (initialTab: HqTab = 'groups') => {
    sound.click();
    const ctrl = createArmyHqModal(
      () => state,
      {
        onOrderUnits: (unitType, count, modelId) => {
          sound.click();
          act((s) => (modelId ? orderModel(s, playerId, modelId, count) : orderUnits(s, playerId, unitType, count)));
        },
        onCreateGroup: (opts) => {
          sound.select();
          act((s) => createArmyGroup(s, playerId, opts));
        },
        onUpdateGroup: (groupId, patch) => {
          sound.select();
          act((s) => updateArmyGroup(s, playerId, groupId, patch));
        },
        onAssignGroup: (groupId, targetId) => {
          sound.click();
          act((s) => assignArmyGroup(s, playerId, groupId, targetId));
        },
        onDissolveGroup: (groupId) => {
          sound.click();
          act((s) => dissolveArmyGroup(s, playerId, groupId));
        },
        onSetDoctrine: (doctrine) => {
          sound.select();
          act((s) => setDoctrine(s, playerId, doctrine));
        },
        onOpenProgramModal: (branch) => openProgramModal(branch),
        onCancelProgram: (programId) => {
          sound.click();
          act((s) => cancelProgram(s, playerId, programId));
        },
        onClose: closeModal,
      },
      initialTab,
    );
    openModal(ctrl.el, ctrl.refresh);
  };

  const openPeaceTable = (enemyId: string) => {
    sound.click();
    const ctrl = createPeaceModal(() => state, enemyId, {
      onSettle: (target, option) => {
        sound.treaty();
        makeQuietMove(settlePeace(state, playerId, target, option).state, { key: 'peace', icon: 'peace', label: 'Barış', target }, 'good');
      },
      onClose: closeModal,
    });
    openModal(ctrl.el, ctrl.refresh);
  };

  const openWarRoom = (enemyId: string) => {
    sound.click();
    if (state.playerId) mapView.focusFront(state.playerId, enemyId);
    const ctrl = createWarRoomModal(() => state, enemyId, {
      onSetStance: (target, stance) => {
        sound.click();
        act((s) => setWarStance(s, playerId, target, stance));
      },
      onAssignGroup: (groupId, targetId) => {
        sound.select();
        act((s) => assignArmyGroup(s, playerId, groupId, targetId));
      },
      onPeace: (target) => {
        const { state: next, result } = proposePeace(state, playerId, target);
        if (result.accepted) sound.treaty();
        else sound.click();
        if (result.accepted) makeQuietMove(next, { key: 'peace', icon: 'peace', label: 'Barış', target }, 'good');
        else act(() => next);
        return result;
      },
      onOpenPeaceTable: openPeaceTable,
      onOpenHq: () => openArmyHq('groups'),
      onFocusFront: (target) => {
        if (state.playerId) mapView.focusFront(state.playerId, target);
      },
      onClose: closeModal,
    });
    openModal(ctrl.el, ctrl.refresh, ctrl.destroy);
  };

  const mapArea = h('main', { className: 'map-area' });
  const canvas = h('canvas', { className: 'map' });
  const sharedBorders = extractSharedBorders(data.topology, data.numericToId);

  // Haritada sağ tık, uzun basış ya da Q: ülkenin hızlı işleri
  const wheel = createWheel({
    onPick: ({ goal }) => {
      sound.click();
      runGoal(goal);
      // Klavyeyle seçildiyse sıradaki düğme açılan özette olsun
      const focus = document.activeElement; // kapanan çarkın düğmesi bir kare daha odakta görünür
      if (goal.kind === 'act' && (focus === document.body || wheel.el.contains(focus))) firstVisible(gameEl, '.country-actions .action-view button')?.focus({ preventScroll: true });
    },
  });
  let wheelOn: { id: string; at: [number, number] | null } | null = null;
  const openWheel = (id: string, x: number, y: number) => {
    const c = state.countries[id];
    if (!c || gameOver) return;
    endSkip();
    mobileShell.close();
    syncInsets(); // kapanan sayfanın yeri de çarka açılır
    sound.select();
    lastHover = null;
    updateTooltip();
    selectedId = id;
    render();
    wheel.open([x, y], c, wheelItems(state, id), { left: insets.left, top: insets.top, right: mapArea.clientWidth - insets.right, bottom: mapArea.clientHeight - insets.bottom });
    wheelOn = { id, at: mapView.whereIs(id) };
    if (id !== playerId) guide.did('country');
  };
  /** Çark, ülkesi haritadan silinince ya da harita altından kayınca kapanır. */
  const checkWheel = () => {
    if (!wheelOn) return;
    const [was, now] = [wheelOn.at, mapView.whereIs(wheelOn.id)];
    const moved = was && now ? Math.hypot(now[0] - was[0], now[1] - was[1]) > 12 : was !== now;
    if (moved || !state.countries[wheelOn.id]) closeQuick();
  };
  const openWheelHere = () => {
    const id = selectedId && state.countries[selectedId] ? selectedId : playerId;
    mobileShell.close();
    const [x, y] = mapView.whereIs(id) ?? [mapArea.clientWidth / 2, mapArea.clientHeight / 2];
    openWheel(id, x, y);
  };
  const closeQuick = (): boolean => {
    wheelOn = null;
    return wheel.close();
  };

  const mapView = createMapView(canvas, mapFeatures, {
    sharedBorders,
    onMenu: openWheel,
    onViewChange: checkWheel,
    onSelect: (id) => {
      const owner = ownerOf(state, id);
      if (!state.countries[owner]) return;
      selectedId = owner;
      sound.click();
      showCountryCard();
      render();
      if (owner !== playerId) guide.did('country');
    },
    onHover: (info) => {
      lastHover = info;
      updateTooltip();
    },
    onWarClick: (enemyId) => {
      openWarRoom(enemyId);
    },
  });
  mapView.setFxEnabled(fxEnabled);
  document.documentElement.classList.toggle('no-motion', !fxEnabled);

  // Haritanın üstünde duran parçaların payı: odaklama ve ipucu kutusu kalan alanı kullanır.
  let insets = NO_INSETS;
  const syncInsets = () => {
    insets = measureInsets(mapArea, [
      { el: hud.el, side: 'top' },
      { el: sideMenu.el, side: 'left' },
      { el: drawer.el, side: 'left' },
      { el: rightSide, side: 'right' },
      { el: logBar, side: 'bottom' },
    ]);
    insets.bottom = Math.max(insets.bottom, mobileShell.covers); // telefonda ülke, açık sayfanın üstünde kalan haritada ortalanır
    mapView.setInsets(isMobileLayout() ? insets : { ...insets, right: insets.right + MAP_COLUMN });
    for (const [side, px] of Object.entries(insets)) mapArea.style.setProperty(`--in-${side}`, `${px}px`);
  };
  const updateTooltip = () => mapControls.updateTooltip(state, lastHover, mapArea.clientWidth - insets.right, mapArea.clientHeight - insets.bottom);

  /** Eylemler karttadır: telefonda sayfayı açar, dar pencerede kartı örten çekmeceyi kapatır. */
  const showCountryCard = () => {
    mobileShell.onCountrySelected();
    if (isNarrowDesktop()) drawer.close();
  };

  const selectAndFocus = (id: string) => {
    const owner = ownerOf(state, id);
    if (!state.countries[owner]) return;
    selectedId = owner;
    sound.select();
    showCountryCard(); // arama, bildirim ve "bak" da ülke kartını açar
    syncInsets();
    mapView.focusCountry(owner);
    render();
  };

  const focusPlayer = () => {
    if (state.playerId && state.countries[state.playerId]) selectAndFocus(state.playerId);
  };

  const showModes = (open: boolean) => {
    gameEl.classList.toggle('show-modes', open);
    mapControls.setListOpen(open);
  };

  const setMapMode = (mode: MapMode) => {
    showModes(false); // telefonda seçim listeyi kapatır
    if (mapMode === mode) return;
    mapMode = mode;
    mapControls.setMode(mode);
    sound.click();
    render();
  };

  const mapControls = createMapControls({
    onMode: setMapMode,
    onZoomIn: () => mapView.zoomBy(1.5),
    onZoomOut: () => mapView.zoomBy(1 / 1.5),
    onResetView: () => mapView.resetView(),
    onFocusPlayer: focusPlayer,
  });

  const warStrip = createWarStrip({
    onOpenWarRoom: openWarRoom,
  });
  // Savaş afişi okunurken oyun bekler; kapatılınca ya da süresi dolunca kaldığı hızdan sürer.
  const warBanner = createWarBanner((visible) => {
    if (!visible) loop.release('banner');
    if (!disposed) syncClock();
  });
  /** Savaş afişi oyunu yalnız oyuncuya savaş açılınca (ya da ayar öyleyse) bekletir. */
  const showBanner = (payload: WarBannerPayload, urgent = false) => {
    if (urgent || settings.pauses === 'all') loop.hold('banner');
    warBanner.show(payload);
    syncClock();
  };
  /** Afişteki düğmeden açılan pencere kapanana dek de oyun bekler. */
  const openFromBanner = (open: () => void) => () => {
    loop.hold('modal');
    open();
    syncClock();
  };

  const openAdvice = (action: AdviceAction) => {
    if (action.kind === 'trade') openTrade(action.tab);
    else if (action.kind === 'goals') openGoals();
    else if (action.kind === 'council') openCouncil();
    else if (action.kind === 'elections') openElections();
    else if (action.kind === 'finance') openFinance(action.tab);
    else {
      sound.click();
      if (action.kind === 'tab') openPanel(action.tab);
      else {
        selectAndFocus(action.id);
        if (action.aim) countryCard.openAmbition();
      }
    }
  };
  const snoozed = new Map<string, number>(); // öneri → yeniden görüneceği gün; yalnız bu oturumda
  const actionCards = createActionCards({
    onCommand: (c) => {
      if (c.kind === 'open') {
        guide.did('card');
        return openAdvice(c.action);
      }
      if (c.kind === 'peaceTable') return openPeaceTable(c.id);
      const done = runCardCommand(state, c);
      if (!done.ok) sound.click();
      else if (c.kind === 'research') sound.select();
      else sound.treaty();
      const info = done.ok ? cardMove(state, c) : null;
      guide.did('card');
      if (info && c.kind === 'propose') return makeQuietMove(done.state, info, 'good', true);
      const chips = info ? makeMove(done.state, info) : [];
      if (!info) act(() => done.state);
      toasts.push(done.ok ? { tone: 'good', title: done.message, text: '', chips } : { tone: 'alert', title: 'Olmadı', text: done.message });
    },
    onLook: (action) => {
      guide.did('card');
      openAdvice(action);
    },
    onAuto: (task) => flipAuto(task),
    onSnooze: (card) => {
      sound.click();
      const { key, until } = snoozeFor(card, state.day);
      snoozed.set(key, until);
      render();
    },
  });
  const toasts = createToastHost();
  const skipPill = createSkipPill({ onStop: () => endSkip(), onOpen: (id) => selectAndFocus(id) });
  const moments = createMomentStage({
    onDrop: (m) => toasts.push({ tone: 'good', title: `${m.kicker}: ${m.title}`, text: m.text }),
    onOpen: (m) => {
      sound.click();
      if (m.action) openAdvice(m.action);
      else if (m.countryId) selectAndFocus(m.countryId);
    },
  });
  // Danışmana bırakılan işler: basınca geri alınır
  const autoPills = h('div', { className: 'auto-pills', role: 'group', 'aria-label': 'Danışmana bırakılanlar' });
  let autoShown = '';
  const syncAuto = () => {
    const on = AUTO_TASKS.filter((t) => t !== 'offers' && isDelegated(state, t)); // teklifler olağan olarak danışmanda: rozeti yok, Ayarlar'dan değişir
    if (on.join() === autoShown) return;
    autoShown = on.join();
    autoPills.replaceChildren(
      ...on.map((t) => {
        const b = h('button', { className: 'auto-pill', type: 'button', title: `${AUTO_LOOK[t].hint} Basınca kapanır.`, 'aria-label': `${AUTO_LOOK[t].label} danışmanda: kapat` }, [createIcon('auto'), AUTO_LOOK[t].label]);
        b.addEventListener('click', () => flipAuto(t));
        return b;
      }),
    );
  };
  const flipAuto = (task: AutoTask) => {
    const on = !isDelegated(state, task);
    if (on) sound.treaty();
    else sound.click();
    act((s) => runAuto(toggleAuto(s, task)).state);
    toasts.push({ tone: on ? 'good' : 'info', title: on ? `${AUTO_LOOK[task].label} artık danışmanda` : `${AUTO_LOOK[task].label} yeniden sende`, text: on ? AUTO_LOOK[task].hint : '' });
  };
  mapArea.append(...mapView.layers, warStrip.el, warBanner.el, actionCards.el, autoPills, toasts.el, moments.el, skipPill.el, ...mapControls.elements, wheel.el);

  const hud = createHud({
    onSkip: toggleSkip,
    onSpeed: (s) => {
      if (skip) {
        skip.from = s;
        return endSkip();
      }
      sound.click();
      warBanner.hide(); // oyuncu hıza dokunduysa afişi okumuştur
      setSpeed(s);
      if (s > 0) guide.did('time');
    },
    onFind: (goal) => {
      guide.did('find');
      runGoal(goal);
    },
    onRemedy: (action) => openAdvice(action),
    onGauge: () => guide.did('gauge'),
    onGoal: () => guide.did('find'),
    onRankings: openRankings,
    onSettings: openSettings,
    onOpen: (id) => openPlace(id, openPanel),
    onMenu: () => mobileMenu.toggle(),
  });
  const mobileMenu = createMobileMenu({
    items: [
      { id: 'home', label: 'Ülkem', icon: 'home' },
      { id: 'goals', label: 'Hedefler', icon: 'goal' },
      { id: 'news', label: 'Haberler', icon: 'news' },
      { id: 'modes', label: 'Harita modu', icon: 'world' },
      { id: 'search', label: 'Bul', icon: 'search' },
      { id: 'ranking', label: 'Sıralama', icon: 'ranking' },
      { id: 'settings', label: 'Ayarlar', icon: 'settings' },
    ],
    onSelect: (id) => {
      if (id === 'home') {
        mobileShell.open('country');
        focusPlayer();
      } else if (id === 'goals') openGoals();
      else if (id === 'news') showChronicle('log');
      else if (id === 'modes') showModes(!gameEl.classList.contains('show-modes'));
      else if (id === 'search') hud.focusSearch();
      else if (id === 'ranking') openRankings();
      else openSettings();
    },
  });

  const diplomacy = createDiplomacyPanel({
    onCouncil: () => openCouncil(),
    onElections: () => openElections(),
    onRecallEnvoy: (target) => {
      sound.click();
      makeMove(recallEnvoy(state, playerId, target), tileMove({ kind: 'recallEnvoy', target }));
    },
    onRespondProposal: (proposalId, accept) => {
      const offer = state.incomingProposals.find((p) => p.id === proposalId);
      const signed = accept && offer !== undefined && proposalStillValid(state, offer);
      if (signed) sound.treaty();
      else sound.click();
      const next = respondToProposal(state, proposalId, accept);
      if (signed) makeQuietMove(next, { key: `offer-${proposalId}`, icon: 'offer', label: 'Teklif kabul edildi', target: offer.from }, 'good', offer.kind === 'treaty');
      else act(() => next);
    },
    onJoinBloc: (blocId) => {
      const { state: next, result } = applyToJoinBloc(state, playerId, blocId);
      if (result.accepted) sound.treaty();
      else sound.click();
      if (result.accepted) makeQuietMove(next, { key: `bloc-${blocId}`, icon: 'bloc', label: 'Bloka katılım' }, 'good');
      else act(() => next);
      return result;
    },
    onLeaveBloc: (blocId) => {
      sound.click();
      makeQuietMove(leaveBloc(state, playerId, blocId), { key: `leave-${blocId}`, icon: 'bloc', label: 'Bloktan ayrılış' });
    },
    onCreateBloc: (name, kind) => {
      const res = createBloc(state, playerId, name, kind);
      if (res.ok) sound.treaty();
      else sound.click();
      if (res.ok) makeQuietMove(res.state, { key: 'found', icon: 'bloc', label: 'Blok kuruldu' }, 'good');
      else act(() => res.state);
      return { ok: res.ok, message: res.message };
    },
    onJumpCountry: selectAndFocus,
  });

  const military = createMilitaryPanel({
    onOrderUnits: (unitType, count, modelId) => {
      sound.click();
      act((s) => (modelId ? orderModel(s, playerId, modelId, count) : orderUnits(s, playerId, unitType, count)));
    },
    onSupplier: (part, seller) => {
      sound.select();
      act((s) => switchSupplier(s, playerId, part, seller));
    },
    onResearch: (techId) => {
      sound.select();
      act((s) => startResearch(s, playerId, techId));
    },
    onModernize: (model) => {
      sound.select();
      act((s) => modernize(s, playerId, model));
    },
    onLean: (lean) => {
      sound.select();
      act((s) => setLean(s, playerId, lean));
    },
    onRaiseArmy: () => {
      sound.select();
      act((s) => setSpending(s, playerId, 'military', s.countries[playerId].spending.military + RAISE));
    },
    onRetire: (item) => {
      sound.click();
      act((s) => retire(s, playerId, item));
    },
    onStock: (target) => {
      sound.select();
      act((s) => setDefenseStock(s, playerId, target));
    },
    onAssignGroup: (groupId, targetId) => {
      sound.click();
      act((s) => assignArmyGroup(s, playerId, groupId, targetId));
    },
    onOpenHq: (tab) => openArmyHq(tab ?? 'groups'),
    onOpenWarRoom: openWarRoom,
    onOpenPeaceTable: openPeaceTable,
    onSetOccupationPolicy: (regionId, policy) => {
      sound.click();
      act((s) => setOccupationPolicy(s, playerId, regionId, policy));
    },
    onSetStance: (enemy, stance) => {
      sound.click();
      act((s) => setWarStance(s, playerId, enemy, stance));
    },
    onStartNuclear: () => {
      sound.click();
      makeQuietMove(startNuclear(state, playerId), { key: 'nuclear', icon: 'nuclear', label: 'Nükleer program' });
    },
    onAbandonNuclear: () => {
      sound.click();
      makeQuietMove(abandonNuclear(state, playerId), { key: 'nuclear-off', icon: 'nuclear', label: 'Nükleer program bırakıldı' });
    },
    onOpenProgramModal: (branch) => openProgramModal(branch),
    onCancelProgram: (programId) => {
      sound.click();
      act((s) => cancelProgram(s, playerId, programId));
    },
    onUpgradeModel: (modelId) => {
      sound.select();
      act((s) => startUpgradeProgram(s, playerId, modelId));
    },
    onJumpCountry: selectAndFocus,
  });

  const techPanel = createTechPanel({
    onStartResearch: (techId) => {
      sound.select();
      act((s) => startResearch(s, playerId, techId));
    },
    onCancelResearch: (techId) => {
      sound.click();
      act((s) => cancelResearch(s, playerId, techId));
    },
    onOpenTree: openTechTree,
  });

  const countryPanel = createCountryPanel();
  const countryCard = createCountryCard({
    details: countryPanel.el,
    onClose: () => {
      sound.click();
      clearSelection();
      closeSheet();
    },
    onDetails: () => {
      sound.click();
      refreshPanels();
    },
    onCommand: (c) => {
      if (opensWindow(c)) return c.kind === 'council' ? openCouncil(c.target) : c.kind === 'elections' ? openElections(c.target) : c.kind === 'warRoom' ? openWarRoom(c.target) : openPeaceTable(c.target);
      runTileCommand(c);
    },
  });

  const economy = createEconomyPanel({
    onTrade: () => openTrade(),
    onFinance: () => openFinance(),
    onSocial: (value) => {
      makeMove(setSocial(state, playerId, value), { key: 'social', from: bookOf(state, playerId)?.social ?? value, to: value, icon: 'people', label: `Sosyal harcama: ${formatShare(value)}` });
    },
    onTax: (rate) => {
      makeMove(setTaxRate(state, playerId, rate), { key: 'tax', from: state.countries[playerId].taxRate, to: rate, icon: 'money', label: `Vergi: ${formatShare(rate)}` });
    },
    onSpending: (key, value) => {
      makeMove(setSpending(state, playerId, key, value), { key: `spend-${key}`, from: state.countries[playerId].spending[key], to: value, icon: 'money', label: `${SPENDING_LABELS[key]} harcaması: ${formatShare(value)}` });
    },
  });

  const gameEl = h('div', { className: 'game' });
  const log = createLogPanel({
    onSelectCountry: (id) => {
      news.close();
      selectAndFocus(id);
    },
  });
  const journal = createJournalPanel({
    onSelectCountry: (id) => {
      news.close();
      selectAndFocus(id);
    },
  });
  const chronicle = createChronicle({
    log: log.el,
    journal: journal.el,
    onShow: () => {
      sound.click();
      refreshPanels();
    },
  });
  /** Haberleri ya da hamle defterini açar. */
  const showChronicle = (view: 'log' | 'journal') => {
    sound.click();
    chronicle.show(view);
    if (mobileShell.attached) mobileShell.open('log');
    else news.show();
    refreshPanels();
  };
  const news = createNewsStrip({
    panel: chronicle.el,
    onToggle: () => {
      sound.click();
      refreshPanels();
    },
  });

  /** Kapanan panel yarım kalan adımda beklemesin: her açılış ilk görünümle başlar. */
  const resetPanels = () => {
    military.reset();
    techPanel.reset();
  };
  const drawer = createDrawer({
    panels: { economy: economy.el, diplomacy: diplomacy.el, military: military.el, tech: techPanel.el },
    onChange: (id) => {
      if (id === 'economy') guide.did('economy');
      sideMenu.setActive(id);
      gameEl.classList.toggle('drawer-open', id !== null); // dar pencerede panel açıkken ülke kartı gizlenir
      resetPanels();
      refreshPanels();
    },
  });
  const openPanel = (id: PanelId) => (mobileShell.attached ? mobileShell.open(id) : drawer.open(id));
  const togglePanel = (id: PanelId) => (mobileShell.attached ? mobileShell.show(id) : drawer.toggle(id));
  const openPlace = (id: MenuId, panel: (id: PanelId) => void) => {
    if (id === 'trade') openTrade();
    else if (id === 'goals') openGoals();
    else {
      sound.click();
      panel(id);
    }
  };
  const sideMenu = createSideMenu({ onSelect: (id) => openPlace(id, togglePanel) });

  const rightSide = h('aside', { className: 'side' }, [countryCard.el]);
  const logBar = h('footer', { className: 'log' }, [news.el]);
  gameEl.append(hud.el, mobileMenu.el, mapArea, sideMenu.el, drawer.el, rightSide, logBar);

  // Telefon kabuğu: aynı panel elemanlarını alt sayfaya taşır, masaüstüne dönünce yerlerine koyar.
  const mobileShell = createMobileShell({
    panels: { country: countryCard.el, economy: economy.el, diplomacy: diplomacy.el, military: military.el, tech: techPanel.el, log: chronicle.el },
    onTrade: () => openTrade(),
    onDetach: () => {
      mobileMenu.close(); // masaüstünde görünmeyen açık liste Esc'i yutmasın
      showModes(false);
      drawer.restore();
      refreshPanels();
    },
    onSheetChange: (open) => {
      gameEl.classList.toggle('sheet-open', open);
      syncInsets();
    },
    onShow: (tab) => {
      if (tab === 'economy') guide.did('economy');
      resetPanels();
      refreshPanels();
    },
  });
  gameEl.append(mobileShell.el);
  const syncLayout = (mobile: boolean) => (mobile ? mobileShell.attach() : mobileShell.detach());
  syncLayout(isMobileLayout());
  const stopLayoutWatch = watchLayout(syncLayout);
  app.replaceChildren(gameEl);
  const insetWatch = new ResizeObserver(syncInsets); // pencere, çekmece ya da kart boyut değiştirince
  for (const el of [mapArea, hud.el, sideMenu.el, drawer.el, rightSide, logBar]) insetWatch.observe(el);
  syncInsets();
  // Sararken karta ya da öneriye basmak oyuncunun karar anıdır
  for (const el of [rightSide, actionCards.el]) el.addEventListener('click', () => skip && endSkip(), true);

  const togglePause = () => {
    if (stopSkipping()) return;
    if (loop.speed === 0) setSpeed(resumeSpeed);
    else {
      resumeSpeed = loop.speed;
      setSpeed(0);
    }
    if (loop.speed > 0) guide.did('time');
  };
  const commands: Record<FinderCommand, () => void> = {
    army: () => openArmyHq('groups'),
    production: () => {
      openAdvice({ kind: 'tab', tab: 'military' });
      military.openProduction();
    },
    fleet: () => {
      openAdvice({ kind: 'tab', tab: 'military' });
      military.openFleet();
    },
    armyCost: () => {
      openAdvice({ kind: 'tab', tab: 'military' });
      military.openCost();
    },
    techTree: openTechTree,
    rankings: openRankings,
    settings: openSettings,
    saves: openSaves,
    home: focusPlayer,
    journal: () => showChronicle('journal'),
    news: () => showChronicle('log'),
    guide: () => startGuide(),
    pause: togglePause,
    skip: toggleSkip,
    autoResearch: () => flipAuto('research'),
    autoOffers: () => flipAuto('offers'),
    wheel: openWheelHere,
  };
  const runGoal = (goal: Exclude<FinderGoal, { kind: 'gauge' | 'fill' }>) => {
    if (goal.kind === 'country') selectAndFocus(goal.id);
    else if (goal.kind === 'open') openAdvice(goal.action);
    else if (goal.kind === 'mode') setMapMode(goal.mode);
    else if (goal.kind === 'command') commands[goal.id]();
    else {
      selectAndFocus(goal.target);
      countryCard.openAct(goal.tile);
    }
  };

  const spot = (selector: string) => () => firstVisible(gameEl, selector);
  const guide = createGuide({
    steps: [
      { id: 'gauge', icon: 'stability', title: 'Ülkenin nabzı', text: 'Bu halkalar ülkenin durumudur; kırmızı olan acildir. Birine dokun: neden değiştiğini ve ne yapabileceğini gösterir.', target: spot('.hud-gauges .ring') },
      { id: 'card', icon: 'offer', title: 'Sıradaki iş', text: 'Kartlar şu an en çok işine yarayacak işleri önerir. Altın düğme yapar, göz düğmesi ayrıntıyı açar.', target: spot('.action-cards .action-card') },
      {
        id: 'country',
        icon: 'world',
        title: 'Bir komşuna dokun',
        text: 'Haritadan bir ülke seç. Kartında onunla yapabileceğin her iş durur; onaylamadan önce kazancını ve bedelini görürsün.',
        onShow: () => {
          mobileShell.close();
          selectedId = playerId;
          mapView.focusCountry(playerId);
          render();
          const near = [...(state.neighbors[playerId] ?? [])].map((id) => state.countries[ownerOf(state, id)]).filter((c) => c && c.id !== playerId).sort((a, b) => b.gdp - a.gdp)[0];
          const point = () => {
            if (disposed || !near || guide.step !== 'country') return;
            mapView.play([{ kind: 'ring', to: near.id, tone: 'gold', label: 'Buraya dokun' }, { kind: 'glow', to: near.id, tone: 'gold' }]);
            setTimeout(point, 3200); // dokunana kadar
          };
          point();
        },
      },
      { id: 'economy', icon: 'money', title: 'Para nereden gelir', text: 'Vergi, sağlık, eğitim ve sosyal harcama burada. Bütçe açık verirse borç ve faiz büyür.', target: spot('.side-menu .menu-btn, .mnav-btn') },
      { id: 'find', icon: 'search', title: 'Aradığını yaz', text: '“Borç”, “veto” ya da “Rusya yaptırım” yaz: Bul seni doğrudan oraya götürür.', target: spot('.hud-search-btn, .hud-more') },
      { id: 'time', icon: 'later', title: 'Zamanı başlat', text: '1× günleri akıtır. Sondaki çift ok, önemli bir şey olana kadar sarar. Hamlelerinin sonucu 90 gün sonra sana bildirilir.', target: spot('.hud-speed-btn:nth-child(2)') },
    ],
    onEnd: () => markGuideSeen(),
  });
  gameEl.append(guide.el);
  const startGuide = () => {
    drawer.close();
    news.close();
    guide.start();
  };
  window.addEventListener('resize', guide.place);

  let gameOver = false;
  let victoryShown = Boolean(state.victory?.achieved);
  let closeNotice: (() => void) | null = null; // açık pencere yalnızca bilgi veriyorsa Esc de kapatır
  const electionNights: ElectionResult[] = []; // okunmayı bekleyen seçim gecesi
  const eventNotices: EventNotice[] = []; // penceresi açılacak seçeneksiz olaylar
  let reportTold = 0; // bildirimi gösterilen yıl raporu
  let reportWanted = false;
  /** Yıl raporu oyunu durdurmaz: bildirime basınca ya da Hedefler'den açılır. */
  const tellReport = () => {
    const report = unreadReport(state);
    if (!report || settings.pauses === 'all' || report.year === reportTold) return;
    reportTold = report.year;
    toasts.push({ tone: 'info', title: `${reportTitle(report)} hazır`, text: 'Bas ve yılı gör; sonra da Hedefler’de durur.', durationMs: EVENT_TOAST_MS, onClick: () => ((reportWanted = unreadReport(state) !== null), render()) });
  };
  const openDialog = (el: HTMLElement) => {
    dialog = el;
    app.append(el);
    loop.hold('dialog');
    syncClock();
  };
  const closeDialog = () => {
    dialog?.remove();
    dialog = null;
    loop.release('dialog');
    render(); // sırada bekleyen pencere varsa açar
  };
  /** Pencerede verilen karar: pencere kapanır, etkisi rozetlerle görünür. */
  const closeDialogWith = (next: GameState, info: MoveInfo) => {
    dialog?.remove();
    dialog = null;
    loop.release('dialog');
    makeQuietMove(next, info);
  };
  type TrackedWar = { enemyId: string; enemyName: string; kind: 'land' | 'naval'; adv: number; alertedPos: boolean; alertedNeg: boolean; alertedVictory: boolean };
  const trackedWars = new Map<string, TrackedWar>();
  for (const w of warsOf(state, playerId)) {
    const enemyId = w.attacker === playerId ? w.defender : w.attacker;
    const adv = w.attacker === playerId ? w.control : -w.control;
    trackedWars.set(enemyId, {
      enemyId,
      enemyName: state.countries[enemyId]?.name ?? enemyId,
      kind: w.kind,
      adv,
      alertedPos: adv >= 50,
      alertedNeg: adv <= -50,
      alertedVictory: adv >= 99.5,
    });
  }

  let warsBefore = state; // savaşın nasıl bittiği önceki durumla karşılaştırılarak anlaşılır
  function syncWarNotifications(): void {
    const me = state.countries[playerId];
    if (!me) return;
    const currentWars = warsOf(state, playerId);
    const activeIds = new Set<string>();

    for (const w of currentWars) {
      const enemyId = w.attacker === playerId ? w.defender : w.attacker;
      const enemyName = state.countries[enemyId]?.name ?? enemyId;
      const adv = w.attacker === playerId ? w.control : -w.control;
      activeIds.add(enemyId);

      const prev = trackedWars.get(enemyId);
      if (!prev) {
        const iAttacked = w.attacker === playerId;
        trackedWars.set(enemyId, {
          enemyId,
          enemyName,
          kind: w.kind,
          adv,
          alertedPos: adv >= 50,
          alertedNeg: adv <= -50,
          alertedVictory: adv >= 99.5,
        });
        if (!iAttacked) sound.war();
        showBanner({
          tone: 'alert',
          kicker: w.kind === 'naval' ? 'Denizaşırı Savaş Başladı' : 'Kara Cephesi Açıldı',
          title: iAttacked ? `${enemyName} Üzerine Harekât Başlatıldı` : `${enemyName} Savaş İlan Etti`,
          detail: 'Ordu gruplarını cepheye sevk edip Harekât Odası üzerinden çatışmayı yönetebilirsin.',
          actionLabel: 'Harekât Odasını Aç',
          onAction: openFromBanner(() => openWarRoom(enemyId)),
        }, !iAttacked);
      } else {
        if (!prev.alertedVictory && adv >= 99.5) {
          prev.alertedVictory = true;
          sound.victory();
          showBanner({
            tone: 'victory',
            kicker: 'Kesin Cephe Zaferi',
            title: `${enemyName} Direnişi Kırıldı — Barış Masası Hazır`,
            detail: tableTerms(state, enemyId, true),
            actionLabel: 'Barış Masasını Aç',
            onAction: openFromBanner(() => openPeaceTable(enemyId)),
          });
        } else if (!prev.alertedPos && adv >= 50) {
          prev.alertedPos = true;
          sound.breakthrough();
          showBanner({
            tone: 'breakthrough',
            kicker: 'Cephe Yarıldı',
            title: `${enemyName} Cephesinde Büyük İlerleme (+%${Math.round(adv)})`,
            detail: `Taarruz üstünlüğü sende. ${tableTerms(state, enemyId, false)}`,
            actionLabel: 'Barış Masası',
            onAction: openFromBanner(() => openPeaceTable(enemyId)),
          });
        } else if (!prev.alertedNeg && adv <= -50) {
          prev.alertedNeg = true;
          sound.war();
          showBanner({
            tone: 'alert',
            kicker: 'Kritik Cephe Uyarısı',
            title: `${enemyName} Cephesinde Savunma Çöküyor (−%${Math.round(Math.abs(adv))})`,
            detail: 'Acil takviye birlik sevk et veya taktik duruşu Savunma konumuna al.',
            actionLabel: 'Harekât Odasını Aç',
            onAction: openFromBanner(() => openWarRoom(enemyId)),
          });
        }
        prev.adv = adv;
      }
    }

    for (const [enemyId, prev] of [...trackedWars.entries()]) {
      if (!activeIds.has(enemyId)) {
        trackedWars.delete(enemyId);
        const banner = warEndBanner(warsBefore, state, enemyId, prev.enemyName);
        if (banner.tone === 'victory') sound.victory();
        else sound.war();
        showBanner(banner, banner.tone === 'alert');
      }
    }
    warsBefore = state;
  }

  // Başarımlar: durum her değiştiğinde yeni koşullar denetlenir, Steam'e bildirilir ve kalıcı tutulur.
  // Başarım denetimi oyunu asla durdurmaz: beklenmedik bir hata (ör. elle bozulmuş kayıt) bir kez uyarılır.
  let achievementBase = state;
  let achievementWarned = false;
  const checkAchievements = () => {
    if (state === achievementBase) return;
    try {
      const fresh = newAchievements(achievementBase, state, unlockedAchievements);
      if (fresh.length > 0) {
        for (const id of fresh) {
          unlockedAchievements.add(id);
          getDesktop()?.steam.unlock(id);
          const def = ACHIEVEMENTS.find((a) => a.id === id);
          if (def) toasts.push({ tone: 'good', title: `Başarım açıldı: ${def.name}`, text: def.description });
        }
        saveUnlocked(unlockedAchievements);
      }
    } catch (err) {
      if (!achievementWarned) console.warn('Başarım denetimi atlandı:', err);
      achievementWarned = true;
    }
    achievementBase = state;
  };

  // Bildirim kartları: anlaşmalar ve zafer kilometre taşları. Savaş başlangıç ve bitişini büyük savaş afişi zaten duyurur.
  let noticeBase = state;
  const shownMilestones = new Set<string>();
  let armyWarned = -Infinity;
  const pushNotices = () => {
    if (state === noticeBase) return;
    const quiet = quietDeals;
    quietDeals = false;
    for (const n of playerEventNotices(noticeBase, state)) {
      if (stopsGame(n.kind, settings.pauses)) eventNotices.push(n);
      else toasts.push({ ...eventToast(n), onClick: () => (eventNotices.push(n), render()) });
    }
    if (!isDelegated(state, 'offers')) for (const p of newOffers(noticeBase, state)) toasts.push({ tone: 'info', title: `Teklif: ${state.countries[p.from]?.name ?? p.from}`, text: p.summary, onClick: () => openPanel('diplomacy') });
    const night = freshElection(noticeBase, state);
    if (night) electionNights.push(night);
    const scenes = momentsBetween(noticeBase, state).filter((m) => !m.notice || !shownMilestones.has(m.notice));
    for (const m of scenes) {
      moments.push(m);
      if (m.notice?.startsWith('milestone-')) shownMilestones.add(m.notice);
    }
    if (scenes.length > 0) sound.victory();
    const staged = new Set(scenes.map((m) => m.notice));
    for (const n of noticesBetween(noticeBase, state)) {
      if (staged.has(n.id)) continue; // sahnesi oynuyor
      if (n.id.startsWith('war-')) continue;
      if (quiet && n.id.startsWith('treaty-') && !n.id.startsWith('treaty-end')) continue; // danışman imzaladı: haber şeridinde ve Diplomasi'de
      if (n.id.startsWith('milestone-')) {
        if (shownMilestones.has(n.id)) continue; // oturumda bir kez: koşul gidip gelirse kart yağmuru olmasın
        shownMilestones.add(n.id);
      }
      if (n.id.startsWith('army-cost')) {
        if (Math.abs(state.day - armyWarned) < ARMY_WARN_DAYS) continue; // kaydırıcı ileri geri oynarken yinelenmesin
        armyWarned = state.day;
      }
      const target = n.countryId;
      toasts.push({ tone: n.tone, title: n.title, text: n.text, ...(moveChips.length > 0 && ANNOUNCEMENTS.has(n.title) ? { chips: moveChips.splice(0) } : {}), ...(target ? { onClick: () => selectAndFocus(target) } : {}) });
    }
    noticeBase = state;
  };

  let fxBase = state;
  /** Son çizimden beri dünyada olanlar haritada bir kez oynar. */
  const playEffects = () => {
    if (state === fxBase) return;
    mapView.play(mapEffects(fxBase, state));
    fxBase = state;
  };

  /** Yalnızca görünen panelleri yeniler; gizli panel açıldığı anda yenilenir. */
  function refreshPanels(): void {
    const shown = (id: MobileTab): boolean =>
      mobileShell.attached ? mobileShell.current === id : id === 'country' || (id === 'log' ? news.open : drawer.current === id);
    if (shown('country')) {
      const id = selectedId ?? playerId;
      countryCard.update(state, id);
      if (countryCard.detailsOpen) countryPanel.update(state, id, history);
    }
    if (shown('economy')) economy.update(state);
    if (shown('diplomacy')) diplomacy.update(state);
    if (shown('military')) military.update(state);
    if (shown('tech')) techPanel.update(state);
    if (shown('log')) {
      if (chronicle.current === 'log') log.update(state.log);
      else journal.update(state);
    }
    if (!mobileShell.attached) news.update(state.log);
  }

  function render(): void {
    if (disposed) return;
    checkAchievements();
    pushNotices();
    tellReport();
    if (selectedId && !state.countries[selectedId]) {
      selectedId = state.countries[ownerOf(state, selectedId)] ? ownerOf(state, selectedId) : null;
    }
    syncWarNotifications();
    syncClock();
    mapView.render(state, selectedId, mapMode);
    playEffects();
    warStrip.update(state);
    const badges = menuBadges(state);
    badges.goals += Math.max(0, (state.priorities?.total ?? 0) - seenPriorities) + (unreadReport(state) ? 1 : 0);
    sideMenu.setBadges(badges);
    mobileShell.setBadges(badges);
    if (lastHover) updateTooltip();
    actionCards.update(screenCards(state, snoozed));
    syncAuto();
    checkWheel();
    const me = state.countries[playerId];
    refreshPanels();
    activeModalRefresh?.();
    guide.place();

    if (!dialog && me) {
      if (state.pendingWarCall) {
        sound.war();
        saveGame('autosave', state, history);
        openDialog(
          createWarCallDialog(state, (honor) => {
            if (honor) sound.war();
            else sound.click();
            const ally = state.pendingWarCall?.allyId;
            const next = respondToWarCall(state, honor);
            closeDialogWith(next, { key: 'call', icon: 'alliance', label: honor ? 'Müttefikin savaşına girildi' : 'Müttefik yalnız bırakıldı', ...(ally ? { target: ally } : {}) });
          }),
        );
      } else if (standoffOf(state)) {
        sound.war();
        saveGame('autosave', state, history);
        openDialog(
          createStandoffDialog(state, (press) => {
            sound.click();
            const { fallout } = state.nuclear!;
            state = respondToStandoff(state, press);
            if (press && state.nuclear!.fallout === fallout) toasts.push({ tone: 'good', title: 'Kriz atlatıldı', text: 'Karşı taraf geri adım attı; savaş sürüyor.' });
            closeDialog();
          }),
        );
        dialog!.querySelector<HTMLElement>('[role="alertdialog"]')?.focus();
      } else if (state.pendingDecision) {
        sound.decision();
        saveGame('autosave', state, history);
        openDialog(
          createDecisionDialog(state, (option) => {
            sound.click();
            const { kind } = state.pendingDecision!;
            const label = EVENTS[kind].options[option]?.label;
            const next = resolveDecision(state, option);
            closeDialogWith(next, { key: `event-${kind}`, icon: 'note', label: label ? `${EVENTS[kind].label}: ${label}` : EVENTS[kind].label });
          }),
        );
      } else if (electionNights.length > 0) {
        const night = electionNights.shift()!;
        if (night.won) sound.treaty();
        else sound.decision();
        closeNotice = () => {
          closeNotice = null;
          sound.click();
          closeDialog();
        };
        openDialog(createElectionNight(state, night, closeNotice));
        dialog!.querySelector('button')?.focus({ preventScroll: true });
      } else if (eventNotices.length > 0) {
        sound.decision();
        closeNotice = () => {
          closeNotice = null;
          sound.click();
          closeDialog();
        };
        openDialog(createEventNotice(eventNotices.shift()!, closeNotice));
        dialog!.querySelector('button')?.focus({ preventScroll: true }); // uzun pencere sonundan açılmasın
      } else if (unreadReport(state) && (reportWanted || settings.pauses === 'all')) {
        reportWanted = false;
        const report = unreadReport(state)!;
        sound.decision();
        closeNotice = () => {
          closeNotice = null;
          sound.click();
          state = readReport(state); // okunmadan kapanan oyunda rapor yüklemeden sonra yeniden açılır
          closeDialog();
        };
        openDialog(createYearReport(state, report, closeNotice));
        dialog!.querySelector('button')?.focus({ preventScroll: true }); // uzun pencere sonundan açılmasın
      }
    }

    // Zafer bir kez gösterilir; zaten kazanılmış bir kayıt yüklenince yeniden açılmaz.
    const won = state.victory?.achieved;
    if (me && won && !victoryShown && !gameOver && !dialog) {
      victoryShown = true;
      loop.hold('victory');
      syncClock();
      sound.victory();
      saveGame('autosave', state, history);
      const originalCountry = data.countries.find((c) => c.id === playerId);
      showGameOver(
        app,
        gameEl,
        `${VICTORY_SUMMARY[won.path]} Dilersen oynamaya devam edebilirsin.`,
        () => showStartScreen(data, mapFeatures),
        {
          outcome: 'victory',
          victoryName: VICTORY_NAMES[won.path],
          countryId: playerId,
          countryName: me.name,
          day: state.day,
          peakGdp: history.reduce((m, sample) => Math.max(m, sample.gdp), originalCountry?.gdp ?? me.gdp),
          treatiesCount: Object.values(state.treaties).filter((t) => t.a === playerId || t.b === playerId).length,
          annexedCount: Object.values(state.annexed).filter((owner) => owner === playerId).length,
        },
        () => {
          loop.release('victory');
          render();
        },
      );
    }

    if (!me && !gameOver) {
      gameOver = true;
      skip = null;
      skipPill.hide();
      closeQuick();
      loop.setSpeed(0);
      syncClock();
      sound.war();
      const text = [...state.log].reverse().find((e) => e.text.startsWith('Ülken'))?.text ?? 'Ülken artık haritada yok.';
      const originalCountry = data.countries.find((c) => c.id === playerId);
      const peakGdp = history.reduce((m, sample) => Math.max(m, sample.gdp), originalCountry?.gdp ?? 0);
      const annexedCount = Object.values(state.annexed).filter((owner) => owner === playerId).length;
      showGameOver(app, gameEl, text, () => showStartScreen(data, mapFeatures), {
        outcome: 'defeat',
        countryId: playerId,
        countryName: originalCountry?.name ?? playerId,
        day: state.day,
        peakGdp,
        treatiesCount: Object.values(state.treaties).filter((t) => t.a === playerId || t.b === playerId).length,
        annexedCount,
      });
    }
  }

  /** Seçimi bırakır: kart yeniden oyuncunun ülkesini gösterir. */
  const clearSelection = (): boolean => {
    if (selectedId === playerId) return false;
    selectedId = playerId;
    render();
    return true;
  };
  const closeCardView = (): boolean => {
    const visible = mobileShell.attached ? mobileShell.current === 'country' : rightSide.offsetParent !== null || rightSide.offsetWidth > 0;
    return visible && countryCard.back();
  };
  /** Açık panelin alt görünümünü kapatır. */
  const closePanelView = (): boolean => {
    const tab = mobileShell.attached ? mobileShell.current : drawer.current;
    return tab === 'tech' ? techPanel.back() : tab === 'military' && military.back();
  };
  const closeSheet = (): boolean => {
    if (mobileShell.current === null) return false;
    mobileShell.close();
    return true;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (isFullscreenKey(event)) {
      event.preventDefault();
      toggleFullscreen();
      return;
    }
    if (gameOver) return;
    if (event.key === 'Escape' && closeNotice) {
      event.preventDefault();
      closeNotice();
      return;
    }
    if (event.key === 'Escape' && modal && !dialog) {
      event.preventDefault();
      if (!activeModalBack?.()) closeModal();
      return;
    }
    if (dialog || modal || isTextEntry(event.target)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!firstHandled([closeQuick, stopSkipping, hud.closePopover, mobileMenu.close, news.close, closeCardView, closePanelView, closeSheet, drawer.close, guide.close, clearSelection])) openSettings();
      return;
    }

    if (!isShortcut(event)) return;

    if (event.code === 'Space') {
      event.preventDefault();
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      if (warBanner.visible) {
        warBanner.hide(); // önce afişi kapatır: seçili hız varsa oyun sürer
        if (loop.running) return;
      }
      togglePause();
      return;
    }
    if (event.key === '/') {
      event.preventDefault();
      hud.focusSearch();
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      focusPlayer();
      return;
    }
    if (event.key === 'n' || event.key === 'N') {
      event.preventDefault();
      if (!event.repeat) toggleSkip();
      return;
    }
    if (event.key === 'q' || event.key === 'Q' || event.key === 'ContextMenu') {
      event.preventDefault();
      if (!closeQuick()) openWheelHere();
      return;
    }
    if (event.key === 'e' || event.key === 'E') {
      event.preventDefault();
      togglePanel('economy');
      return;
    }
    if (event.key === 'd' || event.key === 'D') {
      event.preventDefault();
      togglePanel('diplomacy');
      return;
    }
    if (event.key === 'o' || event.key === 'O') {
      event.preventDefault();
      openArmyHq('groups');
      return;
    }
    if (event.key === 't' || event.key === 'T') {
      event.preventDefault();
      openTechTree();
      return;
    }
    if (event.key === 'b' || event.key === 'B') {
      event.preventDefault();
      openTrade();
      return;
    }
    if (event.key === 'h' || event.key === 'H') {
      event.preventDefault();
      openGoals();
      return;
    }
    const modeMatch = MAP_MODES.find((m) => m.key === event.key);
    if (modeMatch) {
      event.preventDefault();
      setMapMode(modeMatch.id);
    }
  };

  window.addEventListener('keydown', onKeyDown);

  const stopClock = runClock(loop);

  activeCleanup = () => {
    disposed = true;
    stopClock();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', guide.place);
    stopLayoutWatch();
    insetWatch.disconnect();
    warBanner.destroy();
    moments.clear();
    skipPill.hide();
    closeQuick();
    closeModal();
    dialog?.remove();
    mapView.destroy();
  };

  render();
  if (!loaded && state.priorities?.active.length) {
    const briefing = createBriefing(state, () => {
      sound.select();
      closeModal();
    });
    loop.hold('modal'); // pencere kapanınca bırakılır
    openModal(briefing, undefined, () => queueMicrotask(() => !disposed && !guideSeen() && startGuide())); // Esc ile kapansa da tur başlar
    syncClock();
    briefing.querySelector<HTMLElement>('.briefing-start')?.focus();
  }
  // İlk açılışta oyuncunun ülkesine akıcı biçimde odaklan
  requestAnimationFrame(() => {
    if (!disposed && state.playerId) mapView.focusCountry(state.playerId);
  });
}

async function boot(): Promise<void> {
  applySettings(settings);
  syncUnlocked(unlockedAchievements, getDesktop()?.steam);
  app.replaceChildren(
    h('div', { className: 'boot-screen' }, [
      h('h1', { text: 'Küresel Denge' }),
      h('p', { className: 'loading', text: 'Dünya haritası ve ekonomik veriler yükleniyor…' }),
    ]),
  );
  try {
    const data = await loadGameData();
    const mapFeatures = joinFeatures(data.topology, data.numericToId);
    showStartScreen(data, mapFeatures);
  } catch (err) {
    console.error(err);
    app.replaceChildren(
      h('div', { className: 'boot-screen' }, [
        h('h1', { text: 'Küresel Denge' }),
        h('p', { className: 'error', text: 'Oyun verisi yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.' }),
      ]),
    );
  }
}

void boot();
