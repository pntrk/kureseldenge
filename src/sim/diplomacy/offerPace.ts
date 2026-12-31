import type { GameState, IncomingProposal } from '../types';

export const OFFER_GAP_DAYS = 90; // oyuncuya gelen iki teklif arası
export const REFUSED_DAYS = 365; // reddedilen konu ve ülke bu süre susar
export const ACCEPTED_DAYS = 180;
export const LAPSED_DAYS = 240; // yanıtsız kalan teklifin konusu ve göndereni
const WEIGHTY_SHARE = 0.18; // komşu olmayan ülkenin ekonomisi oyuncununkinin en az bu kadarı

type Offer = Pick<IncomingProposal, 'from' | 'kind' | 'treatyType' | 'blocId' | 'against'>;

const ANY = 'offer:any';
const URGENT = 'offer:urgent';
const senderKey = (id: string) => `prop:${id}`;
const topicKey = (p: Offer) => `offer:about:${p.kind === 'blocInvite' ? p.blocId : (p.treatyType ?? p.kind)}`;
/** Bekleme süreleri oyuncuya özeldir: çok oyunculu dünyada koltuğun adıyla tutulur. */
const own = (state: GameState, key: string) => (state.seats ? `${key}@${state.playerId}` : key);
const free = (state: GameState, key: string) => (state.cooldowns[own(state, key)] ?? -1) <= state.day;
const rest = (state: GameState, days: number, ...keys: string[]): GameState['cooldowns'] => ({ ...state.cooldowns, ...Object.fromEntries(keys.map((k) => [own(state, k), state.day + days])) });

/** Bekletilmeyen teklif: blok daveti, koruma isteği ve ortak rakibe karşı ittifak. */
export const isUrgentOffer = (p: Offer): boolean => p.kind === 'blocInvite' || p.kind === 'protect' || Boolean(p.against);

/** Ülkenin şu an oyuncuya söyleyebileceği bir şey olabilir mi: aralık dolduysa ve ülke küsmediyse. */
export const mayApproach = (state: GameState, from: string, urgent: boolean): boolean => free(state, senderKey(from)) && free(state, urgent ? URGENT : ANY);

/** Teklif oyuncuya şimdi gelebilir mi: aralık, gönderen ve konu dinlenmiş olmalı; korumayı yalnız yakındaki ya da önemli ülke ister. */
export const canOffer = (state: GameState, p: Offer): boolean => Boolean(state.playerId && state.countries[state.playerId]) && mayApproach(state, p.from, isUrgentOffer(p)) && free(state, topicKey(p)) && (p.kind !== 'protect' || isWeighty(state, p.from));

/** Olağan anlaşmayı ve korumayı komşular ve oyuncunun yanında ağırlığı olan ekonomiler ister. */
export function isWeighty(state: GameState, from: string): boolean {
  const player = state.playerId!;
  return (state.neighbors[player] ?? []).includes(from) || state.countries[from].gdp >= state.countries[player].gdp * WEIGHTY_SHARE;
}

/** Teklif geldi: sıradaki için aralık başlar. */
export const offerSent = (state: GameState, p: Offer): GameState => ({ ...state, cooldowns: rest(state, OFFER_GAP_DAYS, ANY, ...(isUrgentOffer(p) ? [URGENT] : [])) });

/** Teklif yanıtlandı ya da süresi doldu: gönderen, kabul dışında konu da dinlenir. */
export function offerClosed(state: GameState, p: Offer, how: 'accepted' | 'refused' | 'lapsed'): GameState {
  if (how === 'accepted') return { ...state, cooldowns: rest(state, ACCEPTED_DAYS, senderKey(p.from)) };
  return { ...state, cooldowns: rest(state, how === 'refused' ? REFUSED_DAYS : LAPSED_DAYS, senderKey(p.from), topicKey(p)) };
}
