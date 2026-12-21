import './style.css';
import { loadGameData } from './data/load';
import { isTextEntry } from './game/keys';
import { GameLoop, type Speed } from './game/loop';
import { joinFeatures } from './map/geo';
import { createMapView, ownerOf, type MapMode } from './map/renderer';
import { frontKey, setDeployment } from './sim/military/forces';
import { orderTroops } from './sim/military/recruit';
import { declareWar, proposePeace } from './sim/military/war';
import { cancelTreaty, imposeSanction, liftSanction, proposeTreaty, sendAid } from './sim/diplomacy/treaties';
import { setSpending, setTaxRate } from './sim/actions';
import { advanceDays, createGame } from './sim/game';
import { createCountryPanel } from './ui/countryPanel';
import { createDiplomacyPanel } from './ui/diplomacyPanel';
import { h } from './ui/dom';
import { createEconomyPanel } from './ui/economyPanel';
import { showGameOver } from './ui/gameOver';
import { createDecisionDialog } from './ui/decisionDialog';
import { resolveDecision } from './sim/events/engine';
import { createHud } from './ui/hud';
import { createLogPanel } from './ui/logPanel';
import { createMilitaryPanel } from './ui/militaryPanel';
import { createSourcesScreen } from './ui/sourcesScreen';
import { createStartScreen } from './ui/startScreen';
import { createTabs } from './ui/tabs';

type GameData = Awaited<ReturnType<typeof loadGameData>>;

const app = document.getElementById('app')!;

function startGame(data: GameData, playerId: string): void {
  // Her oyun farklı olaylarla başlasın: tohum saatten (aynı tohum aynı olayları verir).
  const seed = Date.now() % 2147483647 || 1;
  let state = createGame(data.countries, playerId, data.neighbors, data.history, data.dependencies, seed);
  let mapMode: MapMode = 'political';
  let selectedId: string | null = playerId;
  let resumeSpeed: Speed = 1;

  const loop = new GameLoop({
    onDays: (days) => {
      state = advanceDays(state, days); // karar çıkarsa o gün durur
      render();
    },
  });
  const setSpeed = (s: Speed) => {
    loop.setSpeed(s);
    render();
  };

  const sources = createSourcesScreen(() => sources.remove());
  const hud = createHud({
    onSpeed: setSpeed,
    onSources: () => app.append(sources),
    onMapMode: (mode) => {
      mapMode = mode;
      render();
    },
  });
  const act = (change: (s: typeof state) => typeof state) => {
    state = change(state);
    render();
  };
  const diplomacy = createDiplomacyPanel({
    onPropose: (target, type) => {
      const { state: next, result } = proposeTreaty(state, playerId, target, type);
      state = next;
      render();
      return result;
    },
    onCancel: (target, type) => act((s) => cancelTreaty(s, playerId, target, type)),
    onSanction: (target, on) => act((s) => (on ? imposeSanction(s, playerId, target) : liftSanction(s, playerId, target))),
    onAid: (target) => act((s) => (s.countries[playerId] ? sendAid(s, playerId, target, s.countries[playerId].gdp / 1000) : s)),
  });
  const military = createMilitaryPanel({
    onRecruit: (count) => act((s) => orderTroops(s, playerId, count)),
    onDeploy: (target, delta) => act((s) => setDeployment(s, playerId, target, (s.deployments[frontKey(playerId, target)] ?? 0) + delta)),
    onDeclareWar: (target) => act((s) => declareWar(s, playerId, target)),
    onPeace: (target) => {
      const { state: next, result } = proposePeace(state, playerId, target);
      state = next;
      render();
      return result;
    },
  });
  const countryPanel = createCountryPanel();
  const economy = createEconomyPanel({
    onTax: (rate) => {
      state = setTaxRate(state, playerId, rate);
      render();
    },
    onSpending: (key, value) => {
      state = setSpending(state, playerId, key, value);
      render();
    },
  });
  const log = createLogPanel();
  const canvas = h('canvas', { className: 'map' });

  const gameEl = h('div', { className: 'game' }, [
    hud.el,
    h('main', { className: 'map-area' }, [canvas]),
    h('aside', { className: 'side' }, [
      countryPanel.el,
      createTabs([
        { id: 'economy', label: 'Ekonomi', el: economy.el },
        { id: 'diplomacy', label: 'Diplomasi', el: diplomacy.el },
        { id: 'military', label: 'Askeri', el: military.el },
      ]).el,
    ]),
    h('footer', { className: 'log' }, [log.el]),
  ]);
  app.replaceChildren(gameEl);

  const mapView = createMapView(canvas, joinFeatures(data.topology, data.numericToId), {
    onSelect: (id) => {
      selectedId = ownerOf(state, id);
      render();
    },
  });

  let gameOver = false;
  let dialog: HTMLElement | null = null;
  function render(): void {
    if (selectedId && !state.countries[selectedId]) selectedId = state.countries[ownerOf(state, selectedId)] ? ownerOf(state, selectedId) : null;
    hud.update(state, loop.speed);
    mapView.render(state, selectedId, mapMode);
    countryPanel.update(selectedId ? (state.countries[selectedId] ?? null) : null);
    const me = state.countries[playerId];
    if (me) economy.update(me, state.lastChanges);
    log.update(state.log);
    diplomacy.update(state, selectedId);
    military.update(state, selectedId);
    if (state.pendingDecision && !dialog && me) {
      // Karar bekleyen olay: oyun durur, pencere bir kez gösterilir; boşlukla önceki hıza dönülür.
      if (loop.speed !== 0) resumeSpeed = loop.speed;
      loop.setSpeed(0);
      hud.update(state, loop.speed);
      dialog = createDecisionDialog(state, (option) => {
        state = resolveDecision(state, option);
        dialog?.remove();
        dialog = null;
        render();
      });
      app.append(dialog);
    }
    if (!me && !gameOver) {
      gameOver = true;
      loop.setSpeed(0);
      hud.update(state, loop.speed); // duraklatma HUD'da da görünsün
      const text = [...state.log].reverse().find((e) => e.text.startsWith('Ülken'))?.text ?? 'Ülken artık haritada yok.';
      showGameOver(app, gameEl, text, () => location.reload());
    }
  }

  window.addEventListener('keydown', (event) => {
    if (gameOver || dialog || event.code !== 'Space' || isTextEntry(event.target)) return;
    event.preventDefault();
    // Odaktaki düğme/kaydırıcı boşluğu kendisi de işlemesin (ör. "2x" düğmesine yeniden basılması).
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (loop.speed === 0) setSpeed(resumeSpeed);
    else {
      resumeSpeed = loop.speed;
      setSpeed(0);
    }
  });

  const frame = (now: number) => {
    loop.frame(now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  render();
}

async function boot(): Promise<void> {
  app.replaceChildren(h('p', { className: 'loading', text: 'Yükleniyor…' }));
  try {
    const data = await loadGameData();
    app.replaceChildren(createStartScreen(data.countries, (id) => startGame(data, id)));
  } catch (err) {
    console.error(err);
    app.replaceChildren(h('p', { className: 'error', text: 'Oyun verisi yüklenemedi. Sayfayı yenilemeyi dene.' }));
  }
}

void boot();
