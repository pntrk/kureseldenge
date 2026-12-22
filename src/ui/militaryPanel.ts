import type { ProposalResult } from '../sim/diplomacy/treaties';
import { hasTreaty } from '../sim/diplomacy/relations';
import { deployedTotal, frontTargets, isNeighbor, quality, reserve, strength } from '../sim/military/forces';
import { ARMY_ROLES, groupPower, groupsOf } from '../sim/military/groups';
import { bestBuildableModel, modelBuildDays, modelDef, modelUnitCost, TRAIT_LABELS, topModels, type CustomModels } from '../sim/military/models';
import { canStartUpgradeProgram, MAX_ACTIVE_PROGRAMS, programCostAndDays, upgradeableModels } from '../sim/military/programs';
import { recruitableCount, unitBuildDays, unitCost as recruitUnitCost } from '../sim/military/recruit';
import {
  coalitionAgainst,
  estimateWarThreat,
  garrisonCoverage,
  OCCUPATION_POLICIES,
  OCCUPATION_POLICY_IDS,
  occupationsOf,
  overextensionOf,
  TERRAIN_DEFS,
  totalGarrisonNeeded,
  warScoreFor,
} from '../sim/military/strategy';
import { DOCTRINES, STANCE_DEFS, UNITS } from '../sim/military/units';
import { canDeclareWar, isAtWar, PLAYER_GRACE_DAYS, warKey, warKindBetween, warsOf } from '../sim/military/war';
import {
  UNIT_TYPES,
  type FrontStance,
  type GameState,
  type ModelBranch,
  type ModelId,
  type OccupationPolicy,
  type ProgramGeneration,
  type UnitType,
  type War,
} from '../sim/types';
import type { HqTab } from './armyHqModal';
import { reasonItems } from './diplomacyPanel';
import { h } from './dom';
import { formatDate, formatDecimal, formatInt, formatMoney, formatScore } from './format';
import { modelEntries, modelPowerLabel, modelProducer } from './modelList';
import { createUnitVisual, dominantUnitOfForces } from './unitVisuals';

export interface MilitaryHandlers {
  onOrderUnits(unitType: UnitType, count: number, modelId?: ModelId): void;
  onAssignGroup(groupId: string, targetId: string | null): void;
  onOpenHq(tab?: HqTab): void;
  onOpenWarRoom(enemyId: string): void;
  onOpenPeaceTable?(enemyId: string): void;
  onSetOccupationPolicy?(regionId: string, policy: OccupationPolicy): void;
  onDeclareWar(target: string): void;
  onPeace(target: string): ProposalResult;
  onSetStance(enemy: string, stance: FrontStance): void;
  onOpenProgramModal?(branch?: ModelBranch): void;
  onCancelProgram?(programId: string): void;
  onUpgradeModel?(modelId: ModelId): void;
  onJumpCountry?(id: string): void;
}

const STANCES: readonly FrontStance[] = ['assault', 'balanced', 'defense'];

function frontText(war: War, me: string): string {
  const advantage = war.attacker === me ? war.control : -war.control;
  if (Math.abs(advantage) < 0.5) return 'Dengede';
  return `%${Math.round(Math.abs(advantage))} ${advantage > 0 ? 'lehine' : 'aleyhine'}`;
}

export function createMilitaryPanel(handlers: MilitaryHandlers): {
  el: HTMLElement;
  update(state: GameState, selectedId: string | null): void;
} {
  const el = h('section', { className: 'panel military-panel' });
  let last: { state: GameState; selectedId: string | null } | null = null;
  let structure = '';
  let confirming = false;
  let selectedUnit: UnitType = 'infantry';
  const selectedModels: Partial<Record<ModelBranch, ModelId>> = {};
  let result: { target: string; value: ProposalResult } | null = null;
  let resultVersion = 0;
  let refreshers: ((state: GameState) => void)[] = [];

  const live = (make: (state: GameState) => string, tag: 'p' | 'span' = 'span', cls = ''): HTMLElement => {
    const node = h(tag, { className: cls });
    refreshers.push((state) => (node.textContent = make(state)));
    return node;
  };
  const button = (text: string, onClick: () => void, cls = '') => {
    const b = h('button', { text, className: cls });
    b.addEventListener('click', onClick);
    return b;
  };
  const rerender = () => {
    if (last) {
      structure = '';
      update(last.state, last.selectedId);
    }
  };

  function jumpButton(label: string, id: string): HTMLElement {
    if (!handlers.onJumpCountry) return h('span', { text: label });
    const b = h('button', { className: 'link-inline', text: label });
    b.addEventListener('click', () => handlers.onJumpCountry?.(id));
    return b;
  }

  function resultBox(target: string): HTMLElement | null {
    if (result?.target !== target) return null;
    const r = result.value;
    return h('div', { className: `proposal ${r.accepted ? 'pos' : 'neg'}` }, [
      h('strong', { text: `Barış: ${r.accepted ? 'Kabul edildi' : `Reddedildi (${formatScore(r.score)} / ${r.threshold})`}` }),
      h('ul', { className: 'clean-list' }, reasonItems(r.reasons)),
    ]);
  }

  function peaceBlock(target: string): HTMLElement[] {
    if (handlers.onOpenPeaceTable) {
      return [button('Barış Masası', () => handlers.onOpenPeaceTable?.(target), 'btn-xs')];
    }
    const box = resultBox(target);
    const propose = button(
      'Barış öner',
      () => {
        result = { target, value: handlers.onPeace(target) };
        resultVersion++;
        rerender();
      },
      'btn-xs',
    );
    return box ? [propose, box] : [propose];
  }

  function warBlock(me: string, enemy: string): HTMLElement {
    const label = h('span', { className: 'mono' });
    const fill = h('div', { className: 'war-bar-fill' });
    const stanceBtns = STANCES.map((st) => {
      const b = button(STANCE_DEFS[st].label, () => handlers.onSetStance(enemy, st), 'seg-btn');
      return { st, b };
    });

    const roomBtn = button('Harekât Odasını Aç', () => handlers.onOpenWarRoom(enemy), 'btn-xs btn-primary');
    const peaceBtn = handlers.onOpenPeaceTable
      ? button('Barış Masası', () => handlers.onOpenPeaceTable?.(enemy), 'btn-xs')
      : null;

    refreshers.push((s) => {
      const w = s.wars[warKey(me, enemy)];
      if (!w) return;
      const isAtt = w.attacker === me;
      const adv = isAtt ? w.control : -w.control;
      label.textContent = `${w.kind === 'naval' ? 'Denizaşırı · ' : ''}${frontText(w, me)}`;
      label.className = `mono ${adv > 0.5 ? 'pos' : adv < -0.5 ? 'neg' : ''}`;
      const pct = ((adv + 100) / 200) * 100;
      const start = Math.min(50, pct);
      fill.style.left = `${start}%`;
      fill.style.width = `${Math.abs(pct - 50)}%`;
      fill.className = `war-bar-fill ${adv >= 0 ? 'pos' : 'neg'}`;

      if (peaceBtn) {
        const sc = Math.round(warScoreFor(s, w, me));
        peaceBtn.textContent = adv >= 99.5 ? 'Zafer! Barış Masası' : `Barış Masası (%${sc})`;
        peaceBtn.className = adv >= 99.5 ? 'btn-xs btn-primary' : 'btn-xs';
      }

      const myStance = isAtt ? w.attackerStance : w.defenderStance;
      for (const { st, b } of stanceBtns) b.classList.toggle('active', st === myStance);
    });

    return h('div', { className: 'war-meter' }, [
      h('div', { className: 'war-meter-head' }, [h('span', { text: 'Cephe durumu' }), label]),
      h('div', { className: 'war-track' }, [h('div', { className: 'war-zero' }), fill]),
      h('div', { className: 'stance-row' }, [
        h('span', { className: 'hint', text: 'Duruş:' }),
        h('div', { className: 'seg-group' }, stanceBtns.map((x) => x.b)),
      ]),
      h('div', { className: 'war-card-actions' }, [roomBtn, ...(peaceBtn ? [peaceBtn] : [])]),
    ]);
  }

  function pickModel(c: GameState['countries'][string], branch: ModelBranch, ids: ModelId[], custom?: CustomModels): ModelId {
    const cur = selectedModels[branch];
    if (cur && ids.includes(cur) && modelEntries(c, branch, custom).find((e) => e.def.id === cur)?.ok) return cur;
    const best = bestBuildableModel(c, branch, custom);
    selectedModels[branch] = best;
    return best;
  }

  /** Envanterde en çok tutulan modeller; yapı yalnız model kimliklerine bağlı, adetler her gün canlı güncellenir. */
  function topModelsBox(me: string, top: { id: ModelId; name: string }[]): HTMLElement {
    const label = (s: GameState, m: { id: ModelId; name: string }) => `${m.name} ×${formatInt(Math.floor(s.countries[me]?.inventory?.[m.id] ?? 0))}`;
    const lines = top.map(() => h('div', {}));
    const box = h('div', { className: 'branch-models hint' }, lines);
    refreshers.push((s) => {
      top.forEach((m, i) => (lines[i].textContent = label(s, m)));
      box.title = top.map((m) => label(s, m)).join(' · ');
    });
    return box;
  }

  function renderPlayer(state: GameState, me: string): void {
    const c = state.countries[me];
    const custom = state.customModels;
    const name = (id: string) => state.countries[id]?.name ?? id;
    const targets = frontTargets(state, me);
    const orders = state.recruitment.filter((r) => r.countryId === me);
    const wars = warsOf(state, me);
    const myGroups = groupsOf(state, me);

    const graceEl = live(
      (s) => (s.day < PLAYER_GRACE_DAYS ? `İlk yıl barış koruması: ${formatDate(PLAYER_GRACE_DAYS)} tarihine kadar yapay zekâ savaş ilan edemez.` : ''),
      'p',
      'hint',
    );
    refreshers.push((s) => {
      graceEl.hidden = s.day >= PLAYER_GRACE_DAYS;
    });

    const hqBtn = button('Ordu Karargâhını Aç (O)', () => handlers.onOpenHq('groups'), 'btn-primary tech-open-btn');

    // 5 birlik kolu envanteri (görsel kartlı)
    const inventoryGrid = h(
      'div',
      { className: 'branch-grid' },
      UNIT_TYPES.map((u) => {
        const spec = UNITS[u];
        const disabledNavy = u === 'navy' && !c.coastal;
        const valEl = live(
          (s) => {
            const cur = s.countries[me];
            if (!cur) return '—';
            if (u === 'navy' && !cur.coastal) return 'Kıyı yok';
            return formatInt(Math.floor(cur.forces[u] ?? 0));
          },
          'span',
          'branch-val mono',
        );
        const top = u === 'infantry' ? [] : topModels(c, u, 2, custom);
        return h('div', { className: 'branch-slot' }, [
          h('div', { className: `branch-cell branch-cell-visual ${disabledNavy ? 'is-muted' : ''}` }, [
            createUnitVisual(u, { variant: 'thumb', muted: disabledNavy }),
            h('div', { className: 'branch-cell-overlay' }, [
              h('span', { className: 'branch-name', text: spec.short }),
              valEl,
            ]),
          ]),
          ...(top.length > 0 ? [topModelsBox(me, top)] : []),
        ]);
      }),
    );

    // Ordu ve Filo Grupları hızlı atama listesi
    const newGrpBtn = button('+ Yeni Grup', () => handlers.onOpenHq('groups'), 'btn-xs btn-subtle');
    const groupRows =
      myGroups.length > 0
        ? h(
            'ul',
            { className: 'clean-list quick-group-list' },
            myGroups.map((g) => {
              const selectEl = h('select', { className: 'quick-select', 'aria-label': `${g.name} cephesi` }, [
                h('option', { value: '', text: 'Merkez Yedek' }),
                ...targets.map((tid) => {
                  const sea = !isNeighbor(state, me, tid) ? ' (Deniz)' : '';
                  return h('option', { value: tid, text: `${name(tid)}${sea}` });
                }),
              ]);
              selectEl.value = g.assignedTo ?? '';
              selectEl.addEventListener('change', () => handlers.onAssignGroup(g.id, selectEl.value || null));
              const leadUnit = dominantUnitOfForces(g.forces, g.role);

              return h('li', { className: 'quick-group-row' }, [
                h('div', { className: 'quick-group-top' }, [
                  h('span', { className: 'unit-inline-label' }, [
                    createUnitVisual(leadUnit, { variant: 'mini' }),
                    h('span', {}, [h('strong', { text: g.name }), h('span', { className: 'hint', text: ` · ${ARMY_ROLES[g.role].short}` })]),
                  ]),
                  live(
                    (s) => {
                      const cur = s.countries[me];
                      const grp = groupsOf(s, me).find((x) => x.id === g.id);
                      return cur && grp ? formatInt(groupPower(cur, grp, s.customModels)) : '';
                    },
                    'span',
                    'mono hint',
                  ),
                ]),
                selectEl,
              ]);
            }),
          )
        : h('p', { className: 'hint', text: 'Kurulu ordu grubu yok. Karargâhtan yeni birlik oluştur.' });

    // Hızlı birlik üretimi
    const unitTabs = UNIT_TYPES.map((u) => {
      const b = button(
        UNITS[u].short,
        () => {
          selectedUnit = u;
          rerender();
        },
        `seg-btn ${selectedUnit === u ? 'active' : ''}`,
      );
      if (u === 'navy' && !c.coastal) {
        b.disabled = true;
        b.title = 'Denize kıyısı olmayan ülkeler donanma kuramaz.';
      }
      return b;
    });

    const spec = UNITS[selectedUnit];
    const branch = selectedUnit === 'infantry' ? null : (selectedUnit as ModelBranch);
    const entries = branch ? modelEntries(c, branch, custom) : [];
    const chosen = branch ? pickModel(c, branch, entries.map((e) => e.def.id), custom) : undefined;
    const chosenDef = chosen ? modelDef(chosen, custom) : undefined;
    const buildDays = chosen ? modelBuildDays(c, chosen, custom) : unitBuildDays(c, selectedUnit);
    const unitPrice = (cur: typeof c, curCustom?: CustomModels) =>
      chosen ? modelUnitCost(cur, chosen, curCustom) : recruitUnitCost(cur, selectedUnit);
    const modelList = branch
      ? h(
          'div',
          { className: 'model-list', role: 'listbox', 'aria-label': `${spec.short} modelleri` },
          entries.map((e) => {
            const locked = !e.ok;
            const row = h('div', { className: `model-row list-row ${locked ? 'is-locked' : ''} ${e.def.id === chosen ? 'active' : ''}`, title: e.reason ?? '' }, [
              h('div', { className: 'model-main' }, [
                h('span', { className: 'model-name', text: e.def.name }),
                h('span', { className: 'hint', text: `${modelProducer(e.def)} · ${e.def.generation}. nesil · ${modelPowerLabel(e.def)}` }),
              ]),
              h(
                'div',
                { className: 'model-traits' },
                e.def.traits.map((t) => h('span', { className: 'trait-badge', text: TRAIT_LABELS[t] })),
              ),
              h('div', {
                className: 'model-meta mono hint',
                text: locked ? (e.reason ?? '') : `${formatMoney(modelUnitCost(c, e.def.id, custom))} · ${modelBuildDays(c, e.def.id, custom)} gün`,
              }),
            ]);
            if (!locked) {
              row.setAttribute('role', 'option');
              row.addEventListener('click', () => {
                selectedModels[branch] = e.def.id;
                rerender();
              });
            }
            return row;
          }),
        )
      : null;
    const recruitRows = spec.orderSizes.map((n) =>
      h('div', { className: 'recruit-row' }, [
        button(`+${formatInt(n)} ${spec.unitLabel}`, () => handlers.onOrderUnits(selectedUnit, n, chosen), 'btn-xs'),
        live(
          (s) => {
            const cur = s.countries[me];
            if (!cur) return '';
            const count = recruitableCount(s, me, n, chosen ?? selectedUnit);
            if (count === 0) return spec.coastalOnly && !cur.coastal ? 'Kıyı gerekli' : 'Yetersiz hazine/nüfus';
            const cost = formatMoney(count * unitPrice(cur, s.customModels));
            return count < n ? `${cost} (maks ${formatInt(count)})` : cost;
          },
          'span',
          'hint mono',
        ),
      ]),
    );

    // Yerli Savunma Sanayii bölümü (Aşama 2)
    const programs = c.programs ?? [];
    const upgrades = upgradeableModels(c, custom);
    const startProgBtn = button(
      '+ Program Başlat',
      () => handlers.onOpenProgramModal?.(branch ?? undefined),
      'btn-xs btn-primary',
    );
    startProgBtn.disabled = programs.length >= MAX_ACTIVE_PROGRAMS;

    const programCards = programs.map((p) => {
      const fill = h('div', { className: 'tech-bar-fill' });
      const meta = h('span', { className: 'mono hint' });
      refreshers.push((s) => {
        const cur = s.countries[me];
        const curProg = cur?.programs?.find((x) => x.id === p.id);
        if (!cur || !curProg) return;
        const pct = Math.min(99, Math.round((curProg.progress / Math.max(curProg.totalDays, 1)) * 100));
        const rem = Math.max(1, Math.ceil(curProg.totalDays - curProg.progress));
        const stalled = cur.treasury < curProg.dailyCost;
        fill.style.width = `${pct}%`;
        meta.textContent = stalled
          ? `%${pct} · Hazine yetersiz (${formatMoney(curProg.dailyCost)}/gün gerekli)`
          : `%${pct} · ${formatInt(rem)} gün kaldı · ${formatMoney(curProg.dailyCost)}/gün`;
        meta.className = `mono ${stalled ? 'neg' : 'hint'}`;
      });
      const cancelBtn = button('İptal', () => handlers.onCancelProgram?.(p.id), 'btn-xs btn-subtle');
      cancelBtn.title = 'Programı iptal et (harcanan bütçe iade edilmez)';
      return h('div', { className: 'tech-active-card program-card' }, [
        h('div', { className: 'tech-active-head' }, [
          h('div', {}, [
            h('strong', { text: p.name }),
            h('span', {
              className: 'hint',
              text: ` · ${UNITS[p.branch].short} · ${p.generation}. nesil · ${p.kind === 'upgrade' ? 'Geliştirme' : TRAIT_LABELS[p.trait]}`,
            }),
          ]),
          cancelBtn,
        ]),
        h('div', { className: 'tech-track' }, [fill]),
        meta,
      ]);
    });

    const upgradeRows = upgrades.map((m) => {
      const upReason = canStartUpgradeProgram(c, m.id, custom);
      const upCost = programCostAndDays(c, m.generation as ProgramGeneration, 'upgrade');
      const upBtn = button('Geliştir (×1,0)', () => handlers.onUpgradeModel?.(m.id), 'btn-xs btn-subtle');
      upBtn.disabled = Boolean(upReason);
      upBtn.title = upReason ?? `${formatInt(upCost.totalDays)} gün · ${formatMoney(upCost.totalCost)}`;
      return h('div', { className: 'list-row program-upgrade-inline' }, [
        h('span', { className: 'mono', text: `${m.name} (×0,9)` }),
        upBtn,
      ]);
    });

    // İşgal altındaki bölgeler ve garnizon yönetimi
    const occList = occupationsOf(state, me);
    const occupationBlock: HTMLElement[] = [];
    if (occList.length > 0) {
      const summaryLine = live(
        (s) => {
          const need = totalGarrisonNeeded(s, me);
          const cov = Math.round(garrisonCoverage(s, me) * 100);
          const over = Math.round(overextensionOf(s, me));
          return `Garnizon: ${formatInt(need)} (Karşılama %${cov}) · Aşırı Genişleme: %${over}`;
        },
        'p',
        'hint mono',
      );
      const occCards = occList.map((occ) => {
        const statsEl = live(
          (s) => {
            const curOcc = s.occupations?.[occ.regionId];
            if (!curOcc) return '';
            return `Direniş %${Math.round(curOcc.resistance)} · Entegrasyon %${Math.round(curOcc.compliance)}`;
          },
          'span',
          'mono hint',
        );
        const policyBtns = OCCUPATION_POLICY_IDS.map((pol) => {
          const b = button(
            OCCUPATION_POLICIES[pol].label,
            () => handlers.onSetOccupationPolicy?.(occ.regionId, pol),
            `seg-btn ${occ.policy === pol ? 'active' : ''}`,
          );
          b.title = OCCUPATION_POLICIES[pol].summary;
          return b;
        });
        return h('li', { className: 'occ-card' }, [
          h('div', { className: 'occ-card-head' }, [h('strong', { text: occ.originalName }), statsEl]),
          ...(handlers.onSetOccupationPolicy ? [h('div', { className: 'seg-group occ-seg' }, policyBtns)] : []),
        ]);
      });
      occupationBlock.push(
        h('h3', { text: `İşgal & Garnizon (${occList.length} Bölge)` }),
        summaryLine,
        h('ul', { className: 'clean-list occ-list' }, occCards),
      );
    }

    const demilNote =
      (c.demilitarizedUntil ?? 0) > state.day
        ? [
            h('p', {
              className: 'status-note neg',
              text: `Silahsızlandırma antlaşması yürürlükte (${formatDate(c.demilitarizedUntil!)}): yalnız piyade eğitilebilir.`,
            }),
          ]
        : [];

    el.replaceChildren(
      graceEl,
      ...demilNote,
      h('div', { className: 'mil-summary' }, [
        h('div', {}, [
          h('span', { className: 'hint', text: 'Toplam Güç / Doktrin' }),
          live(
            (s) =>
              s.countries[me]
                ? `${formatInt(strength(s.countries[me], s.customModels))} (×${formatDecimal(quality(s.countries[me]))}) · ${DOCTRINES[s.countries[me].doctrine].short}`
                : '',
            'span',
            'mono',
          ),
        ]),
        h('div', {}, [
          h('span', { className: 'hint', text: 'Yedek / Cephede' }),
          live((s) => `${formatInt(reserve(s, me))} / ${formatInt(deployedTotal(s, me))}`, 'span', 'mono'),
        ]),
      ]),
      hqBtn,
      h('h3', { text: 'Kuvvet Envanteri (5 Kol)' }),
      inventoryGrid,
      h('div', { className: 'panel-subhead' }, [h('h3', { text: `Ordu ve Filo Grupları (${myGroups.length})` }), newGrpBtn]),
      groupRows,
      ...occupationBlock,
      h('div', { className: 'panel-subhead' }, [
        h('h3', { text: `Hızlı Üretim (${buildDays} gün)` }),
        button('Detaylı Üretim', () => handlers.onOpenHq('production'), 'btn-xs btn-subtle'),
      ]),
      h('div', { className: 'seg-group unit-seg' }, unitTabs),
      createUnitVisual(selectedUnit, {
        variant: 'preview',
        title: chosenDef ? `${spec.label}: ${chosenDef.name}` : spec.label,
        subtitle: `${buildDays} gün · ${spec.role}`,
      }),
      ...(modelList ? [modelList] : []),
      h('div', { className: 'recruit-list' }, recruitRows),
      ...(orders.length > 0
        ? [
            h(
              'ul',
              { className: 'clean-list' },
              orders.slice(0, 4).map((o) =>
                h('li', { className: 'list-row' }, [
                  h('span', {
                    className: 'mono',
                    text: `+${formatInt(o.count)} ${(o.modelId ? modelDef(o.modelId, custom)?.name : undefined) ?? UNITS[o.unitType].short}${o.source === 'import' ? ' (İthalat)' : ''}`,
                  }),
                  h('span', { className: 'hint mono', text: formatDate(Math.ceil(o.arrives)) }),
                ]),
              ),
            ),
          ]
        : []),
      h('div', { className: 'panel-subhead' }, [
        h('h3', { text: `Savunma Sanayii (${programs.length}/${MAX_ACTIVE_PROGRAMS})` }),
        startProgBtn,
      ]),
      ...(programCards.length > 0
        ? programCards
        : [h('p', { className: 'hint', text: 'Aktif yerli silah programı yok. Sanayi ve teknolojiyle kendi modelini geliştir.' })]),
      ...upgradeRows,
      h('h3', { text: `Aktif Savaşlar (${wars.length})` }),
      ...(result && !isAtWar(state, me, result.target) ? [h('p', { text: `${name(result.target)} ile:` }), resultBox(result.target)!] : []),
      wars.length > 0
        ? h(
            'ul',
            { className: 'clean-list war-list' },
            wars.map((w) => {
              const enemy = w.attacker === me ? w.defender : w.attacker;
              return h('li', { className: 'war-card' }, [
                h('div', { className: 'war-card-head' }, [jumpButton(name(enemy), enemy), ...peaceBlock(enemy)]),
                warBlock(me, enemy),
              ]);
            }),
          )
        : h('p', { className: 'hint', text: 'Aktif savaş yok.' }),
    );
  }

  function renderOther(state: GameState, me: string, target: string): void {
    const compareFill = h('div', { className: 'compare-bar-me' });
    const compareText = h('span', { className: 'mono' });
    refreshers.push((s) => {
      const them = s.countries[target];
      const mine = s.countries[me];
      if (!them || !mine) return;
      const myStr = strength(mine, s.customModels);
      const theirStr = strength(them, s.customModels);
      const ratio = myStr / Math.max(myStr + theirStr, 1);
      compareFill.style.width = `${(ratio * 100).toFixed(1)}%`;
      compareText.textContent = `${formatInt(myStr)} vs ${formatInt(theirStr)}`;
    });

    const compareTable = h(
      'ul',
      { className: 'clean-list' },
      UNIT_TYPES.map((u) =>
        h('li', { className: 'reason-row unit-compare-row' }, [
          h('span', { className: 'unit-inline-label' }, [
            createUnitVisual(u, { variant: 'mini' }),
            h('span', { text: UNITS[u].short }),
          ]),
          live(
            (s) => {
              const mine = s.countries[me];
              const them = s.countries[target];
              if (!mine || !them) return '';
              return `${formatInt(Math.floor(mine.forces[u]))} vs ${formatInt(Math.floor(them.forces[u]))}`;
            },
            'span',
            'mono',
          ),
        ]),
      ),
    );

    const parts: HTMLElement[] = [
      h('div', { className: 'compare-box' }, [
        h('div', { className: 'compare-head' }, [h('span', { text: 'Güç Dengesi (Sen vs Hedef)' }), compareText]),
        h('div', { className: 'compare-track' }, [compareFill]),
      ]),
      h('h3', { text: 'Birlik Karşılaştırması (Sen vs Hedef)' }),
      compareTable,
    ];

    const settled = !isAtWar(state, me, target) ? resultBox(target) : null;
    if (settled) parts.push(settled);

    if (isAtWar(state, me, target)) {
      parts.push(warBlock(me, target), h('div', { className: 'actions' }, peaceBlock(target)));
    } else {
      const blockReason = canDeclareWar(state, me, target);
      if (!blockReason) {
        const kind = warKindBetween(state, me, target);
        const them = state.countries[target];
        const mine = state.countries[me];
        const est = estimateWarThreat(state, me, target);
        const terrainDef = TERRAIN_DEFS[them?.terrain ?? 'plains'];
        const coal = coalitionAgainst(state, me);
        const projectedThreat = Math.min(100, Math.round((mine?.threat ?? 0) + est.declareThreat));
        const riskLines: string[] = [
          `Arazi: ${terrainDef.label} (Savunma +%${Math.round(terrainDef.defenseBonus * 100)})`,
          `Tehdit etkisi: Savaş +${est.declareThreat} (→ ${projectedThreat}) · Tam ilhak +${est.annexThreat}`,
        ];
        if (them?.overlordId && state.countries[them.overlordId]) {
          riskLines.push(`Uyarı: Hamisi ${state.countries[them.overlordId].name} savaşa katılır.`);
        }
        if (coal && coal.members.length > 0) {
          riskLines.push(`Koalisyon uyarısı: ${coal.members.length} ülke müdahale edebilir.`);
        } else if (projectedThreat >= 55) {
          riskLines.push('Koalisyon riski yüksek: büyük güçler yaptırım ve silah yardımı başlatabilir.');
        }
        parts.push(
          h('div', { className: 'war-risk-box' }, [
            h('strong', { text: 'Stratejik Risk Değerlendirmesi' }),
            ...riskLines.map((line) => h('p', { className: 'hint mono', text: line })),
          ]),
        );

        if (kind === 'naval') {
          parts.push(h('p', { className: 'hint', text: 'Denizaşırı çıkarma harekâtı: deniz üstünlüğü cephe ikmalini belirler.' }));
        }
        if (hasTreaty(state, me, target, 'nonAggression')) {
          parts.push(h('p', { className: 'status-note neg', text: 'Saldırmazlık paktınız var: bozarsan istikrar −10, tüm ilişkiler −10.' }));
        }
        const label = kind === 'naval' ? 'Denizaşırı savaş ilan et' : 'Savaş ilan et';
        if (confirming) {
          parts.push(
            h('div', { className: 'actions' }, [
              button('Vazgeç', () => {
                confirming = false;
                rerender();
              }),
              button(
                `Evet, ${label.toLocaleLowerCase('tr')}`,
                () => {
                  confirming = false;
                  handlers.onDeclareWar(target);
                  rerender();
                },
                'btn-danger',
              ),
            ]),
          );
        } else {
          parts.push(
            h('div', { className: 'actions' }, [
              button(
                label,
                () => {
                  confirming = true;
                  rerender();
                },
                'btn-danger-subtle',
              ),
            ]),
          );
        }
      } else {
        parts.push(h('p', { className: 'hint', text: blockReason }));
      }
    }
    el.replaceChildren(...parts);
  }

  function signature(state: GameState, me: string, selectedId: string | null): string {
    const c = state.countries[me];
    const wars = Object.keys(state.wars).filter((k) => k.split('|').includes(me)).sort();
    const orders = state.recruitment.filter((r) => r.countryId === me).map((r) => `${r.modelId ?? r.unitType}:${r.count}@${r.arrives}`);
    const groups = groupsOf(state, me).map((g) => `${g.id}:${g.assignedTo ?? ''}:${g.name}:${g.role}`);
    const occs = occupationsOf(state, me).map((o) => `${o.regionId}:${o.policy}`);
    const demil = (c?.demilitarizedUntil ?? 0) > state.day;
    const stock = c ? UNIT_TYPES.filter((u) => u !== 'infantry').map((u) => topModels(c, u as ModelBranch, 2, state.customModels).map((m) => m.id).join('+')) : [];
    const progs = (c?.programs ?? []).map((p) => `${p.id}:${p.kind}`).join(',');
    const customs = Object.entries(state.customModels ?? {}).map(([id, m]) => `${id}:${m.powerScale ?? 1}`).join(',');
    const pact = selectedId ? hasTreaty(state, me, selectedId, 'nonAggression') : false;
    const canWar = selectedId ? (canDeclareWar(state, me, selectedId) ?? 'ok') : '';
    return [selectedId, me, confirming, selectedUnit, ...Object.values(selectedModels), resultVersion, pact, canWar, demil, c?.doctrine, progs, customs, ...stock, ...groups, ...occs, ...wars, ...orders].join(';');
  }

  function update(state: GameState, selectedId: string | null): void {
    if (last?.selectedId !== selectedId) {
      confirming = false;
      result = null;
    }
    last = { state, selectedId };
    const me = state.playerId;
    if (!me || !state.countries[me]) {
      if (structure !== 'gone') el.replaceChildren();
      structure = 'gone';
      refreshers = [];
      return;
    }
    if (selectedUnit === 'navy' && !state.countries[me].coastal) selectedUnit = 'infantry';
    const sig = signature(state, me, selectedId);
    if (sig !== structure) {
      refreshers = [];
      if (selectedId && selectedId !== me && state.countries[selectedId]) renderOther(state, me, selectedId);
      else renderPlayer(state, me);
      // çizim sırasında seçilen model imzaya girsin (aksi halde bir sonraki günde gereksiz yeniden kurulum)
      structure = signature(state, me, selectedId);
    }
    for (const refresh of refreshers) refresh(state);
  }

  return { el, update };
}
