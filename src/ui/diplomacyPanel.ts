import { costChip, offerChips } from '../game/actionCards';
import { dealingsOf, offerRisk, type Deal, type Dealings } from '../game/dealings';
import { lockReason, shortReason } from '../game/shortReason';
import { TREATY_TILES } from '../game/tiles';
import { headline } from '../game/elections';
import { councilCall, UN_ICONS } from '../game/un';
import { BLOC_KIND_LABELS, BLOC_KIND_SUMMARIES, canCreateBloc, evaluateJoinBloc } from '../sim/diplomacy/actions';
import type { ProposalResult } from '../sim/diplomacy/treaties';
import { strength } from '../sim/military/forces';
import { draftOf } from '../sim/un/council';
import type { BlocKind, DiplomaticBloc, GameState, IncomingProposal } from '../sim/types';
import { h, keepFocus } from './dom';
import { createBlocEmblem, createCountryFlag } from './emblems';
import { formatInt, formatMoneyShort, formatShortDate, sinceText } from './format';
import { createChip, createSegmentBar } from './gauges';
import { createIcon } from './icons';
import { createPressGuard } from './pressGuard';
import { reasonItems } from './reasons';

export interface DiplomacyHandlers {
  onRespondProposal(proposalId: string, accept: boolean): void;
  onRecallEnvoy(target: string): void;
  onJoinBloc(blocId: string): ProposalResult;
  onLeaveBloc(blocId: string): void;
  onCreateBloc(name: string, kind: BlocKind): { ok: boolean; message: string };
  onJumpCountry(id: string): void;
  onCouncil(): void;
  onElections(): void;
  now?(): number;
}

const MAX_FLAGS = 6;
const MAX_MEMBERS = 8;
const MAX_CHIPS = 3;
const KINDS: [BlocKind, string][] = [
  ['defense', 'Savunma'],
  ['economic', 'Ekonomik'],
  ['strategic', 'Stratejik'],
];

/** Başlığı, sayısı ve istenirse açılır ayrıntısı olan kutu. */
function createBox(title: string, detail?: { key: string; el: HTMLElement; toggle(): void }) {
  const count = h('span', { className: 'dip-count' });
  const body = h('div', { className: 'dip-body' });
  const more = detail && h('button', { type: 'button', className: 'dip-more', 'data-key': detail.key, 'aria-expanded': 'false' }, ['Ayrıntı', createIcon('chevron')]);
  more?.addEventListener('click', () => detail!.toggle());
  const el = h('section', { className: 'dip-box' }, [h('div', { className: 'dip-head' }, [h('h3', {}, [title, count]), ...(more ? [more] : [])]), body, ...(detail ? [detail.el] : [])]);
  let shown: string | null = null;
  return {
    el,
    body,
    setCount: (text: string) => void (count.textContent !== text && (count.textContent = text)),
    setOpen: (open: boolean) => more?.setAttribute('aria-expanded', String(open)),
    /** Kutunun yapısı değiştiyse `true`. */
    changed(key: string): boolean {
      if (key === shown) return false;
      shown = key;
      return true;
    },
  };
}

/** Oyuncunun kendi diplomasisi dört kutuda: gelen teklifler, elçiler, bloklar, anlaşmalar. Ülkeye özel işler ülke kartındadır. */
export function createDiplomacyPanel(handlers: DiplomacyHandlers): { el: HTMLElement; update(state: GameState): void } {
  const now = handlers.now ?? (() => performance.now());
  const guard = createPressGuard(now);
  let since = -Infinity; // kutulardan birinin kendiliğinden değiştiği an
  let last: GameState | null = null;
  let asking: string | null = null; // ikinci onayı bekleyen iş
  let slotHint = false;
  let blocsOpen = false;
  let dealsOpen = false;
  let kind: BlocKind = 'defense';
  let notice: HTMLElement | null = null;
  let version = 0; // yeni bir sonuç yazıldı
  let ticks: { offers: ((s: GameState) => void)[]; blocs: ((s: GameState) => void)[] } = { offers: [], blocs: [] };

  const nameOf = (id: string) => last?.countries[id]?.name ?? id;
  const refresh = () => last && update(last);

  function button(key: string, className: string, content: (Node | string)[], run: () => void, props: Record<string, unknown> = {}): HTMLButtonElement {
    const b = h('button', { type: 'button', className, 'data-key': key, ...props }, content);
    b.addEventListener('click', () => guard.accept(since) && run());
    return b;
  }
  const clip = (text: string, className = '') => h('span', { className: `clip ${className}`.trim(), title: text, text });
  const flag = (key: string, id: string) => button(key, 'dip-flag', [createCountryFlag(id, { size: 'sm' })], () => handlers.onJumpCountry(id), { title: nameOf(id), 'aria-label': nameOf(id) });
  const flags = (key: string, ids: string[], max = MAX_FLAGS) => [...ids.slice(0, max).map((id) => flag(`${key}-${id}`, id)), ...(ids.length > max ? [h('small', { text: `+${ids.length - max}` })] : [])];
  const country = (key: string, id: string) => button(key, 'dip-country', [createCountryFlag(id, { size: 'xs' }), clip(nameOf(id))], () => handlers.onJumpCountry(id));

  /** İkinci onayı açar ya da kapatır; odak içerideyse yeni düğmeye geçer. */
  function ask(key: string | null, back = ''): void {
    const focused = el.contains(document.activeElement);
    asking = key;
    refresh();
    if (focused) (key ? el.querySelector<HTMLElement>('.dip-choice button') : [...el.querySelectorAll<HTMLElement>('[data-key]')].find((b) => b.dataset.key === back))?.focus();
  }
  function question(key: string, back: string, text: string, yes: string, harsh: boolean, run: () => void): HTMLElement {
    return h('div', { className: 'dip-question' }, [
      h('p', { text }),
      h('div', { className: 'action-choice dip-choice' }, [
        button(`no-${key}`, 'btn-secondary', ['Vazgeç'], () => ask(null, back)),
        button(`yes-${key}`, harsh ? 'btn-danger' : 'btn-primary', [yes], () => {
          asking = null;
          run();
          refresh();
        }),
      ]),
    ]);
  }

  // Uyarılar ve kutular
  const alarms = h('div', { className: 'dip-alarms' });
  let shownAlarms = '';
  const offers = createBox('Gelen');
  const envoys = createBox('Elçiler');
  const blocList = h('ul', { className: 'clean-list dip-bloc-list' });
  const loyalty = createSegmentBar('alliance', 'Blok sadakati');
  const blocNotice = h('div', { className: 'dip-notice', role: 'status' });
  const nameInput = h('input', { className: 'dip-input', type: 'text', placeholder: 'Yeni bloğun adı', 'aria-label': 'Yeni bloğun adı', maxlength: 36 });
  const kinds = KINDS.map(([id, label]) => ({
    id,
    el: button(`kind-${id}`, 'seg-btn', [label], () => {
      kind = id;
      refresh();
    }),
  }));
  const create = button('create', 'btn-primary dip-create', [], () => {
    const { ok, message } = handlers.onCreateBloc(nameInput.value, kind);
    if (ok) nameInput.value = '';
    say(h('p', { className: `status-note ${ok ? 'pos' : 'neg'}`, text: message }));
  });
  const createHint = h('p', { className: 'hint' });
  const blocDetail = h('div', { className: 'dip-detail', hidden: '' }, [blocList, blocNotice, h('div', { className: 'dip-form' }, [nameInput, h('div', { className: 'seg-group' }, kinds.map((k) => k.el)), create, createHint])]);
  const dealDetail = h('div', { className: 'dip-detail', hidden: '' });
  const blocs = createBox('Bloklar', { key: 'more-blocs', el: blocDetail, toggle: () => toggleBlocs(!blocsOpen) });
  const deals = createBox('Anlaşmalar', {
    key: 'more-deals',
    el: dealDetail,
    toggle: () => {
      dealsOpen = !dealsOpen;
      refresh();
    },
  });
  // Güvenlik Konseyi'ne giriş: masadaki tasarının hedefi, türü ve kalan günü
  const councilNow = h('span', { className: 'dip-council-now' });
  const council = button('council', 'dip-council', [createIcon('council'), h('strong', { text: 'Güvenlik Konseyi' }), councilNow, createIcon('chevron')], () => handlers.onCouncil());
  let shownCouncil = '';
  function renderCouncil(state: GameState): void {
    const draft = draftOf(state);
    const waiting = councilCall(state) !== null;
    const key = draft ? `${draft.kind}:${draft.target}:${draft.voteDay - state.day}:${waiting}` : 'boş';
    if (key === shownCouncil) return;
    shownCouncil = key;
    council.classList.toggle('is-waiting', waiting);
    councilNow.replaceChildren(...(draft ? [createCountryFlag(draft.target, { size: 'xs', name: nameOf(draft.target) }), createIcon(UN_ICONS[draft.kind]), h('small', { text: `${Math.max(0, draft.voteDay - state.day)} gün` })] : [h('small', { text: 'masa boş' })]));
  }
  // Seçimlere giriş: kendi yakın seçimin ya da seni ilgilendiren en yakını
  const electionsNow = h('span', { className: 'dip-council-now' });
  const elections = button('elections', 'dip-council', [createIcon('election'), h('strong', { text: 'Seçimler' }), electionsNow, createIcon('chevron')], () => handlers.onElections());
  let shownElections = '';
  function renderElections(state: GameState): void {
    const next = headline(state);
    const key = next ? `${next.id}:${next.days}:${next.call}` : 'boş';
    if (key === shownElections) return;
    shownElections = key;
    elections.classList.toggle('is-waiting', next?.call === true);
    electionsNow.replaceChildren(...(next ? [createCountryFlag(next.id, { size: 'xs', name: nameOf(next.id) }), h('small', { text: `${next.days} gün` })] : [h('small', { text: 'yakında yok' })]));
  }
  const content = h('div', { className: 'dip-content', hidden: '' }, [council, elections, alarms, offers.el, envoys.el, blocs.el, deals.el]);
  const el = h('section', { className: 'panel diplomacy-panel' }, [content]);

  function toggleBlocs(open: boolean): void {
    blocsOpen = open;
    notice = null;
    version++;
    refresh();
  }
  function say(node: HTMLElement): void {
    notice = node;
    version++;
    refresh();
  }

  function offerRow(state: GameState, p: IncomingProposal): HTMLElement {
    const label = p.kind === 'treaty' ? TREATY_TILES[p.treatyType!].label : p.kind === 'guarantee' ? 'Garanti' : p.kind === 'protect' ? 'Koruma isteği' : `${state.blocs?.[p.blocId ?? '']?.short ?? 'Blok'} daveti`;
    const from = nameOf(p.from);
    const days = h('small', { className: 'dip-days' });
    ticks.offers.push((s) => {
      const text = `${Math.max(1, p.expiresDay - s.day)} gün`;
      if (days.textContent !== text) days.textContent = text;
    });
    const respond = (accept: boolean) => {
      handlers.onRespondProposal(p.id, accept);
      refresh();
    };
    const head = h('div', { className: 'dip-offer' }, [
      flag(`from-${p.id}`, p.from),
      h('div', { className: 'dip-offer-text', title: `${from}: ${p.summary}` }, [
        h('strong', { className: 'clip', text: label }),
        h('span', { className: 'dip-chips' }, [...offerChips(p).slice(0, MAX_CHIPS).map(createChip), days]),
      ]),
      ...(asking === p.id
        ? []
        : [
            button(`reject-${p.id}`, 'dip-answer is-no', ['✕'], () => respond(false), { title: 'Reddet', 'aria-label': `Reddet: ${from}, ${label}` }),
            button(`accept-${p.id}`, 'dip-answer is-yes', ['✓'], () => (offerRisk(last ?? state, p) ? ask(p.id) : respond(true)), { title: 'Kabul et', 'aria-label': `Kabul et: ${from}, ${label}` }),
          ]),
    ]);
    if (asking !== p.id) return h('li', {}, [head]);
    return h('li', {}, [head, question(p.id, `accept-${p.id}`, `Kabul et? ${offerRisk(state, p)}`, 'Kabul et', false, () => handlers.onRespondProposal(p.id, true))]);
  }

  function envoyBody(d: Dealings): HTMLElement[] {
    const slots = Array.from({ length: Math.max(d.slots, d.envoys.length) }, (_, i) => {
      const e = d.envoys[i];
      if (!e) {
        return button(`slot-${i}`, 'dip-slot is-empty', [createIcon('plus')], () => {
          slotHint = !slotHint;
          refresh();
        }, { title: 'Boş elçi yuvası', 'aria-label': 'Boş elçi yuvası' });
      }
      const improves = e.mission === 'improve';
      const work = improves ? 'ilişki günde +0,35' : 'baskı, ilişki günde −0,30';
      return button(`envoy-${e.to}`, 'dip-slot', [createCountryFlag(e.to, { size: 'sm' }), h('b', { className: improves ? 'pos' : 'neg', text: improves ? '▲' : '▼' })], () => ask(`envoy-${e.to}`), {
        title: `${nameOf(e.to)}: ${work}`,
        'aria-label': `${nameOf(e.to)} elçin: ${work}. Geri çağır`,
      });
    });
    const recalled = d.envoys.find((e) => asking === `envoy-${e.to}`);
    return [
      h('div', { className: 'dip-slots' }, slots),
      ...(recalled ? [question(asking!, asking!, `${nameOf(recalled.to)} elçin dönsün mü?`, 'Geri çağır', false, () => handlers.onRecallEnvoy(recalled.to))] : []),
      ...(slotHint && !recalled && d.envoys.length < d.slots ? [h('p', { className: 'hint', text: 'Bir ülke seç, kartından elçi gönder.' })] : []),
    ];
  }

  function blocRow(state: GameState, b: DiplomaticBloc): HTMLElement {
    const member = b.members.includes(state.playerId!);
    const members = b.members.filter((id) => id in state.countries);
    const meta = h('small', { className: 'hint' });
    const note = h('small', { className: 'hint' });
    const label = h('span');
    const cost = h('span', { className: 'dip-cost' });
    const act = member
      ? button(`leave-${b.id}`, 'btn-xs btn-danger-subtle', ['Ayrıl'], () => ask(`leave-${b.id}`))
      : button(`join-${b.id}`, 'btn-xs btn-secondary', [label, cost], () => {
          const r = handlers.onJoinBloc(b.id);
          say(
            h('div', { className: `proposal ${r.accepted ? 'pos' : 'neg'}` }, [
              h('strong', { text: r.accepted ? `${b.short} üyesi oldun` : `${b.short} şimdi kabul etmez` }),
              ...(r.accepted ? [] : [h('ul', { className: 'clean-list' }, reasonItems(r.reasons))]),
            ]),
          );
        });
    let shownCost = '';
    ticks.blocs.push((s) => {
      const all = members.map((id) => s.countries[id]).filter(Boolean);
      meta.textContent = `${all.length} üye · ${formatMoneyShort(all.reduce((sum, c) => sum + c.gdp, 0))} · güç ${formatInt(all.reduce((sum, c) => sum + strength(c, s.customModels), 0))}`;
      if (member) return;
      const ev = evaluateJoinBloc(s, s.playerId!, b.id);
      const price = costChip(s, 'joinBloc');
      act.disabled = Boolean(ev.blocked);
      label.textContent = ev.accepted ? 'Katıl' : 'Başvur';
      note.textContent = ev.accepted ? '' : ev.blocked ? shortReason(lockReason(ev)) : `${Math.ceil(ev.threshold - ev.score)} puan eksik`;
      const next = ev.accepted ? price.text : '';
      if (next !== shownCost) cost.replaceChildren(...(next ? [createChip(price)] : []));
      shownCost = next;
    });
    return h('li', { className: `dip-bloc ${member ? 'is-member' : ''}`.trim() }, [
      h('div', { className: 'dip-bloc-head' }, [createBlocEmblem(b.kind, 'md'), h('div', { className: 'dip-bloc-name' }, [h('strong', { className: 'clip', title: b.name, text: b.name }), meta]), h('div', { className: 'dip-bloc-act' }, asking === `leave-${b.id}` ? [] : [act, note])]),
      h('p', { className: 'hint', text: `${BLOC_KIND_LABELS[b.kind]}: ${BLOC_KIND_SUMMARIES[b.kind]}` }),
      h('div', { className: 'dip-flags' }, flags(`member-${b.id}`, members, MAX_MEMBERS)),
      ...(asking === `leave-${b.id}` ? [question(asking, asking, `${b.short} üyeliğin bitsin mi? Üyelerle ilişkin bozulur.`, 'Ayrıl', true, () => handlers.onLeaveBloc(b.id))] : []),
    ]);
  }

  function updateBlocs(state: GameState, d: Dealings): void {
    const member = (b: DiplomaticBloc) => b.members.includes(state.playerId!);
    const all = blocsOpen ? Object.values(state.blocs ?? {}).sort((a, b) => Number(member(b)) - Number(member(a)) || b.members.length - a.members.length || a.id.localeCompare(b.id)) : [];
    blocs.setCount('');
    blocs.setOpen(blocsOpen);
    blocDetail.hidden = !blocsOpen;
    const key = JSON.stringify([d.blocs.map((b) => [b.id, b.short]), blocsOpen, version, asking?.startsWith('leave-') && asking, all.map((b) => [b.id, b.members])]);
    if (blocs.changed(key)) {
      rebuilt();
      blocs.body.replaceChildren(
        d.blocs.length > 0
          ? h('div', { className: 'dip-emblems' }, d.blocs.map((b) => button(`bloc-${b.id}`, 'dip-emblem', [createBlocEmblem(b.kind, 'md'), clip(b.short)], () => toggleBlocs(true), { title: b.name, 'aria-label': b.name })))
          : h('p', { className: 'hint', text: 'Üyeliğin yok' }),
        loyalty.el,
      );
      ticks.blocs = [];
      blocList.replaceChildren(...all.map((b) => blocRow(state, b)));
      blocNotice.replaceChildren(...(notice ? [notice] : []));
    }
    loyalty.update({ segments: Math.round(d.loyalty / 10), word: d.loyalty >= 70 ? 'Sadık' : d.loyalty >= 40 ? 'Kararsız' : 'Kopuyor', tone: d.loyalty >= 70 ? 'good' : d.loyalty >= 40 ? 'mid' : 'bad' });
    loyalty.el.title = `Blok sadakati: ${d.loyalty}/100`;
    if (!blocsOpen) return;
    for (const tick of ticks.blocs) tick(state);
    for (const k of kinds) {
      k.el.classList.toggle('active', k.id === kind);
      k.el.setAttribute('aria-pressed', String(k.id === kind));
    }
    const block = canCreateBloc(state, state.playerId!);
    const price = costChip(state, 'createBloc');
    create.disabled = Boolean(block);
    if (create.dataset.cost !== price.text) create.replaceChildren('Blok kur', createChip(price));
    create.dataset.cost = price.text;
    createHint.textContent = block ?? BLOC_KIND_SUMMARIES[kind];
  }

  /** Anlaşmaların tek tek, tarihiyle yazıldığı satırlar. */
  function dealRows(state: GameState): HTMLElement[] {
    const me = state.playerId!;
    const other = (a: string, b: string) => (a === me ? b : a);
    const rows: { id: string; text: string; tone?: 'pos' | 'neg' }[] = [
      ...Object.values(state.treaties).filter((t) => t.a === me || t.b === me).map((t) => ({ id: other(t.a, t.b), text: `${TREATY_TILES[t.type].label} · ${sinceText(t.since, formatShortDate)}` })),
      ...Object.values(state.guarantees ?? {}).filter((g) => g.guarantor === me || g.target === me).map((g) => ({ id: other(g.guarantor, g.target), text: g.guarantor === me ? 'Koruyorsun' : 'Seni koruyor', tone: 'pos' as const })),
      ...Object.values(state.countries).filter((c) => c.overlordId === me).map((c) => ({ id: c.id, text: 'Uydu · yıllık %5 pay', tone: 'pos' as const })),
      ...(state.reparations ?? []).filter((r) => r.payer === me || r.receiver === me).map((r) => ({ id: other(r.payer, r.receiver), text: `${r.receiver === me ? 'Sana öder' : 'Sen ödersin'} · ${formatShortDate(r.untilDay)}`, tone: r.receiver === me ? ('pos' as const) : ('neg' as const) })),
      ...Object.values(state.sanctions).filter((s) => s.by === me || s.target === me).map((s) => ({ id: other(s.by, s.target), text: s.by === me ? 'Yaptırım uyguluyorsun' : 'Sana yaptırım uyguluyor', tone: 'neg' as const })),
      ...Object.values(state.secondarySanctions ?? {}).filter((s) => s.target === me && s.untilDay > state.day).map((s) => ({ id: s.by, text: `İkincil yaptırım (${nameOf(s.partnerId)}) · ${formatShortDate(s.untilDay)}`, tone: 'neg' as const })),
    ];
    return rows.filter((r) => r.id in state.countries).map((r, i) => h('li', { className: 'dip-row' }, [country(`row-${i}-${r.id}`, r.id), h('span', { className: r.tone ?? 'hint', text: r.text })]));
  }

  const dealRow = (d: Deal) =>
    h('li', { className: `dip-deal is-${d.tone}` }, [
      createIcon(d.icon),
      h('span', { className: 'dip-deal-name', text: d.label }),
      h('span', { className: 'dip-flags' }, flags(`deal-${d.id}`, d.countries)),
    ]);

  function updateDeals(state: GameState, d: Dealings): void {
    deals.setCount(d.deals.length > 0 ? String(new Set(d.deals.flatMap((x) => x.countries)).size) : '');
    deals.setOpen(dealsOpen);
    dealDetail.hidden = !dealsOpen;
    const secondary = Object.values(state.secondarySanctions ?? {}).filter((s) => s.target === state.playerId && s.untilDay > state.day);
    const key = JSON.stringify([d.deals, dealsOpen, dealsOpen && [Object.keys(state.treaties).filter((k) => k.includes(state.playerId!)), Object.keys(state.sanctions).filter((k) => k.includes(state.playerId!)), state.reparations, secondary]]);
    if (!deals.changed(key)) return;
    rebuilt();
    deals.body.replaceChildren(d.deals.length > 0 ? h('ul', { className: 'clean-list' }, d.deals.map(dealRow)) : h('p', { className: 'hint', text: 'Anlaşman yok' }));
    const rows = dealsOpen ? dealRows(state) : [];
    dealDetail.replaceChildren(...(rows.length > 0 ? [h('ul', { className: 'clean-list' }, rows)] : dealsOpen ? [h('p', { className: 'hint', text: 'Bir ülke seç, kartından anlaşma öner.' })] : []));
  }

  const rebuilt = () => {
    since = now();
  };

  function render(state: GameState): void {
    const d = dealingsOf(state);
    const asked = [...d.offers.map((p) => p.id), ...d.envoys.map((e) => `envoy-${e.to}`), ...d.blocs.map((b) => `leave-${b.id}`)];
    if (asking && !asked.includes(asking)) asking = null; // sorulan iş bu arada düştü

    renderCouncil(state);
    renderElections(state);
    const alarmKey = JSON.stringify(d.alarms);
    if (alarmKey !== shownAlarms) {
      shownAlarms = alarmKey;
      rebuilt();
      alarms.replaceChildren(...d.alarms.map((a) => h('div', { className: 'dip-alarm' }, [createIcon('threat'), h('strong', { text: a.label }), h('span', { className: 'dip-flags' }, flags(`alarm-${a.id}`, a.countries))])));
      alarms.hidden = d.alarms.length === 0;
    }

    offers.setCount(d.offers.length > 0 ? String(d.offers.length) : '');
    if (offers.changed(JSON.stringify([d.offers, d.offers.some((p) => p.id === asking) && asking]))) {
      rebuilt();
      ticks.offers = [];
      offers.body.replaceChildren(d.offers.length > 0 ? h('ul', { className: 'clean-list dip-offers' }, d.offers.map((p) => offerRow(state, p))) : h('p', { className: 'hint', text: 'Teklif yok' }));
    }
    for (const tick of ticks.offers) tick(state);

    envoys.setCount(`${d.envoys.length}/${d.slots}`);
    if (envoys.changed(JSON.stringify([d.envoys, slotHint, asking?.startsWith('envoy-') && asking]))) {
      rebuilt();
      envoys.body.replaceChildren(...envoyBody(d));
    }
    updateBlocs(state, d);
    updateDeals(state, d);
  }

  function update(state: GameState): void {
    last = state;
    const alive = Boolean(state.playerId && state.countries[state.playerId]);
    content.hidden = !alive;
    if (alive) keepFocus(el, () => render(state));
  }

  return { el, update };
}
