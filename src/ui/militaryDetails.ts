import { waitingLine } from '../game/parts';
import { armyPower } from '../game/forces';
import { deployedTotal, frontTargets, isNeighbor, reserve } from '../sim/military/forces';
import { ARMY_ROLES, groupPower, groupsOf } from '../sim/military/groups';
import { modelDef, topModels, TRAIT_LABELS } from '../sim/military/models';
import { canStartUpgradeProgram, MAX_ACTIVE_PROGRAMS, programCostAndDays, upgradeableModels } from '../sim/military/programs';
import { garrisonCoverage, OCCUPATION_POLICIES, OCCUPATION_POLICY_IDS, occupationsOf, overextensionOf, totalGarrisonNeeded } from '../sim/military/strategy';
import { UNITS } from '../sim/military/units';
import { PLAYER_GRACE_DAYS } from '../sim/military/war';
import { UNIT_TYPES, type Country, type GameState, type ModelBranch, type ProgramGeneration } from '../sim/types';
import { h, syncChildren } from './dom';
import { formatDate, formatDecimal, formatInt, formatMoney } from './format';
import type { MilitaryHandlers } from './militaryPanel';
import { createPressGuard } from './pressGuard';
import { createUnitVisual, dominantUnitOfForces } from './unitVisuals';

type Refresh = (state: GameState, me: Country) => void;
interface Kit {
  live(make: (state: GameState, me: Country) => string, className?: string): HTMLElement;
  onRefresh(run: Refresh): void;
}
interface Section {
  key(state: GameState, me: Country): unknown;
  build(state: GameState, me: Country, kit: Kit): (Node | null)[];
}
type SectionId = 'summary' | 'models' | 'groups' | 'occupation' | 'orders' | 'programs';

const BRANCHES = UNIT_TYPES.filter((u): u is ModelBranch => u !== 'infantry');

/** Ordu panelinin "Ayrıntı"sı. Her bölüm yalnız kendi yapısı değişince yeniden kurulur: açık seçim listesi başka bir değişimle kapanmaz. */
export function createMilitaryDetails(handlers: MilitaryHandlers): {
  el: HTMLElement;
  update(state: GameState): void;
  /** Bölümü görünür yere getirir ve ilk denetimine odaklanır. */
  reveal(id: 'groups' | 'occupation'): void;
  /** Açık iptal onayını kapatır. */
  back(): boolean;
} {
  const guard = createPressGuard(handlers.now);
  let last: GameState | null = null;
  let cancelling: string | null = null; // iptali onay bekleyen program

  const button = (text: string, onClick: () => void, cls = '') => {
    const b = h('button', { text, className: cls, type: 'button' });
    b.addEventListener('click', onClick);
    return b;
  };
  const partOf = (id: SectionId) => parts.find((p) => p.id === id)!.el;
  /** İptal onayını açar ya da kapatır. Odak içerideyse onayın ilk düğmesine, kapanınca o programın "İptal"ine geçer. */
  const setCancelling = (id: string | null) => {
    const program = id ?? cancelling;
    const focused = el.contains(document.activeElement);
    cancelling = id;
    if (last) update(last);
    if (focused) partOf('programs').querySelector<HTMLElement>(`[data-program="${program}"] button`)?.focus({ preventScroll: true });
  };
  const head = (title: string, ...actions: Node[]) => h('div', { className: 'panel-subhead' }, [h('h3', { text: title }), ...actions]);

  const summary: Section = {
    key: (s, me) => [s.day < PLAYER_GRACE_DAYS, (me.demilitarizedUntil ?? 0) > s.day && me.demilitarizedUntil],
    build(s, me, { live }) {
      const rows: [string, HTMLElement][] = [
        ['Güç', live((st, c) => formatInt(armyPower(st, c).power), 'mono')],
        ['Kalite', live((st, c) => `×${formatDecimal(armyPower(st, c).quality)}`, 'mono')],
        ['Yedek', live((st, c) => formatInt(reserve(st, c.id)), 'mono')],
        ['Cephede', live((st, c) => formatInt(deployedTotal(st, c.id)), 'mono')],
      ];
      return [
        h('dl', { className: 'details-list' }, rows.flatMap(([name, value]) => [h('dt', { text: name }), h('dd', {}, [value])])),
        s.day < PLAYER_GRACE_DAYS ? h('p', { className: 'hint', text: `Yapay zekâ ${formatDate(PLAYER_GRACE_DAYS)} gününe kadar sana savaş açamaz.` }) : null,
        (me.demilitarizedUntil ?? 0) > s.day ? h('p', { className: 'neg', text: `Silahsızlandırma ${formatDate(me.demilitarizedUntil!)} gününe kadar: yalnız piyade eğitilebilir.` }) : null,
      ];
    },
  };

  /** Envanterde en çok tutulan modeller; adetler her gün canlı güncellenir. */
  const models: Section = {
    key: (s, me) => BRANCHES.map((u) => topModels(me, u, 2, s.customModels).map((m) => m.id)),
    build: (s, me, { live }) => [
      h('h3', { text: 'Modeller' }),
      h(
        'dl',
        { className: 'details-list branch-models' },
        BRANCHES.flatMap((u) =>
          topModels(me, u, 2, s.customModels).map((m, i) => [
            h('dt', { text: i === 0 ? UNITS[u].short : '' }),
            h('dd', {}, [live((_, c) => `${m.name} ×${formatInt(Math.floor(c.inventory?.[m.id] ?? 0))}`)]),
          ]),
        ).flat(),
      ),
    ],
  };

  const groups: Section = {
    key: (s, me) => [groupsOf(s, me.id).map((g) => [g.id, g.assignedTo, g.name, g.role]), frontTargets(s, me.id)],
    build(s, me, { live }) {
      const mine = groupsOf(s, me.id);
      const targets = frontTargets(s, me.id);
      const rows = mine.map((g) => {
        const select = h('select', { className: 'quick-select', 'aria-label': `${g.name} cephesi` }, [
          h('option', { value: '', text: 'Merkez Yedek' }),
          ...targets.map((id) => h('option', { value: id, text: `${s.countries[id]?.name ?? id}${isNeighbor(s, me.id, id) ? '' : ' (Deniz)'}` })),
        ]);
        select.value = g.assignedTo ?? '';
        select.addEventListener('change', () => handlers.onAssignGroup(g.id, select.value || null));
        const power = live((st, c) => {
          const now = groupsOf(st, c.id).find((x) => x.id === g.id);
          return now ? formatInt(groupPower(c, now, st.customModels)) : '';
        }, 'mono hint');
        return h('li', { className: 'quick-group-row' }, [
          h('div', { className: 'quick-group-top' }, [
            h('span', { className: 'unit-inline-label' }, [
              createUnitVisual(dominantUnitOfForces(g.forces, g.role), { variant: 'mini' }),
              h('span', {}, [h('strong', { text: g.name }), h('span', { className: 'hint', text: ` · ${ARMY_ROLES[g.role].short}` })]),
            ]),
            power,
          ]),
          select,
        ]);
      });
      return [
        head(`Gruplar (${mine.length})`, button('Yeni grup', () => handlers.onOpenHq('groups'), 'btn-xs btn-subtle')),
        rows.length > 0 ? h('ul', { className: 'clean-list quick-group-list' }, rows) : h('p', { className: 'hint', text: 'Kurulu ordu grubu yok.' }),
      ];
    },
  };

  const occupation: Section = {
    key: (s, me) => occupationsOf(s, me.id).map((o) => [o.regionId, o.policy]),
    build(s, me, { live }) {
      const list = occupationsOf(s, me.id);
      if (list.length === 0) return [];
      return [
        h('h3', { text: `İşgal (${list.length})` }),
        live((st, c) => `Garnizon: ${formatInt(totalGarrisonNeeded(st, c.id))} (karşılama %${Math.floor(garrisonCoverage(st, c.id) * 100)}) · Aşırı genişleme %${Math.round(overextensionOf(st, c.id))}`, 'hint mono'),
        h(
          'ul',
          { className: 'clean-list occ-list' },
          list.map((occ) => {
            const stats = live((st) => {
              const o = st.occupations?.[occ.regionId];
              return o ? `Direniş %${Math.round(o.resistance)} · Entegrasyon %${Math.round(o.compliance)}` : '';
            }, 'mono hint');
            const policies = OCCUPATION_POLICY_IDS.map((id) => {
              const b = button(OCCUPATION_POLICIES[id].label, () => handlers.onSetOccupationPolicy(occ.regionId, id), `seg-btn ${occ.policy === id ? 'active' : ''}`);
              b.title = OCCUPATION_POLICIES[id].summary;
              b.setAttribute('aria-pressed', String(occ.policy === id));
              return b;
            });
            return h('li', { className: 'occ-card' }, [h('div', { className: 'occ-card-head' }, [h('strong', { text: occ.originalName }), stats]), h('div', { className: 'seg-group occ-seg' }, policies)]);
          }),
        ),
      ];
    },
  };

  const ordersOf = (s: GameState, me: Country) => s.recruitment.filter((r) => r.countryId === me.id);
  const orders: Section = {
    key: (s, me) => ordersOf(s, me).map((o) => [o.modelId ?? o.unitType, o.count, o.arrives, o.waiting]),
    build(s, me) {
      const list = ordersOf(s, me);
      if (list.length === 0) return [];
      return [
        h('h3', { text: `Yolda (${list.length})` }),
        h(
          'ul',
          { className: 'clean-list' },
          list.map((o) =>
            h('li', { className: 'list-row' }, [
              h('span', { text: `+${formatInt(o.count)} ${(o.modelId ? modelDef(o.modelId, s.customModels)?.name : undefined) ?? UNITS[o.unitType].short}${o.source === 'import' ? ' (İthalat)' : ''}` }),
              h('span', { className: 'hint mono', text: waitingLine(o) ?? formatDate(Math.ceil(o.arrives)) }),
            ]),
          ),
        ),
      ];
    },
  };

  const programs: Section = {
    key: (s, me) => [cancelling, (me.programs ?? []).map((p) => [p.id, p.kind]), upgradeableModels(me, s.customModels).map((m) => [m.id, canStartUpgradeProgram(me, m.id, s.customModels)])],
    build(s, me, { live, onRefresh }) {
      const list = me.programs ?? [];
      const start = button('Program başlat', () => handlers.onOpenProgramModal(), 'btn-xs btn-primary');
      start.disabled = list.length >= MAX_ACTIVE_PROGRAMS;
      const ask = (id: string | null) => {
        if (!guard.accept()) return;
        setCancelling(id);
      };
      const cards = list.map((p) => {
        const title = h('div', {}, [
          h('strong', { text: p.name }),
          h('span', { className: 'hint', text: ` · ${UNITS[p.branch].short} · ${p.generation}. nesil · ${p.kind === 'upgrade' ? 'Geliştirme' : TRAIT_LABELS[p.trait]}` }),
        ]);
        if (cancelling === p.id) {
          return h('div', { className: 'tech-active-card program-card', 'data-program': p.id }, [
            title,
            h('p', { className: 'neg', text: 'İptal edilirse harcanan bütçe geri gelmez.' }),
            h('div', { className: 'action-choice' }, [
              button('Vazgeç', () => ask(null), 'btn-secondary'),
              button(
                'İptal et',
                () => {
                  if (!guard.accept()) return;
                  setCancelling(null);
                  handlers.onCancelProgram(p.id);
                },
                'btn-danger',
              ),
            ]),
          ]);
        }
        const fill = h('div', { className: 'tech-bar-fill' });
        const meta = live((_, c) => {
          const now = c.programs?.find((x) => x.id === p.id);
          if (!now) return '';
          const pct = Math.min(99, Math.round((now.progress / Math.max(now.totalDays, 1)) * 100));
          return c.treasury < now.dailyCost
            ? `%${pct} · Hazine yetersiz (${formatMoney(now.dailyCost)}/gün gerekli)`
            : `%${pct} · ${formatInt(Math.max(1, Math.ceil(now.totalDays - now.progress)))} gün kaldı · ${formatMoney(now.dailyCost)}/gün`;
        });
        onRefresh((_, c) => {
          const now = c.programs?.find((x) => x.id === p.id);
          if (!now) return;
          fill.style.width = `${Math.min(99, Math.round((now.progress / Math.max(now.totalDays, 1)) * 100))}%`;
          meta.className = `mono ${c.treasury < now.dailyCost ? 'neg' : 'hint'}`;
        });
        return h('div', { className: 'tech-active-card program-card', 'data-program': p.id }, [
          h('div', { className: 'tech-active-head' }, [title, button('İptal', () => ask(p.id), 'btn-xs btn-subtle')]),
          h('div', { className: 'tech-track' }, [fill]),
          meta,
        ]);
      });
      const upgrades = upgradeableModels(me, s.customModels).map((m) => {
        const block = canStartUpgradeProgram(me, m.id, s.customModels);
        const cost = programCostAndDays(me, m.generation as ProgramGeneration, 'upgrade');
        const b = button('Geliştir (×1,0)', () => handlers.onUpgradeModel(m.id), 'btn-xs btn-subtle');
        b.disabled = Boolean(block);
        const note = block ?? `${formatInt(cost.totalDays)} gün · ${formatMoney(cost.totalCost)}`;
        b.title = note;
        return h('div', { className: 'list-row program-upgrade-inline' }, [h('span', {}, [`${m.name} (×0,9)`, h('small', { className: 'hint', text: ` ${note}` })]), b]);
      });
      return [head(`Savunma Sanayii (${list.length}/${MAX_ACTIVE_PROGRAMS})`, start), ...cards, ...upgrades];
    },
  };

  const sections: Record<SectionId, Section> = { summary, models, groups, occupation, orders, programs };
  const parts = (Object.keys(sections) as SectionId[]).map((id) => ({ id, section: sections[id], el: h('div', { className: 'details-section' }), shown: '', refreshers: [] as Refresh[] }));
  const el = h('div', { className: 'military-details' }, parts.map((p) => p.el));

  function update(state: GameState): void {
    const me = state.countries[state.playerId ?? ''];
    if (!me) return;
    last = state;
    if (!me.programs?.some((p) => p.id === cancelling)) cancelling = null;
    for (const part of parts) {
      const key = JSON.stringify([me.id, part.section.key(state, me)]);
      if (key !== part.shown) {
        part.shown = key;
        part.refreshers = [];
        const kit: Kit = {
          onRefresh: (run) => part.refreshers.push(run),
          live(make, className = '') {
            const node = h('span', { className });
            part.refreshers.push((s, c) => {
              const text = make(s, c);
              if (node.textContent !== text) node.textContent = text;
            });
            return node;
          },
        };
        const nodes = part.section.build(state, me, kit).filter((n) => n !== null);
        const focused = part.el.contains(document.activeElement);
        syncChildren(part.el, nodes);
        if (focused && !part.el.contains(document.activeElement)) part.el.querySelector<HTMLElement>('select, button')?.focus({ preventScroll: true }); // odaktaki denetim yenilendi
        part.el.hidden = nodes.length === 0;
      }
      for (const refresh of part.refreshers) refresh(state, me);
    }
  }

  return {
    el,
    update,
    reveal(id) {
      const part = partOf(id);
      part.scrollIntoView?.({ block: 'start' });
      part.querySelector<HTMLElement>('select, button')?.focus({ preventScroll: true });
    },
    back() {
      if (cancelling === null) return false;
      setCancelling(null);
      return true;
    },
  };
}
