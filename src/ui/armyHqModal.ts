import { branchPower, frontTargets, isNeighbor, quality, strength } from '../sim/military/forces';
import {
  ARMY_ROLE_IDS,
  ARMY_ROLES,
  buildTemplateForces,
  forcesPower,
  freeReserveForces,
  groupManpower,
  groupPower,
  groupsOf,
  zeroForces,
} from '../sim/military/groups';
import { waitingLine } from '../game/parts';
import { modelBuildDays, modelDef, TRAIT_LABELS, topModels } from '../sim/military/models';
import { bestProducible, productionCost, productionDays } from '../sim/military/parts';
import { MAX_ACTIVE_PROGRAMS } from '../sim/military/programs';
import { recruitableCount, unitBuildDays, unitCost } from '../sim/military/recruit';
import { DOCTRINE_IDS, DOCTRINES, manpowerTotal, UNITS } from '../sim/military/units';
import { canChangeDoctrine } from '../sim/military/war';
import {
  UNIT_TYPES,
  type ArmyRole,
  type DoctrineId,
  type Forces,
  type GameState,
  type ModelBranch,
  type ModelId,
  type UnitType,
} from '../sim/types';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { modelEntries, modelOptionLabel } from './modelList';
import { formatDate, formatDecimal, formatInt, formatMoney } from './format';
import { createUnitVisual, dominantUnitOfForces } from './unitVisuals';
import { createSceneBanner } from './visualAssets';

export type HqTab = 'production' | 'groups' | 'doctrine';

export interface ArmyHqHandlers {
  onOrderUnits(unitType: UnitType, count: number, modelId?: ModelId): void;
  onCreateGroup(opts: { name: string; role: ArmyRole; forces: Forces; assignedTo: string | null }): void;
  onUpdateGroup(groupId: string, patch: { name?: string; role?: ArmyRole; forces?: Forces; assignedTo?: string | null }): void;
  onAssignGroup(groupId: string, targetId: string | null): void;
  onDissolveGroup(groupId: string): void;
  onSetDoctrine(doctrine: DoctrineId): void;
  onOpenProgramModal?(branch?: ModelBranch): void;
  onCancelProgram?(programId: string): void;
  onClose(): void;
}

const HQ_TABS: readonly { id: HqTab; label: string }[] = [
  { id: 'production', label: 'Birlik Üretimi ve Kuyruk' },
  { id: 'groups', label: 'Ordu ve Filo Grupları' },
  { id: 'doctrine', label: 'Doktrin ve Kuvvet Dengesi' },
];

export function createArmyHqModal(
  getState: () => GameState,
  handlers: ArmyHqHandlers,
  initialTab: HqTab = 'groups',
): { el: HTMLElement; refresh(): void } {
  let activeTab: HqTab = initialTab;
  let editingGroupId: string | null = null;
  let draftName = '';
  let draftRole: ArmyRole = 'assault';
  let draftForces: Forces = zeroForces();
  let draftTarget: string | null = null;
  let draftInitialized = false;
  let lastRenderSig = '';
  let lastGroupsCount = -1;

  const customCounts: Record<UnitType, number> = {
    infantry: UNITS.infantry.orderSizes[0],
    armor: UNITS.armor.orderSizes[0],
    air: UNITS.air.orderSizes[0],
    navy: UNITS.navy.orderSizes[0],
    drones: UNITS.drones.orderSizes[0],
  };

  const selectedModels: Partial<Record<ModelBranch, ModelId>> = {};

  const subText = h('p', { className: 'hint mono' });
  const bodyEl = h('div', { className: 'hq-body' });

  const tabBtns = HQ_TABS.map((t) => {
    const b = h('button', { className: 'seg-btn', text: t.label });
    b.addEventListener('click', () => {
      activeTab = t.id;
      lastRenderSig = '';
      render(true);
    });
    return { id: t.id, el: b };
  });

  function initNewDraft(state: GameState, role: ArmyRole): void {
    const me = state.playerId ? state.countries[state.playerId] : null;
    if (!me) return;
    editingGroupId = null;
    draftRole = role === 'fleet' && !me.coastal ? 'mixed' : role;
    const count = groupsOf(state, me.id).length + 1;
    draftName = `${count}. ${ARMY_ROLES[draftRole].label}`;
    const free = freeReserveForces(state, me.id);
    draftForces = buildTemplateForces(free, draftRole, me.coastal);
    draftTarget = null;
    draftInitialized = true;
  }

  function loadGroupIntoDraft(state: GameState, groupId: string): void {
    const me = state.playerId;
    if (!me) return;
    const g = groupsOf(state, me).find((x) => x.id === groupId);
    if (!g) return;
    editingGroupId = g.id;
    draftName = g.name;
    draftRole = g.role;
    draftForces = { ...g.forces };
    draftTarget = g.assignedTo;
    draftInitialized = true;
  }

  function renderProductionTab(state: GameState): void {
    const me = state.playerId ? state.countries[state.playerId] : null;
    if (!me) return;
    const custom = state.customModels;
    const free = freeReserveForces(state, me.id);
    const orders = state.recruitment.filter((r) => r.countryId === me.id);

    const cards = UNIT_TYPES.map((u) => {
      const spec = UNITS[u];
      const locked = Boolean(spec.coastalOnly && !me.coastal);
      const branch = u === 'infantry' ? null : (u as ModelBranch);
      const entries = branch ? modelEntries(state, me.id, branch) : [];
      let chosen: ModelId | undefined;
      if (branch) {
        const cur = selectedModels[branch];
        chosen = cur && entries.some((e) => e.def.id === cur && e.ok) ? cur : bestProducible(state, me.id, branch);
        selectedModels[branch] = chosen;
      }
      const uCost = chosen ? productionCost(state, me.id, chosen) : unitCost(me, u);
      const days = chosen ? productionDays(state, me.id, chosen) : unitBuildDays(me, u);
      const target = chosen ?? u;
      const maxNow = recruitableCount(state, me.id, spec.orderSizes[2] * 2, target);
      const currentVal = Math.max(1, Math.min(Math.max(maxNow, 1), customCounts[u]));
      customCounts[u] = currentVal;

      const sliderLabel = h('span', { className: 'mono', text: `+${formatInt(currentVal)} ${spec.unitLabel}` });
      const costLabel = h('span', {
        className: 'mono hint',
        text: maxNow > 0 ? formatMoney(currentVal * uCost) : locked ? 'Kıyı gerekli' : 'Yetersiz hazine/nüfus',
      });
      const orderBtn = h('button', { className: 'btn-primary btn-xs', text: 'Sipariş Ver' });
      orderBtn.disabled = locked || maxNow < 1;

      const slider = h('input', {
        type: 'range',
        min: '1',
        max: String(Math.max(1, maxNow)),
        step: String(u === 'infantry' ? Math.max(1, Math.min(1000, Math.floor(maxNow / 10) || 1)) : 1),
        value: String(currentVal),
      });
      slider.disabled = locked || maxNow < 1;
      slider.addEventListener('input', () => {
        const val = Math.max(1, Math.round(Number(slider.value)));
        customCounts[u] = val;
        sliderLabel.textContent = `+${formatInt(val)} ${spec.unitLabel}`;
        costLabel.textContent = formatMoney(val * uCost);
      });
      orderBtn.addEventListener('click', () => {
        handlers.onOrderUnits(u, customCounts[u], chosen);
        lastRenderSig = '';
        render(true);
      });

      const quickRow = h(
        'div',
        { className: 'hq-quick-orders' },
        spec.orderSizes.map((sz) => {
          const can = recruitableCount(state, me.id, sz, target);
          const b = h('button', {
            className: 'btn-xs',
            text: `+${formatInt(sz)}`,
            title: can > 0 ? `${formatInt(can)} ${spec.unitLabel} · ${formatMoney(can * uCost)}` : 'Yetersiz kaynak',
          });
          b.disabled = locked || can < 1;
          b.addEventListener('click', () => {
            handlers.onOrderUnits(u, sz, chosen);
            lastRenderSig = '';
            render(true);
          });
          return b;
        }),
      );

      const modelSelect = branch
        ? h(
            'select',
            { className: 'model-select', 'aria-label': `${spec.label} modeli` },
            entries.map((e) => {
              const opt = h('option', {
                value: e.def.id,
                text: modelOptionLabel(state, me.id, e),
              });
              opt.disabled = !e.ok;
              return opt;
            }),
          )
        : null;
      if (modelSelect && chosen) {
        modelSelect.value = chosen;
        modelSelect.addEventListener('change', () => {
          selectedModels[branch!] = modelSelect.value;
          lastRenderSig = '';
          render(true);
        });
      }
      const chosenDef = chosen ? modelDef(chosen, custom) : undefined;
      const top = branch ? topModels(me, branch, 2, custom) : [];

      return h('div', { className: `hq-unit-card ${locked ? 'is-muted' : ''}` }, [
        createUnitVisual(u, {
          variant: 'card',
          title: spec.label,
          subtitle: `${days} gün · ${formatMoney(uCost)}`,
          muted: locked,
        }),
        h('div', { className: 'hq-unit-body' }, [
          h('p', { className: 'hint hq-unit-role', text: spec.role }),
          ...(modelSelect ? [modelSelect] : []),
          ...(chosenDef && chosenDef.traits.length > 0 ? [h('div', { className: 'model-traits' }, chosenDef.traits.map((t) => h('span', { className: 'trait-badge', text: TRAIT_LABELS[t] })))] : []),
          ...(top.length > 0 ? [h('p', { className: 'hint branch-models', text: top.map((m) => `${m.name} ×${formatInt(Math.floor(m.count))}`).join(' · ') })] : []),
          h('div', { className: 'hq-unit-stats mono' }, [
            h('span', { text: `Envanter: ${locked ? '—' : formatInt(Math.floor(me.forces[u]))}` }),
            h('span', { className: 'hint', text: `Yedek: ${locked ? '—' : formatInt(free[u])}` }),
          ]),
          quickRow,
          h('div', { className: 'hq-custom-order' }, [
            h('div', { className: 'hq-custom-head' }, [sliderLabel, costLabel]),
            slider,
            orderBtn,
          ]),
        ]),
      ]);
    });

    const queueRows =
      orders.length > 0
        ? h(
            'div',
            { className: 'hq-queue-list' },
            orders.map((o) => {
              const totalDays = Math.max(
                1,
                o.arrives - (o.startedDay ?? Math.max(0, o.arrives - (o.modelId ? modelBuildDays(me, o.modelId, custom) : unitBuildDays(me, o.unitType)))),
              );
              const elapsed = Math.max(0, state.day - (o.startedDay ?? o.arrives - totalDays));
              const pct = Math.min(99, Math.max(2, Math.round((elapsed / totalDays) * 100)));
              const rem = Math.max(1, Math.ceil(o.arrives - state.day));
              const bar = h('div', { className: 'tech-bar-fill' });
              bar.style.width = `${pct}%`;
              return h('div', { className: 'hq-queue-item' }, [
                createUnitVisual(o.unitType, { variant: 'thumb' }),
                h('div', { className: 'hq-queue-content' }, [
                  h('div', { className: 'hq-queue-top' }, [
                    h('strong', { text: `+${formatInt(o.count)} ${(o.modelId ? modelDef(o.modelId, custom)?.name : undefined) ?? UNITS[o.unitType].label}` }),
                    h('span', {
                      className: 'mono hint',
                      text: waitingLine(o) ?? `${o.source === 'import' ? 'İthalat' : 'Yerli Üretim'} · ${formatDate(Math.ceil(o.arrives))} (${rem} gün)`,
                    }),
                  ]),
                  h('div', { className: 'tech-track' }, [bar]),
                ]),
              ]);
            }),
          )
        : h('p', { className: 'hint', text: 'Aktif üretim veya silah ithalatı siparişi yok.' });

    const programs = me.programs ?? [];
    const newProgBtn = h('button', { className: 'btn-primary btn-xs', text: '+ Yerli Program Başlat' });
    newProgBtn.disabled = programs.length >= MAX_ACTIVE_PROGRAMS;
    newProgBtn.addEventListener('click', () => handlers.onOpenProgramModal?.());

    const programRows =
      programs.length > 0
        ? h(
            'div',
            { className: 'hq-queue-list' },
            programs.map((p) => {
              const pct = Math.min(99, Math.round((p.progress / Math.max(p.totalDays, 1)) * 100));
              const rem = Math.max(1, Math.ceil(p.totalDays - p.progress));
              const stalled = me.treasury < p.dailyCost;
              const bar = h('div', { className: 'tech-bar-fill' });
              bar.style.width = `${pct}%`;
              const cancelBtn = h('button', { className: 'btn-xs btn-subtle', text: 'İptal' });
              cancelBtn.addEventListener('click', () => {
                handlers.onCancelProgram?.(p.id);
                lastRenderSig = '';
                render(true);
              });
              return h('div', { className: 'hq-queue-item' }, [
                createUnitVisual(p.branch, { variant: 'thumb' }),
                h('div', { className: 'hq-queue-content' }, [
                  h('div', { className: 'hq-queue-top' }, [
                    h('strong', { text: `${p.name} (${p.generation}. nesil · ${p.kind === 'upgrade' ? 'Geliştirme' : TRAIT_LABELS[p.trait]})` }),
                    h('div', { className: 'hq-group-actions' }, [
                      h('span', {
                        className: `mono ${stalled ? 'neg' : 'hint'}`,
                        text: stalled ? 'Hazine yetersiz' : `%${pct} · ${formatInt(rem)} gün · ${formatMoney(p.dailyCost)}/gün`,
                      }),
                      cancelBtn,
                    ]),
                  ]),
                  h('div', { className: 'tech-track' }, [bar]),
                ]),
              ]);
            }),
          )
        : h('p', { className: 'hint', text: 'Aktif yerli savunma sanayii programı yok.' });

    bodyEl.replaceChildren(
      h('div', { className: 'hq-unit-grid' }, cards),
      h('div', { className: 'hq-section-head' }, [
        h('h3', { text: `Yerli Savunma Sanayii Programları (${programs.length}/${MAX_ACTIVE_PROGRAMS})` }),
        newProgBtn,
      ]),
      programRows,
      h('h3', { text: `Üretim ve Teslimat Kuyruğu (${orders.length})` }),
      queueRows,
    );
  }

  function renderGroupsTab(state: GameState): void {
    const me = state.playerId ? state.countries[state.playerId] : null;
    if (!me) return;
    const myGroups = groupsOf(state, me.id);
    if (!draftInitialized) {
      if (myGroups.length > 0 && editingGroupId && myGroups.some((g) => g.id === editingGroupId)) {
        loadGroupIntoDraft(state, editingGroupId);
      } else {
        initNewDraft(state, 'assault');
      }
    }
    if (editingGroupId && !myGroups.some((g) => g.id === editingGroupId)) {
      initNewDraft(state, 'assault');
    }

    const targets = frontTargets(state, me.id);
    const freeAll = freeReserveForces(state, me.id);
    const availForDraft = freeReserveForces(state, me.id, editingGroupId ?? undefined);

    // Üst serbest yedek şeridi
    const reserveBar = h(
      'div',
      { className: 'hq-reserve-strip' },
      [
        h('span', { className: 'hint', text: 'Serbest Merkez Yedek:' }),
        ...UNIT_TYPES.map((u) =>
          h('span', {
            className: 'mono',
            text: `${UNITS[u].short} ${u === 'navy' && !me.coastal ? '—' : formatInt(freeAll[u])}`,
          }),
        ),
      ],
    );

    // Sol sütun: Kurulu Ordu / Filo Grupları
    const newBtn = h('button', { className: 'btn-primary btn-xs', text: '+ Yeni Ordu / Filo' });
    newBtn.addEventListener('click', () => {
      initNewDraft(state, 'assault');
      lastRenderSig = '';
      render(true);
    });

    const groupListEls =
      myGroups.length > 0
        ? myGroups.map((g) => {
            const isSelected = editingGroupId === g.id;
            const pwr = groupPower(me, g, state.customModels);
            const mp = groupManpower(g);
            const selectEl = h('select', { className: 'hq-select', 'aria-label': `${g.name} cephe ataması` }, [
              h('option', { value: '', text: 'Merkez Yedek (Beklemede)' }),
              ...targets.map((tid) => {
                const cName = state.countries[tid]?.name ?? tid;
                const tag = !isNeighbor(state, me.id, tid) ? ' [Denizaşırı]' : '';
                return h('option', { value: tid, text: `${cName}${tag}` });
              }),
            ]);
            selectEl.value = g.assignedTo ?? '';
            selectEl.addEventListener('change', () => {
              handlers.onAssignGroup(g.id, selectEl.value || null);
              if (editingGroupId === g.id) draftTarget = selectEl.value || null;
              lastRenderSig = '';
              render(true);
            });

            const editBtn = h('button', { className: `btn-xs ${isSelected ? 'active' : ''}`, text: 'Düzenle' });
            editBtn.addEventListener('click', () => {
              loadGroupIntoDraft(state, g.id);
              lastRenderSig = '';
              render(true);
            });

            const dissolveBtn = h('button', { className: 'btn-xs btn-danger-subtle', text: 'Dağıt' });
            dissolveBtn.addEventListener('click', () => {
              handlers.onDissolveGroup(g.id);
              if (editingGroupId === g.id) initNewDraft(state, 'assault');
              lastRenderSig = '';
              render(true);
            });

            const compParts = UNIT_TYPES.filter((u) => g.forces[u] >= 1).map((u) => `${UNITS[u].short} ${formatInt(Math.floor(g.forces[u]))}`);
            const leadUnit = dominantUnitOfForces(g.forces, g.role);

            return h('div', { className: `hq-group-card ${isSelected ? 'is-selected' : ''}` }, [
              h('div', { className: 'hq-group-main' }, [
                createUnitVisual(leadUnit, { variant: 'thumb' }),
                h('div', { className: 'hq-group-info' }, [
                  h('div', { className: 'hq-group-head' }, [
                    h('div', {}, [
                      h('strong', { text: g.name }),
                      h('span', { className: 'hint', text: ` · ${ARMY_ROLES[g.role].short}` }),
                    ]),
                    h('span', { className: 'mono', text: `Güç ${formatInt(pwr)}` }),
                  ]),
                  h('p', { className: 'mono hint hq-group-comp', text: compParts.join(' · ') || 'Birlik atanmamış' }),
                ]),
              ]),
              h('div', { className: 'hq-group-foot' }, [
                selectEl,
                h('div', { className: 'hq-group-actions' }, [
                  h('span', { className: 'mono hint', text: `${formatInt(mp)} eşd.` }),
                  editBtn,
                  dissolveBtn,
                ]),
              ]),
            ]);
          })
        : [h('p', { className: 'hint', text: 'Henüz kurulu ordu veya filo grubu yok. Sağdaki tasarımcıdan ilk birliğini oluştur.' })];

    // Sağ sütun: Ordu / Filo Tasarımcısı
    const nameInput = h('input', {
      type: 'text',
      className: 'modal-search',
      value: draftName,
      placeholder: 'Örn. 1. Zırhlı Taarruz Kolordusu',
      'aria-label': 'Grup adı',
    });
    nameInput.addEventListener('input', () => {
      draftName = nameInput.value;
    });

    const roleBtns = ARMY_ROLE_IDS.map((rid) => {
      const def = ARMY_ROLES[rid];
      const disabled = Boolean(def.coastalOnly && !me.coastal);
      const b = h('button', { className: `seg-btn ${draftRole === rid ? 'active' : ''}`, text: def.short });
      b.disabled = disabled;
      b.addEventListener('click', () => {
        draftRole = rid;
        if (!editingGroupId) {
          const count = myGroups.length + 1;
          draftName = `${count}. ${ARMY_ROLES[rid].label}`;
        }
        lastRenderSig = '';
        render(true);
      });
      return b;
    });

    const fillTemplateBtn = h('button', { className: 'btn-xs btn-subtle', text: 'Şablondan Otomatik Doldur' });
    fillTemplateBtn.addEventListener('click', () => {
      draftForces = buildTemplateForces(availForDraft, draftRole, me.coastal);
      lastRenderSig = '';
      render(true);
    });

    const clearDraftBtn = h('button', { className: 'btn-xs btn-subtle', text: 'Sıfırla' });
    clearDraftBtn.addEventListener('click', () => {
      draftForces = zeroForces();
      lastRenderSig = '';
      render(true);
    });

    const previewBannerSlot = h('div', { className: 'hq-builder-banner' });
    let lastPreviewUnit: UnitType | null = null;
    const previewPowerEl = h('strong', { className: 'mono' });
    const previewMpEl = h('span', { className: 'mono hint' });
    const saveBtn = h('button', {
      className: 'btn-primary',
      text: editingGroupId ? 'Değişiklikleri Kaydet' : 'Yeni Birliği Kur',
    });

    const updateDraftPreview = () => {
      const pwr = forcesPower(me, draftForces, state.customModels);
      const mp = manpowerTotal(draftForces);
      previewPowerEl.textContent = `Tahmini Güç: ${formatInt(pwr)}`;
      previewMpEl.textContent = `${formatInt(mp)} personel eşd.`;
      saveBtn.disabled = mp < 1;
      const dom = dominantUnitOfForces(draftForces, draftRole);
      if (dom !== lastPreviewUnit) {
        lastPreviewUnit = dom;
        previewBannerSlot.replaceChildren(
          createUnitVisual(dom, {
            variant: 'preview',
            title: ARMY_ROLES[draftRole].label,
            subtitle: `Baskın unsur: ${UNITS[dom].label}`,
          }),
        );
      }
    };

    const branchSliders = UNIT_TYPES.map((u) => {
      const spec = UNITS[u];
      const maxU = u === 'navy' && !me.coastal ? 0 : Math.floor(availForDraft[u] ?? 0);
      const curU = Math.min(maxU, Math.max(0, Math.floor(draftForces[u] ?? 0)));
      draftForces[u] = curU;

      const valText = h('span', { className: 'mono', text: `${formatInt(curU)} / ${formatInt(maxU)}` });
      const range = h('input', {
        type: 'range',
        min: '0',
        max: String(maxU),
        step: String(u === 'infantry' && maxU > 5000 ? 500 : 1),
        value: String(curU),
      });
      range.disabled = maxU <= 0;
      range.addEventListener('input', () => {
        const v = Math.min(maxU, Math.max(0, Math.round(Number(range.value))));
        draftForces[u] = v;
        valText.textContent = `${formatInt(v)} / ${formatInt(maxU)}`;
        updateDraftPreview();
      });

      return h('div', { className: 'slider-row' }, [
        h('div', { className: 'slider-head' }, [
          h('span', { className: 'unit-inline-label' }, [
            createUnitVisual(u, { variant: 'mini', muted: maxU <= 0 }),
            h('span', { text: spec.label }),
          ]),
          valText,
        ]),
        range,
      ]);
    });

    const targetSelect = h('select', { className: 'hq-select', 'aria-label': 'Başlangıç cephe ataması' }, [
      h('option', { value: '', text: 'Merkez Yedek (Beklemede)' }),
      ...targets.map((tid) => {
        const cName = state.countries[tid]?.name ?? tid;
        const tag = !isNeighbor(state, me.id, tid) ? ' [Denizaşırı]' : '';
        return h('option', { value: tid, text: `${cName}${tag}` });
      }),
    ]);
    targetSelect.value = draftTarget ?? '';
    targetSelect.addEventListener('change', () => {
      draftTarget = targetSelect.value || null;
    });

    saveBtn.addEventListener('click', () => {
      if (editingGroupId) {
        handlers.onUpdateGroup(editingGroupId, {
          name: draftName,
          role: draftRole,
          forces: { ...draftForces },
          assignedTo: draftTarget,
        });
      } else {
        handlers.onCreateGroup({
          name: draftName,
          role: draftRole,
          forces: { ...draftForces },
          assignedTo: draftTarget,
        });
        initNewDraft(getState(), draftRole);
      }
      lastRenderSig = '';
      render(true);
    });

    updateDraftPreview();

    const builderCol = h('div', { className: 'hq-builder' }, [
      h('div', { className: 'hq-section-head' }, [
        h('h3', { text: editingGroupId ? 'Birliği Düzenle' : 'Yeni Ordu / Filo Oluştur' }),
        h('div', { className: 'hq-group-actions' }, [fillTemplateBtn, clearDraftBtn]),
      ]),
      previewBannerSlot,
      h('label', { className: 'hq-field' }, [h('span', { className: 'hint', text: 'Birlik Adı' }), nameInput]),
      h('div', { className: 'hq-field' }, [
        h('span', { className: 'hint', text: 'Görev Sınıfı' }),
        h('div', { className: 'seg-group unit-seg' }, roleBtns),
        h('p', { className: 'hint unit-role-hint', text: ARMY_ROLES[draftRole].description }),
      ]),
      h('div', { className: 'hq-sliders' }, branchSliders),
      h('label', { className: 'hq-field' }, [h('span', { className: 'hint', text: 'Cephe Görevi' }), targetSelect]),
      h('div', { className: 'hq-builder-foot' }, [
        h('div', { className: 'hq-preview-meta' }, [previewPowerEl, previewMpEl]),
        saveBtn,
      ]),
    ]);

    const listCol = h('div', { className: 'hq-group-col' }, [
      h('div', { className: 'hq-section-head' }, [h('h3', { text: `Kurulu Birlikler (${myGroups.length})` }), newBtn]),
      h('div', { className: 'hq-group-list' }, groupListEls),
    ]);

    bodyEl.replaceChildren(reserveBar, h('div', { className: 'hq-groups-layout' }, [listCol, builderCol]));
  }

  function renderDoctrineTab(state: GameState): void {
    const me = state.playerId ? state.countries[state.playerId] : null;
    if (!me) return;
    const cooldown = canChangeDoctrine(state, me.id);
    const totalPower = Math.max(1, UNIT_TYPES.reduce((s, u) => s + branchPower(me, u, state.customModels), 0));

    const branchBars = UNIT_TYPES.map((u) => {
      const p = branchPower(me, u, state.customModels);
      const share = (p / totalPower) * 100;
      const fill = h('div', { className: 'hq-balance-fill' });
      fill.style.width = `${Math.min(100, share).toFixed(1)}%`;
      return h('div', { className: 'hq-balance-row' }, [
        h('div', { className: 'hq-balance-head' }, [
          h('span', { className: 'unit-inline-label' }, [
            createUnitVisual(u, { variant: 'mini', muted: u === 'navy' && !me.coastal }),
            h('strong', { text: UNITS[u].label }),
          ]),
          h('span', { className: 'mono hint', text: `${formatInt(Math.floor(me.forces[u]))} ${UNITS[u].unitLabel} · %${Math.round(share)} güç payı` }),
        ]),
        h('div', { className: 'tech-track' }, [fill]),
      ]);
    });

    const docCards = DOCTRINE_IDS.map((did) => {
      const def = DOCTRINES[did];
      const active = me.doctrine === did;
      const b = h('button', { className: `hq-doc-card ${active ? 'active' : ''}` }, [
        h('div', { className: 'hq-doc-head' }, [
          h('strong', { text: def.label }),
          h('span', { className: `mono ${active ? 'pos' : 'hint'}`, text: active ? 'Aktif Doktrin' : cooldown > 0 ? `${cooldown} gün` : 'Seçilebilir' }),
        ]),
        h('p', { className: 'hint', text: def.summary }),
        h('div', { className: 'hq-doc-metrics mono' }, [
          h('span', { text: `Taarruz ${def.attackBonus >= 0 ? '+' : ''}%${Math.round(def.attackBonus * 100)}` }),
          h('span', { text: `Savunma ${def.defenseBonus >= 0 ? '+' : ''}%${Math.round(def.defenseBonus * 100)}` }),
          h('span', { text: `Kayıp ×${formatDecimal(def.casualtyFactor)}` }),
          h('span', { text: `Lojistik ×${formatDecimal(def.supplyFactor)}` }),
        ]),
      ]);
      b.disabled = !active && cooldown > 0;
      b.addEventListener('click', () => {
        if (!active) {
          handlers.onSetDoctrine(did);
          lastRenderSig = '';
          render(true);
        }
      });
      return b;
    });

    bodyEl.replaceChildren(
      h('h3', { text: cooldown > 0 ? `Ulusal Savaş Doktrini (sonraki değişim: ${cooldown} gün)` : 'Ulusal Savaş Doktrini' }),
      h('div', { className: 'hq-doc-grid' }, docCards),
      h('h3', { text: 'Kuvvet Kolları Güç Dağılımı' }),
      h('div', { className: 'hq-balance-list' }, branchBars),
    );
  }

  function render(force = false): void {
    const state = getState();
    const me = state.playerId ? state.countries[state.playerId] : null;
    if (!me) return;

    subText.textContent = `${me.name} · Toplam Güç ${formatInt(strength(me, state.customModels))} (×${formatDecimal(quality(me))}) · Hazine ${formatMoney(me.treasury)} · ${groupsOf(state, me.id).length} aktif birlik`;
    for (const tb of tabBtns) tb.el.classList.toggle('active', tb.id === activeTab);

    // Kullanıcı grup adını yazarken canlı gün geçişlerinde formu sıfırlama
    const myGroups = groupsOf(state, me.id);
    const sig =
      activeTab === 'groups'
        ? `groups:${myGroups.map((g) => `${g.id}@${g.assignedTo ?? ''}:${Math.round(groupManpower(g))}`).join(',')}:${editingGroupId ?? 'new'}:${draftRole}`
        : activeTab === 'production'
          ? `prod:${state.day}:${Math.round(me.treasury / 1e6)}:${state.recruitment.filter((r) => r.countryId === me.id).length}:${me.programs.length}:${Object.keys(state.customModels).length}`
          : `doc:${me.doctrine}:${canChangeDoctrine(state, me.id) > 0}:${Math.round(me.troops / 100)}`;

    if (!force && sig === lastRenderSig && lastGroupsCount === myGroups.length) return;
    lastRenderSig = sig;
    lastGroupsCount = myGroups.length;

    if (activeTab === 'production') renderProductionTab(state);
    else if (activeTab === 'groups') renderGroupsTab(state);
    else renderDoctrineTab(state);
  }

  const closeBtn = h('button', { className: 'btn-subtle', text: 'Kapat' });
  closeBtn.addEventListener('click', handlers.onClose);

  const initState = getState();
  const initMe = initState.playerId ? initState.countries[initState.playerId] : null;
  const hqHero = createSceneBanner({
    scene: 'hq',
    compact: true,
    className: 'modal-scene-banner hq-hero-banner',
    leftNode: initMe ? createCountryFlag(initMe.id, { size: 'lg', name: initMe.name }) : undefined,
    kicker: 'GENELKURMAY VE KUVVET KOMUTANLIĞI',
    title: 'Ordu Karargâhı ve Kuvvet Komutanlığı',
    rightNode: closeBtn,
  });

  const dialog = h('div', { className: 'dialog dialog-xl hq-dialog' }, [
    hqHero,
    h('div', { className: 'hq-subbar' }, [
      subText,
      h('div', { className: 'seg-group hq-tabs', role: 'tablist' }, tabBtns.map((t) => t.el)),
    ]),
    bodyEl,
  ]);

  const overlay = h('div', { className: 'overlay' }, [dialog]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) handlers.onClose();
  });

  render(true);
  return {
    el: overlay,
    refresh() {
      // Kullanıcı aktif bir input/select üzerindeyse yeniden DOM kurma
      const activeEl = document.activeElement;
      if (activeTab === 'groups' && activeEl && bodyEl.contains(activeEl) && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'SELECT')) {
        const state = getState();
        const me = state.playerId ? state.countries[state.playerId] : null;
        if (me) {
          subText.textContent = `${me.name} · Toplam Güç ${formatInt(strength(me, state.customModels))} (×${formatDecimal(quality(me))}) · Hazine ${formatMoney(me.treasury)} · ${groupsOf(state, me.id).length} aktif birlik`;
        }
        return;
      }
      render(false);
    },
  };
}
