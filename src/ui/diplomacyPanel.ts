import {
  BLOC_KIND_LABELS,
  BLOC_KIND_SUMMARIES,
  blocsOf,
  canCreateBloc,
  envoysOf,
  evaluateInviteToBloc,
  evaluateJoinBloc,
  evaluateTechTransfer,
  evaluateUltimatum,
  MAX_ENVOYS,
  ULTIMATUM_DEMANDS,
  ULTIMATUM_SPECS,
} from '../sim/diplomacy/actions';
import {
  ARMS_PACKAGES,
  armsPackagePrice,
  evaluateArmsBuy,
  evaluateArmsExport,
  TRADABLE_UNITS,
  type TradableUnit,
} from '../sim/diplomacy/arms';
import {
  analyzeDiplomaticAction,
  capitalCostFor,
  difficultyOf,
  nationalInterestProfile,
  type DiplomaticActionKind,
} from '../sim/diplomacy/geopolitics';
import { getRelation, hasTreaty, isGuaranteeing, isSanctioning, relationLabel, treatyKey } from '../sim/diplomacy/relations';
import {
  ALL_TREATY_TYPES,
  DEFENSE_TREATIES,
  ECONOMY_TREATIES,
  evaluateProposal,
  SCIENCE_TREATIES,
  TREATY_NAMES,
  TREATY_SPECS,
  type ProposalResult,
} from '../sim/diplomacy/treaties';
import { RESOURCE_LABELS } from '../sim/identity';
import { strength } from '../sim/military/forces';
import { coalitionAgainst, truceUntil, vassalsOf } from '../sim/military/strategy';
import { UNITS } from '../sim/military/units';
import { NOTABLE_NEED } from '../sim/trade/goods';
import { sanctionImpact, type GoodNeed } from '../sim/trade/view';
import type { BlocKind, EnvoyMission, GameState, TreatyType, UltimatumDemand } from '../sim/types';
import { h } from './dom';
import { createBlocEmblem, createCountryFlag } from './emblems';
import { formatDate, formatInt, formatMoney, formatScore, formatShare, roundParts } from './format';

const NOTABLE_LOSS = 0.0005; // yılda %0,05

/** Yaptırımın iki tarafta açacağı ticaret açığı ve satış kaybı (uygulanınca kesilecek gerçek paylar). */
function sanctionText(state: GameState, player: string, target: string): string {
  const { theirs, ours, theirLoss, ourLoss, cutAlready } = sanctionImpact(state, player, target);
  if (cutAlready) return 'Aranızdaki ticaret zaten kesik; yaptırım yeni açık doğurmaz.';
  const side = (who: string, needs: GoodNeed[], loss: number) => {
    const parts = needs.filter((n) => n.need >= NOTABLE_NEED).map((n) => `${n.label.toLocaleLowerCase('tr')} ${formatShare(n.need)} açık`);
    if (loss >= NOTABLE_LOSS) parts.push(`satış kaybı yılda −${formatShare(loss)}`);
    return parts.length > 0 ? [`${who}: ${parts.join(', ')}`] : [];
  };
  const text = [...side('Onlara', theirs, theirLoss), ...side('Sana', ours, ourLoss)].join(' · ');
  return text || 'Aranızda kayda değer ticaret yok.';
}

export interface DiplomacyHandlers {
  onPropose(target: string, type: TreatyType): ProposalResult;
  onCancel(target: string, type: TreatyType): void;
  onSanction(target: string, on: boolean): void;
  onAid(target: string): void;
  onBuyArms(seller: string, unitType: TradableUnit): ProposalResult;
  onExportArms(buyer: string, unitType: TradableUnit): ProposalResult;
  onJumpCountry?(id: string): void;
  onSendEnvoy?(target: string, mission: EnvoyMission): { ok: boolean; message: string };
  onRecallEnvoy?(target: string): void;
  onGuarantee?(target: string, on: boolean): void;
  onTechTransfer?(partner: string): ProposalResult;
  onDiplomaticNote?(target: string): { ok: boolean; message: string };
  onUltimatum?(target: string, demand: UltimatumDemand): ProposalResult;
  onRespondProposal?(proposalId: string, accept: boolean): void;
  onJoinBloc?(blocId: string): ProposalResult;
  onLeaveBloc?(blocId: string): void;
  onInviteBloc?(target: string, blocId: string): ProposalResult;
  onCreateBloc?(name: string, kind: BlocKind): { ok: boolean; message: string };
}

type PlayerSubTab = 'overview' | 'inbox' | 'blocs' | 'envoys';
type OtherSubTab = 'all' | 'economy' | 'defense' | 'science' | 'pressure';

const CATEGORY_LABEL = {
  economy: 'Ekonomi',
  defense: 'Savunma',
  science: 'Bilim',
} as const;

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);

function button(text: string, onClick: () => void, cls = ''): HTMLButtonElement {
  const b = h('button', { text, className: cls });
  b.addEventListener('click', onClick);
  return b;
}

function listOrNone(items: HTMLElement[], emptyText = 'Yok'): HTMLElement {
  return items.length > 0 ? h('ul', { className: 'clean-list' }, items) : h('p', { className: 'hint', text: emptyText });
}

/** Nedenleri, toplamları puanla tutarlı olacak şekilde yuvarlayarak listeler. */
export function reasonItems(reasons: { label: string; amount: number }[]): HTMLElement[] {
  const shown = roundParts(reasons.map((r) => r.amount));
  return reasons.map((r, i) =>
    h('li', { className: 'reason-row' }, [
      h('span', { text: r.label }),
      h('span', { className: `mono ${shown[i] > 0 ? 'pos' : shown[i] < 0 ? 'neg' : ''}`, text: `${shown[i] > 0 ? '+' : ''}${formatScore(shown[i])}` }),
    ]),
  );
}

function badgeFromEval(ev: ProposalResult): { text: string; cls: string } {
  if (ev.blocked) return { text: 'Engelli', cls: 'btn-hint neg' };
  if (ev.accepted) return { text: 'Kabul edilir', cls: 'btn-hint pos' };
  const gap = Math.ceil(ev.threshold - ev.score);
  return { text: `Ret (−${gap})`, cls: 'btn-hint neg' };
}

export function createDiplomacyPanel(handlers: DiplomacyHandlers): {
  el: HTMLElement;
  update(state: GameState, selectedId: string | null): void;
} {
  const el = h('section', { className: 'panel diplomacy-panel' });
  let last: { state: GameState; selectedId: string | null } | null = null;
  let result: { target: string | null; title: string; value: ProposalResult } | null = null;
  let notice: { target: string | null; ok: boolean; text: string } | null = null;
  let armsMode: 'buy' | 'export' = 'buy';
  let playerTab: PlayerSubTab = 'overview';
  let otherTab: OtherSubTab = 'all';
  let newBlocName = '';
  let newBlocKind: BlocKind = 'strategic';
  let resultVersion = 0;
  let structure = '';
  let relationText: HTMLElement | null = null;
  let relationFill: HTMLElement | null = null;
  let previewNodes: { type: TreatyType; badge: HTMLElement }[] = [];
  let riskPreviewHost: HTMLElement | null = null;
  let sanctionPreview: HTMLElement | null = null;
  let inspectedAction: { kind: DiplomaticActionKind; label: string } | null = null;

  function forceRerender(): void {
    structure = '';
    if (last) update(last.state, last.selectedId);
  }

  function updateRelationGauge(state: GameState, player: string, target: string): void {
    const rel = getRelation(state, player, target);
    if (relationText) {
      relationText.textContent = `${Math.round(rel)} · ${relationLabel(rel)}`;
      relationText.className = `mono ${rel >= 20 ? 'pos' : rel <= -20 ? 'neg' : ''}`;
    }
    if (relationFill) {
      const pct = ((rel + 100) / 200) * 100;
      const start = Math.min(50, pct);
      const width = Math.abs(pct - 50);
      relationFill.style.left = `${start}%`;
      relationFill.style.width = `${width}%`;
      relationFill.className = `rel-bar-fill ${rel >= 0 ? 'pos' : 'neg'}`;
    }
    for (const p of previewNodes) {
      const ev = evaluateProposal(state, player, target, p.type);
      const b = badgeFromEval(ev);
      const cost = capitalCostFor(state, p.type);
      p.badge.textContent = `${cost}S · ${b.text}`;
      p.badge.className = b.cls;
    }
    if (riskPreviewHost && inspectedAction) {
      fillRiskPreview(state, player, target, inspectedAction.kind, inspectedAction.label);
    }
  }

  function fillRiskPreview(state: GameState, player: string, target: string, kind: DiplomaticActionKind, label: string): void {
    if (!riskPreviewHost) return;
    const fx = analyzeDiplomaticAction(state, player, target, kind);
    const have = Math.floor(state.countries[player]?.diplomaticCapital ?? 100);
    const riskLabel = fx.riskLevel === 'high' ? 'Yüksek Risk' : fx.riskLevel === 'medium' ? 'Denge Ödünü' : 'Düşük Risk';
    const riskCls = fx.riskLevel === 'high' ? 'neg' : fx.riskLevel === 'medium' ? 'dip-warn' : 'pos';

    const items: HTMLElement[] = [];
    if (!fx.canAfford) {
      items.push(h('li', { className: 'neg', text: `▲ Diplomatik sermaye yetersiz (Gerekli ${fx.capitalCost}, Mevcut ${have})` }));
    }
    for (const r of fx.reactions) {
      items.push(h('li', { className: r.kind === 'secondarySanction' ? 'neg' : 'dip-warn', text: `▲ ${r.label}` }));
    }
    if (fx.domesticSupportDelta !== 0 || fx.domesticStabilityDelta !== 0) {
      const parts = [
        ...(fx.domesticSupportDelta !== 0 ? [`Destek ${fx.domesticSupportDelta > 0 ? '+' : ''}${fx.domesticSupportDelta}`] : []),
        ...(fx.domesticStabilityDelta !== 0 ? [`İstikrar ${fx.domesticStabilityDelta > 0 ? '+' : ''}${fx.domesticStabilityDelta}`] : []),
      ];
      items.push(
        h('li', {
          className: 'neg',
          text: `▲ İç kamuoyu: ${parts.join(', ')}${fx.domesticReason ? ` (${fx.domesticReason})` : ''}`,
        }),
      );
    }
    if (fx.economicTradeOff) {
      items.push(h('li', { className: 'dip-warn', text: `◆ Ödün: ${fx.economicTradeOff}` }));
    }
    if (items.length === 0) {
      items.push(h('li', { className: 'hint', text: 'Belirgin üçüncü taraf krizi veya iç kamuoyu tepkisi beklenmiyor.' }));
    }

    riskPreviewHost.className = `dip-risk-preview is-${fx.riskLevel}`;
    riskPreviewHost.replaceChildren(
      h('div', { className: 'dip-risk-head' }, [
        h('strong', { text: `Yan Etki Önizlemesi · ${label}` }),
        h('span', { className: `mono ${riskCls}`, text: `Sermaye −${fx.capitalCost} · ${riskLabel}` }),
      ]),
      h('ul', { className: 'clean-list dip-risk-list' }, items),
    );
  }

  function signature(state: GameState, player: string, selectedId: string | null): string {
    const own = (k: string) => k.includes(player);
    const treaties = Object.entries(state.treaties)
      .filter(([k]) => own(k))
      .map(([k, t]) => `${k}@${t.since}`);
    const sanctions = Object.keys(state.sanctions).filter(own);
    const wars = Object.keys(state.wars).filter(own);
    const guarantees = Object.keys(state.guarantees ?? {}).filter(own);
    const envoys = (state.envoys ?? [])
      .filter((e) => e.from === player || e.to === player)
      .map((e) => `${e.from}>${e.to}:${e.mission}`);
    const blocs = Object.values(state.blocs ?? {})
      .map((b) => `${b.id}:${b.members.length}:${b.members.includes(player) ? 1 : 0}:${selectedId && b.members.includes(selectedId) ? 1 : 0}`)
      .sort();
    const inbox = (state.incomingProposals ?? []).map((p) => `${p.id}:${p.expiresDay}`);
    const vassals = vassalsOf(state, player)
      .map((v) => v.id)
      .join(',');
    const coal = coalitionAgainst(state, player)?.members.join(',') ?? '';
    const reps = (state.reparations ?? []).filter((r) => r.payer === player || r.receiver === player).length;
    const truce = selectedId ? truceUntil(state, player, selectedId) : 0;
    const canAid = (state.countries[player]?.treasury ?? 0) > 0;
    const cds = selectedId
      ? [
          state.cooldowns[`arms:${player}>${selectedId}`] ?? 0,
          state.cooldowns[`arms:${selectedId}>${player}`] ?? 0,
          state.cooldowns[`note:${player}>${selectedId}`] ?? 0,
          state.cooldowns[`ult:${player}>${selectedId}`] ?? 0,
          state.cooldowns[`techtx:${player}>${selectedId}`] ?? 0,
        ].join(':')
      : '';
    const me = state.countries[player];
    const geoStamp = me
      ? `${Math.floor(me.diplomaticCapital ?? 100)}:${Math.round(me.credibility ?? 75)}:${Math.round(me.blocLoyalty ?? 85)}:${state.difficulty ?? 'standard'}`
      : '';
    const secKeys = Object.keys(state.secondarySanctions ?? {}).filter(own).sort();
    return [
      selectedId,
      player,
      playerTab,
      otherTab,
      armsMode,
      newBlocKind,
      resultVersion,
      canAid,
      geoStamp,
      cds,
      vassals,
      coal,
      reps,
      truce,
      ...treaties.sort(),
      ...sanctions.sort(),
      ...wars.sort(),
      ...guarantees.sort(),
      ...envoys.sort(),
      ...blocs,
      ...inbox,
      ...secKeys,
    ].join(';');
  }

  function jumpButton(label: string, id: string): HTMLElement {
    const flag = createCountryFlag(id, { size: 'xs', name: label });
    if (!handlers.onJumpCountry) return h('span', { className: 'flag-inline-row' }, [flag, h('span', { text: label })]);
    const b = h('button', { className: 'link-inline flag-inline-row' }, [flag, h('span', { text: label })]);
    b.addEventListener('click', () => handlers.onJumpCountry?.(id));
    return b;
  }

  function renderFeedback(target: string | null): HTMLElement[] {
    const out: HTMLElement[] = [];
    if (notice && notice.target === target) {
      out.push(h('p', { className: `status-note ${notice.ok ? 'pos' : 'neg'}`, text: notice.text }));
    }
    if (result && result.target === target) {
      const r = result.value;
      out.push(
        h('div', { className: `proposal ${r.accepted ? 'pos' : 'neg'}` }, [
          h('strong', { text: `${result.title}: ${r.accepted ? 'Kabul edildi' : `Reddedildi (${formatScore(r.score)} / ${r.threshold})`}` }),
          h('ul', { className: 'clean-list' }, reasonItems(r.reasons)),
        ]),
      );
    }
    return out;
  }

  function renderProposalCards(state: GameState): HTMLElement[] {
    const list = state.incomingProposals ?? [];
    if (list.length === 0) return [];
    const name = (id: string) => state.countries[id]?.name ?? id;
    return list.map((p) => {
      const left = Math.max(1, p.expiresDay - state.day);
      const acceptBtn = button(
        'Kabul',
        () => {
          handlers.onRespondProposal?.(p.id, true);
          notice = { target: null, ok: true, text: `${name(p.from)} teklifi kabul edildi.` };
          resultVersion++;
          forceRerender();
        },
        'btn-xs btn-primary',
      );
      const rejectBtn = button(
        'Reddet',
        () => {
          handlers.onRespondProposal?.(p.id, false);
          notice = { target: null, ok: false, text: `${name(p.from)} teklifi reddedildi.` };
          resultVersion++;
          forceRerender();
        },
        'btn-xs btn-subtle',
      );
      return h('li', { className: 'dip-inbox-card' }, [
        h('div', { className: 'dip-inbox-head' }, [
          jumpButton(name(p.from), p.from),
          h('span', { className: 'hint mono', text: `${left} gün` }),
        ]),
        h('p', { className: 'dip-inbox-text', text: p.summary }),
        h('div', { className: 'dip-inbox-actions' }, [acceptBtn, rejectBtn]),
      ]);
    });
  }

  function renderPlayer(state: GameState, player: string): void {
    const name = (id: string) => state.countries[id]?.name ?? id;
    const inboxList = state.incomingProposals ?? [];
    const myEnvoys = envoysOf(state, player);
    const myBlocs = blocsOf(state, player);

    const navTabs: { id: PlayerSubTab; label: string }[] = [
      { id: 'overview', label: 'Genel' },
      { id: 'inbox', label: inboxList.length > 0 ? `Gelenler (${inboxList.length})` : 'Gelenler' },
      { id: 'blocs', label: `Bloklar (${Object.keys(state.blocs ?? {}).length})` },
      { id: 'envoys', label: `Elçiler (${myEnvoys.length}/${MAX_ENVOYS})` },
    ];
    const subNav = h(
      'div',
      { className: 'seg-group dip-subtabs' },
      navTabs.map((t) =>
        button(
          t.label,
          () => {
            playerTab = t.id;
            forceRerender();
          },
          `seg-btn ${playerTab === t.id ? 'active' : ''}`,
        ),
      ),
    );

    if (playerTab === 'inbox') {
      const cards = renderProposalCards(state);
      el.replaceChildren(
        subNav,
        h('h3', { text: `Gelen Diplomatik Teklifler (${inboxList.length})` }),
        cards.length > 0
          ? h('ul', { className: 'clean-list dip-inbox-list' }, cards)
          : h('p', { className: 'hint', text: 'Bekleyen teklif yok. Dost ülkeler ticaret, enerji, Ar-Ge veya blok daveti gönderdiğinde burada listelenir.' }),
        ...renderFeedback(null),
      );
      return;
    }

    if (playerTab === 'envoys') {
      const rows = myEnvoys.map((ev) =>
        h('li', { className: 'list-row' }, [
          h('span', {}, [
            jumpButton(name(ev.to), ev.to),
            h('span', {
              className: `hint ${ev.mission === 'improve' ? 'pos' : 'neg'}`,
              text: ev.mission === 'improve' ? ' · İlişki +0,35/gün' : ' · Baskı −0,30/gün',
            }),
          ]),
          button('Geri çağır', () => handlers.onRecallEnvoy?.(ev.to), 'btn-xs btn-subtle'),
        ]),
      );
      el.replaceChildren(
        subNav,
        h('h3', { text: `Aktif Elçilik Görevleri (${myEnvoys.length}/${MAX_ENVOYS})` }),
        h('p', { className: 'hint', text: 'Haritada bir ülke seçip elçi göndererek ikili ilişkileri kademeli olarak güçlendirebilir veya baskı uygulayabilirsin.' }),
        listOrNone(rows, 'Görevli elçi yok.'),
        ...renderFeedback(null),
      );
      return;
    }

    if (playerTab === 'blocs') {
      const allBlocs = Object.values(state.blocs ?? {}).sort((a, b) => {
        const aIn = a.members.includes(player) ? 1 : 0;
        const bIn = b.members.includes(player) ? 1 : 0;
        if (aIn !== bIn) return bIn - aIn;
        return b.members.length - a.members.length;
      });
      const blocCards = allBlocs.map((b) => {
        const liveMembers = b.members.filter((m) => Boolean(state.countries[m]));
        const totalGdp = liveMembers.reduce((s, m) => s + (state.countries[m]?.gdp ?? 0), 0);
        const totalStr = liveMembers.reduce((s, m) => s + (state.countries[m] ? strength(state.countries[m], state.customModels) : 0), 0);
        const isMember = b.members.includes(player);
        const ev = isMember ? null : evaluateJoinBloc(state, player, b.id);

        const actionBtn = isMember
          ? button('Ayrıl', () => handlers.onLeaveBloc?.(b.id), 'btn-xs btn-danger-subtle')
          : button(
              ev?.accepted ? 'Katıl' : ev?.blocked ? 'Engelli' : `Başvur (${formatScore(ev?.score ?? 0)}/${ev?.threshold ?? 25})`,
              () => {
                if (!handlers.onJoinBloc) return;
                result = { target: null, title: `${b.short} Üyeliği`, value: handlers.onJoinBloc(b.id) };
                notice = null;
                resultVersion++;
                forceRerender();
              },
              `btn-xs ${ev?.accepted ? 'btn-primary' : 'btn-subtle'}`,
            );
        if (!isMember && ev?.blocked) actionBtn.disabled = true;

        const memberLinks = liveMembers.slice(0, 8).map((m) => jumpButton(name(m), m));
        const memberLine = h('p', { className: 'hint dip-bloc-members' });
        memberLinks.forEach((lnk, idx) => {
          if (idx > 0) memberLine.append(document.createTextNode(' · '));
          memberLine.append(lnk);
        });
        if (liveMembers.length > 8) memberLine.append(document.createTextNode(` · +${liveMembers.length - 8} ülke`));

        return h('li', { className: `dip-bloc-card ${isMember ? 'is-member' : ''}` }, [
          h('div', { className: 'dip-bloc-head' }, [
            h('div', { className: 'dip-bloc-title-wrap' }, [
              createBlocEmblem(b.kind, 'md'),
              h('div', {}, [
                h('strong', { text: `${b.name}${isMember ? ' (Üyesin)' : ''}` }),
                h('p', {
                  className: 'hint mono dip-bloc-meta',
                  text: `${BLOC_KIND_LABELS[b.kind]} · ${liveMembers.length} üye · ${formatMoney(totalGdp)} · Güç ${formatInt(totalStr)}`,
                }),
              ]),
            ]),
            actionBtn,
          ]),
          h('p', { className: 'hint dip-bloc-desc', text: BLOC_KIND_SUMMARIES[b.kind] }),
          memberLine,
        ]);
      });

      // Yeni blok kurma bölümü
      const createErr = canCreateBloc(state, player);
      const nameInput = h('input', {
        className: 'dip-input',
        type: 'text',
        placeholder: 'Blok adı (ör. Akdeniz Birliği)',
        maxLength: 36,
      }) as HTMLInputElement;
      nameInput.value = newBlocName;
      nameInput.addEventListener('input', () => {
        newBlocName = nameInput.value;
      });
      const kindSeg = h(
        'div',
        { className: 'seg-group' },
        (['defense', 'economic', 'strategic'] as const).map((k) =>
          button(
            k === 'defense' ? 'Savunma' : k === 'economic' ? 'Ekonomik' : 'Stratejik',
            () => {
              newBlocKind = k;
              forceRerender();
            },
            `seg-btn ${newBlocKind === k ? 'active' : ''}`,
          ),
        ),
      );
      const createBtn = button(
        'Blok Kur',
        () => {
          if (!handlers.onCreateBloc) return;
          const res = handlers.onCreateBloc(newBlocName, newBlocKind);
          notice = { target: null, ok: res.ok, text: res.message };
          result = null;
          if (res.ok) newBlocName = '';
          resultVersion++;
          forceRerender();
        },
        'btn-primary btn-xs',
      );
      if (createErr) createBtn.disabled = true;

      el.replaceChildren(
        subNav,
        h('h3', { text: `Çok Taraflı Bloklar (${allBlocs.length})` }),
        blocCards.length > 0 ? h('ul', { className: 'clean-list dip-bloc-list' }, blocCards) : h('p', { className: 'hint', text: 'Aktif blok yok.' }),
        h('h3', { text: 'Yeni Bölgesel Blok Kur' }),
        h('div', { className: 'dip-create-bloc' }, [
          nameInput,
          h('div', { className: 'dip-create-row' }, [kindSeg, createBtn]),
          h('p', { className: 'hint', text: createErr ?? BLOC_KIND_SUMMARIES[newBlocKind] }),
        ]),
        ...renderFeedback(null),
      );
      return;
    }

    // playerTab === 'overview'
    const treaties = Object.values(state.treaties)
      .filter((t) => t.a === player || t.b === player)
      .map((t) => {
        const other = t.a === player ? t.b : t.a;
        const spec = TREATY_SPECS[t.type];
        return h('li', { className: 'list-row' }, [
          jumpButton(name(other), other),
          h('span', { className: 'hint', text: `${capitalize(spec.name)} · ${CATEGORY_LABEL[spec.category]}` }),
        ]);
      });
    const guarantees = Object.values(state.guarantees ?? {})
      .filter((g) => g.guarantor === player || g.target === player)
      .map((g) => {
        const other = g.guarantor === player ? g.target : g.guarantor;
        return h('li', { className: 'list-row' }, [
          jumpButton(name(other), other),
          h('span', { className: 'pos', text: g.guarantor === player ? 'Koruyorsun' : 'Seni koruyor' }),
        ]);
      });
    const sanctions = Object.values(state.sanctions)
      .filter((s) => s.by === player || s.target === player)
      .map((s) => {
        const other = s.by === player ? s.target : s.by;
        return h('li', { className: 'list-row' }, [
          jumpButton(name(other), other),
          h('span', { className: 'neg', text: s.by === player ? 'Uyguluyorsun' : 'Sana uygulanıyor' }),
        ]);
      });
    const vassals = vassalsOf(state, player).map((v) =>
      h('li', { className: 'list-row' }, [
        jumpButton(v.name, v.id),
        h('span', { className: 'pos', text: 'Uydu (%5 GSYİH haraç)' }),
      ]),
    );
    const coal = coalitionAgainst(state, player);
    const coalRows = coal
      ? coal.members.map((mid) =>
          h('li', { className: 'list-row' }, [
            jumpButton(name(mid), mid),
            h('span', { className: 'neg', text: 'Koalisyon üyesi' }),
          ]),
        )
      : [];
    const repRows = (state.reparations ?? [])
      .filter((r) => r.payer === player || r.receiver === player)
      .map((r) => {
        const other = r.payer === player ? r.receiver : r.payer;
        return h('li', { className: 'list-row' }, [
          jumpButton(name(other), other),
          h('span', { className: r.receiver === player ? 'pos' : 'neg', text: `${r.receiver === player ? 'Gelir' : 'Ödeme'} · ${formatDate(r.untilDay)}` }),
        ]);
      });
    const inboxCards = renderProposalCards(state);

    const me = state.countries[player];
    const diff = difficultyOf(state);
    const cap = Math.floor(me?.diplomaticCapital ?? 100);
    const cred = Math.round(me?.credibility ?? 75);
    const loyalty = Math.round(me?.blocLoyalty ?? 85);
    const myProfile = nationalInterestProfile(state, player);
    const balanceStrip = h('div', { className: 'dip-balance-box' }, [
      h('div', { className: 'dip-balance-row mono' }, [
        h('span', { className: cap < 18 ? 'neg' : '', text: `Sermaye ${cap}/100` }),
        h('span', { className: cred < 55 ? 'neg' : cred >= 85 ? 'pos' : '', text: `İtibar ${cred}/100` }),
        h('span', { className: loyalty < 40 ? 'neg' : '', text: `Blok Sadakati ${loyalty}/100` }),
      ]),
      h('p', {
        className: 'hint dip-target-meta',
        text: `${myProfile.axisLabel} · ${myProfile.energyLabel} · Zorluk: ${diff.label} · Bloklar: ${myBlocs.length > 0 ? myBlocs.map((b) => b.short).join(', ') : 'Yok'}`,
      }),
    ]);

    const activeSecondary = Object.values(state.secondarySanctions ?? {})
      .filter((s) => s.target === player && s.untilDay > state.day && state.countries[s.by])
      .map((s) =>
        h('li', { className: 'list-row' }, [
          h('span', {}, [
            jumpButton(name(s.by), s.by),
            h('span', { className: 'hint', text: ` (${name(s.partnerId)} anlaşması nedeniyle)` }),
          ]),
          h('span', { className: 'neg mono', text: formatDate(s.untilDay) }),
        ]),
      );

    el.replaceChildren(
      subNav,
      balanceStrip,
      ...(inboxCards.length > 0 ? [h('h3', { text: `Gelen Teklifler (${inboxCards.length})` }), h('ul', { className: 'clean-list dip-inbox-list' }, inboxCards)] : []),
      ...(activeSecondary.length > 0 ? [h('h3', { className: 'neg', text: `İkincil Yaptırımlar (${activeSecondary.length})` }), listOrNone(activeSecondary)] : []),
      ...(coalRows.length > 0 ? [h('h3', { className: 'neg', text: `Sana Karşı Koalisyon (${coalRows.length})` }), listOrNone(coalRows)] : []),
      ...(vassals.length > 0 ? [h('h3', { text: `Bağlı Devletler / Uydular (${vassals.length})` }), listOrNone(vassals)] : []),
      ...(repRows.length > 0 ? [h('h3', { text: `Savaş Tazminatları (${repRows.length})` }), listOrNone(repRows)] : []),
      h('h3', { text: `Aktif Anlaşmalar (${treaties.length})` }),
      listOrNone(treaties),
      ...(guarantees.length > 0 ? [h('h3', { text: `Bağımsızlık Garantileri (${guarantees.length})` }), listOrNone(guarantees)] : []),
      h('h3', { text: `Yaptırımlar (${sanctions.length})` }),
      listOrNone(sanctions),
      ...renderFeedback(null),
    );
  }

  function aidButton(state: GameState, player: string, target: string): HTMLButtonElement {
    const b = button('Mali yardım gönder', () => handlers.onAid(target));
    if ((state.countries[player]?.treasury ?? 0) <= 0) {
      b.disabled = true;
      b.title = 'Hazinen boş: yardım gönderilemez.';
    }
    return b;
  }

  function bindRiskInspect(elBtn: HTMLElement, state: GameState, player: string, target: string, kind: DiplomaticActionKind, label: string): void {
    const show = () => {
      inspectedAction = { kind, label };
      fillRiskPreview(state, player, target, kind, label);
    };
    elBtn.addEventListener('mouseenter', show);
    elBtn.addEventListener('focus', show);
  }

  function buildTreatyButtons(state: GameState, player: string, target: string, types: readonly TreatyType[], existing: TreatyType[]): HTMLElement[] {
    return types
      .filter((t) => !existing.includes(t))
      .map((t) => {
        const spec = TREATY_SPECS[t];
        const badge = h('span', { className: 'btn-hint' });
        previewNodes.push({ type: t, badge });
        const b = h('button', { className: 'action-row-btn', title: spec.summary }, [
          h('span', { text: `${spec.label} öner` }),
          badge,
        ]);
        bindRiskInspect(b, state, player, target, t, spec.label);
        b.addEventListener('click', () => {
          result = { target, title: capitalize(TREATY_NAMES[t]), value: handlers.onPropose(target, t) };
          notice = null;
          resultVersion++;
          if (last) update(last.state, last.selectedId);
        });
        return b;
      });
  }

  function renderOther(state: GameState, player: string, target: string): void {
    const me = state.countries[player];
    const them = state.countries[target];
    const existing = ALL_TREATY_TYPES.filter((t) => hasTreaty(state, player, target, t));
    const treatyItems = existing.map((t) => {
      const since = state.treaties[treatyKey(t, player, target)].since;
      return h('li', { className: 'list-row' }, [
        h('span', {}, [h('strong', { text: capitalize(TREATY_NAMES[t]) }), h('span', { className: 'hint', text: ` · ${formatDate(since)}` })]),
        button('İptal', () => handlers.onCancel(target, t), 'btn-xs btn-danger-subtle'),
      ]);
    });

    const status: HTMLElement[] = [];
    if (them?.overlordId === player) status.push(h('p', { className: 'status-note pos', text: 'Bağlı uydu devletin: yıllık %5 GSYİH haraç öder ve savaşlarında yanında yer alır.' }));
    else if (them?.overlordId && state.countries[them.overlordId]) {
      status.push(h('p', { className: 'status-note', text: `${state.countries[them.overlordId].name} ülkesine bağlı uydu devlet.` }));
    }
    const coalAgainstPlayer = coalitionAgainst(state, player);
    if (coalAgainstPlayer?.members.includes(target)) {
      status.push(h('p', { className: 'status-note neg', text: 'Sana karşı kurulan uluslararası koalisyonun üyesi.' }));
    }
    const truceDay = truceUntil(state, player, target);
    if (truceDay > state.day) {
      status.push(h('p', { className: 'status-note', text: `Aktif barış ateşkesi: ${formatDate(truceDay)} tarihine kadar savaş açılamaz.` }));
    }
    if (isGuaranteeing(state, player, target)) status.push(h('p', { className: 'status-note pos', text: 'Bu ülkenin bağımsızlığını garanti ediyorsun.' }));
    if (isGuaranteeing(state, target, player)) status.push(h('p', { className: 'status-note pos', text: 'Bu ülke senin bağımsızlığını garanti ediyor.' }));
    if (isSanctioning(state, player, target)) status.push(h('p', { className: 'status-note neg', text: 'Bu ülkeye yaptırım uyguluyorsun.' }));
    if (isSanctioning(state, target, player)) status.push(h('p', { className: 'status-note neg', text: 'Bu ülke sana yaptırım uyguluyor.' }));

    // Hedef ülkeye büyük güç yaptırımı varsa ikincil yaptırım uyarısı göster
    const tradeCheck = analyzeDiplomaticAction(state, player, target, 'trade');
    if (tradeCheck.secondarySanctioners.length > 0) {
      status.push(
        h('p', {
          className: 'status-note neg',
          text: `İkincil yaptırım uyarısı: ${tradeCheck.secondarySanctioners.map((s) => s.name).join(', ')} yaptırımı altında — ticaret/enerji/silah anlaşması yaptırım cezası tetikler.`,
        }),
      );
    }

    // İlişki göstergesi ve ulusal çıkar profili
    relationText = h('span', { className: 'mono' });
    relationFill = h('div', { className: 'rel-bar-fill' });
    const themBlocs = blocsOf(state, target);
    const themProfile = nationalInterestProfile(state, target);
    const metaInfoParts = [
      themProfile.axisLabel,
      themProfile.regimeLabel,
      themProfile.energyLabel,
      ...(themBlocs.length > 0 ? [`Blok: ${themBlocs.map((b) => b.short).join(', ')}`] : []),
    ];
    const exportLine = `İhracat: ${them.exports.map((r) => RESOURCE_LABELS[r]).join(', ')}`;
    const relationGauge = h('div', { className: 'rel-box' }, [
      h('div', { className: 'rel-head' }, [h('span', { text: 'İkili İlişki' }), relationText]),
      h('div', { className: 'rel-track' }, [h('div', { className: 'rel-zero' }), relationFill]),
      h('p', { className: 'hint dip-target-meta', text: metaInfoParts.join(' · ') }),
      h('p', { className: 'hint dip-target-meta', text: exportLine }),
    ]);

    // Elçi görevlendirme şeridi
    const activeEnvoy = (state.envoys ?? []).find((e) => e.from === player && e.to === target);
    const envoyCount = envoysOf(state, player).length;
    const envoyBar: HTMLElement[] = [];
    if (handlers.onSendEnvoy && handlers.onRecallEnvoy) {
      if (activeEnvoy) {
        envoyBar.push(
          h('div', { className: 'dip-envoy-bar' }, [
            h('span', {
              className: `hint ${activeEnvoy.mission === 'improve' ? 'pos' : 'neg'}`,
              text: activeEnvoy.mission === 'improve' ? 'Elçi görevde · İlişki +0,35/gün' : 'Elçi görevde · Baskı −0,30/gün',
            }),
            button('Elçiyi geri çağır', () => handlers.onRecallEnvoy?.(target), 'btn-xs btn-subtle'),
          ]),
        );
      } else {
        const improveBtn = button(
          `Elçi gönder (${envoyCount}/${MAX_ENVOYS})`,
          () => {
            const res = handlers.onSendEnvoy!(target, 'improve');
            notice = { target, ok: res.ok, text: res.message };
            result = null;
            resultVersion++;
            forceRerender();
          },
          'btn-xs',
        );
        const undermineBtn = button(
          'Baskı elçisi',
          () => {
            const res = handlers.onSendEnvoy!(target, 'undermine');
            notice = { target, ok: res.ok, text: res.message };
            result = null;
            resultVersion++;
            forceRerender();
          },
          'btn-xs btn-subtle',
        );
        if (envoyCount >= MAX_ENVOYS) {
          improveBtn.disabled = true;
          undermineBtn.disabled = true;
        }
        envoyBar.push(h('div', { className: 'dip-envoy-bar' }, [improveBtn, undermineBtn]));
      }
    }

    // Kategori alt sekmeleri
    const subNav = h(
      'div',
      { className: 'seg-group dip-subtabs' },
      (
        [
          ['all', 'Tümü'],
          ['economy', 'Ekonomi'],
          ['defense', 'Savunma'],
          ['science', 'Bilim'],
          ['pressure', 'Baskı'],
        ] as [OtherSubTab, string][]
      ).map(([id, label]) =>
        button(
          label,
          () => {
            otherTab = id;
            forceRerender();
          },
          `seg-btn ${otherTab === id ? 'active' : ''}`,
        ),
      ),
    );

    previewNodes = [];
    const sections: HTMLElement[] = [];

    // 1) Ekonomi & Ticaret
    if (otherTab === 'all' || otherTab === 'economy') {
      const econBtns = buildTreatyButtons(state, player, target, ECONOMY_TREATIES, existing);
      sections.push(
        h('h3', { text: 'Ekonomi ve Ticaret Anlaşmaları' }),
        ...(econBtns.length > 0 ? [h('div', { className: 'action-stack' }, econBtns)] : [h('p', { className: 'hint', text: 'Tüm ekonomi anlaşmaları imzalandı.' })]),
        h('div', { className: 'actions' }, [aidButton(state, player, target)]),
        ...((state.countries[player]?.treasury ?? 0) <= 0 ? [h('p', { className: 'hint', text: 'Hazinen boş: yardım gönderilemez.' })] : []),
      );
    }

    // 2) Savunma & Güvenlik + Silah Ticareti
    if (otherTab === 'all' || otherTab === 'defense') {
      const defBtns = buildTreatyButtons(state, player, target, DEFENSE_TREATIES, existing);
      const guaranteeing = isGuaranteeing(state, player, target);
      const guarBtn = handlers.onGuarantee
        ? button(
            guaranteeing ? 'Bağımsızlık garantisini kaldır' : 'Bağımsızlık garantisi ver',
            () => handlers.onGuarantee?.(target, !guaranteeing),
            guaranteeing ? 'btn-danger-subtle' : '',
          )
        : null;

      const buyTab = button(
        'Silah Satın Al',
        () => {
          armsMode = 'buy';
          forceRerender();
        },
        `seg-btn ${armsMode === 'buy' ? 'active' : ''}`,
      );
      const exportTab = button(
        'Silah İhraç Et',
        () => {
          armsMode = 'export';
          forceRerender();
        },
        `seg-btn ${armsMode === 'export' ? 'active' : ''}`,
      );
      const armsButtons = TRADABLE_UNITS.map((unitType) => {
        const pkg = ARMS_PACKAGES[unitType];
        const seller = armsMode === 'buy' ? them : me;
        const price = seller ? armsPackagePrice(seller, unitType, state.customModels) : 0;
        const ev = armsMode === 'buy' ? evaluateArmsBuy(state, player, target, unitType) : evaluateArmsExport(state, player, target, unitType);
        const statusText = ev.blocked ? 'Uygun değil' : ev.accepted ? `${formatMoney(price)} · Kabul` : `${formatMoney(price)} · Ret`;
        const b = h('button', { className: 'action-row-btn' }, [
          h('span', { text: pkg.label }),
          h('span', { className: `btn-hint ${ev.accepted ? 'pos' : 'neg'}`, text: statusText }),
        ]);
        b.title = ev.reasons.map((r) => r.label).join(' · ');
        b.addEventListener('click', () => {
          const res = armsMode === 'buy' ? handlers.onBuyArms(target, unitType) : handlers.onExportArms(target, unitType);
          result = {
            target,
            title: `${armsMode === 'buy' ? 'Silah Alımı' : 'Silah İhracatı'} (${UNITS[unitType].short})`,
            value: res,
          };
          notice = null;
          resultVersion++;
          if (last) update(last.state, last.selectedId);
        });
        return b;
      });

      sections.push(
        h('h3', { text: 'Savunma ve Güvenlik' }),
        ...(defBtns.length > 0 ? [h('div', { className: 'action-stack' }, defBtns)] : [h('p', { className: 'hint', text: 'Tüm savunma anlaşmaları aktif.' })]),
        ...(guarBtn ? [h('div', { className: 'actions' }, [guarBtn])] : []),
        h('h3', { text: 'Savunma Sanayii ve Silah Ticareti' }),
        h('div', { className: 'seg-group arms-seg' }, [buyTab, exportTab]),
        h('div', { className: 'action-stack' }, armsButtons),
      );
    }

    // 3) Bilim, Teknoloji & Bölgesel Bloklar
    if (otherTab === 'all' || otherTab === 'science') {
      const sciBtns = buildTreatyButtons(state, player, target, SCIENCE_TREATIES, existing);
      const sciExtras: HTMLElement[] = [];
      if (handlers.onTechTransfer) {
        const txEv = evaluateTechTransfer(state, player, target);
        const txHint = txEv.blocked
          ? txEv.reasons[0]?.label ?? 'Uygun değil'
          : txEv.accepted
            ? `${formatMoney(txEv.price)} · Kabul`
            : `${formatMoney(txEv.price)} · Ret`;
        const txBtn = h('button', { className: 'action-row-btn', title: 'Ortağın sahip olduğu teknolojiden %45 Ar-Ge ilerlemesi aktarır' }, [
          h('span', { text: txEv.techName ? `Teknoloji transferi (${txEv.techName})` : 'Teknoloji transferi iste' }),
          h('span', { className: `btn-hint ${txEv.accepted ? 'pos' : 'neg'}`, text: txHint }),
        ]);
        txBtn.addEventListener('click', () => {
          result = { target, title: 'Teknoloji Transferi', value: handlers.onTechTransfer!(target) };
          notice = null;
          resultVersion++;
          forceRerender();
        });
        sciExtras.push(txBtn);
      }

      const inviteBtns: HTMLElement[] = [];
      if (handlers.onInviteBloc) {
        const ledBlocs = Object.values(state.blocs ?? {}).filter((b) => b.leaderId === player && !b.members.includes(target));
        for (const b of ledBlocs) {
          const ev = evaluateInviteToBloc(state, player, target, b.id);
          const badge = badgeFromEval(ev);
          const invBtn = h('button', { className: 'action-row-btn' }, [
            h('span', { text: `${b.short} bloğuna davet et` }),
            h('span', { className: badge.cls, text: badge.text }),
          ]);
          invBtn.addEventListener('click', () => {
            result = { target, title: `${b.short} Daveti`, value: handlers.onInviteBloc!(target, b.id) };
            notice = null;
            resultVersion++;
            forceRerender();
          });
          inviteBtns.push(invBtn);
        }
      }

      sections.push(
        h('h3', { text: 'Bilim, Teknoloji ve Bloklar' }),
        h('div', { className: 'action-stack' }, [...sciBtns, ...sciExtras, ...inviteBtns]),
      );
    }

    // 4) Diplomatik Baskı, Nota ve Ültimatom
    if (otherTab === 'all' || otherTab === 'pressure') {
      const sanctioning = isSanctioning(state, player, target);
      const pressureBtns: HTMLElement[] = [
        button(sanctioning ? 'Yaptırımı kaldır' : 'Yaptırım uygula', () => handlers.onSanction(target, !sanctioning), sanctioning ? '' : 'btn-danger-subtle'),
      ];
      if (handlers.onDiplomaticNote) {
        const noteCd = (state.cooldowns[`note:${player}>${target}`] ?? 0) - state.day;
        const noteBtn = button(
          noteCd > 0 ? `Nota (${noteCd}g)` : 'Diplomatik nota ver',
          () => {
            const res = handlers.onDiplomaticNote!(target);
            notice = { target, ok: res.ok, text: res.message };
            result = null;
            resultVersion++;
            forceRerender();
          },
          'btn-subtle',
        );
        if (noteCd > 0) noteBtn.disabled = true;
        pressureBtns.push(noteBtn);
      }

      const ultButtons: HTMLElement[] = [];
      if (handlers.onUltimatum) {
        for (const demand of ULTIMATUM_DEMANDS) {
          const spec = ULTIMATUM_SPECS[demand];
          const ev = evaluateUltimatum(state, player, target, demand);
          const badge = badgeFromEval(ev);
          const b = h('button', { className: 'action-row-btn', title: `${spec.summary} · Tehdit +${spec.threatCost}` }, [
            h('span', { text: `Ültimatom: ${spec.label}` }),
            h('span', { className: badge.cls, text: badge.text }),
          ]);
          if (ev.blocked) b.disabled = true;
          b.addEventListener('click', () => {
            result = { target, title: `Ültimatom (${spec.label})`, value: handlers.onUltimatum!(target, demand) };
            notice = null;
            resultVersion++;
            forceRerender();
          });
          ultButtons.push(b);
        }
      }

      sections.push(
        h('h3', { text: 'Diplomatik Baskı ve Ültimatom' }),
        h('div', { className: 'actions' }, pressureBtns),
        ...(sanctioning ? [] : [(sanctionPreview = h('p', { className: 'hint sanction-preview', text: sanctionText(state, player, target) }))]),
        ...(ultButtons.length > 0 ? [h('div', { className: 'action-stack' }, ultButtons)] : []),
      );
    }

    riskPreviewHost = h('div', { className: 'dip-risk-preview' });
    const defaultKind: TreatyType =
      (!existing.includes('alliance') ? 'alliance' : !existing.includes('trade') ? 'trade' : ALL_TREATY_TYPES.find((t) => !existing.includes(t)) ?? 'trade');
    inspectedAction = { kind: defaultKind, label: TREATY_SPECS[defaultKind].label };

    el.replaceChildren(
      relationGauge,
      ...envoyBar,
      ...status,
      subNav,
      riskPreviewHost,
      h('h3', { text: 'Mevcut Anlaşmalar' }),
      listOrNone(treatyItems),
      ...sections,
      ...renderFeedback(target),
    );
    updateRelationGauge(state, player, target);
  }

  function update(state: GameState, selectedId: string | null): void {
    if (last?.selectedId !== selectedId) {
      result = null;
      notice = null;
      inspectedAction = null;
    }
    last = { state, selectedId };
    const player = state.playerId;
    if (!player) {
      el.replaceChildren();
      structure = '';
      return;
    }
    const isOther = Boolean(selectedId && selectedId !== player && state.countries[selectedId]);
    const sig = signature(state, player, selectedId);
    if (sig !== structure) {
      structure = sig;
      relationText = null;
      relationFill = null;
      riskPreviewHost = null;
      sanctionPreview = null;
      previewNodes = [];
      if (isOther) renderOther(state, player, selectedId!);
      else renderPlayer(state, player);
    } else if (isOther) {
      updateRelationGauge(state, player, selectedId!);
      if (sanctionPreview) sanctionPreview.textContent = sanctionText(state, player, selectedId!);
    }
  }

  return { el, update };
}
