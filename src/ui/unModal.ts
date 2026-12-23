import type { Tone } from '../game/indicators';
import { UN_EFFECTS, UN_ICONS, unView, VETO_COST, type SeatView, type UnView } from '../game/un';
import type { GameState, UnKind, UnResult, UnVote } from '../sim/types';
import { UN_KINDS, UN_VOTE_DAYS } from '../sim/un/agenda';
import { NEEDED } from '../sim/un/vote';
import { h, keepFocus } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate } from './format';
import { createChip, createRing } from './gauges';
import { createIcon } from './icons';
import { createPressGuard } from './pressGuard';
import { reasonItems } from './reasons';

export interface UnModalOptions {
  target?: string; // ülke kartından gelindiyse öne alınacak konu
  onRaise(target: string, kind: UnKind): void;
  onLobby(member: string, side: 1 | -1): void;
  onVote(vote: UnVote): void;
  onStand(): void;
  onCountry(id: string): void;
  onClose(): void;
  now?(): number;
}

export interface UnModal {
  el: HTMLElement;
  update(state: GameState): void;
}

const VOTES: Record<UnVote, { label: string; tone: Tone }> = { yes: { label: 'Evet', tone: 'good' }, abstain: { label: 'Çekimser', tone: 'mid' }, no: { label: 'Hayır', tone: 'bad' } };
const OUTCOMES: Record<UnResult['outcome'], { label: string; tone: Tone }> = { passed: { label: 'Kabul', tone: 'good' }, vetoed: { label: 'Veto', tone: 'bad' }, failed: { label: 'Ret', tone: 'mid' } };
const SHORT: Record<UnKind, string> = { ...UN_KINDS, ceasefire: 'Ateşkes' };
const PERMANENT_ARC = { rx: 25, ry: 45 };
const ELECTED_ARC = { rx: 43.5, ry: 80 };
const SHOWN_RESULTS = 5;

/** Yarım elips üzerinde eşit aralıklı `count` yer; yüzde olarak, sol uçtan sağ uca. */
export function arcPlaces(count: number, { rx, ry }: { rx: number; ry: number }): { x: number; y: number }[] {
  const steps = 240;
  const at = (i: number) => ({ x: 50 - rx * Math.cos((Math.PI * i) / steps), y: ry * Math.sin((Math.PI * i) / steps) });
  const lengths = [0];
  for (let i = 1; i <= steps; i++) {
    const [a, b] = [at(i - 1), at(i)];
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, (b.y - a.y) * 0.62)); // kutunun boyu eninin 0,62'sidir
  }
  return Array.from({ length: count }, (_, i) => {
    const wanted = count === 1 ? lengths[steps] / 2 : (lengths[steps] * i) / (count - 1);
    return at(lengths.findIndex((l) => l >= wanted - 1e-9));
  });
}

/** Güvenlik Konseyi: yarım dairede üyeler ve oyları, kulis, oy, yeni tasarı ve son kararlar. */
export function createUnModal(state: GameState, o: UnModalOptions): UnModal {
  const now = o.now ?? (() => performance.now());
  const guard = createPressGuard(now);
  let since = now(); // içeriğin kendiliğinden değiştiği an
  let last = state;
  let picked: string | null = null;
  let shown = '';
  let table = ''; // hangi tasarı masada

  const press = (b: HTMLButtonElement, run: () => void) => {
    b.addEventListener('click', () => guard.accept(since) && run());
    return b;
  };
  const button = (key: string, className: string, content: (Node | string)[], run: () => void, props: Record<string, unknown> = {}) => press(h('button', { type: 'button', className, 'data-key': key, ...props }, content), run);
  const nameOf = (id: string) => last.countries[id]?.name ?? id;
  const flag = (id: string, size: 'xs' | 'sm' | 'md' | 'lg' = 'sm') => createCountryFlag(id, { size, name: nameOf(id) });
  const party = (id: string, role: string) => button(`party-${role}`, 'un-party', [flag(id, 'md'), h('span', { className: 'clip', text: nameOf(id) }), h('small', { text: role })], () => o.onCountry(id));

  const ring = createRing('council', 'Oylama');
  ring.el.disabled = true;

  function seat(s: SeatView, place: { x: number; y: number }): HTMLElement {
    const vote = s.vote && VOTES[s.vote];
    const label = [s.name, ...(vote ? [vote.label.toLocaleLowerCase('tr')] : []), ...(s.permanent ? ['daimî üye'] : []), ...(s.mine ? ['sen'] : [])].join(', ');
    const el = button(`seat-${s.id}`, `un-seat ${vote ? `tone-${vote.tone}` : ''}${s.id === picked ? ' is-picked' : ''}${s.mine ? ' is-mine' : ''}`, [flag(s.id, 'md'), ...(s.permanent ? [h('i', { className: 'un-star', 'aria-hidden': 'true', text: '★' })] : []), ...(s.lobbied ? [h('i', { className: 'un-lobbied', 'aria-hidden': 'true', text: s.lobbied > 0 ? '+' : '−' })] : [])], () => pick(s.id), { 'aria-label': label, 'aria-pressed': String(s.id === picked), title: label });
    el.style.left = `${place.x.toFixed(2)}%`;
    el.style.bottom = `${(place.y + 9).toFixed(2)}%`;
    return el;
  }
  function pick(id: string): void {
    picked = picked === id ? null : id;
    update(last);
  }

  function chamber(v: UnView): HTMLElement {
    const [permanent, elected] = [v.seats.filter((s) => s.permanent), v.seats.filter((s) => !s.permanent)];
    const inner = arcPlaces(permanent.length, PERMANENT_ARC);
    const outer = arcPlaces(elected.length, ELECTED_ARC);
    const center = v.draft ? [h('strong', { text: String(v.draft.yes) }), h('small', { text: 'evet' })] : [createIcon('council')];
    return h('div', { className: 'un-chamber' }, [...permanent.map((s, i) => seat(s, inner[i])), ...elected.map((s, i) => seat(s, outer[i])), h('div', { className: 'un-center' }, center)]);
  }

  function voteBar(d: NonNullable<UnView['draft']>, total: number): HTMLElement {
    const cells = Array.from({ length: total }, (_, i) => h('i', { className: `un-cell${i < d.yes ? ' on' : ''}${i === NEEDED - 1 ? ' is-goal' : ''}` }));
    return h('div', { className: `un-count tone-${d.verdict.tone}`, role: 'img', 'aria-label': `${d.yes} evet, ${NEEDED} gerekli. ${d.verdict.text}` }, [h('span', { className: 'un-cells' }, cells), h('strong', { className: 'un-verdict', text: d.verdict.text })]);
  }

  function seatDetail(v: UnView): HTMLElement[] {
    const s = v.seats.find((x) => x.id === picked);
    if (!s) return v.draft ? [h('p', { className: 'hint un-tip', text: 'Üyeye bas: neden böyle oy veriyor, kulis yap.' })] : [];
    const vote = s.vote && VOTES[s.vote];
    const head = h('div', { className: 'un-member-head' }, [button('member', 'un-member', [flag(s.id, 'sm'), h('strong', { className: 'clip', text: s.name })], () => o.onCountry(s.id)), ...(vote ? [h('span', { className: `un-badge tone-${vote.tone}`, text: vote.label })] : []), ...(s.permanent ? [h('small', { text: '★ veto hakkı' })] : [])]);
    const reasons = s.reasons.length > 0 ? [h('ul', { className: 'clean-list un-reasons' }, reasonItems(s.reasons))] : [];
    if (!v.draft || s.mine) return [h('div', { className: 'un-detail' }, [head])];
    const lobby = (side: 1 | -1) =>
      button(`lobby-${side}`, 'btn-secondary', [side > 0 ? 'Evete çek' : 'Hayıra çek', ...(s.lobby.block ? [] : [createChip(s.lobby.cost)])], () => o.onLobby(s.id, side), s.lobby.block ? { disabled: '' } : {});
    return [h('div', { className: 'un-detail' }, [head, ...reasons, h('div', { className: 'un-lobby' }, [lobby(1), lobby(-1)]), ...(s.lobby.block ? [h('p', { className: 'hint un-lock' }, [createIcon('lock'), s.lobby.block])] : [])])];
  }

  function ballot(d: NonNullable<UnView['draft']>): HTMLElement[] {
    if (!d.canVote) return [];
    const cast = (vote: UnVote) => button(`vote-${vote}`, `un-vote tone-${VOTES[vote].tone}`, [vote === 'no' && d.veto ? 'Veto et' : VOTES[vote].label], () => o.onVote(vote), { 'aria-pressed': String(d.myVote === vote) });
    return [h('div', { className: 'un-ballot', role: 'group', 'aria-label': 'Oyun' }, [cast('yes'), cast('abstain'), cast('no')]), ...(d.vetoCosts ? [h('p', { className: 'un-effects un-veto-cost' }, ['Vetonun bedeli', ...VETO_COST.map(createChip)])] : [])];
  }

  function draftHead(d: NonNullable<UnView['draft']>): HTMLElement {
    return h('div', { className: 'un-draft' }, [
      party(d.by, 'getiren'),
      h('div', { className: 'un-kind' }, [createIcon(UN_ICONS[d.kind]), h('strong', { text: SHORT[d.kind] }), ...(d.victim && d.victim !== d.by ? [h('small', { className: 'clip', text: `${nameOf(d.victim)} için` })] : [])]),
      party(d.target, 'hedef'),
      ring.el,
    ]);
  }

  function topics(v: UnView): HTMLElement[] {
    const list = v.topics;
    if (list.length === 0) return [h('p', { className: 'hint un-tip', text: 'Masada tasarı yok. Bir ülke saldırınca, tehdit saçınca ya da nükleer programı ortaya çıkınca buradan Konsey’e taşıyabilirsin.' })];
    return [
      h('h3', {}, ['Tasarı getir', createChip(v.cost)]),
      h(
        'ul',
        { className: 'clean-list un-topics' },
        list.map((t) =>
          h('li', { className: `un-topic${t.target === o.target ? ' is-aimed' : ''}` }, [
            button(`topic-${t.target}`, 'un-member', [flag(t.target, 'sm'), h('span', { className: 'un-topic-name' }, [h('strong', { className: 'clip', text: nameOf(t.target) }), h('small', { className: 'clip', text: t.victim ? `savaş: ${nameOf(t.victim)}` : last.nuclear?.programs[t.target]?.known ? 'nükleer program' : 'yüksek tehdit' })])], () => o.onCountry(t.target)),
            h(
              'span',
              { className: 'un-options' },
              t.options.map(({ kind, block }) => button(`raise-${t.target}-${kind}`, 'btn-secondary un-option', [createIcon(block ? 'lock' : UN_ICONS[kind]), SHORT[kind]], () => o.onRaise(t.target, kind), { title: block ?? UN_KINDS[kind], ...(block ? { disabled: '' } : {}) })),
            ),
          ]),
        ),
      ),
      h('ul', { className: 'clean-list un-legend', 'aria-label': 'Kabul edilen kararın etkisi' }, (['condemn', 'embargo', 'ceasefire'] as const).map((kind) => h('li', { className: 'un-effects' }, [createIcon(UN_ICONS[kind]), SHORT[kind], ...UN_EFFECTS[kind].map(createChip)]))),
    ];
  }

  function results(v: UnView): HTMLElement[] {
    if (v.past.length === 0) return [];
    const row = (r: UnResult) =>
      h('li', { className: 'un-result', title: `${formatDate(r.day)} · ${UN_KINDS[r.kind]}, ${nameOf(r.target)}` }, [
        flag(r.target, 'xs'),
        createIcon(UN_ICONS[r.kind]),
        h('span', { className: 'clip', text: nameOf(r.target) }),
        h('small', { text: r.assembly ? `Genel Kurul ${r.assembly.yes}–${r.assembly.no}` : `${r.yes}–${r.no}` }),
        h('span', { className: `un-badge tone-${OUTCOMES[r.outcome].tone}`, text: OUTCOMES[r.outcome].label }),
      ]);
    return [h('h3', { text: 'Son kararlar' }), h('ul', { className: 'clean-list un-results' }, v.past.slice(0, SHOWN_RESULTS).map(row))];
  }

  function membership({ membership: m }: UnView): HTMLElement {
    const stand = m.canStand && button('stand', 'btn-secondary', ['Aday ol', ...(m.block ? [] : [createChip(m.cost)])], o.onStand, m.block ? { disabled: '', title: m.block } : {});
    return h('div', { className: 'un-membership' }, [createIcon('council'), h('span', { text: m.text }), ...(stand ? [stand] : [])]);
  }

  const body = h('div', { className: 'un-body' });
  const close = h('button', { type: 'button', text: 'Kapat' });
  close.addEventListener('click', o.onClose);
  const dialog = h('div', { className: 'dialog un-dialog', role: 'dialog', 'aria-label': 'Güvenlik Konseyi' }, [h('div', { className: 'dialog-head' }, [h('h2', { text: 'Güvenlik Konseyi' }), close]), body]);
  const overlay = h('div', { className: 'overlay un-overlay' }, [dialog]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) o.onClose();
  });

  function update(s: GameState): void {
    last = s;
    const v = unView(s, o.target);
    if (v.draft) ring.update({ fill: v.draft.days / UN_VOTE_DAYS, text: `${v.draft.days} gün`, tone: v.draft.days <= 5 ? 'bad' : 'mid' });
    const { days: _, ...still } = v.draft ?? { days: 0 };
    // Nedenlerin günlük küçük oynaması düğmeleri yeniden kurmasın: yalnız açık koltuğunkiler, yuvarlanmış hâliyle
    const seats = v.seats.map(({ reasons, ...seat }) => (seat.id === picked ? { ...seat, reasons: reasons.map((r) => [r.label, Math.round(r.amount)]) } : seat));
    const key = JSON.stringify([picked, { ...v, seats, draft: v.draft && still }]);
    if (key === shown) return;
    shown = key;
    const tabled = v.draft ? `${v.draft.kind}:${v.draft.target}:${v.draft.by}` : '';
    if (tabled !== table) {
      table = tabled;
      since = now();
      picked = v.seats.some((x) => x.id === picked) ? picked : null;
    }
    const focused = body.contains(document.activeElement);
    keepFocus(body, () =>
      body.replaceChildren(
        ...(v.draft ? [draftHead(v.draft), h('p', { className: 'un-effects' }, ['Kabul edilirse', ...UN_EFFECTS[v.draft.kind].map(createChip)])] : []),
        chamber(v),
        ...(v.draft ? [voteBar(v.draft, v.seats.length), ...ballot(v.draft)] : []),
        ...seatDetail(v),
        ...(v.draft ? [] : topics(v)),
        membership(v),
        ...results(v),
      ),
    );
    // Basılan düğme kalktıysa ya da kilitlendiyse odak pencereden çıkmasın
    if (focused && !body.contains(document.activeElement)) (body.querySelector<HTMLElement>('.un-seat.is-picked') ?? close).focus();
  }
  update(state);
  return { el: overlay, update };
}
