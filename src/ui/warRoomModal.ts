import { tableTerms } from '../game/deterrence';
import { nextRedLine } from '../sim/nuclear/standoff';
import type { ProposalResult } from '../sim/diplomacy/treaties';
import { frontKey } from '../sim/military/forces';
import { ARMY_ROLES, frontBranchForces, groupPower, groupsOf } from '../sim/military/groups';
import { fuelSupplyFactor, TERRAIN_DEFS, warScoreFor } from '../sim/military/strategy';
import { STANCE_DEFS, UNITS } from '../sim/military/units';
import { evaluatePeace, warKey } from '../sim/military/war';
import { UNIT_TYPES, type FrontStance, type GameState } from '../sim/types';
import { reasonItems } from './reasons';
import { createBattleStage, type BattleStageController, type BattleStageSnapshot } from './battleStage';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate, formatDecimal, formatInt, formatScore } from './format';
import { createUnitVisual, dominantUnitOfForces } from './unitVisuals';

export interface WarRoomHandlers {
  onSetStance(enemyId: string, stance: FrontStance): void;
  onAssignGroup(groupId: string, targetId: string | null): void;
  onPeace(enemyId: string): ProposalResult;
  onOpenPeaceTable?(enemyId: string): void;
  onOpenHq(): void;
  onFocusFront(enemyId: string): void;
  onClose(): void;
}

const STANCES: readonly FrontStance[] = ['assault', 'balanced', 'defense'];

function signedPct(val: number): string {
  const pct = Math.round(val * 100);
  if (pct === 0) return '%0';
  return `${pct > 0 ? '+' : '−'}%${Math.abs(pct)}`;
}

export function createWarRoomModal(
  getState: () => GameState,
  enemyId: string,
  handlers: WarRoomHandlers,
): { el: HTMLElement; refresh(): void; destroy(): void } {
  const titleEl = h('h2');
  const subEl = h('p', { className: 'hint mono' });
  const stageSlot = h('div', { className: 'war-stage-slot' });
  const bodyEl = h('div', { className: 'war-room-body' });
  let stageCtrl: BattleStageController | null = null;
  let lastPeaceResult: ProposalResult | null = null;
  let lastSig = '';

  function disposeStage(): void {
    if (stageCtrl) {
      stageCtrl.destroy();
      stageCtrl = null;
      stageSlot.replaceChildren();
    }
  }

  function render(force = false): void {
    const state = getState();
    const meId = state.playerId;
    const me = meId ? state.countries[meId] : null;
    const enemy = state.countries[enemyId];
    const war = meId ? state.wars[warKey(meId, enemyId)] : undefined;

    if (!me || !enemy || !war) {
      disposeStage();
      titleEl.textContent = 'Cephe Harekât Odası';
      subEl.textContent = 'Bu cephedeki çatışma sona erdi.';
      bodyEl.replaceChildren(
        h('p', { className: 'hint', text: 'Barış imzalandı veya taraflardan biri haritadan çekildi.' }),
      );
      return;
    }

    const isAtt = war.attacker === me.id;
    const sign = isAtt ? 1 : -1;
    const adv = war.control * sign;
    const myStance = isAtt ? war.attackerStance : war.defenderStance;
    const enStance = isAtt ? war.defenderStance : war.attackerStance;
    const bd = war.lastBreakdown;
    const myGroups = groupsOf(state, me.id);

    const sig = [
      state.day,
      Math.round(war.control * 10),
      myStance,
      enStance,
      myGroups.map((g) => `${g.id}:${g.assignedTo ?? ''}`).join(','),
      lastPeaceResult ? `${lastPeaceResult.accepted}:${Math.round(lastPeaceResult.score)}` : '',
    ].join('|');
    if (!force && sig === lastSig) return;
    lastSig = sig;

    const days = Math.max(1, state.day - war.since);
    titleEl.replaceChildren(
      h('span', { className: 'war-versus-title' }, [
        createCountryFlag(me.id, { size: 'md', name: me.name }),
        h('span', { text: me.name }),
        h('span', { className: 'war-versus-sep mono', text: 'VS' }),
        createCountryFlag(enemy.id, { size: 'md', name: enemy.name }),
        h('span', { text: enemy.name }),
      ]),
    );
    subEl.textContent = `${war.kind === 'naval' ? 'Denizaşırı Çıkarma Harekâtı' : 'Kara Cephesi'} · Başlangıç ${formatDate(war.since)} (${days}. gün) · Düşman duruşu: ${STANCE_DEFS[enStance].label}`;

    const myPower = bd ? (isAtt ? bd.attackerPower : bd.defenderPower) : 0;
    const enPower = bd ? (isAtt ? bd.defenderPower : bd.attackerPower) : 0;
    const myTotalLoss = isAtt ? war.attackerCasualties ?? 0 : war.defenderCasualties ?? 0;
    const enTotalLoss = isAtt ? war.defenderCasualties ?? 0 : war.attackerCasualties ?? 0;
    const myDailyLoss = bd ? (isAtt ? bd.attackerLoss : bd.defenderLoss) : 0;
    const enDailyLoss = bd ? (isAtt ? bd.defenderLoss : bd.attackerLoss) : 0;
    const dailyDelta = (bd?.dailyDelta ?? 0) * sign;

    const red = nextRedLine(state, war, enemy.id);
    const redLine = red === null ? [] : [h('div', { className: 'war-redline', title: `Nükleer kırmızı çizgi: %${red}`, style: `left: ${50 + red / 2}%` })];
    const controlFill = h('div', { className: `war-bar-fill ${adv >= 0 ? 'pos' : 'neg'}` });
    const pct = ((adv + 100) / 200) * 100;
    controlFill.style.left = `${Math.min(50, pct)}%`;
    controlFill.style.width = `${Math.abs(pct - 50)}%`;

    const kpiStrip = h('div', { className: 'war-kpi-grid' }, [
      h('div', { className: 'war-kpi-card' }, [
        h('span', { className: 'hint', text: 'Cephe Hakimiyeti' }),
        h('strong', {
          className: `mono ${adv > 0.5 ? 'pos' : adv < -0.5 ? 'neg' : ''}`,
          text: Math.abs(adv) < 0.5 ? 'Dengede' : `%${Math.round(Math.abs(adv))} ${adv > 0 ? 'lehine' : 'aleyhine'}`,
        }),
        h('div', { className: 'war-track' }, [h('div', { className: 'war-zero' }), controlFill, ...redLine]),
        h('span', {
          className: `mono hint`,
          text: `Günlük ivme: ${dailyDelta >= 0 ? '+' : '−'}%${formatDecimal(Math.abs(dailyDelta))}/gün${war.trenches ? ` · siper savaşı, cephe ${formatInt(1 / war.trenches)} kat yavaş` : ''}`,
        }),
      ]),
      h('div', { className: 'war-kpi-card' }, [
        h('span', { className: 'hint', text: 'Aktif Cephe Gücü' }),
        h('strong', { className: 'mono', text: `${formatInt(myPower)} vs ${formatInt(enPower)}` }),
        h('span', {
          className: `mono ${myPower >= enPower ? 'pos' : 'neg'}`,
          text: myPower + enPower > 0 ? `Payın: %${Math.round((myPower / (myPower + enPower)) * 100)}` : 'Temas bekleniyor',
        }),
      ]),
      h('div', { className: 'war-kpi-card' }, [
        h('span', { className: 'hint', text: 'Toplam Zayiat' }),
        h('strong', { className: 'mono neg', text: `Sen: −${formatInt(myTotalLoss)}` }),
        h('span', { className: 'mono pos', text: `Düşman: −${formatInt(enTotalLoss)}` }),
      ]),
      h('div', { className: 'war-kpi-card' }, [
        h('span', { className: 'hint', text: 'Günlük Zayiat Hızı' }),
        h('strong', { className: 'mono neg', text: `−${formatInt(myDailyLoss)}/gün` }),
        h('span', { className: 'mono hint', text: `Düşman: −${formatInt(enDailyLoss)}/gün` }),
      ]),
    ]);

    // 5 kol cephe karşılaştırması
    const myFrontBranches = bd
      ? isAtt
        ? bd.attackerBranches
        : bd.defenderBranches
      : frontBranchForces(state, me.id, enemy.id, state.deployments[frontKey(me.id, enemy.id)] ?? 0).forces;
    const enFrontBranches = bd
      ? isAtt
        ? bd.defenderBranches
        : bd.attackerBranches
      : frontBranchForces(state, enemy.id, me.id, state.deployments[frontKey(enemy.id, me.id)] ?? 0).forces;

    const airAdv = (bd?.airAdvantage ?? 0) * sign;
    const navAdv = (bd?.navalSupport ?? 0) * sign;
    const myFuel = (bd ? (isAtt ? bd.attackerFuel : bd.defenderFuel) : undefined) ?? fuelSupplyFactor(state, me.id);
    const enFuel = (bd ? (isAtt ? bd.defenderFuel : bd.attackerFuel) : undefined) ?? fuelSupplyFactor(state, enemy.id);
    const myExh = me.warExhaustion ?? 0;
    const enExh = enemy.warExhaustion ?? 0;
    const terrain = war.attacker === me.id ? enemy.terrain : me.terrain;
    const terrainDef = TERRAIN_DEFS[terrain];
    const score = Math.round(warScoreFor(state, war, me.id));

    const stageSnap: BattleStageSnapshot = {
      day: state.day,
      myName: me.name,
      enemyName: enemy.name,
      kind: war.kind,
      advantage: adv,
      myStance,
      enemyStance: enStance,
      myBranches: myFrontBranches,
      enemyBranches: enFrontBranches,
      myDailyLoss,
      enemyDailyLoss: enDailyLoss,
      airAdvantage: airAdv,
      navalSupport: navAdv,
      terrain,
      myFuel,
      enemyFuel: enFuel,
      myExhaustion: myExh,
      enemyExhaustion: enExh,
      warScore: score,
    };
    if (!stageCtrl) {
      stageCtrl = createBattleStage(stageSnap);
      stageSlot.replaceChildren(stageCtrl.el);
    } else {
      stageCtrl.update(stageSnap);
    }

    const branchRows = UNIT_TYPES.map((u) => {
      const mVal = Math.floor(myFrontBranches[u] ?? 0);
      const eVal = Math.floor(enFrontBranches[u] ?? 0);
      const ratio = mVal + eVal > 0 ? (mVal / (mVal + eVal)) * 100 : 50;
      const fill = h('div', { className: 'compare-bar-me' });
      fill.style.width = `${ratio.toFixed(1)}%`;
      return h('div', { className: 'war-branch-row' }, [
        h('div', { className: 'war-branch-head' }, [
          h('span', { className: 'unit-inline-label' }, [
            createUnitVisual(u, { variant: 'mini', muted: mVal === 0 && eVal === 0 }),
            h('span', { text: UNITS[u].label }),
          ]),
          h('span', { className: 'mono', text: `${formatInt(mVal)} vs ${formatInt(eVal)}` }),
        ]),
        h('div', { className: 'compare-track' }, [fill]),
      ]);
    });

    // Muharebe faktörleri
    const mySupply = bd ? (isAtt ? bd.attackerSupply : bd.defenderSupply) : 1;
    const enSupply = bd ? (isAtt ? bd.defenderSupply : bd.attackerSupply) : 1;
    const counterAdv = (bd?.counterBonus ?? 0) * sign;
    const synAdv = (bd?.synergyBonus ?? 0) * sign;

    const factorRows: [string, string, string][] = [
      ['Hava Üstünlüğü', signedPct(airAdv * 0.16), airAdv >= 0 ? 'pos' : 'neg'],
      ['Birlik Karşılaştırması', signedPct(counterAdv), counterAdv >= 0 ? 'pos' : 'neg'],
      ['Müşterek Sinerji Farkı', signedPct(synAdv), synAdv >= 0 ? 'pos' : 'neg'],
      [
        war.kind === 'naval' ? 'Deniz Çıkarma Köprüsü' : 'Kıyı / Deniz Desteği',
        signedPct(navAdv * 0.12),
        navAdv >= 0 ? 'pos' : 'neg',
      ],
      [
        'Cephe Arazisi',
        `${terrainDef.label} (Savunma +%${Math.round(terrainDef.defenseBonus * 100)})`,
        isAtt && terrainDef.defenseBonus >= 0.25 ? 'neg' : !isAtt && terrainDef.defenseBonus >= 0.25 ? 'pos' : '',
      ],
      ['Yakıt & Enerji İkmali', `%${Math.round(myFuel * 100)} (düşman %${Math.round(enFuel * 100)})`, myFuel >= 0.88 ? 'pos' : 'neg'],
      ['Cephe Lojistiği', `%${Math.round(mySupply * 100)} (düşman %${Math.round(enSupply * 100)})`, mySupply >= 0.8 ? 'pos' : 'neg'],
      ['Savaş Yorgunluğu', `%${Math.round(myExh)} (düşman %${Math.round(enExh)})`, myExh >= 30 ? 'neg' : myExh < 12 ? 'pos' : ''],
    ];

    const factorList = h(
      'ul',
      { className: 'clean-list war-factor-list' },
      factorRows.map(([k, v, cls]) =>
        h('li', { className: 'list-row' }, [h('span', { text: k }), h('span', { className: `mono ${cls}`, text: v })]),
      ),
    );

    // Taktik duruş
    const stanceBtns = STANCES.map((st) => {
      const def = STANCE_DEFS[st];
      const b = h('button', {
        className: `seg-btn ${myStance === st ? 'active' : ''}`,
        text: def.label,
        title: `Taarruz ×${def.attackMult} · Savunma ×${def.defenseMult} · Kayıp ×${def.casualtyMult}`,
      });
      b.addEventListener('click', () => {
        handlers.onSetStance(enemy.id, st);
        render(true);
      });
      return b;
    });

    // Bu cephe için ordu grubu atama kontrolü
    const hqLink = h('button', { className: 'btn-xs btn-subtle', text: 'Ordu Karargâhı' });
    hqLink.addEventListener('click', () => handlers.onOpenHq());

    const groupControls =
      myGroups.length > 0
        ? h(
            'div',
            { className: 'war-group-list' },
            myGroups.map((g) => {
              const onThisFront = g.assignedTo === enemy.id;
              const locLabel = onThisFront
                ? 'Bu cephede'
                : g.assignedTo
                  ? `${state.countries[g.assignedTo]?.name ?? g.assignedTo} cephesinde`
                  : 'Merkez yedek';
              const toggleBtn = h('button', {
                className: `btn-xs ${onThisFront ? 'btn-danger-subtle' : 'btn-primary'}`,
                text: onThisFront ? 'Geri Çek' : 'Cepheye Sevk Et',
              });
              toggleBtn.addEventListener('click', () => {
                handlers.onAssignGroup(g.id, onThisFront ? null : enemy.id);
                render(true);
              });
              const leadUnit = dominantUnitOfForces(g.forces, g.role);
              return h('div', { className: `war-group-row ${onThisFront ? 'is-assigned' : ''}` }, [
                h('div', { className: 'unit-inline-label' }, [
                  createUnitVisual(leadUnit, { variant: 'mini' }),
                  h('div', {}, [
                    h('strong', { text: g.name }),
                    h('span', { className: 'hint', text: ` · ${ARMY_ROLES[g.role].short} · ${locLabel}` }),
                  ]),
                ]),
                h('div', { className: 'hq-group-actions' }, [
                  h('span', { className: 'mono hint', text: `Güç ${formatInt(groupPower(me, g, state.customModels))}` }),
                  toggleBtn,
                ]),
              ]);
            }),
          )
        : h('p', { className: 'hint', text: 'Kurulu ordu grubun yok. Ordu Karargâhından birlik oluşturup buraya sevk edebilirsin.' });

    // Barış bölümü
    const peaceEval = evaluatePeace(state, me.id, enemy.id);
    const peaceActions: HTMLElement[] = [];
    if (handlers.onOpenPeaceTable) {
      const tableBtn = h('button', {
        className: adv >= 99.5 || score >= 35 ? 'btn-primary' : '',
        text: adv >= 99.5 ? 'Barış Masasını Aç (Kesin Zafer)' : `Barış Masası (Zafer %${score})`,
      });
      tableBtn.addEventListener('click', () => handlers.onOpenPeaceTable?.(enemy.id));
      peaceActions.push(tableBtn);
    } else {
      const peaceBtn = h('button', {
        className: peaceEval.accepted ? 'btn-primary' : '',
        text: peaceEval.accepted
          ? 'Barış Öner (Kabul Edilir)'
          : `Barış Öner (Puan ${formatScore(peaceEval.score)} / ${peaceEval.threshold})`,
      });
      peaceBtn.addEventListener('click', () => {
        lastPeaceResult = handlers.onPeace(enemy.id);
        render(true);
      });
      peaceActions.push(peaceBtn);
    }

    const peaceOutcome = lastPeaceResult
      ? h('div', { className: `proposal ${lastPeaceResult.accepted ? 'pos' : 'neg'}` }, [
          h('strong', {
            text: `Barış Teklifi: ${lastPeaceResult.accepted ? 'Kabul edildi' : `Reddedildi (${formatScore(lastPeaceResult.score)} / ${lastPeaceResult.threshold})`}`,
          }),
          h('ul', { className: 'clean-list' }, reasonItems(lastPeaceResult.reasons)),
        ])
      : null;

    const peaceHint =
      adv >= 99.5
        ? `Düşman direnişi kırıldı. Barış Masasında: ${tableTerms(state, enemyId, true)}`
        : score >= 35
          ? `Zafer puanın %${score}. ${tableTerms(state, enemyId, false)}`
          : peaceEval.accepted
            ? 'Düşman beyaz barışa hazır.'
            : 'Cephede üstünlük kazanarak Barış Masası koşullarını aç.';

    bodyEl.replaceChildren(
      kpiStrip,
      h('div', { className: 'war-room-grid' }, [
        h('div', { className: 'war-room-col' }, [
          h('h3', { text: 'Cephedeki 5 Birlik Kolu (Sen vs Düşman)' }),
          h('div', { className: 'war-branch-list' }, branchRows),
        ]),
        h('div', { className: 'war-room-col' }, [
          h('h3', { text: 'Muharebe Faktörleri ve Üstünlükler' }),
          factorList,
          h('div', { className: 'war-stance-box' }, [
            h('span', { className: 'hint', text: 'Cephe Taktik Duruşu' }),
            h('div', { className: 'seg-group' }, stanceBtns),
          ]),
        ]),
      ]),
      h('div', { className: 'war-room-command' }, [
        h('div', { className: 'hq-section-head' }, [h('h3', { text: 'Bu Cepheye Bağlı Ordu ve Filo Grupları' }), hqLink]),
        groupControls,
      ]),
      h('div', { className: 'war-room-footer' }, [
        h('div', { className: 'war-peace-bar' }, [
          h('span', { className: `hint ${adv >= 99.5 ? 'pos' : ''}`, text: peaceHint }),
          ...peaceActions,
        ]),
        ...(peaceOutcome ? [peaceOutcome] : []),
      ]),
    );
  }

  const focusBtn = h('button', { className: 'btn-subtle', text: 'Haritada Odaklan' });
  focusBtn.addEventListener('click', () => {
    handlers.onFocusFront(enemyId);
    handlers.onClose();
  });
  const closeBtn = h('button', { className: 'btn-subtle', text: 'Kapat' });
  closeBtn.addEventListener('click', handlers.onClose);

  const dialog = h('div', { className: 'dialog dialog-xl war-room-dialog' }, [
    h('div', { className: 'dialog-head' }, [
      h('div', {}, [titleEl, subEl]),
      h('div', { className: 'hq-group-actions' }, [focusBtn, closeBtn]),
    ]),
    stageSlot,
    bodyEl,
  ]);

  const overlay = h('div', { className: 'overlay' }, [dialog]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) handlers.onClose();
  });

  render(true);
  return { el: overlay, refresh: () => render(false), destroy: disposeStage };
}
