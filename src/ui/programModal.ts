import { programParts } from '../game/parts';
import { GEN_POWER, TRAIT_LABELS } from '../sim/military/models';
import {
  BRANCH_TRAITS,
  canStartProgram,
  canStartUpgradeProgram,
  defaultProgramModelName,
  GEN3_BRANCH_TECH,
  hasIndustrialExportBonus,
  INITIAL_CUSTOM_POWER_SCALE,
  MAX_ACTIVE_PROGRAMS,
  MAX_PROGRAM_NAME_LEN,
  PROGRAM_TIERS,
  programCostAndDays,
  upgradeableModels,
} from '../sim/military/programs';
import { UNITS } from '../sim/military/units';
import { TECHS } from '../sim/tech/catalog';
import type { GameState, ModelBranch, ModelId, ProgramGeneration, TraitId } from '../sim/types';
import { h } from './dom';
import { createIcon } from './icons';
import { createCountryFlag } from './emblems';
import { formatDecimal, formatInt, formatMoney } from './format';
import { createUnitVisual } from './unitVisuals';
import { createSceneBanner } from './visualAssets';

const BRANCHES: readonly ModelBranch[] = ['armor', 'air', 'navy', 'drones'];
const GENERATIONS: readonly ProgramGeneration[] = [2, 3, 4];

const TRAIT_DESCRIPTIONS: Record<TraitId, string> = {
  armored: 'Kayıp ağırlığı −%25',
  mobile: 'Cephe ilerleme hızı +%10',
  defensive: 'Savunmadayken güç +%12',
  antiArmor: 'Düşman zırhlısına karşı ek üstünlük',
  antiAir: 'Düşman hava ve SİHA kuvvetine karşı ek üstünlük',
  antiShip: 'Deniz üstünlüğü hesabında güç +%20',
  stealth: 'Hava üstünlüğü +%15, düşman hava savunması yarıya iner',
  carrier: 'Denizaşırı saldırı çarpanına +0,10',
  cheap: 'Maliyet −%25, güç −%10',
};

export interface ProgramModalHandlers {
  onStartProgram(opts: { branch: ModelBranch; generation: ProgramGeneration; trait: TraitId; name?: string }): void;
  onStartUpgrade(modelId: ModelId): void;
  onClose(): void;
}

export function createProgramModal(
  getState: () => GameState,
  handlers: ProgramModalHandlers,
  initialBranch?: ModelBranch,
): { el: HTMLElement; refresh(): void } {
  const initState = getState();
  const initMe = initState.playerId ? initState.countries[initState.playerId] : null;
  let selectedBranch: ModelBranch =
    initialBranch && !(initialBranch === 'navy' && initMe && !initMe.coastal) ? initialBranch : 'armor';
  let selectedGen: ProgramGeneration = 2;
  let selectedTrait: TraitId = BRANCH_TRAITS[selectedBranch][0];
  let customName = '';
  let nameTouched = false;
  let lastSig = '';

  const flagSlot = h('div', { className: 'tech-flag-slot' });
  const subText = h('p', { className: 'hint mono' });
  const bodyEl = h('div', { className: 'program-modal-body' });

  function ensureValidTrait(): void {
    const allowed = BRANCH_TRAITS[selectedBranch];
    if (!allowed.includes(selectedTrait)) {
      selectedTrait = allowed[0];
    }
  }

  function requirementHint(branch: ModelBranch, gen: ProgramGeneration): string {
    const tier = PROGRAM_TIERS[gen];
    const gdpTxt = tier.minGdp >= 1e12 ? `${tier.minGdp / 1e12}T $` : `${tier.minGdp / 1e9}B $`;
    if (gen === 2) return `Şartlar: ${TECHS.ind_modular.short} · GSYİH ≥ ${gdpTxt}`;
    if (gen === 3) return `Şartlar: ${TECHS.ind_automation.short} + ${TECHS[GEN3_BRANCH_TECH[branch]].short} · GSYİH ≥ ${gdpTxt}`;
    return `Şartlar: Bu kolda kendi 3. nesil modelin + (${TECHS.ind_logistics.short} / ${TECHS.mil_hypersonic.short}) · GSYİH ≥ ${gdpTxt}`;
  }

  function render(force = false): void {
    const state = getState();
    const me = state.playerId ? state.countries[state.playerId] : null;
    if (!me) return;

    if (selectedBranch === 'navy' && !me.coastal) {
      selectedBranch = 'armor';
      ensureValidTrait();
    }

    const sig = [
      me.id,
      Math.round(me.gdp / 1e8),
      Math.round(me.treasury / 1e6),
      me.techs.join(','),
      me.programs.map((p) => `${p.id}:${p.progress}`).join(','),
      Object.keys(state.customModels).join(','),
      selectedBranch,
      selectedGen,
      selectedTrait,
    ].join('|');

    if (!force && sig === lastSig) return;
    lastSig = sig;

    flagSlot.replaceChildren(createCountryFlag(me.id, { size: 'md', name: me.name }));
    subText.textContent = `${me.name} · Aktif Program ${me.programs.length}/${MAX_ACTIVE_PROGRAMS} · GSYİH ${formatMoney(me.gdp)} · Hazine ${formatMoney(me.treasury)}`;

    const branchBtns = BRANCHES.map((b) => {
      const disabled = b === 'navy' && !me.coastal;
      const busy = me.programs.some((p) => p.branch === b);
      const btn = h('button', {
        className: `seg-btn ${selectedBranch === b ? 'active' : ''}`,
        text: UNITS[b].short + (busy ? ' •' : ''),
        title: disabled ? 'Kıyı gerekli' : busy ? 'Bu kolda aktif program var' : UNITS[b].label,
      });
      btn.disabled = disabled;
      btn.addEventListener('click', () => {
        selectedBranch = b;
        ensureValidTrait();
        if (!nameTouched) customName = '';
        render(true);
      });
      return btn;
    });

    const genBtns = GENERATIONS.map((g) => {
      const reason = canStartProgram(me, selectedBranch, g, undefined, state.customModels);
      const btn = h('button', {
        className: `seg-btn ${selectedGen === g ? 'active' : ''}`,
        text: `${g}. Nesil${reason ? ' (Kilitli)' : ''}`,
        title: reason ?? `${g}. nesil yerli geliştirme`,
      });
      btn.addEventListener('click', () => {
        selectedGen = g;
        if (!nameTouched) customName = '';
        render(true);
      });
      return btn;
    });

    const traitBtns = BRANCH_TRAITS[selectedBranch].map((t) => {
      const btn = h('button', {
        className: `seg-btn ${selectedTrait === t ? 'active' : ''}`,
        text: TRAIT_LABELS[t],
        title: TRAIT_DESCRIPTIONS[t],
      });
      btn.addEventListener('click', () => {
        selectedTrait = t;
        render(true);
      });
      return btn;
    });

    const defaultName = defaultProgramModelName(me, selectedBranch, selectedGen);
    const nameInput = h('input', {
      type: 'text',
      className: 'modal-search program-name-input',
      maxLength: String(MAX_PROGRAM_NAME_LEN),
      placeholder: defaultName,
      value: nameTouched ? customName : '',
      'aria-label': 'Yerli model adı',
    }) as HTMLInputElement;
    nameInput.maxLength = MAX_PROGRAM_NAME_LEN;
    nameInput.addEventListener('input', () => {
      nameTouched = true;
      customName = nameInput.value.slice(0, MAX_PROGRAM_NAME_LEN);
    });

    const blockedReason = canStartProgram(me, selectedBranch, selectedGen, selectedTrait, state.customModels);
    const { totalDays, totalCost, dailyCost } = programCostAndDays(me, selectedGen, 'new');
    const yearsApprox = formatDecimal(totalDays / 365);
    const exportBonus = hasIndustrialExportBonus(me);
    const initialPower = GEN_POWER[selectedGen] * (selectedTrait === 'cheap' ? 0.9 : 1) * INITIAL_CUSTOM_POWER_SCALE;
    const upgradedPower = GEN_POWER[selectedGen] * (selectedTrait === 'cheap' ? 0.9 : 1);
    const maxPowerScale = GEN_POWER[4];

    const previewTitle = (nameTouched && customName.trim()) || defaultName;
    const blueprintPreview = createUnitVisual(selectedBranch, {
      variant: 'preview',
      title: previewTitle,
      subtitle: `${selectedGen}. Nesil ${UNITS[selectedBranch].label} · ${TRAIT_LABELS[selectedTrait]}`,
      muted: Boolean(blockedReason),
    });

    const initBar = h('div', { className: 'program-power-fill-init' });
    initBar.style.width = `${Math.min(100, (initialPower / maxPowerScale) * 100).toFixed(1)}%`;
    const upBar = h('div', { className: 'program-power-fill-max' });
    upBar.style.width = `${Math.min(100, (upgradedPower / maxPowerScale) * 100).toFixed(1)}%`;

    const summaryCard = h('div', { className: 'program-summary-card' }, [
      blueprintPreview,
      h('div', { className: 'program-power-meter' }, [
        h('div', { className: 'program-power-head' }, [
          h('span', { className: 'hint', text: 'Muharebe Güç Çarpanı (İlk Seri → Tam Geliştirme)' }),
          h('strong', { className: 'mono', text: `×${formatDecimal(initialPower)} → ×${formatDecimal(upgradedPower)}` }),
        ]),
        h('div', { className: 'program-power-track' }, [upBar, initBar]),
      ]),
      h('div', { className: 'program-summary-grid mono' }, [
        h('div', {}, [
          h('span', { className: 'hint', text: 'Süre' }),
          h('strong', { text: `${formatInt(totalDays)} gün (~${yearsApprox} yıl)` }),
        ]),
        h('div', {}, [
          h('span', { className: 'hint', text: 'Toplam / Günlük Maliyet' }),
          h('strong', { text: `${formatMoney(totalCost)} · ${formatMoney(dailyCost)}/gün` }),
        ]),
        h('div', {}, [
          h('span', { className: 'hint', text: 'Başlangıç Gücü' }),
          h('strong', { text: `×${formatDecimal(initialPower)} (Geliştirme ile ×${formatDecimal(upgradedPower)})` }),
        ]),
        h('div', {}, [
          h('span', { className: 'hint', text: 'İhracat Durumu' }),
          h('strong', { className: 'pos', text: 'Tamamlanınca ihraç edilebilir' }),
        ]),
      ]),
      h('p', { className: 'hint program-req-line', text: requirementHint(selectedBranch, selectedGen) }),
      h('p', { className: 'hint program-parts-line' }, [createIcon('forge'), ` ${programParts(state, selectedGen)}`]),
      ...(exportBonus
        ? [h('p', { className: 'pos hint program-bonus-line', text: 'Sanayi/Teknoloji ihracatçısı avantajı: geliştirme süresi −%20.' })]
        : []),
      ...(me.treasury < dailyCost
        ? [h('p', { className: 'neg hint program-bonus-line', text: 'Uyarı: Hazine günlük maliyeti karşılamazsa program o gün ilerlemez.' })]
        : []),
    ]);

    const statusLine = blockedReason
      ? h('p', { className: 'status-note neg program-block-reason', text: `Başlatılamaz: ${blockedReason}` })
      : h('p', { className: 'status-note pos', text: 'Tüm şartlar sağlandı. Program başlatılmaya hazır.' });

    const submitBtn = h('button', {
      className: 'btn-primary program-submit-btn',
      text: 'Programı Başlat',
    });
    submitBtn.disabled = Boolean(blockedReason);
    submitBtn.addEventListener('click', () => {
      if (blockedReason) return;
      const finalName = nameTouched && customName.trim() ? customName.trim().slice(0, MAX_PROGRAM_NAME_LEN) : undefined;
      handlers.onStartProgram({
        branch: selectedBranch,
        generation: selectedGen,
        trait: selectedTrait,
        ...(finalName ? { name: finalName } : {}),
      });
      handlers.onClose();
    });

    // Geliştirilebilir mevcut yerli modeller (×0,9 → ×1,0)
    const upgrades = upgradeableModels(me, state.customModels);
    const upgradeSection =
      upgrades.length > 0
        ? [
            h('h3', { text: 'Mevcut Yerli Modelleri Geliştir (×0,9 → ×1,0)' }),
            h(
              'div',
              { className: 'program-upgrade-list' },
              upgrades.map((m) => {
                const upReason = canStartUpgradeProgram(me, m.id, state.customModels);
                const upCost = programCostAndDays(me, m.generation as ProgramGeneration, 'upgrade');
                const upBtn = h('button', {
                  className: 'btn-xs btn-primary',
                  text: upReason ? 'Uygun Değil' : 'Geliştir',
                  title: upReason ?? 'Yarı süre ve yarı maliyetle tam güce yükselt',
                });
                upBtn.disabled = Boolean(upReason);
                upBtn.addEventListener('click', () => {
                  if (upReason) return;
                  handlers.onStartUpgrade(m.id);
                  handlers.onClose();
                });
                return h('div', { className: 'list-row program-upgrade-row' }, [
                  h('div', { className: 'program-upgrade-info' }, [
                    createUnitVisual(m.branch, { variant: 'mini' }),
                    h('div', {}, [
                      h('strong', { text: m.name }),
                      h('span', {
                        className: 'hint mono',
                        text: ` · ${UNITS[m.branch].short} · ${m.generation}. nesil · ${formatInt(upCost.totalDays)} gün · ${formatMoney(upCost.totalCost)}`,
                      }),
                      ...(upReason ? [h('div', { className: 'neg hint', text: upReason })] : []),
                    ]),
                  ]),
                  upBtn,
                ]);
              }),
            ),
          ]
        : [];

    bodyEl.replaceChildren(
      h('div', { className: 'hq-field' }, [
        h('span', { className: 'hint', text: '1. Birlik Kolu' }),
        h('div', { className: 'seg-group unit-seg' }, branchBtns),
      ]),
      h('div', { className: 'hq-field' }, [
        h('span', { className: 'hint', text: '2. Teknoloji Nesli' }),
        h('div', { className: 'seg-group unit-seg' }, genBtns),
      ]),
      h('div', { className: 'hq-field' }, [
        h('span', { className: 'hint', text: '3. Model Özelliği' }),
        h('div', { className: 'seg-group unit-seg program-trait-seg' }, traitBtns),
        h('p', { className: 'hint unit-role-hint', text: `${TRAIT_LABELS[selectedTrait]}: ${TRAIT_DESCRIPTIONS[selectedTrait]}` }),
      ]),
      h('label', { className: 'hq-field' }, [
        h('span', { className: 'hint', text: `4. Model Adı (isteğe bağlı, en fazla ${MAX_PROGRAM_NAME_LEN} karakter)` }),
        nameInput,
      ]),
      summaryCard,
      statusLine,
      h('div', { className: 'program-modal-actions' }, [
        h('button', { className: 'btn-subtle', text: 'Vazgeç' }),
        submitBtn,
      ]),
      ...upgradeSection,
    );

    const cancelFooterBtn = bodyEl.querySelector('.program-modal-actions .btn-subtle');
    cancelFooterBtn?.addEventListener('click', handlers.onClose);
  }

  const closeBtn = h('button', { className: 'btn-subtle', text: 'Kapat' });
  closeBtn.addEventListener('click', handlers.onClose);

  const hangarBanner = createSceneBanner({
    scene: 'hangar',
    className: 'modal-scene-banner hangar-hero-banner',
    kicker: 'SAVUNMA SANAYİİ TASARIM HANGARI',
    title: 'Yerli Savunma Sanayii Programı',
    leftNode: flagSlot,
    rightNode: closeBtn,
  });

  const dialog = h('div', { className: 'dialog dialog-wide program-dialog' }, [
    hangarBanner,
    h('div', { className: 'hq-subbar' }, [subText]),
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
      const activeEl = document.activeElement;
      if (activeEl && bodyEl.contains(activeEl) && activeEl.tagName === 'INPUT') {
        const state = getState();
        const me = state.playerId ? state.countries[state.playerId] : null;
        if (me) {
          subText.textContent = `${me.name} · Aktif Program ${me.programs.length}/${MAX_ACTIVE_PROGRAMS} · GSYİH ${formatMoney(me.gdp)} · Hazine ${formatMoney(me.treasury)}`;
        }
        return;
      }
      render(false);
    },
  };
}
