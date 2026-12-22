import { BLOC_KIND_SUMMARIES, blocsOf, envoysOf, MAX_ENVOYS } from '../sim/diplomacy/actions';
import { analyzeDiplomaticAction } from '../sim/diplomacy/geopolitics';
import { ALL_TREATY_TYPES, TREATY_SPECS } from '../sim/diplomacy/treaties';
import { coalitionAgainst, vassalsOf } from '../sim/military/strategy';
import type { DiplomaticBloc, Envoy, GameState, IncomingProposal } from '../sim/types';
import { isSafeOffer } from './actionCards';
import type { IconId } from './indicators';
import { TREATY_TILES } from './tiles';

export interface Deal {
  id: string;
  icon: IconId;
  label: string;
  tone: 'good' | 'bad' | 'plain';
  countries: string[];
}

export interface Dealings {
  offers: IncomingProposal[];
  envoys: Envoy[];
  slots: number;
  loyalty: number;
  blocs: DiplomaticBloc[];
  deals: Deal[];
  alarms: { id: string; label: string; countries: string[] }[];
}

/** Oyuncunun kendi diplomasisi: gelen teklifler, elçiler, bloklar ve türüne göre toplanmış anlaşmalar. */
export function dealingsOf(state: GameState): Dealings {
  const me = state.playerId!;
  /** Yaşayan ülkeler, her biri bir kez. */
  const live = (ids: string[]) => [...new Set(ids)].filter((id) => id in state.countries);
  const treaties = Object.values(state.treaties).filter((t) => t.a === me || t.b === me);
  const guarantees = Object.values(state.guarantees ?? {});
  const reparations = state.reparations ?? [];
  const sanctions = Object.values(state.sanctions);

  const deals: Deal[] = [
    ...ALL_TREATY_TYPES.map((type): Deal => ({ id: type, ...TREATY_TILES[type], tone: 'plain', countries: live(treaties.filter((t) => t.type === type).map((t) => (t.a === me ? t.b : t.a))) })),
    { id: 'protects', icon: 'guarantee', label: 'Koruduğun', tone: 'plain', countries: live(guarantees.filter((g) => g.guarantor === me).map((g) => g.target)) },
    { id: 'protected', icon: 'guarantee', label: 'Seni koruyan', tone: 'good', countries: live(guarantees.filter((g) => g.target === me).map((g) => g.guarantor)) },
    { id: 'vassals', icon: 'vassal', label: 'Uydular', tone: 'good', countries: vassalsOf(state, me).map((c) => c.id) },
    { id: 'reparationsIn', icon: 'money', label: 'Tazminat geliri', tone: 'good', countries: live(reparations.filter((r) => r.receiver === me).map((r) => r.payer)) },
    { id: 'reparationsOut', icon: 'money', label: 'Tazminat borcu', tone: 'bad', countries: live(reparations.filter((r) => r.payer === me).map((r) => r.receiver)) },
    { id: 'sanctions', icon: 'sanction', label: 'Yaptırımlar', tone: 'bad', countries: live(sanctions.filter((s) => s.by === me || s.target === me).map((s) => (s.by === me ? s.target : s.by))) },
  ];
  const secondary = Object.values(state.secondarySanctions ?? {}).filter((s) => s.target === me && s.untilDay > state.day);

  return {
    offers: (state.incomingProposals ?? []).filter((p) => p.from in state.countries),
    envoys: envoysOf(state, me).filter((e) => e.to in state.countries),
    slots: MAX_ENVOYS,
    loyalty: Math.round(state.countries[me]?.blocLoyalty ?? 85),
    blocs: blocsOf(state, me),
    deals: deals.filter((d) => d.countries.length > 0),
    alarms: [
      { id: 'coalition', label: 'Koalisyon', countries: coalitionAgainst(state, me)?.members ?? [] },
      { id: 'secondary', label: 'İkincil yaptırım', countries: live(secondary.map((s) => s.by)) },
    ].filter((a) => a.countries.length > 0),
  };
}

/** Kabulden önce okunması gereken yükümlülük ve tepkiler; teklif düşünmeden kabul edilebiliyorsa boş. */
export function offerRisk(state: GameState, p: IncomingProposal): string {
  if (p.kind === 'blocInvite') {
    const bloc = state.blocs?.[p.blocId ?? ''];
    return bloc ? BLOC_KIND_SUMMARIES[bloc.kind] : 'Bu blok dağıldı';
  }
  if (p.kind === 'protect') return 'Saldırıya uğrarsa yanında savaşa girersin; onu tehdit eden ülkeyle aran bozulur';
  if (p.kind !== 'treaty' || isSafeOffer(state, p)) return '';
  const fx = analyzeDiplomaticAction(state, state.playerId!, p.from, p.treatyType!);
  const support = Math.round(fx.domesticSupportDelta);
  const risks = [...(fx.economicTradeOff ? [fx.economicTradeOff] : []), ...fx.reactions.map((r) => r.label), ...(support < 0 ? [`Halk desteği −${-support}`] : [])];
  return risks.length > 0 ? risks.join(' · ') : TREATY_SPECS[p.treatyType!].summary;
}
