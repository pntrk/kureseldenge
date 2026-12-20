import './style.css';
import { loadGameData } from './data/load';
import { isTextEntry } from './game/keys';
import { GameLoop, type Speed } from './game/loop';
import { joinFeatures } from './map/geo';
import { createMapView } from './map/renderer';
import { setSpending, setTaxRate } from './sim/actions';
import { createGame, tick } from './sim/game';
import { createCountryPanel } from './ui/countryPanel';
import { h } from './ui/dom';
import { createEconomyPanel } from './ui/economyPanel';
import { createHud } from './ui/hud';
import { createLogPanel } from './ui/logPanel';
import { createSourcesScreen } from './ui/sourcesScreen';
import { createStartScreen } from './ui/startScreen';

type GameData = Awaited<ReturnType<typeof loadGameData>>;

const app = document.getElementById('app')!;

function startGame(data: GameData, playerId: string): void {
  let state = createGame(data.countries, playerId);
  let selectedId: string | null = playerId;
  let resumeSpeed: Speed = 1;

  const loop = new GameLoop({
    onDays: (days) => {
      for (let i = 0; i < days; i++) state = tick(state);
      render();
    },
  });
  const setSpeed = (s: Speed) => {
    loop.setSpeed(s);
    render();
  };

  const sources = createSourcesScreen(() => sources.remove());
  const hud = createHud({ onSpeed: setSpeed, onSources: () => app.append(sources) });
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

  app.replaceChildren(
    h('div', { className: 'game' }, [
      hud.el,
      h('main', { className: 'map-area' }, [canvas]),
      h('aside', { className: 'side' }, [countryPanel.el, economy.el]),
      h('footer', { className: 'log' }, [log.el]),
    ]),
  );

  const mapView = createMapView(canvas, joinFeatures(data.topology, data.numericToId), {
    onSelect: (id) => {
      selectedId = id;
      render();
    },
  });

  function render(): void {
    hud.update(state, loop.speed);
    mapView.render(state, selectedId);
    countryPanel.update(selectedId ? (state.countries[selectedId] ?? null) : null);
    economy.update(state.countries[playerId], state.lastChanges);
    log.update(state.log);
  }

  window.addEventListener('keydown', (event) => {
    if (event.code !== 'Space' || isTextEntry(event.target)) return;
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
