import { isHuman } from '../seats';
import { copyTable } from '../table';
import type { Country, GameState, Joint, PolicyVote } from '../types';

/**
 * Ortak yönetim: birlikte yenilen ülke tek kişiye kalmaz. Haraç, asker ve garnizon gideri paylara bölünür; en büyük payın sahibi yönetir.
 * Kararlıdır: sıralar ülke koduna göredir, şans yoktur.
 */
export const JOINT = {
  min: 10, // bundan az katkı pay almaz
  zone: 60, // bölgelere ayrılan ülkeden en çok
  zoneMin: 20, // dağıtılacak toprak bundan azsa bölünmez
  zoneCap: 80,
  buyDays: 10, // pay, bu kadar günlük haracına satılır
  buyMin: 5 * 9e7,
  wait: 24, // gerçek oyuncunun yanıt süresi
  unpaid: 2, // giderini ödeyemeyen ortağın bir günde yitirdiği pay
} as const;

export const jointOf = (state: GameState, vassal: string): Joint | undefined => state.joint?.[vassal];
/** `id`nin bu uydudaki payı, yüzde. */
export function partOf(state: GameState, vassal: string, id: string): number {
  const j = state.joint?.[vassal];
  return j ? (j.shares[id] ?? 0) : state.countries[vassal]?.overlordId === id ? 100 : 0;
}
/** Uydunun pay sahipleri, büyükten küçüğe. */
export function holders(state: GameState, vassal: string): [string, number][] {
  const j = state.joint?.[vassal], up = state.countries[vassal]?.overlordId;
  return j ? Object.entries(j.shares).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)) : up ? [[up, 100]] : [];
}
export const setJoint = (state: GameState, vassal: string, j: Joint | null): GameState => {
  const joint = copyTable(state.joint ?? {});
  if (j) joint[vassal] = j; else delete joint[vassal];
  return { ...state, joint };
};
const pay = (state: GameState, id: string, n: number): GameState => {
  const c: Country | undefined = state.countries[id];
  return c && n ? { ...state, countries: { ...state.countries, [id]: { ...c, treasury: c.treasury + n } } } : state;
};
/** Payı yöneticiye geçirir; tek sahip kalınca ortaklık biter. */
export function moveShare(state: GameState, vassal: string, from: string, n = 100): GameState {
  const j = state.joint?.[vassal];
  if (!j || from === j.lead || !(from in j.shares)) return state;
  const take = Math.min(n, j.shares[from]), shares = { ...j.shares, [from]: j.shares[from] - take, [j.lead]: (j.shares[j.lead] ?? 0) + take };
  let next = state;
  const bids = { ...j.bids };
  if (shares[from] < 1) {
    shares[j.lead] += shares[from];
    delete shares[from];
    if (bids[from]) { next = pay(next, j.lead, bids[from].price); delete bids[from]; }
  }
  return setJoint(next, vassal, Object.keys(shares).length < 2 ? null : { ...j, shares, bids });
}

/** Bağı kopan ortaklıkları toplar: ülke bağımsız kaldıysa biter, yönetici değiştiyse payı yenisine geçer, savaşan ortak payını yitirir. */
export function tidyJoint(state: GameState): GameState {
  if (!state.joint) return state;
  let next = state;
  for (const v of Object.keys(state.joint).sort()) {
    let j = next.joint![v];
    const up = next.countries[v]?.overlordId;
    const refund = () => { for (const k of Object.keys(j.bids ?? {}).sort()) next = pay(next, j.lead, j.bids![k].price); };
    if (!up || !next.countries[up]) { refund(); next = setJoint(next, v, null); continue; }
    if (up !== j.lead) {
      refund();
      const shares = { ...j.shares }, old = shares[j.lead] ?? 0;
      delete shares[j.lead];
      shares[up] = (shares[up] ?? 0) + old;
      j = { ...j, lead: up, shares, bids: {} };
      next = setJoint(next, v, Object.keys(shares).length < 2 ? null : j);
    }
    for (const id of Object.keys(j.shares).sort()) {
      if (id === up || !next.joint?.[v]) continue;
      const foe = (x: string) => !!next.wars[id < x ? `${id}|${x}` : `${x}|${id}`];
      if (!next.countries[id] || next.countries[id].overlordId || foe(up) || foe(v)) next = moveShare(next, v, id);
    }
  }
  return next;
}

export const POLICIES = ['tax', 'draft', 'autonomy'] as const;
type Policy = Required<PolicyVote>;
/** Her konuda en çok payın istediği olur. Oy vermeyen yönetene uyar, eşitlikte yönetenin dediği geçerlidir. `now`: yürürlükteki karar. */
export function councilOf(state: GameState, vassal: string, now: Policy): { result: Policy; votes: { id: string; share: number; vote: Policy }[] } {
  const j = state.joint![vassal], H = holders(state, vassal), lead = { ...now, ...j.votes?.[j.lead] } as Policy;
  const votes = H.map(([id, share]) => ({ id, share, vote: id === j.lead ? lead : ({ ...lead, ...j.votes?.[id] } as Policy) })), result = { ...lead };
  const pick = <K extends keyof Policy>(k: K) => {
    const sum = (x: Policy[K]) => votes.reduce((n, v) => n + (v.vote[k] === x ? v.share : 0), 0);
    let top = sum(lead[k]);
    for (const v of votes) { const n = sum(v.vote[k]); if (n > top + 1e-6) { top = n; result[k] = v.vote[k]; } }
  };
  POLICIES.forEach(pick);
  return { result, votes };
}

/** Bir ortağın payının bedeli: haracının on günü. `rate`: yıllık haraç oranı. */
export const sharePrice = (gdp: number, rate: number, share: number): number => Math.max(JOINT.buyMin, ((gdp * rate) / 365) * 24 * JOINT.buyDays * (share / 100));

/** Yönetici ortağının payını satın alır. Yapay zekâ bedeline verir; gerçek oyuncuya sorulur, para o sürede ayrılır. */
export function buyShare(state: GameState, vassal: string, from: string, price: number): GameState {
  const j = state.joint?.[vassal];
  if (!j || from === j.lead || !(from in j.shares) || j.bids?.[from] || (state.countries[j.lead]?.treasury ?? 0) < price) return state;
  const paid = pay(state, j.lead, -price);
  if (isHuman(state, from)) return setJoint(paid, vassal, { ...j, bids: { ...j.bids, [from]: { price, until: state.day + JOINT.wait } } });
  return moveShare(pay(paid, from, price), vassal, from);
}
export function answerBid(state: GameState, vassal: string, from: string, yes: boolean): GameState {
  const j = state.joint?.[vassal], bid = j?.bids?.[from];
  if (!j || !bid) return state;
  const bids = { ...j.bids };
  delete bids[from];
  const open = setJoint(pay(state, yes ? from : j.lead, bid.price), vassal, { ...j, bids });
  return yes ? moveShare(open, vassal, from) : open;
}
export function stepBids(state: GameState): GameState {
  let next = state;
  for (const v of Object.keys(state.joint ?? {}).sort()) for (const id of Object.keys(next.joint?.[v]?.bids ?? {}).sort()) if (next.joint![v].bids![id].until <= next.day) next = answerBid(next, v, id, false);
  return next;
}
