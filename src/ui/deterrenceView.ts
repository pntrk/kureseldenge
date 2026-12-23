import { deterrenceView, shieldBadge } from '../game/deterrence';
import type { GameState } from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatMoney } from './format';
import { createChip, createRing } from './gauges';
import { createIcon } from './icons';
import { createPressGuard } from './pressGuard';

const years = (x: number) => `${x.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} yıl`;

/** Ordu panelinin "Caydırıcılık" görünümü: seni kim koruyor ve nükleer program. */
export function createDeterrenceView(o: { onStart(): void; onAbandon(): void; onClose(): void; now?: () => number }): { el: HTMLElement; update(state: GameState): void; reset(): void } {
  const now = o.now ?? (() => performance.now());
  const guard = createPressGuard(now);
  let asked = -Infinity;
  const button = (text: string, className: string, run: () => void) => {
    const b = h('button', { className, type: 'button', text });
    b.addEventListener('click', () => guard.accept(asked) && run());
    return b;
  };

  const mark = h('span', { className: 'shield-mark' });
  const shieldTitle = h('strong');
  const shieldText = h('p', { className: 'tile-hint' });
  const ring = createRing('nuclear', 'Program');
  ring.el.disabled = true;
  const chips = h('div', { className: 'chip-row' });
  const text = h('p', { className: 'tile-hint' });
  const start = button('Programı başlat', 'btn-danger-subtle', o.onStart);
  const quit = button('Programı bırak', 'btn-secondary', () => ask(true));
  const sure = button('Evet, bırak', 'btn-danger', () => {
    ask(false);
    o.onAbandon();
  });
  const keep = button('Vazgeç, sürsün', 'btn-secondary', () => ask(false));
  const program = h('section', { className: 'program-box', 'aria-label': 'Nükleer program' }, [h('h4', { text: 'Nükleer program' }), h('div', { className: 'program-line' }, [ring.el, chips]), text, h('div', { className: 'action-choice' }, [start, quit, keep, sure])]);
  const el = h('div', { className: 'deterrence' }, [
    h('h3', { text: 'Caydırıcılık' }),
    h('div', { className: 'shield-card' }, [mark, h('div', {}, [shieldTitle, shieldText])]),
    program,
    h('div', { className: 'panel-foot is-single' }, [button('Geri', 'btn-secondary', o.onClose)]),
  ]);
  let asking = false;
  let running = false;
  let shown = '';

  function ask(on: boolean): void {
    asking = on;
    asked = now(); // düğmeler yer değişti: aynı yere ikinci basış iş yapmasın
    draw();
    (on ? keep : quit).focus({ preventScroll: true });
  }
  function draw(): void {
    const focused = document.activeElement;
    start.hidden = running;
    quit.hidden = !running || asking;
    keep.hidden = sure.hidden = !running || !asking;
    if (focused && el.contains(focused) && focused.closest('[hidden]')) (running ? quit : start).focus({ preventScroll: true }); // basılan düğme kalktı
  }

  return {
    el,
    reset() {
      asking = false;
      draw();
    },
    update(state) {
      const v = deterrenceView(state);
      if (!v) return;
      const key = JSON.stringify([v, state.playerId]);
      if (key === shown) return;
      shown = key;
      const { shield, program: p } = v;
      const badge = shieldBadge(state, state.playerId!);
      mark.replaceChildren(shield && !shield.own ? createCountryFlag(shield.by, { size: 'lg' }) : createIcon(shield ? 'nuclear' : 'guarantee'));
      mark.classList.toggle('is-off', !shield);
      shieldTitle.textContent = shield?.own ? `Nükleer güçsün · ${badge!.text} başlık` : shield ? `${state.countries[shield.by].name} ülkesinin nükleer şemsiyesi altındasın` : 'Kalkanın yok';
      shieldText.textContent = shield?.own
        ? 'Yapay zekâ ülkeler sana savaş açmaz. Bir savaşta topraklarının yarısına gelen durur.'
        : shield
          ? 'Sana saldırmak isteyen en az bir buçuk kat güç arar. İttifakın ya da garantin biterse şemsiye kapanır.'
          : 'Nükleer bir müttefik, garantör ya da savunma bloğu seni korur. Kendi silahını yapmak uzun ve risklidir.';
      program.hidden = Boolean(shield?.own);
      if (program.hidden) return;
      running = Boolean(p);
      if (!running) asking = false;
      ring.el.hidden = !p;
      if (p) ring.update({ fill: p.progress, text: `%${Math.floor(p.progress * 100)}`, tone: 'mid' });
      chips.replaceChildren(
        ...(p
          ? [
              createChip({ icon: 'later', text: p.stalled ? 'Para yetmiyor' : `${years(p.yearsLeft)} kaldı`, tone: p.stalled || p.slowed ? 'bad' : 'plain' }),
              createChip({ icon: 'money', text: `${formatMoney(v.yearlyCost)}/yıl`, tone: 'cost' }),
              createChip({ icon: p.known ? 'look' : 'lock', text: p.known ? 'Dünya biliyor' : 'Gizli', tone: p.known ? 'bad' : 'good' }),
            ]
          : [createChip({ icon: 'later', text: years(v.years), tone: 'plain' }), createChip({ icon: 'money', text: `${formatMoney(v.yearlyCost)}/yıl`, tone: 'cost' }), createChip({ icon: 'threat', text: 'Ortaya çıkar', tone: 'bad' })]),
      );
      text.textContent = p
        ? p.known
          ? `Düşmanların tesisi vurabilir${p.slowed ? '; yaptırım programı yavaşlatıyor' : ''}. Bırakırsan itibarın artar, beş yıl yeniden başlayamazsın.`
          : 'Bir noktada ortaya çıkacak: nükleer güçler ve komşular tepki gösterir. Bırakırsan beş yıl yeniden başlayamazsın.'
        : (v.block ?? 'Gizli başlar ama yarı yolda ortaya çıkar: nükleer güçler ve komşularla ilişkin −12, tehdidin +12; soğuk olanlar yaptırım koyar.');
      start.disabled = v.block !== null;
      draw();
    },
  };
}
