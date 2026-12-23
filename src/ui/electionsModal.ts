import { BROKEN_CHIPS, electionsView, KEPT_CHIPS, SIDE_CHIPS, shownShare, type ElectionsView, type WorldElection } from '../game/elections';
import type { Chip } from '../game/indicators';
import { CAMPAIGN_DAYS, EARLY_DAYS, PROMISE_SUPPORT } from '../sim/elections/player';
import { YEAR } from '../sim/elections/engine';
import { PERSONALITIES } from '../sim/personality';
import type { ElectionResult, GameState, PromiseKind } from '../sim/types';
import { h, keepFocus } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate, formatScore } from './format';
import { createChip } from './gauges';
import { createIcon } from './icons';
import { createPoll } from './poll';
import { createPressGuard } from './pressGuard';

export interface ElectionsModalOptions {
  target?: string; // ülke kartından gelindiyse vurgulanan ülke
  onPromise(kind: PromiseKind): void;
  onCall(): void;
  onEndorse(id: string, side: 1 | -1): void;
  onCountry(id: string): void;
  onClose(): void;
  now?(): number;
}

export interface ElectionsModal {
  el: HTMLElement;
  update(state: GameState): void;
}

const SHOWN_RESULTS = 5;
const SUPPORT_CHIP: Chip = { icon: 'people', text: `+${PROMISE_SUPPORT}`, tone: 'good' };

/** Seçimler: kendi seçimin, vaadin ve dünyada yaklaşan seçimler. */
export function createElectionsModal(state: GameState, o: ElectionsModalOptions): ElectionsModal {
  const now = o.now ?? (() => performance.now());
  const guard = createPressGuard(now);
  let since = now(); // içeriğin kendiliğinden değiştiği an
  let last = state;
  let shown = '';
  let rows = ''; // listedeki ülkeler ve düğmeler: yerleri değişince korunur

  const button = (key: string, className: string, content: (Node | string)[], run: () => void, props: Record<string, unknown> = {}) => {
    const b = h('button', { type: 'button', className, 'data-key': key, ...props }, content);
    b.addEventListener('click', () => guard.accept(since) && run());
    return b;
  };
  const nameOf = (id: string) => last.countries[id]?.name ?? id;
  const flag = (id: string, size: 'xs' | 'sm' | 'md' = 'sm') => createCountryFlag(id, { size, name: nameOf(id) });
  const locked = (text: string) => h('p', { className: 'hint vote-lock' }, [createIcon('lock'), text]);

  function mine(v: ElectionsView): HTMLElement[] {
    if (!v.mine) return [h('p', { className: 'hint vote-none', text: 'Rejiminde seçim yok.' })];
    const { poll, days, postponed } = v.mine;
    return [
      h('section', { className: 'vote-mine' }, [
        h('div', { className: 'vote-head' }, [flag(last.playerId!, 'md'), h('strong', { text: 'Senin seçimin' }), h('span', { className: 'vote-days', text: postponed ? 'savaş bitince' : `${days} gün` })]),
        createPoll(poll, { big: true }),
        h('div', { className: `vote-legend tone-${poll.tone}` }, [h('strong', { text: `%${Math.round(poll.share)} ${poll.word.toLocaleLowerCase('tr')}` }), h('small', { text: `gereken %${poll.needed}` })]),
        ...vows(v),
        ...early(v),
      ]),
    ];
  }

  function vows({ promise: { options, block, made } }: ElectionsView): HTMLElement[] {
    if (made) {
      return [
        h('div', { className: `vow-made tone-${made.status.tone}` }, [
          createIcon(made.icon),
          h('span', { className: 'vow-text' }, [h('strong', { text: made.name }), h('small', { text: `${made.now} → ${made.goal}` })]),
          h('span', { className: 'vow-status' }, [h('strong', { text: made.status.text }), ...(made.left === null ? [] : [h('small', { text: `${made.left} gün sonra bakılacak` })])]),
        ]),
      ];
    }
    if (options.length === 0) return [];
    const card = (p: ElectionsView['promise']['options'][number]) =>
      button(`vow-${p.kind}`, 'vow', [createIcon(p.icon), h('strong', { text: p.name }), h('small', { text: `${p.from} → ${p.goal}` })], () => o.onPromise(p.kind), block ? { disabled: '', title: block } : {});
    return [
      h('h3', {}, ['Vaat ver', ...(block ? [h('small', { className: 'vote-wait' }, [createIcon('lock'), block])] : [createChip(SUPPORT_CHIP)])]),
      h('div', { className: 'vows' }, options.map(card)),
      h('p', { className: 'hint vow-rule' }, [`Kazanırsan ${YEAR} gün sonra bakılır. Tutarsan`, ...KEPT_CHIPS.map(createChip), 'tutmazsan', ...BROKEN_CHIPS.map(createChip)]),
    ];
  }

  function early({ mine: m, call }: ElectionsView): HTMLElement[] {
    if (!m || m.postponed || m.days <= CAMPAIGN_DAYS) return [];
    return [button('early', 'btn-secondary vote-early', [createIcon(call.block ? 'lock' : 'election'), `Erken seçim: ${EARLY_DAYS} gün sonra`, ...(call.block ? [h('small', { text: call.block })] : [createChip(call.cost)])], o.onCall, call.block ? { disabled: '' } : {})];
  }

  function row(w: WorldElection): HTMLElement {
    const side = (s: 1 | -1) => button(`side-${w.id}-${s}`, 'btn-secondary vote-side', [s === 1 ? 'İktidar' : 'Muhalefet'], () => o.onEndorse(w.id, s), { 'aria-label': `${w.name}: ${s === 1 ? 'iktidarı' : 'muhalefeti'} destekle` });
    const act = w.backed ? [h('span', { className: 'vote-badge', text: w.backed === 1 ? 'İktidarı tuttun' : 'Muhalefeti tuttun' })] : w.block ? [locked(w.block)] : [side(1), side(-1)];
    return h('li', { className: `vote-row${w.id === o.target ? ' is-aimed' : ''}` }, [
      button(`land-${w.id}`, 'vote-land', [flag(w.id), h('span', { className: 'vote-name' }, [h('strong', { className: 'clip', text: w.name }), h('small', { className: 'clip', text: `${w.temper} · ilişki ${formatScore(w.relation)}` })])], () => o.onCountry(w.id)),
      h('span', { className: 'vote-days', text: w.postponed ? 'savaş bitince' : `${w.days} gün` }),
      createPoll(w.poll),
      h('span', { className: 'vote-sides' }, act),
    ]);
  }

  function world(v: ElectionsView): HTMLElement[] {
    if (v.world.length === 0) return [h('h3', { text: 'Dünyada' }), h('p', { className: 'hint', text: `${CAMPAIGN_DAYS} gün içinde seçim yok.` })];
    return [
      h('h3', {}, ['Dünyada: taraf tut', createChip(v.cost)]),
      h('p', { className: 'hint vow-rule' }, ['Tuttuğun kazanırsa', createChip(SIDE_CHIPS.won), 'farklı kazanırsa', createChip(SIDE_CHIPS.easy), 'kaybederse', createChip(SIDE_CHIPS.lost)]),
      h('ul', { className: 'clean-list vote-world' }, v.world.map(row)),
    ];
  }

  function results(past: ElectionResult[]): HTMLElement[] {
    if (past.length === 0) return [];
    const line = (r: ElectionResult) =>
      h('li', { className: 'vote-result', title: `${formatDate(r.day)} · ${nameOf(r.id)}` }, [
        flag(r.id, 'xs'),
        h('span', { className: 'clip', text: nameOf(r.id) }),
        h('small', { text: `%${shownShare(r)}` }),
        h('span', { className: `vote-badge${r.won ? '' : ' is-new'}`, text: r.won ? 'Kaldı' : r.temper ? `Yeni: ${PERSONALITIES[r.temper].name}` : 'Değişti' }),
      ]);
    return [h('h3', { text: 'Son sonuçlar' }), h('ul', { className: 'clean-list vote-results' }, past.slice(0, SHOWN_RESULTS).map(line))];
  }

  const body = h('div', { className: 'vote-body' });
  const close = h('button', { type: 'button', text: 'Kapat' });
  close.addEventListener('click', o.onClose);
  const overlay = h('div', { className: 'overlay' }, [h('div', { className: 'dialog vote-dialog', role: 'dialog', 'aria-label': 'Seçimler' }, [h('div', { className: 'dialog-head' }, [h('h2', { text: 'Seçimler' }), close]), body])]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) o.onClose();
  });

  function update(s: GameState): void {
    last = s;
    const v = electionsView(s, o.target);
    const key = JSON.stringify({ ...v, mine: v.mine && { ...v.mine, poll: { ...v.mine.poll, share: Math.round(v.mine.poll.share) } }, world: v.world.map((w) => ({ ...w, relation: Math.round(w.relation), poll: { ...w.poll, share: Math.round(w.poll.share) } })) });
    if (key === shown) return;
    shown = key;
    const places = JSON.stringify([v.promise.options.map((p) => p.kind), v.promise.block === null, !!v.promise.made, v.world.map((w) => [w.id, w.block === null, w.backed])]);
    if (places !== rows) {
      rows = places;
      since = now();
    }
    const focused = body.contains(document.activeElement);
    keepFocus(body, () => body.replaceChildren(...mine(v), ...world(v), ...results(v.past)));
    if (focused && !body.contains(document.activeElement)) close.focus(); // basılan düğme kalktıysa odak pencereden çıkmasın
  }
  update(state);
  return { el: overlay, update };
}
