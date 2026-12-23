import { nextRedLine, PRESS_THREAT, standoffOf, standoffReasons, standoffRisk } from '../sim/nuclear/standoff';
import { RED_LINES } from '../sim/nuclear/shield';
import { evaluatePeaceOption } from '../sim/military/strategy';
import { warKey } from '../sim/military/war';
import type { GameState } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate } from './format';
import { createFrontBar, createRing } from './gauges';
import { createPressGuard } from './pressGuard';
import { createSceneBanner } from './visualAssets';

const REACHED = ['yarısı', 'dörtte üçü', 'tamamı'];
const percent = (x: number) => `%${Math.round(x * 100)}`;

/** Oyuncunun ordusu nükleer güç olan düşmanın kırmızı çizgisine vardı: dur ya da diren. Açılırken gelen tıklama karar sayılmaz. */
export function createStandoffDialog(state: GameState, onChoose: (press: boolean) => void, now: () => number = () => performance.now()): HTMLElement {
  const standoff = standoffOf(state);
  if (!standoff) return h('div');
  const me = state.playerId!;
  const { enemy, line } = standoff;
  const { name } = state.countries[enemy];
  const war = state.wars[warKey(me, enemy)];
  const risk = standoffRisk(state, enemy);
  const guard = createPressGuard(now);
  const opened = now();

  const choice = (press: boolean, className: string, title: string, hint: string) => {
    const b = h('button', { className: `${className} warcall-choice-btn`, type: 'button' }, [h('strong', { text: title }), h('span', { className: 'hint', text: hint })]);
    b.addEventListener('click', () => guard.accept(opened) && onChoose(press));
    return b;
  };
  const next = nextRedLine(state, { ...war, redLine: line + 1 }, enemy);
  const won = next === null ? 'Atlatırsan silahsızlandırma masaya gelir: nükleer silahını alabilirsin' : `Atlatırsan savaş sürer, sonraki çizgi %${next}`;

  const advantage = Math.abs(war.control);
  const front = createFrontBar();
  front.update({ advantage, text: `%${Math.round(advantage)} lehine`, redLine: RED_LINES[line] });
  const ring = createRing('nuclear', 'Felaket riski');
  ring.update({ fill: risk, text: percent(risk), tone: 'bad' });
  ring.el.disabled = true;

  const title = `Kırmızı çizgi: ${name}`;
  return h('div', { className: 'overlay decision standoff-overlay' }, [
    h('div', { className: 'dialog warcall-dialog standoff-dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' }, [
      createSceneBanner({ scene: 'crisis', compact: true, className: 'modal-scene-banner', leftNode: createCountryFlag(enemy, { size: 'lg', name }), kicker: `${formatDate(standoff.day)} · Nükleer kriz`, title }),
      front.el,
      h('p', { text: `Ülkenin ${REACHED[line]} elinde. ${name} nükleer güç: geri çekilmezsen nükleer silah kullanmakla tehdit ediyor. Kullanırsa iki ülke de yıkılır, kazanan olmaz.` }),
      h('div', { className: 'standoff-risk' }, [ring.el, h('ul', { className: 'clean-list' }, standoffReasons(state, enemy).map((r) => h('li', {}, [h('span', { text: r.label }), h('strong', { text: `${r.amount < 0 ? '−' : '+'}${Math.abs(Math.round(r.amount * 100))}` })])))]),
      h('div', { className: 'warcall-options' }, [
        choice(false, 'btn-primary', 'Dur: barış yap', `Savaş biter · üç yıl tazminat alırsın · Tehdit +${evaluatePeaceOption(state, me, enemy, 'reparations').threatGain}`),
        choice(true, 'btn-danger-subtle', `Diren: ${percent(risk)} felaket riski`, `${won} · Tehdit +${PRESS_THREAT}`),
      ]),
    ]),
  ]);
}
