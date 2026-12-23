import { financeView, plainPercent, signedPercent, type Choice, type FinanceView, type Gauge, type LoanView, type Move, type MoveId } from '../game/finance';
import { GOOD_ICONS } from '../game/supply';
import { GOODS } from '../sim/trade/goods';
import type { GameState, MoneyStance, Reason, TaxMix } from '../sim/types';
import { h, keepFocus } from './dom';
import { createCountryFlag } from './emblems';
import { formatDecimal } from './format';
import { createChip } from './gauges';
import { createIcon } from './icons';
import { createPressGuard } from './pressGuard';

export type FinanceTab = 'books' | 'links';
export interface FinanceModalOptions {
  tab?: FinanceTab;
  onStance(stance: MoneyStance): void;
  onMix(mix: TaxMix): void;
  onMove(move: MoveId): void;
  onForgive(loan: number): void;
  onSettle(loan: number): void;
  onCountry(id: string): void;
  onClose(): void;
  now?(): number;
}
export interface FinanceModal {
  el: HTMLElement;
  update(state: GameState): void;
  back(): boolean; // bekleyen onay varsa kapatır
}

const TABS: [FinanceTab, string][] = [['books', 'Maliye'], ['links', 'Bağlar']];

/** Maliye: not, enflasyon, bütçe ve hamleler; ikinci sekmede ortaklar, krediler, tesisler. */
export function createFinanceModal(state: GameState, o: FinanceModalOptions): FinanceModal {
  const now = o.now ?? (() => performance.now());
  const guard = createPressGuard(now);
  let since = now();
  let last = state;
  let tab: FinanceTab = o.tab ?? 'books';
  let armed: string | null = null; // ikinci dokunuşu bekleyen iş
  let why: 'grade' | 'inflation' | null = null;
  let shown = '';
  let places = '';

  const button = (key: string, className: string, content: (Node | string)[], run: () => void, props: Record<string, unknown> = {}) => {
    const b = h('button', { type: 'button', className, 'data-key': key, ...props }, content);
    b.addEventListener('click', () => guard.accept(since) && run());
    return b;
  };
  const nameOf = (id: string) => last.countries[id]?.name ?? id;
  const flag = (id: string) => createCountryFlag(id, { size: 'sm', name: nameOf(id) });
  const locked = (text: string) => h('small', { className: 'fin-lock' }, [createIcon('lock'), text]);
  /** Geri dönüşü olmayan iş: ilk dokunuş sorar, ikincisi yapar. */
  const confirmable = (key: string, run: () => void) => () => {
    if (armed === key) {
      armed = null;
      return run();
    }
    armed = key;
    redraw();
  };

  function gauge(key: 'grade' | 'inflation' | 'budget', label: string, g: Gauge): HTMLElement {
    const body = [h('small', { text: label }), h('strong', { text: g.value }), h('span', { className: 'fin-track' }, [fill(g)]), h('small', { className: 'fin-note', text: g.note })];
    if (key === 'budget') return h('div', { className: `fin-gauge tone-${g.tone}` }, body);
    return button(`why-${key}`, `fin-gauge tone-${g.tone}${why === key ? ' is-open' : ''}`, body, () => {
      why = why === key ? null : key;
      redraw();
    }, { 'aria-expanded': String(why === key) });
  }
  const fill = (g: Gauge) => {
    const i = h('i');
    i.style.width = `${(Math.min(1, Math.max(0.03, g.fill)) * 100).toFixed(0)}%`;
    return i;
  };

  function reasons(list: Reason[], badUp: boolean): HTMLElement {
    const sorted = [...list].filter((r) => Math.abs(r.amount) >= 0.05).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
    return h('ul', { className: 'clean-list fin-why' }, sorted.map((r) => h('li', {}, [h('span', { text: r.label }), h('strong', { className: r.amount > 0 === badUp ? 'neg' : 'pos', text: `${r.amount < 0 ? '−' : '+'}${formatDecimal(Math.abs(Math.round(r.amount * 10) / 10)).replace(/,00$/, '').replace(/(,\d)0$/, '$1')}` })])));
  }

  function choices<K extends string>(title: string, key: string, { options, block }: { options: Choice<K>[]; block: string | null }, run: (id: K) => void): HTMLElement[] {
    return [
      h('h3', {}, [title, ...(block ? [locked(block)] : [])]),
      h('div', { className: `fin-choices is-${options.length}`, role: 'group', 'aria-label': title },
        options.map((c) => button(`${key}-${c.id}`, `fin-choice${c.on ? ' is-on' : ''}`, [h('strong', { text: c.name }), h('span', { className: 'fin-chips' }, c.chips.map(createChip))], () => !c.on && run(c.id), { 'aria-pressed': String(c.on), ...(block && !c.on ? { disabled: '' } : {}) }))),
    ];
  }

  function move(m: Move): HTMLElement {
    const ask = armed === m.id && !m.block;
    const run = () => o.onMove(m.id);
    return button(`move-${m.id}`, `fin-move${ask ? ' is-asking' : ''}`, [
      createIcon(m.block ? 'lock' : m.icon),
      h('strong', { text: ask ? 'Onayla' : m.name }),
      m.block ? h('small', { text: m.block }) : h('span', { className: 'fin-chips' }, [...(m.amount ? [h('small', { className: 'fin-amount', text: m.amount })] : []), ...m.chips.map(createChip)]),
    ], m.risky ? confirmable(m.id, run) : run, { title: m.hint, ...(m.block ? { disabled: '' } : {}) });
  }

  function books(v: FinanceView): HTMLElement[] {
    const asking = v.moves.find((m) => m.id === armed && !m.block);
    return [
      h('div', { className: 'fin-gauges' }, [gauge('grade', 'Kredi notu', v.grade), gauge('inflation', 'Enflasyon', v.inflation), gauge('budget', 'Bütçe', v.budget)]),
      ...(why ? [reasons(v.why[why], why === 'inflation')] : []),
      ...(v.program ? [h('div', { className: `fin-program tone-${v.program.ok ? 'good' : 'bad'}` }, [createIcon('council'), h('strong', { text: 'IMF programı' }), h('small', { text: `bütçe ${v.program.now} · sınır −${v.program.limit} · ${v.program.left} gün` })])] : []),
      ...choices('Para politikası', 'stance', v.stance, o.onStance),
      ...choices('Vergi kimden?', 'mix', v.mix, o.onMix),
      h('h3', { text: 'Hamleler' }),
      h('div', { className: 'fin-moves' }, v.moves.map(move)),
      ...(asking ? [h('p', { className: 'hint fin-ask', role: 'status', text: `${asking.hint}. Onaylamak için yeniden dokun.` })] : []),
    ];
  }

  function loan(l: LoanView): HTMLElement {
    const key = `loan-${l.id}`;
    const act = l.mine
      ? button(key, 'btn-secondary fin-act', l.block ? [createIcon('lock'), l.block.replace(' sonra', '')] : [armed === key ? 'Onayla' : 'Sil'], confirmable(key, () => o.onForgive(l.id)), { ...(l.block ? { disabled: '' } : {}), title: l.block ?? 'Alacağından vazgeç, ilişki artsın', 'aria-label': `${nameOf(l.other)}: alacağı sil` })
      : button(key, 'btn-secondary fin-act', ['Kapat'], () => o.onSettle(l.id), { 'aria-label': `${nameOf(l.other)}: krediyi kapat`, ...(l.payable ? {} : { disabled: '', title: 'Hazine yetmiyor' }) });
    return h('li', { className: 'fin-row' }, [land(l.other, `${l.mine ? 'alacağın' : 'borcun'} · ${l.rate} · ${l.years}`), h('strong', { className: l.mine ? 'pos' : 'neg', text: l.left }), act]);
  }
  const land = (id: string, note: string) => button(`land-${id}-${note.slice(0, 3)}`, 'fin-land', [flag(id), h('span', { className: 'fin-name' }, [h('strong', { className: 'clip', text: nameOf(id) }), h('small', { className: 'clip', text: note })])], () => o.onCountry(id));

  function links(v: FinanceView): HTMLElement[] {
    const top = Math.max(...v.partners.map((p) => p.share), 1e-9);
    const partner = (p: FinanceView['partners'][number]) => {
      const bar = h('i');
      bar.style.width = `${((p.share / top) * 100).toFixed(0)}%`;
      const pulse = Math.round(p.pulse * 1000) / 1000;
      return h('li', { className: 'fin-row' }, [
        land(p.id, p.defaulted ? 'iflas etti' : `ekonomindeki payı ${plainPercent(p.share)}`),
        h('span', { className: 'fin-track', 'aria-hidden': 'true' }, [bar]),
        h('strong', { className: p.defaulted || pulse < 0 ? 'neg' : 'pos', title: 'Son ayın yıllık büyümesi', text: signedPercent(pulse) }),
      ]);
    };
    return [
      h('h3', {}, ['Ortaklarının ekonomisi', createChip({ icon: 'growth', text: signedPercent(v.spill), tone: v.spill <= -0.0005 ? 'bad' : v.spill >= 0.0005 ? 'good' : 'plain' })]),
      v.partners.length ? h('ul', { className: 'clean-list fin-list' }, v.partners.map(partner)) : h('p', { className: 'hint', text: 'Dış ticaretin yok.' }),
      h('h3', { text: 'Krediler' }),
      v.loans.length ? h('ul', { className: 'clean-list fin-list' }, v.loans.map(loan)) : h('p', { className: 'hint', text: 'Yok. Ülke kartında Ekonomi’den kredi ver ya da iste.' }),
      h('h3', { text: 'Ortak tesisler' }),
      v.ventures.length
        ? h('ul', { className: 'clean-list fin-list' }, v.ventures.map((x) => h('li', { className: 'fin-row' }, [land(x.to, GOODS[x.good].label), createIcon(GOOD_ICONS[x.good]), h('strong', { className: 'pos', text: x.income })])))
        : h('p', { className: 'hint', text: 'Yok. Dost bir ülkenin kartında Ekonomi’den kur.' }),
    ];
  }

  const body = h('div', { className: 'fin-body' });
  const tabs = TABS.map(([id, label]) => {
    const b = h('button', { type: 'button', className: 'fin-tab', role: 'tab', text: label });
    b.addEventListener('click', () => {
      tab = id;
      armed = null;
      redraw();
    });
    return { id, b };
  });
  const close = h('button', { type: 'button', text: 'Kapat' });
  close.addEventListener('click', o.onClose);
  const overlay = h('div', { className: 'overlay' }, [
    h('div', { className: 'dialog fin-dialog', role: 'dialog', 'aria-label': 'Maliye' }, [h('div', { className: 'dialog-head' }, [h('div', { className: 'fin-tabs', role: 'tablist' }, tabs.map((t) => t.b)), close]), body]),
  ]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) o.onClose();
  });

  function redraw(): void {
    shown = '';
    update(last);
  }
  function update(s: GameState): void {
    last = s;
    const v = financeView(s);
    const key = JSON.stringify([tab, armed, why, v]);
    if (key === shown) return;
    shown = key;
    // Düğmelerin yeri ya da kilidi kendiliğinden değişirse kayan dokunuş sayılmaz
    const next = JSON.stringify([tab, why, !!v?.program, v?.stance.block === null, v?.mix.block === null, v?.moves.map((m) => m.block === null), v?.loans.map((l) => l.id), v?.partners.map((p) => p.id)]);
    if (next !== places) {
      places = next;
      since = now();
    }
    for (const t of tabs) {
      t.b.setAttribute('aria-selected', String(t.id === tab));
      t.b.classList.toggle('is-on', t.id === tab);
    }
    const focused = body.contains(document.activeElement);
    keepFocus(body, () => body.replaceChildren(...(!v ? [h('p', { className: 'hint', text: 'Bu dünyada maliye yok.' })] : tab === 'books' ? books(v) : links(v))));
    if (focused && !body.contains(document.activeElement)) close.focus();
  }
  update(state);
  return {
    el: overlay,
    update,
    back() {
      if (armed === null) return false;
      armed = null;
      redraw();
      return true;
    },
  };
}
