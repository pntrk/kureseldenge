import { endSiege, isBroken } from '../siege';
import { zaman } from '../clock';
import { canOffer, isWeighty, mayApproach, offerClosed, offerSent } from './offerPace';
import { logForPlayer } from '../log';
import { strength } from '../military/forces';
import { addThreat, coalitionAgainst } from '../military/strategy';
import { TECH_IDS, TECHS, techCost } from '../tech/catalog';
import {
  clamp,
  type BlocKind,
  type Country,
  type DiplomaticBloc,
  type Envoy,
  type EnvoyMission,
  type GameState,
  type IncomingProposal,
  type Reason,
  type TechId,
  type TreatyType,
  type UltimatumDemand,
  type InitialBlocSeed,
} from '../types';
import { alliesIndex } from './effects';
import {
  adjustCredibility,
  applyDiplomaticRipples,
  canAffordCapital,
  difficultyOf,
  spendCapital,
  stepGeopoliticalBalance,
} from './geopolitics';
import { abandonNuclear, programKnown } from '../nuclear/program';
import { isArmed } from '../nuclear/shield';
import { adjustRelation, getRelation, guaranteeKey, hasTreaty, isGuaranteeing, isSanctioning, pairKey } from './relations';
import { evaluateProposal, grantTreatyDirect, liftSanction, TREATY_NAMES, TREATY_SPECS, type ProposalResult } from './treaties';
import { eachSeat, isHuman, needsConsent } from '../seats';
import { signPeace } from '../military/war';
import { lower, num, original, tx, upper } from '../../i18n';

export const MAX_ENVOYS = 3;
export const MAX_BLOCS_PER_COUNTRY = 2;
export const MAX_INCOMING_PROPOSALS = 2;
export const PROPOSAL_TTL_DAYS = 60;
const NOTE_COOLDOWN_DAYS = 90;
const ULTIMATUM_COOLDOWN_DAYS = 180;
const TECH_TRANSFER_COOLDOWN_DAYS = 180;

export const BLOC_KIND_LABELS: Record<BlocKind, string> = {
  defense: tx('Savunma Paktı'),
  economic: tx('Ekonomik Birlik'),
  strategic: tx('Stratejik İşbirliği'),
};

export const BLOC_KIND_SUMMARIES: Record<BlocKind, string> = {
  defense: tx('Üyelere saldırıda kolektif savunma çağrısı, +%4 keşif kalitesi ve +%4 cephe lojistiği'),
  economic: tx('Üyeler arası GSYİH payına göre ek büyüme (+%0,8) ve +%4 Ar-Ge hızı'),
  strategic: tx('Dengeli ekonomik büyüme (+%0,4), +%8 Ar-Ge hızı ve +12 diplomatik teklif uyumu'),
};

export const ULTIMATUM_SPECS: Record<
  UltimatumDemand,
  { id: UltimatumDemand; label: string; summary: string; baseDifficulty: number; threatCost: number }
> = {
  liftSanctions: {
    id: 'liftSanctions',
    label: tx('Yaptırımı Kaldır'),
    summary: tx('Hedefin sana uyguladığı yaptırımı derhal kaldırmasını talep eder'),
    baseDifficulty: 18,
    threatCost: 4,
  },
  openTrade: {
    id: 'openTrade',
    label: tx('Ticaret & Geçiş Zorla'),
    summary: tx('Tek taraflı güç baskısıyla ticaret ve askeri geçiş hakkı dayatır'),
    baseDifficulty: 28,
    threatCost: 8,
  },
  reparations: {
    id: 'reparations',
    label: tx('Ekonomik Haraç İste'),
    summary: tx('Hedef hazinesinin %15’ini ve 7 gün boyunca ekonomisinin %5’ini talep eder'),
    baseDifficulty: 45,
    threatCost: 14,
  },
  vassalize: {
    id: 'vassalize',
    label: tx('Boyun Eğ (Uydu Ol)'),
    summary: tx('Ezici askeri üstünlükle savaşsız uydu devlet olmasını dayatır'),
    baseDifficulty: 72,
    threatCost: 22,
  },
  endProgram: {
    id: 'endProgram',
    label: tx('Nükleer Programı Bırak'),
    summary: tx('Hedefin bilinen nükleer programını bırakmasını talep eder'),
    baseDifficulty: 45,
    threatCost: 5,
  },
};

/** Her ülkeye yöneltilebilen talepler; `endProgram` yalnız nükleer programı bilinen ülkeye. */
export const ULTIMATUM_DEMANDS: readonly UltimatumDemand[] = ['liftSanctions', 'openTrade', 'reparations', 'vassalize'];

const nameOf = (state: GameState, id: string) => state.countries[id]?.name ?? id;

// ---------------------------------------------------------------------------
// 1. Başlangıç Çok Taraflı Bölgesel Blokları
// ---------------------------------------------------------------------------

const INITIAL_BLOC_SEEDS: readonly InitialBlocSeed[] = [
  {
    id: 'bloc_nato',
    name: tx('Kuzey Atlantik İttifakı (NATO)'),
    short: 'NATO',
    kind: 'defense',
    leaderId: 'USA',
    members: ['USA', 'TUR', 'GBR', 'FRA', 'DEU', 'ITA', 'ESP', 'POL', 'CAN', 'GRC', 'NLD', 'BEL', 'NOR', 'DNK', 'ROU', 'BGR', 'CZE', 'HUN', 'PRT', 'FIN', 'SWE', 'SVK', 'SVN', 'HRV', 'ALB', 'MNE', 'MKD', 'LTU', 'LVA', 'EST', 'LUX', 'ISL'],
  },
  {
    id: 'bloc_eu',
    name: tx('Avrupa Birliği'),
    short: tx('AB'),
    kind: 'economic',
    leaderId: 'DEU',
    members: ['DEU', 'FRA', 'ITA', 'ESP', 'POL', 'NLD', 'BEL', 'SWE', 'AUT', 'GRC', 'PRT', 'CZE', 'ROU', 'HUN', 'FIN', 'DNK', 'IRL', 'BGR', 'HRV', 'SVK', 'SVN', 'LTU', 'LVA', 'EST', 'LUX', 'CYP', 'MLT'],
  },
  {
    id: 'bloc_ots',
    name: tx('Türk Devletleri Teşkilatı'),
    short: tx('TDT'),
    kind: 'strategic',
    leaderId: 'TUR',
    members: ['TUR', 'AZE', 'KAZ', 'UZB', 'KGZ', 'TKM'],
  },
  {
    id: 'bloc_sco',
    name: tx('Şanghay İşbirliği Örgütü'),
    short: tx('ŞİÖ'),
    kind: 'strategic',
    leaderId: 'CHN',
    members: ['CHN', 'RUS', 'IND', 'PAK', 'IRN', 'KAZ', 'UZB', 'KGZ', 'TJK', 'BLR'],
  },
  {
    id: 'bloc_gcc',
    name: tx('Körfez İşbirliği Konseyi'),
    short: tx('KİK'),
    kind: 'economic',
    leaderId: 'SAU',
    members: ['SAU', 'ARE', 'QAT', 'KWT', 'OMN', 'BHR'],
  },
  {
    id: 'bloc_asean',
    name: tx('Güneydoğu Asya Birliği (ASEAN)'),
    short: 'ASEAN',
    kind: 'economic',
    leaderId: 'IDN',
    members: ['IDN', 'THA', 'VNM', 'MYS', 'PHL', 'SGP', 'MMR', 'KHM', 'LAO', 'BRN', 'TLS'],
  },
];

/** Gerçek dünya haritasında en az 2 üyesi mevcut olan başlangıç bloklarını kurar. */
export const buildInitialBlocs = (countries: Record<string, Country>): Record<string, DiplomaticBloc> => buildBlocs(countries, INITIAL_BLOC_SEEDS);

export function buildBlocs(countries: Record<string, Country>, seeds: readonly InitialBlocSeed[]): Record<string, DiplomaticBloc> {
  const blocs: Record<string, DiplomaticBloc> = {};
  for (const seed of seeds) {
    const present = seed.members.filter((id) => Boolean(countries[id]));
    if (present.length < 3) continue; // Küçük sentetik test dünyalarını etkilemez
    const leaderId = countries[seed.leaderId] ? seed.leaderId : present[0];
    blocs[seed.id] = {
      id: seed.id,
      name: seed.name,
      short: seed.short,
      kind: seed.kind,
      leaderId,
      members: present,
      formedDay: 0,
    };
  }
  return blocs;
}

export function blocsOf(state: GameState, countryId: string): DiplomaticBloc[] {
  const out: DiplomaticBloc[] = [];
  for (const b of Object.values(state.blocs ?? {})) {
    if (b.members.includes(countryId)) out.push(b);
  }
  return out;
}

/** Saldırıya uğrayanın bloğundan savaşa giren en çok üye. */
export const BLOC_DEFENDERS = 4;

/** Aynı savunma ya da ekonomi bloğundalar; bu ortaklık birbirine savaş açmayı düşündürmez. Gevşek ortaklıklar sayılmaz. */
export function areBlocPartners(state: GameState, a: string, b: string): boolean {
  for (const id in state.blocs) {
    const { kind, members } = state.blocs[id];
    if ((kind === 'defense' || kind === 'economic') && members.includes(a) && members.includes(b)) return true;
  }
  return false;
}

/** Ülkeyi (koşula uyan) bloklardan çıkarır: lider ayrılırsa ilk üye devralır, iki üyenin altına düşen blok dağılır. */
export function withoutBlocMember(
  blocs: GameState['blocs'],
  countryId: string,
  where: (b: DiplomaticBloc) => boolean = () => true,
): GameState['blocs'] {
  const affected = Object.values(blocs ?? {}).filter((b) => b.members.includes(countryId) && where(b));
  if (affected.length === 0) return blocs;
  const out = { ...blocs };
  for (const b of affected) {
    const members = b.members.filter((m) => m !== countryId);
    if (members.length < 2) delete out[b.id];
    else out[b.id] = { ...b, leaderId: b.leaderId === countryId ? members[0] : b.leaderId, members };
  }
  return out;
}

export function defenseBlocAlliesOf(state: GameState, defenderId: string, attackerId?: string): string[] {
  const set = new Set<string>();
  for (const b of Object.values(state.blocs ?? {})) {
    if (b.kind !== 'defense' || !b.members.includes(defenderId)) continue;
    if (attackerId && b.members.includes(attackerId)) continue;
    for (const m of b.members) {
      if (m !== defenderId && m !== attackerId && state.countries[m]) set.add(m);
    }
  }
  return [...set];
}

export function evaluateJoinBloc(state: GameState, countryId: string, blocId: string): ProposalResult {
  const threshold = 25;
  const c = state.countries[countryId];
  const bloc = state.blocs?.[blocId];
  if (!c || !bloc) return { accepted: false, score: 0, threshold, blocked: true, reasons: [{ label: tx('Bilinmeyen blok'), amount: 0 }] };
  if (bloc.members.includes(countryId)) {
    return { accepted: false, score: 0, threshold, blocked: true, reasons: [{ label: tx('Zaten bu bloğun üyesisin'), amount: 0 }] };
  }
  if (blocsOf(state, countryId).length >= MAX_BLOCS_PER_COUNTRY) {
    return {
      accepted: false,
      score: 0,
      threshold,
      blocked: true,
      reasons: [{ label: tx`En fazla ${MAX_BLOCS_PER_COUNTRY} bloğa üye olunabilir`, amount: 0 }],
    };
  }

  const liveMembers = bloc.members.filter((m) => Boolean(state.countries[m]));
  const avgRel = liveMembers.length > 0 ? liveMembers.reduce((s, m) => s + getRelation(state, countryId, m), 0) / liveMembers.length : 0;
  const leaderRel = state.countries[bloc.leaderId] ? getRelation(state, countryId, bloc.leaderId) : avgRel;
  const reasons: Reason[] = [
    { label: tx('Üyelerle ortalama ilişki'), amount: Math.round(avgRel) },
    { label: tx`Lider ülke (${nameOf(state, bloc.leaderId)}) tutumu`, amount: Math.round(leaderRel * 0.4) },
  ];

  let blocked = false;
  const cap = canAffordCapital(state, countryId, 'joinBloc');
  if (!cap.ok) {
    blocked = true;
    reasons.push({ label: tx`Yetersiz diplomatik sermaye (${cap.have}/${cap.cost})`, amount: 0 });
  }
  const hasWarWithMember = liveMembers.some((m) => pairKey(countryId, m) in state.wars);
  if (hasWarWithMember) {
    blocked = true;
    reasons.push({ label: tx('Blok üyesiyle aktif savaşta'), amount: 0 });
  }
  if ((c.threat ?? 0) >= 45) {
    reasons.push({ label: tx('Yüksek uluslararası tehdit'), amount: -Math.round((c.threat - 30) * 1.1) });
  }
  if ((c.credibility ?? 75) < 60) {
    reasons.push({ label: tx('Düşük uluslararası itibar'), amount: Math.round(((c.credibility ?? 75) - 60) * 0.5) });
  }
  if (c.stability >= 65) reasons.push({ label: tx('İstikrarlı yönetim'), amount: 8 });
  if (bloc.kind === 'economic' && c.gdp >= 3e11) reasons.push({ label: tx('Güçlü ekonomik ölçek'), amount: 8 });

  const score = reasons.reduce((s, r) => s + r.amount, 0);
  return { accepted: !blocked && score >= threshold, score, threshold, reasons, ...(blocked ? { blocked } : {}) };
}

export function applyToJoinBloc(state: GameState, countryId: string, blocId: string): { state: GameState; result: ProposalResult } {
  const result = evaluateJoinBloc(state, countryId, blocId);
  if (!result.accepted) return { state, result };
  const bloc = state.blocs[blocId];
  const updated: DiplomaticBloc = { ...bloc, members: [...bloc.members, countryId] };
  let next: GameState = { ...state, blocs: { ...state.blocs, [blocId]: updated } };
  next = spendCapital(next, countryId, 'joinBloc');
  next = adjustRelation(next, countryId, bloc.leaderId, 8);
  next = logForPlayer(next, [countryId, bloc.leaderId], tx`${nameOf(state, countryId)}, ${bloc.name} bloğuna katıldı`);
  return { state: next, result };
}

export function leaveBloc(state: GameState, countryId: string, blocId: string): GameState {
  const bloc = state.blocs?.[blocId];
  if (!bloc || !bloc.members.includes(countryId)) return state;
  const remaining = bloc.members.filter((m) => m !== countryId && Boolean(state.countries[m]));
  const blocs = { ...state.blocs };
  if (remaining.length < 2) {
    delete blocs[blocId];
  } else {
    const leaderId = bloc.leaderId === countryId ? remaining[0] : bloc.leaderId;
    blocs[blocId] = { ...bloc, leaderId, members: remaining };
  }
  let next: GameState = { ...state, blocs };
  for (const m of remaining.slice(0, 6)) next = adjustRelation(next, countryId, m, -8);
  return logForPlayer(next, [countryId], tx`${bloc.name} üyeliğinden ayrıldın`);
}

export function canCreateBloc(state: GameState, founderId: string): string | null {
  const c = state.countries[founderId];
  if (!c) return tx('Bilinmeyen ülke');
  if (blocsOf(state, founderId).length >= MAX_BLOCS_PER_COUNTRY) {
    return tx`En fazla ${MAX_BLOCS_PER_COUNTRY} bloğa üye olabilirsin`;
  }
  if (c.gdp < 1.5e11) return tx('Birlik kurmak için ekonomin en az 50 olmalı');
  if (c.stability < 45) return tx('Yeni blok kurmak için istikrar en az 45 olmalı');
  const cap = canAffordCapital(state, founderId, 'createBloc');
  if (!cap.ok) return tx`Yetersiz diplomatik sermaye (${cap.have}/${cap.cost})`;
  return null;
}

export function createBloc(state: GameState, founderId: string, name: string, kind: BlocKind): { state: GameState; ok: boolean; message: string } {
  const err = canCreateBloc(state, founderId);
  if (err) return { state, ok: false, message: err };
  const cleanName = name.trim().slice(0, 36);
  if (cleanName.length < 3) return { state, ok: false, message: tx('Blok adı en az 3 karakter olmalı') };

  const id = `bloc_custom_${founderId}_${state.day}`;
  const words = cleanName.split(/\s+/).filter(Boolean);
  const short =
    words.length >= 2
      ? words
          .slice(0, 4)
          .map((w) => upper(w[0]))
          .join('')
      : upper(cleanName.slice(0, 5));

  // Kurucuyla yüksek ilişkili (≥35) müttefik veya uydulardan ilk kurucu ortaklar davet edilir
  const initialMembers = [founderId];
  for (const other of Object.values(state.countries)) {
    if (other.id === founderId || initialMembers.length >= 4) continue;
    if (blocsOf(state, other.id).length >= MAX_BLOCS_PER_COUNTRY) continue;
    if (other.overlordId === founderId || (hasTreaty(state, founderId, other.id, 'alliance') && getRelation(state, founderId, other.id) >= 35)) {
      initialMembers.push(other.id);
    }
  }

  const bloc: DiplomaticBloc = {
    id,
    name: cleanName,
    short,
    kind,
    leaderId: founderId,
    members: initialMembers,
    formedDay: state.day,
  };
  let next: GameState = { ...state, blocs: { ...(state.blocs ?? {}), [id]: bloc } };
  next = spendCapital(next, founderId, 'createBloc');
  next = logForPlayer(
    next,
    [founderId],
    tx`Yeni bölgesel blok kuruldu: ${cleanName} (${BLOC_KIND_LABELS[kind]}, ${initialMembers.length} kurucu üye)`,
  );
  return { state: next, ok: true, message: tx`${cleanName} kuruldu` };
}

export function evaluateInviteToBloc(state: GameState, leaderId: string, targetId: string, blocId: string): ProposalResult {
  const threshold = 30;
  const bloc = state.blocs?.[blocId];
  const target = state.countries[targetId];
  if (!bloc || !target || bloc.leaderId !== leaderId) {
    return { accepted: false, score: 0, threshold, blocked: true, reasons: [{ label: tx('Yalnızca blok lideri davet edebilir'), amount: 0 }] };
  }
  if (bloc.members.includes(targetId)) {
    return { accepted: false, score: 0, threshold, blocked: true, reasons: [{ label: tx('Zaten blok üyesi'), amount: 0 }] };
  }
  if (blocsOf(state, targetId).length >= MAX_BLOCS_PER_COUNTRY) {
    return { accepted: false, score: 0, threshold, blocked: true, reasons: [{ label: tx('Hedefin blok kotası dolu'), amount: 0 }] };
  }
  if (pairKey(leaderId, targetId) in state.wars || isSanctioning(state, leaderId, targetId) || isSanctioning(state, targetId, leaderId)) {
    return { accepted: false, score: 0, threshold, blocked: true, reasons: [{ label: tx('Savaş veya yaptırım engeli'), amount: 0 }] };
  }
  const cap = canAffordCapital(state, leaderId, 'inviteBloc');
  if (!cap.ok) {
    return { accepted: false, score: 0, threshold, blocked: true, reasons: [{ label: tx`Yetersiz diplomatik sermaye (${cap.have}/${cap.cost})`, amount: 0 }] };
  }
  const reasons: Reason[] = [{ label: tx('İlişki'), amount: Math.round(getRelation(state, leaderId, targetId)) }];
  if (hasTreaty(state, leaderId, targetId, 'alliance')) reasons.push({ label: tx('İttifak bağı'), amount: 15 });
  if (hasTreaty(state, leaderId, targetId, 'trade')) reasons.push({ label: tx('Ticaret ortağı'), amount: 8 });
  if (target.overlordId === leaderId) reasons.push({ label: tx('Bağlı uydu devlet'), amount: 50 });
  const score = reasons.reduce((s, r) => s + r.amount, 0);
  return { accepted: score >= threshold, score, threshold, reasons };
}

export function inviteToBloc(state: GameState, leaderId: string, targetId: string, blocId: string): { state: GameState; result: ProposalResult } {
  const result = evaluateInviteToBloc(state, leaderId, targetId, blocId);
  if (result.blocked || needsConsent(state, leaderId, targetId)) return { state, result }; // öteki oyuncu kendi koltuğundan yanıtlar
  const bloc = state.blocs[blocId];
  if (!result.accepted) {
    let next = spendCapital(state, leaderId, 'inviteBloc');
    next = adjustRelation(next, leaderId, targetId, -2);
    return { state: next, result };
  }
  const updated: DiplomaticBloc = { ...bloc, members: [...bloc.members, targetId] };
  let next: GameState = { ...state, blocs: { ...state.blocs, [blocId]: updated } };
  next = spendCapital(next, leaderId, 'inviteBloc');
  next = adjustRelation(next, leaderId, targetId, 10);
  next = logForPlayer(next, [leaderId, targetId], tx`${nameOf(state, targetId)}, ${bloc.name} bloğuna katıldı`);
  next = applyDiplomaticRipples(next, leaderId, targetId, 'inviteBloc');
  return { state: next, result };
}

// ---------------------------------------------------------------------------
// 2. Elçi Görevlendirme (Aktif İlişki Yönetimi)
// ---------------------------------------------------------------------------

export function envoysOf(state: GameState, from: string): Envoy[] {
  return (state.envoys ?? []).filter((e) => e.from === from && Boolean(state.countries[e.to]));
}

export function sendEnvoy(state: GameState, from: string, to: string, mission: EnvoyMission = 'improve'): { state: GameState; ok: boolean; message: string } {
  if (from === to || !state.countries[from] || !state.countries[to]) {
    return { state, ok: false, message: tx('Geçersiz hedef') };
  }
  if (pairKey(from, to) in state.wars) {
    return { state, ok: false, message: tx('Savaş hâlindeki ülkeye elçi gönderilemez') };
  }
  const existing = (state.envoys ?? []).find((e) => e.from === from && e.to === to);
  if (existing) {
    if (existing.mission === mission) return { state, ok: true, message: tx('Elçi zaten bu görevde') };
    const envoys = state.envoys.map((e) => (e.from === from && e.to === to ? { ...e, mission, since: state.day } : e));
    return { state: { ...state, envoys }, ok: true, message: tx('Elçi görevi güncellendi') };
  }
  if (envoysOf(state, from).length >= MAX_ENVOYS) {
    return { state, ok: false, message: tx`Tüm elçi yuvaları dolu (${MAX_ENVOYS}/${MAX_ENVOYS})` };
  }
  const cap = canAffordCapital(state, from, 'envoy');
  if (!cap.ok) {
    return { state, ok: false, message: tx`Yetersiz diplomatik sermaye (${cap.have}/${cap.cost})` };
  }
  let next: GameState = {
    ...state,
    envoys: [...(state.envoys ?? []), { from, to, mission, since: state.day }],
  };
  next = spendCapital(next, from, 'envoy');
  const label = mission === 'improve' ? tx('ilişki geliştirme') : tx('diplomatik baskı');
  return {
    state: logForPlayer(next, [from], tx`${nameOf(state, to)} başkentine ${label} elçisi görevlendirildi`),
    ok: true,
    message: tx('Elçi görevlendirildi'),
  };
}

export function recallEnvoy(state: GameState, from: string, to: string): GameState {
  if (!state.envoys?.some((e) => e.from === from && e.to === to)) return state;
  const envoys = state.envoys.filter((e) => !(e.from === from && e.to === to));
  return logForPlayer({ ...state, envoys }, [from], tx`${nameOf(state, to)} nezdindeki elçi geri çağrıldı`);
}

// ---------------------------------------------------------------------------
// 3. Bağımsızlık Garantisi
// ---------------------------------------------------------------------------

export function guaranteeIndependence(state: GameState, guarantor: string, target: string): GameState {
  if (guarantor === target || !state.countries[guarantor] || !state.countries[target]) return state;
  if (pairKey(guarantor, target) in state.wars || isGuaranteeing(state, guarantor, target)) return state;
  const cap = canAffordCapital(state, guarantor, 'guarantee');
  return cap.ok ? grantGuarantee(spendCapital(state, guarantor, 'guarantee'), guarantor, target) : state;
}

/** Garantiyi sermaye harcamadan yazar: istenen korumayı kabul etmek, öteki gelen teklifler gibi bedelsizdir. */
export function grantGuarantee(state: GameState, guarantor: string, target: string): GameState {
  const key = guaranteeKey(guarantor, target);
  const guarantees = { ...(state.guarantees ?? {}), [key]: { guarantor, target, since: state.day } };
  let next = adjustRelation({ ...state, guarantees }, guarantor, target, 12);
  next = logForPlayer(
    next,
    [guarantor, target],
    (me) => guarantor === me
      ? tx`${nameOf(state, target)} ülkesine bağımsızlık garantisi verdin`
      : tx`${nameOf(state, guarantor)} bağımsızlığını garanti altına aldı`,
  );
  next = applyDiplomaticRipples(next, guarantor, target, 'guarantee');
  return next;
}

export function revokeGuarantee(state: GameState, guarantor: string, target: string): GameState {
  if (!isGuaranteeing(state, guarantor, target)) return state;
  const guarantees = { ...state.guarantees };
  delete guarantees[guaranteeKey(guarantor, target)];
  let next = adjustRelation({ ...state, guarantees }, guarantor, target, -15);
  if (isHuman(state, guarantor)) {
    next = adjustCredibility(next, guarantor, Math.round(-6 * difficultyOf(state).credibilityPenaltyMult));
  }
  next = logForPlayer(next, [guarantor, target], tx`${nameOf(state, target)} bağımsızlık garantisi kaldırıldı`);
  return next;
}

// ---------------------------------------------------------------------------
// 4. Tek Seferlik Teknoloji Transferi (Bilim & Teknoloji Paylaşımı)
// ---------------------------------------------------------------------------

/**
 * Transferin hızlandıracağı araştırma: ortağın bildiği aktif Ar-Ge (%45); yoksa önkoşulu tamam yeni bir teknoloji
 * başlatılır (%45) ya da masa doluysa ortağın birikimi süren ilk araştırmaya yarar (%35).
 */
function techTransferTarget(buyer: Country, partner: Country): { techId: TechId; share: number } | null {
  const shared = buyer.research.find((r) => partner.techs.includes(r.techId));
  if (shared) return { techId: shared.techId, share: 0.45 };
  const fresh = TECH_IDS.find((id) => {
    const { prereq, anyOf, rival } = TECHS[id];
    if (rival && (buyer.techs.includes(rival) || buyer.research.some((r) => r.techId === rival))) return false;
    return partner.techs.includes(id) && !buyer.techs.includes(id) && (!prereq || buyer.techs.includes(prereq)) && (!anyOf || anyOf.some((t) => buyer.techs.includes(t)));
  });
  if (!fresh) return null;
  return buyer.research.length > 0 ? { techId: buyer.research[0].techId, share: 0.35 } : { techId: fresh, share: 0.45 };
}

export function evaluateTechTransfer(state: GameState, buyerId: string, partnerId: string): ProposalResult & { price: number; techName?: string } {
  const threshold = 35;
  const buyer = state.countries[buyerId];
  const partner = state.countries[partnerId];
  if (!buyer || !partner || buyerId === partnerId) {
    return { accepted: false, score: 0, threshold, blocked: true, price: 0, reasons: [{ label: tx('Geçersiz ülke'), amount: 0 }] };
  }
  const cdKey = `techtx:${buyerId}>${partnerId}`;
  if ((state.cooldowns[cdKey] ?? -1) > state.day) {
    return {
      accepted: false,
      score: 0,
      threshold,
      blocked: true,
      price: 0,
      reasons: [{ label: tx`Soğuma süresi (${zaman(state.cooldowns[cdKey] - state.day)})`, amount: 0 }],
    };
  }
  const missingTech = techTransferTarget(buyer, partner)?.techId;
  if (!missingTech) {
    return {
      accepted: false,
      score: 0,
      threshold,
      blocked: true,
      price: 0,
      reasons: [{ label: tx('Ortağın aktarabileceği ek teknolojisi yok'), amount: 0 }],
    };
  }
  const price = Math.max(2e8, Math.round(buyer.gdp * 0.012));
  const reasons: Reason[] = [{ label: tx('İlişki'), amount: Math.round(getRelation(state, buyerId, partnerId)) }];
  if (hasTreaty(state, buyerId, partnerId, 'researchPact')) reasons.push({ label: tx('Ar-Ge ortaklığı'), amount: 20 });
  if (hasTreaty(state, buyerId, partnerId, 'alliance')) reasons.push({ label: tx('Savunma ittifakı'), amount: 12 });
  if (isSanctioning(state, partnerId, buyerId) || isSanctioning(state, buyerId, partnerId)) {
    return {
      accepted: false,
      score: -100,
      threshold,
      blocked: true,
      price,
      techName: TECHS[missingTech].short,
      reasons: [{ label: tx('Yaptırım engeli'), amount: -100 }],
    };
  }
  let blocked = false;
  const cap = canAffordCapital(state, buyerId, 'techTransfer');
  if (!cap.ok) {
    blocked = true;
    reasons.push({ label: tx`Yetersiz diplomatik sermaye (${cap.have}/${cap.cost})`, amount: 0 });
  }
  if (buyer.treasury < price) {
    blocked = true;
    reasons.push({ label: tx('Hazine yetersiz'), amount: 0 });
  }
  const score = reasons.reduce((s, r) => s + r.amount, 0);
  return {
    accepted: !blocked && score >= threshold,
    score,
    threshold,
    reasons,
    price,
    techName: TECHS[missingTech].short,
    ...(blocked ? { blocked } : {}),
  };
}

export function requestTechTransfer(state: GameState, buyerId: string, partnerId: string): { state: GameState; result: ProposalResult } {
  const ev = evaluateTechTransfer(state, buyerId, partnerId);
  if (ev.blocked) return { state, result: ev };
  if (!ev.accepted) {
    return { state: adjustRelation(spendCapital(state, buyerId, 'techTransfer'), buyerId, partnerId, -2), result: ev };
  }
  const buyer = state.countries[buyerId];
  const partner = state.countries[partnerId];
  const gain = techTransferTarget(buyer, partner)!; // değerlendirme hedefsiz isteği zaten engeller
  const cost = techCost(buyer, gain.techId);
  const project = buyer.research.find((r) => r.techId === gain.techId) ?? { techId: gain.techId, progress: 0, cost };
  const boosted = { ...project, progress: project.progress + project.cost * gain.share };
  const done = boosted.progress >= boosted.cost;
  const active = buyer.research.some((r) => r.techId === gain.techId);
  const nextTechs = done ? [...buyer.techs, gain.techId] : buyer.techs;
  const nextResearch = done
    ? buyer.research.filter((r) => r.techId !== gain.techId)
    : active
      ? buyer.research.map((r) => (r.techId === gain.techId ? boosted : r))
      : [...buyer.research, boosted];
  const gainedName = TECHS[gain.techId].name;

  let next: GameState = {
    ...state,
    countries: {
      ...state.countries,
      [buyerId]: { ...buyer, treasury: buyer.treasury - ev.price, research: nextResearch, techs: nextTechs },
      [partnerId]: { ...partner, treasury: partner.treasury + ev.price },
    },
    cooldowns: { ...state.cooldowns, [`techtx:${buyerId}>${partnerId}`]: state.day + TECH_TRANSFER_COOLDOWN_DAYS },
  };
  next = spendCapital(next, buyerId, 'techTransfer');
  next = adjustRelation(next, buyerId, partnerId, 6);
  next = logForPlayer(next, [buyerId, partnerId], tx`${partner.name} ile teknoloji transferi yapıldı (${gainedName} hızlandı)`);
  return { state: next, result: ev };
}

// ---------------------------------------------------------------------------
// 5. Diplomatik Nota & Ültimatom Mekaniği
// ---------------------------------------------------------------------------

export function sendDiplomaticNote(state: GameState, from: string, target: string): { state: GameState; ok: boolean; message: string } {
  const cFrom = state.countries[from];
  const cTo = state.countries[target];
  if (!cFrom || !cTo || from === target) return { state, ok: false, message: tx('Geçersiz hedef') };
  const cdKey = `note:${from}>${target}`;
  if ((state.cooldowns[cdKey] ?? -1) > state.day) {
    return { state, ok: false, message: tx`Yeni nota için ${zaman(state.cooldowns[cdKey] - state.day)} bekle` };
  }
  const cap = canAffordCapital(state, from, 'note');
  if (!cap.ok) {
    return { state, ok: false, message: tx`Yetersiz diplomatik sermaye (${cap.have}/${cap.cost})` };
  }
  // Güçlü ülkenin diplomatik notası hedefin istikrarını ve halk desteğini sarsar
  const powerWeight = clamp(Math.log10(Math.max(cFrom.gdp, 1e9) / Math.max(cTo.gdp, 1e9)) + 1, 0.4, 2.2);
  const stabHit = Number((1.6 * powerWeight).toFixed(1));
  let next: GameState = {
    ...state,
    countries: {
      ...state.countries,
      [target]: {
        ...cTo,
        stability: clamp(cTo.stability - stabHit, 0, 100),
        support: clamp(cTo.support - stabHit * 1.1, 0, 100),
      },
    },
    cooldowns: { ...state.cooldowns, [cdKey]: state.day + NOTE_COOLDOWN_DAYS },
  };
  next = spendCapital(next, from, 'note');
  next = adjustRelation(next, from, target, -14);
  next = addThreat(next, from, 2, false);
  next = logForPlayer(
    next,
    [from, target],
    tx`${cTo.name} yönetimine sert diplomatik nota verildi (istikrar −${stabHit}, ilişki −14)`,
  );
  return { state: next, ok: true, message: tx`${cTo.name} ülkesine diplomatik nota iletildi` };
}

export function evaluateUltimatum(state: GameState, from: string, target: string, demand: UltimatumDemand): ProposalResult {
  const spec = ULTIMATUM_SPECS[demand];
  const threshold = spec.baseDifficulty;
  const cFrom = state.countries[from];
  const cTo = state.countries[target];
  if (!cFrom || !cTo || from === target) {
    return { accepted: false, score: 0, threshold, blocked: true, reasons: [{ label: tx('Geçersiz hedef'), amount: 0 }] };
  }
  if (pairKey(from, target) in state.wars) {
    return { accepted: false, score: 0, threshold, blocked: true, reasons: [{ label: tx('Zaten savaştasınız'), amount: 0 }] };
  }
  const cdKey = `ult:${from}>${target}`, broken = isBroken(state, from, target); // köşeye sıkışan ülkeye beklemeden ve bedelsiz şart konur
  if (!broken && (state.cooldowns[cdKey] ?? -1) > state.day) {
    return {
      accepted: false,
      score: 0,
      threshold,
      blocked: true,
      reasons: [{ label: tx`Ültimatom soğuması (${zaman(state.cooldowns[cdKey] - state.day)})`, amount: 0 }],
    };
  }
  const cap = canAffordCapital(state, from, 'ultimatum');
  if (!broken && !cap.ok) {
    return {
      accepted: false,
      score: 0,
      threshold,
      blocked: true,
      reasons: [{ label: tx`Yetersiz diplomatik sermaye (${cap.have}/${cap.cost})`, amount: 0 }],
    };
  }
  if (demand === 'liftSanctions' && !isSanctioning(state, target, from)) {
    return { accepted: false, score: 0, threshold, blocked: true, reasons: [{ label: tx('Bu ülke sana yaptırım uygulamıyor'), amount: 0 }] };
  }
  if (demand === 'vassalize' && (cTo.overlordId || cFrom.overlordId === target)) {
    const label =
      cTo.overlordId === from ? tx('Zaten uydu devletin') : cFrom.overlordId === target ? tx('Bağlı olduğun gücü uydu yapamazsın') : tx`Zaten ${nameOf(state, cTo.overlordId!)} uydusu`;
    return { accepted: false, score: 0, threshold, blocked: true, reasons: [{ label, amount: 0 }] };
  }

  if (demand === 'vassalize' && isArmed(state, target)) {
    return { accepted: false, score: 0, threshold, blocked: true, reasons: [{ label: tx('Nükleer güç uydu olmaz'), amount: 0 }] };
  }

  const program = state.nuclear?.programs[target];
  if (demand === 'endProgram' && !(isHuman(state, from) ? programKnown(state, target) : program?.known)) {
    return { accepted: false, score: 0, threshold, blocked: true, reasons: [{ label: tx('Bilinen bir programı yok'), amount: 0 }] };
  }

  const myStr = Math.max(1, strength(cFrom, state.customModels));
  const enAllies = (alliesIndex(state)[target] ?? [])
    .filter((a) => a !== from && state.countries[a])
    .reduce((s, a) => s + strength(state.countries[a], state.customModels) * 0.65, 0);
  const enStr = Math.max(1, strength(cTo, state.customModels) + enAllies);
  const ratio = myStr / enStr;

  const powerScore = Math.round(clamp((ratio - 1) * 26, -40, 85));
  const reasons: Reason[] = [{ label: tx`Askeri güç oranı (×${num(Number(ratio.toFixed(1)))})`, amount: powerScore }];

  if ((state.neighbors[from] ?? []).includes(target)) reasons.push({ label: tx('Doğrudan sınır baskısı'), amount: 12 });
  if (cTo.stability < 45) reasons.push({ label: tx('Hedefte iç istikrarsızlık'), amount: Math.round((45 - cTo.stability) * 0.5) });
  if ((cTo.warExhaustion ?? 0) >= 25) reasons.push({ label: tx('Hedefte savaş yorgunluğu'), amount: 12 });
  if (enAllies > myStr * 0.5) reasons.push({ label: tx('Hedefin güçlü müttefikleri'), amount: -25 });
  if (coalitionAgainst(state, from)) reasons.push({ label: tx('Sana karşı aktif koalisyon'), amount: -20 });
  if (demand === 'endProgram') reasons.push({ label: tx('Programın ilerlemesi'), amount: -Math.round(program!.progress * 30) });

  const g = state.siege?.gauge[target];
  if (g && g.by === from) reasons.push({ label: tx('Kuşatma'), amount: g.v >= 99.5 ? 200 : Math.round(0.6 * g.v) });

  const score = reasons.reduce((s, r) => s + r.amount, 0);
  return { accepted: score >= threshold, score, threshold, reasons };
}

export function sendUltimatum(
  state: GameState,
  from: string,
  target: string,
  demand: UltimatumDemand,
): { state: GameState; result: ProposalResult } {
  const result = evaluateUltimatum(state, from, target, demand);
  if (result.blocked) return { state, result };

  const spec = ULTIMATUM_SPECS[demand];
  let next: GameState = {
    ...state,
    cooldowns: { ...state.cooldowns, [`ult:${from}>${target}`]: state.day + ULTIMATUM_COOLDOWN_DAYS },
  };
  if (!isBroken(state, from, target)) next = spendCapital(next, from, 'ultimatum');
  next = adjustRelation(next, from, target, result.accepted ? -18 : -32);
  next = addThreat(next, from, result.accepted ? spec.threatCost : Math.ceil(spec.threatCost * 0.5), true);
  next = applyDiplomaticRipples(next, from, target, 'ultimatum');

  if (!result.accepted) {
    next = logForPlayer(
      next,
      [from, target],
      tx`${nameOf(state, target)}, "${spec.label}" ültimatomunu reddetti! İlişkiler sert gerildi`,
    );
    return { state: next, result };
  }

  if (demand === 'liftSanctions') {
    next = liftSanction(next, target, from);
    next = logForPlayer(next, [from, target], tx`${nameOf(state, target)} baskı altında yaptırımı kaldırdı`);
  } else if (demand === 'openTrade') {
    if (isSanctioning(next, target, from)) next = liftSanction(next, target, from);
    next = grantTreatyDirect(next, from, target, 'trade');
    next = grantTreatyDirect(next, from, target, 'militaryAccess');
    next = logForPlayer(next, [from, target], tx`${nameOf(state, target)} ültimatoma boyun eğdi: ticaret ve askeri geçiş açıldı`);
  } else if (demand === 'reparations') {
    const cFrom = next.countries[from];
    const cTo = next.countries[target];
    const lump = cTo.treasury * 0.15;
    next = {
      ...next,
      countries: {
        ...next.countries,
        [from]: { ...cFrom, treasury: cFrom.treasury + lump },
        [target]: { ...cTo, treasury: cTo.treasury - lump },
      },
      reparations: [
        ...(next.reparations ?? []),
        { id: `ult:${from}:${target}:${next.day}`, payer: target, receiver: from, share: 0.05, untilDay: next.day + 168 },
      ],
    };
    next = logForPlayer(next, [from, target], tx`${nameOf(state, target)} ültimatomu kabul etti: sezon sonuna kadar tazminat ödeyecek`);
  } else if (demand === 'endProgram') {
    next = abandonNuclear(next, target);
    next = logForPlayer(next, [from, target], tx`${nameOf(state, target)} ültimatomu kabul etti: nükleer programı bitti`);
  } else {
    const cTo = next.countries[target];
    next = {
      ...next,
      countries: { ...next.countries, [target]: { ...cTo, overlordId: from } },
    };
    next = grantTreatyDirect(next, from, target, 'alliance');
    next = grantTreatyDirect(next, from, target, 'trade');
    next = logForPlayer(next, [from, target], tx`${nameOf(state, target)} askeri baskıya boyun eğerek uydu devletin oldu!`);
  }
  if (demand !== 'liftSanctions' && demand !== 'openTrade') next = endSiege(next, target);
  return { state: next, result };
}

// ---------------------------------------------------------------------------
// 6. YZ Ülkelerinden Gelen Canlı Teklifler
// ---------------------------------------------------------------------------

/** Gelen teklif hâlâ imzalanabilir mi? İlişkinin soğuması değil, yalnızca yapısal engeller (savaş, yaptırım, kota, önkoşul) düşürür. */
export function proposalStillValid(state: GameState, p: IncomingProposal): boolean {
  const player = state.playerId;
  if (!player || !state.countries[player] || !state.countries[p.from] ) return false;
  if (p.kind === 'peace') return pairKey(p.from, player) in state.wars;
  if (pairKey(p.from, player) in state.wars) return false;
  if (p.kind === 'treaty') {
    return Boolean(p.treatyType) && !hasTreaty(state, p.from, player, p.treatyType!) && !evaluateProposal(state, p.from, player, p.treatyType!).blocked;
  }
  if (p.kind === 'blocInvite') {
    const bloc = p.blocId ? state.blocs?.[p.blocId] : undefined;
    return Boolean(bloc) && !bloc!.members.includes(player) && blocsOf(state, player).length < MAX_BLOCS_PER_COUNTRY;
  }
  return p.kind === 'protect' ? !isGuaranteeing(state, player, p.from) : !isGuaranteeing(state, p.from, player);
}

export function expireIncomingProposals(state: GameState): GameState {
  const list = state.incomingProposals;
  if (!list || list.length === 0) return state;
  const kept = list.filter((p) => p.expiresDay > state.day && proposalStillValid(state, p));
  if (kept.length === list.length) return state;
  let next: GameState = { ...state, incomingProposals: kept };
  for (const p of list) if (p.expiresDay <= state.day) next = offerClosed(next, p, 'lapsed');
  return next;
}

export function enqueueIncomingProposal(state: GameState, proposal: IncomingProposal): GameState {
  const cur = state.incomingProposals ?? [];
  if (proposal.kind !== 'peace' && cur.filter((p) => p.kind !== 'peace').length >= MAX_INCOMING_PROPOSALS) return state;
  if (cur.some((p) => p.from === proposal.from && p.kind === proposal.kind && p.treatyType === proposal.treatyType && p.blocId === proposal.blocId)) {
    return state;
  }
  let next: GameState = offerSent({ ...state, incomingProposals: [...cur, proposal] }, proposal);
  const aim = state.ambitions?.active[proposal.from];
  if (proposal.against && aim?.target === proposal.against) next = { ...next, ambitions: { ...next.ambitions!, active: { ...next.ambitions!.active, [proposal.from]: { ...aim, ...(next.seats ? { knownTo: [...new Set([...(aim.knownTo ?? []), next.playerId!])] } : { known: true }) } } } }; // nedenini söyleyen niyetini de açar
  next = logForPlayer(next, [state.playerId ?? ''], tx`Yeni diplomatik teklif: ${nameOf(state, proposal.from)} — ${proposal.summary}`);
  return next;
}

export function respondToProposal(state: GameState, proposalId: string, accept: boolean): GameState {
  const prop = state.incomingProposals?.find((p) => p.id === proposalId);
  const next = answerProposal(state, proposalId, accept);
  // Teklifi bir oyuncu gönderdiyse yanıtı kendi günlüğünde görür; barışı iki tarafa da imza bildirir
  if (!prop || !state.playerId || !state.seats?.[prop.from] || (accept && prop.kind === 'peace')) return next;
  const name = nameOf(state, state.playerId);
  const text = !accept ? tx`${name} teklifini reddetti (${prop.summary})` : proposalStillValid(state, prop) ? tx`${name} teklifini kabul etti (${prop.summary})` : tx`${name} için teklifin artık geçerli değildi (${prop.summary})`;
  return logForPlayer(next, [prop.from], text);
}

function answerProposal(state: GameState, proposalId: string, accept: boolean): GameState {
  const player = state.playerId;
  if (!player) return state;
  const list = state.incomingProposals ?? [];
  const prop = list.find((p) => p.id === proposalId);
  if (!prop) return state;

  let next = offerClosed({ ...state, incomingProposals: list.filter((p) => p.id !== proposalId) }, prop, accept ? 'accepted' : 'refused');
  if (!state.countries[prop.from]) return next;

  if (!accept) {
    if (hasTreaty(state, player, prop.from, 'alliance') && prop.kind === 'protect') {
      next = adjustRelation(next, player, prop.from, -2);
    }
    return logForPlayer(next, [player], tx`${nameOf(state, prop.from)} teklifini reddettin (${prop.summary})`);
  }

  if (!proposalStillValid(state, prop)) {
    return logForPlayer(next, [player], tx`${nameOf(state, prop.from)} teklifi artık geçerli değil (${prop.summary})`);
  }

  if (prop.kind === 'treaty' && prop.treatyType) {
    next = grantTreatyDirect(next, player, prop.from, prop.treatyType);
    next = adjustRelation(next, player, prop.from, 10);
    next = logForPlayer(next, [player], tx`${nameOf(state, prop.from)} ile ${TREATY_NAMES[prop.treatyType]} imzalandı`);
    return applyDiplomaticRipples(next, player, prop.from, prop.treatyType);
  }
  if (prop.kind === 'blocInvite' && prop.blocId && next.blocs?.[prop.blocId]) {
    const bloc = next.blocs[prop.blocId];
    if (!bloc.members.includes(player) && blocsOf(next, player).length < MAX_BLOCS_PER_COUNTRY) {
      next = {
        ...next,
        blocs: { ...next.blocs, [prop.blocId]: { ...bloc, members: [...bloc.members, player] } },
      };
      next = adjustRelation(next, player, bloc.leaderId, 10);
      return logForPlayer(next, [player], tx`${bloc.name} davetini kabul ettin`);
    }
  }
  if (prop.kind === 'peace') return signPeace(next, prop.from, player);
  if (prop.kind === 'protect') return grantGuarantee(next, player, prop.from);
  if (prop.kind === 'guarantee') {
    return guaranteeIndependence(next, prop.from, player);
  }
  return next;
}

/** Günlük bakım: ölen ülkelerin elçilerini, garantilerini, blok üyeliklerini ve süresi dolan teklifleri temizler. */
export function stepDiplomacyMaintenance(state: GameState): GameState {
  let next = eachSeat(state, expireIncomingProposals);

  // Tehdit ≥ 65 olan ülkeler ekonomik/stratejik bloklardan ihraç edilir (her 30 günde bir)
  if (next.day > 0 && next.day % 30 === 0 && next.blocs) {
    let blocsChanged = false;
    const blocs = { ...next.blocs };
    const expelledLogs: { id: string; blocName: string }[] = [];
    for (const [bid, bloc] of Object.entries(blocs)) {
      const filtered = bloc.members.filter((m) => {
        const c = next.countries[m];
        if (!c) return false;
        if ((c.threat ?? 0) >= 65 && m !== bloc.leaderId) {
          expelledLogs.push({ id: m, blocName: bloc.name });
          return false;
        }
        return true;
      });
      if (filtered.length !== bloc.members.length) {
        blocsChanged = true;
        if (filtered.length < 2) delete blocs[bid];
        else blocs[bid] = { ...bloc, leaderId: filtered.includes(bloc.leaderId) ? bloc.leaderId : filtered[0], members: filtered };
      }
    }
    if (blocsChanged) {
      next = { ...next, blocs };
      for (const e of expelledLogs) {
        next = logForPlayer(next, [e.id], tx`Yüksek uluslararası tehdit nedeniyle ${e.blocName} üyeliğinden çıkarıldın!`);
      }
    }
  }

  // Savaş çıkan çiftlerin elçilerini temizle
  if (next.envoys && next.envoys.length > 0) {
    const valid = next.envoys.filter((e) => Boolean(next.countries[e.from]) && Boolean(next.countries[e.to]) && !(pairKey(e.from, e.to) in next.wars));
    if (valid.length !== next.envoys.length) next = { ...next, envoys: valid };
  }

  return stepGeopoliticalBalance(next);
}

/** İki ülke arasında YZ tarafından önerilebilecek en cazip yeni anlaşmayı seçer (yoksa null). */
export function pickIncomingOfferForPlayer(state: GameState, aiId: string): IncomingProposal | null {
  const player = state.playerId;
  if (!player || aiId === player || !state.countries[aiId] || !state.countries[player]) return null;
  if (pairKey(aiId, player) in state.wars) return null;
  if (isSanctioning(state, aiId, player) || isSanctioning(state, player, aiId)) return null;
  const routine = mayApproach(state, aiId, false) && isWeighty(state, aiId);
  if (!routine && !mayApproach(state, aiId, true)) return null;
  if ((state.incomingProposals?.filter((p) => p.kind !== 'peace').length ?? 0) >= MAX_INCOMING_PROPOSALS) return null;

  const rel = getRelation(state, aiId, player);
  const isNeighbor = (state.neighbors[player] ?? []).includes(aiId);
  const hasTradeTie = hasTreaty(state, aiId, player, 'trade') || hasTreaty(state, aiId, player, 'energyPact');

  // Çevrelemek istediği rakip oyuncunun da sevmediği biriyse stratejik ortaklık arar
  const aim = state.ambitions?.active[aiId];
  const common = aim?.kind === 'contain' && aim.target && state.countries[aim.target] && getRelation(state, player, aim.target) < 0 ? aim.target : null;

  // Gerçek çıkar yoksa sıradan teklif gönderme: komşu/ticaret bağı veya ortak rakip yoksa ilişki en az +22 olmalı
  const minRel = common ? 10 : isNeighbor || hasTradeTie ? 15 : 22;
  if (rel < minRel) return null;

  // 1) Blok lideriyse ve oyuncu uygunsa blok daveti
  for (const bloc of Object.values(state.blocs ?? {})) {
    if (bloc.leaderId !== aiId || bloc.members.includes(player)) continue;
    if (canOffer(state, { from: aiId, kind: 'blocInvite', blocId: bloc.id }) && evaluateJoinBloc(state, player, bloc.id).accepted) {
      return {
        id: `prop:${aiId}:bloc:${bloc.id}:${state.day}`,
        from: aiId,
        kind: 'blocInvite',
        blocId: bloc.id,
        createdDay: state.day,
        expiresDay: state.day + PROPOSAL_TTL_DAYS,
        summary: tx`${bloc.name} üyelik daveti (ortak bölgesel çıkar)`,
      };
    }
  }

  // 2) Uygun ve her iki taraf için belirgin ortak çıkar sağlayan ilk anlaşma türü
  const usual: TreatyType[] = ['energyPact', 'researchPact', 'customsUnion', 'investment', 'trade', 'alliance', 'intelSharing'];
  const priority = [...(common ? ['alliance' as const] : []), ...(routine ? usual : [])];
  for (const t of priority) {
    const against = common && t === 'alliance' ? { against: common } : {};
    if (!canOffer(state, { from: aiId, kind: 'treaty', treatyType: t, ...against })) continue;
    if (hasTreaty(state, aiId, player, t)) continue;
    const ev = proposeTreatyCheck(state, aiId, player, t);
    if (ev.accepted && ev.score >= ev.threshold + 14) {
      const topReason = ev.reasons
        .filter((r) => r.amount > 0 && original(r.label) !== 'İlişki')
        .sort((a, b) => b.amount - a.amount)[0];
      const reasonSuffix = topReason ? ` (${lower(topReason.label)})` : '';
      return {
        id: `prop:${aiId}:${t}:${state.day}`,
        from: aiId,
        kind: 'treaty',
        treatyType: t,
        createdDay: state.day,
        expiresDay: state.day + PROPOSAL_TTL_DAYS,
        ...against,
        summary:
          common && t === 'alliance'
            ? tx`${nameOf(state, common)} tehdidine karşı ittifak teklifi`
            : tx`${TREATY_SPECS[t].label} teklifi${reasonSuffix}`,
      };
    }
  }
  return null;
}

function proposeTreatyCheck(state: GameState, from: string, to: string, type: TreatyType): ProposalResult {
  return evaluateProposal(state, from, to, type);
}
