import { logForPlayer } from '../log';
import { buildDiplomacyIndex, MAX_TRADE_PARTNERS } from './effects';
import type { GameState, Reason, TreatyType } from '../types';
import { adjustRelation, getRelation, hasTreaty, isSanctioning, pairKey, sanctionKey, treatyKey } from './relations';

export interface ProposalResult {
  accepted: boolean;
  score: number; // reasons toplamı
  threshold: number;
  reasons: Reason[];
  blocked?: boolean; // yapısal engel (yaptırım, ortak sınırı): ilişkiyle ilgisi yok, ret cezası verilmez
}

export const THRESHOLDS: Record<TreatyType, number> = { trade: 0, nonAggression: 10, alliance: 40 };

export const TREATY_NAMES: Record<TreatyType, string> = {
  trade: 'ticaret anlaşması',
  nonAggression: 'saldırmazlık paktı',
  alliance: 'ittifak',
};

const RELATION_ON_ACCEPT = 10;
const RELATION_ON_REJECT = -2;
const RELATION_ON_CANCEL = -20;
const RELATION_ON_SANCTION = -30;
const RELATION_ON_LIFT = 10;
const MAX_AID_RELATION = 30;
const AID_RELATION_FACTOR = 1000; // ilişki artışı = 1000 × yardım / alıcı GSYİH

function invalidReason(state: GameState, from: string, to: string, type: TreatyType): string | null {
  if (from === to) return 'Kendine teklif yapılamaz';
  if (!state.countries[from] || !state.countries[to]) return 'Bilinmeyen ülke';
  if (pairKey(from, to) in state.wars) return 'Savaştasınız';
  if (hasTreaty(state, from, to, type)) return 'Bu anlaşma zaten var';
  return null;
}

export function evaluateProposal(state: GameState, from: string, to: string, type: TreatyType): ProposalResult {
  const threshold = THRESHOLDS[type];
  const invalid = invalidReason(state, from, to, type);
  if (invalid) return { accepted: false, score: 0, threshold, reasons: [{ label: invalid, amount: 0 }] };

  const reasons: Reason[] = [{ label: 'İlişki', amount: getRelation(state, from, to) }];
  if (isSanctioning(state, from, to)) reasons.push({ label: 'Yaptırım uyguluyorsun', amount: -100 });
  if (isSanctioning(state, to, from)) reasons.push({ label: 'Sana yaptırım uyguluyor', amount: -100 });
  if (type === 'alliance' && hasTreaty(state, from, to, 'nonAggression')) reasons.push({ label: 'Saldırmazlık paktı var', amount: 10 });
  if (type !== 'trade' && hasTreaty(state, from, to, 'trade')) reasons.push({ label: 'Ticaret ortağı', amount: 5 });
  // Yaptırım varken ticaret ve ittifak puandan bağımsız olarak imkânsızdır (ilişki 100 olsa bile).
  let blocked = false;
  if (type !== 'nonAggression' && (isSanctioning(state, from, to) || isSanctioning(state, to, from))) {
    blocked = true;
    reasons.push({ label: 'Yaptırım varken anlaşma yapılamaz', amount: 0 });
  }
  if (type === 'trade') {
    const counts = buildDiplomacyIndex(state).tradeCount;
    for (const id of [to, from]) {
      if ((counts[id] ?? 0) < MAX_TRADE_PARTNERS) continue;
      blocked = true;
      reasons.push({ label: `Ticaret ortağı sınırı: ${state.countries[id].name} (${MAX_TRADE_PARTNERS}/${MAX_TRADE_PARTNERS})`, amount: 0 });
    }
  }
  const score = reasons.reduce((s, r) => s + r.amount, 0);
  return { accepted: !blocked && score >= threshold, score, threshold, reasons, ...(blocked ? { blocked } : {}) };
}

const nameOf = (state: GameState, id: string) => state.countries[id]?.name ?? id;

export function proposeTreaty(state: GameState, from: string, to: string, type: TreatyType): { state: GameState; result: ProposalResult } {
  const result = evaluateProposal(state, from, to, type);
  if (invalidReason(state, from, to, type) || result.blocked) return { state, result };

  const other = from === state.playerId ? to : from;
  if (!result.accepted) {
    let next = adjustRelation(state, from, to, RELATION_ON_REJECT);
    next = logForPlayer(next, [from, to], `${nameOf(state, other)}: ${TREATY_NAMES[type]} teklifi reddedildi`);
    return { state: next, result };
  }
  const [a, b] = from < to ? [from, to] : [to, from];
  let next: GameState = { ...state, treaties: { ...state.treaties, [treatyKey(type, a, b)]: { type, a, b, since: state.day } } };
  next = adjustRelation(next, from, to, RELATION_ON_ACCEPT);
  next = logForPlayer(next, [from, to], `${nameOf(state, other)} ile ${TREATY_NAMES[type]} imzalandı`);
  return { state: next, result };
}

export function cancelTreaty(state: GameState, by: string, other: string, type: TreatyType): GameState {
  if (!hasTreaty(state, by, other, type)) return state;
  const treaties = { ...state.treaties };
  delete treaties[treatyKey(type, by, other)];
  const next = adjustRelation({ ...state, treaties }, by, other, RELATION_ON_CANCEL);
  const partner = by === state.playerId ? other : by;
  return logForPlayer(next, [by, other], `${nameOf(state, partner)} ile ${TREATY_NAMES[type]} sona erdi`);
}

export function imposeSanction(state: GameState, by: string, target: string): GameState {
  if (by === target || !state.countries[by] || !state.countries[target] || isSanctioning(state, by, target)) return state;
  const treaties = { ...state.treaties };
  const dropped = (['trade', 'alliance'] as const).filter((type) => treatyKey(type, by, target) in treaties);
  for (const type of dropped) delete treaties[treatyKey(type, by, target)];
  const sanctions = { ...state.sanctions, [sanctionKey(by, target)]: { by, target, since: state.day } };
  let next = adjustRelation({ ...state, treaties, sanctions }, by, target, RELATION_ON_SANCTION);
  const text = by === state.playerId ? `${nameOf(state, target)} ülkesine yaptırım uygulandı` : `${nameOf(state, by)} sana yaptırım uyguladı`;
  next = logForPlayer(next, [by, target], text);
  const other = by === state.playerId ? target : by;
  for (const type of dropped) next = logForPlayer(next, [by, target], `${nameOf(state, other)} ile ${TREATY_NAMES[type]} yaptırım nedeniyle sona erdi`);
  return next;
}

export function liftSanction(state: GameState, by: string, target: string): GameState {
  if (!isSanctioning(state, by, target)) return state;
  const sanctions = { ...state.sanctions };
  delete sanctions[sanctionKey(by, target)];
  const next = adjustRelation({ ...state, sanctions }, by, target, RELATION_ON_LIFT);
  const text = by === state.playerId ? `${nameOf(state, target)} ülkesine yaptırım kaldırıldı` : `${nameOf(state, by)} sana uyguladığı yaptırımı kaldırdı`;
  return logForPlayer(next, [by, target], text);
}

export function sendAid(state: GameState, from: string, to: string, amount: number): GameState {
  const giver = state.countries[from];
  const receiver = state.countries[to];
  if (from === to || !giver || !receiver || !Number.isFinite(amount) || amount <= 0) return state;
  const sent = Math.min(amount, giver.treasury);
  if (sent <= 0) return state;
  const countries = {
    ...state.countries,
    [from]: { ...giver, treasury: giver.treasury - sent },
    [to]: { ...receiver, treasury: receiver.treasury + sent },
  };
  const gain = Math.min(MAX_AID_RELATION, (AID_RELATION_FACTOR * sent) / receiver.gdp);
  const next = adjustRelation({ ...state, countries }, from, to, gain);
  const text = from === state.playerId ? `${receiver.name} ülkesine yardım gönderildi` : `${giver.name} sana yardım gönderdi`;
  return logForPlayer(next, [from, to], text);
}
