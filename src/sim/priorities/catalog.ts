import { buildDiplomacyIndex, diplomaticFiscalMods } from '../diplomacy/effects';
import { bookOf, owedAbroad, withFinance } from '../finance/books';
import type { Book } from '../types';
import { needFrom, dependency } from '../trade/network';
import { GOOD_IDS } from '../trade/goods';
import { MAX_TRADE_PARTNERS } from '../diplomacy/effects';
import { getRelation, isSanctioning, pairKey } from '../diplomacy/relations';
import { strength } from '../military/forces';
import { isArmed, shieldOf } from '../nuclear/shield';
import { TECH_MAX } from '../tech/catalog';
import type { Country, GameState, Priority, PriorityKind } from '../types';
import { NON_MEMBERS } from '../../data/un2025';
import { hasResource } from '../identity';
import { stepEconomy } from '../economy';
import { councilOf, nextVacancy } from '../un/council';
import { tx } from '../../i18n';

export type PriorityArea = 'foreign' | 'economy' | 'defense' | 'society';

/** Bir önceliğin adayı: ağırlığı ve sabitlenecek hedefi. */
export type Candidate = Omit<Priority, 'kind' | 'since'> & { weight: number };

export interface PrioritySpec {
  name: string; // en çok dört kelime
  area: PriorityArea;
  reward: { capital?: number; support?: number; credibility?: number };
  /** Ülkenin bugünkü durumundan çıkan adaylar; koşulu yoksa boş. */
  find(state: GameState, me: Country): Candidate[];
  measure(state: GameState, me: Country, p: Priority): number;
  /** Hâlâ anlamlı mı? Değilse ödülsüz düşer. */
  valid?(state: GameState, me: Country, p: Priority): boolean;
}

const HOSTILE = -25; // komşudan tehdit sayılan ilişki
const COLD = -10;
const WARM = 45; // bundan yakını zaten dosttur
const RELIANT = 0.28; // ihtiyacın tek satıcıdan gelen payı

const NEAR = 0.9; // sıradaki ülkeye bu kadar yaklaşılmadan sıra hedef olmaz
const HORIZON = 730; // hedeflerin ufku
const CHIP_USER = 300_000_000_000; // bundan küçük ekonominin çip stoku öncelik değildir

const RESERVE_NEED = 0.4;
const RESERVE_DAYS = 60;

const one = (c: Candidate | null): Candidate[] => (c ? [c] : []);
/** Yabancı devletlere borç dahil, GSYİH'ye oranı: krediyle borç kapatmak borcu azaltmaz. */
export const totalDebt = (state: GameState, c: Country): number => (c.gdp > 0 ? (c.debt + owedAbroad(state, c.id)) / c.gdp : 0);
const atWar = (state: GameState, a: string, b: string): boolean => pairKey(a, b) in state.wars;
/** Biri ötekine bağlı değil. */
const apart = (state: GameState, me: Country, p: Priority): boolean => me.overlordId !== p.target && state.countries[p.target!].overlordId !== me.id;
const friendly = (state: GameState, me: Country, p: Priority): boolean => !atWar(state, me.id, p.target!) && apart(state, me, p);

const drifts = new WeakMap<Country, { book: Book | undefined; end: Country }>();
/** Ülkenin, bütçesine dokunulmazsa iki yıl sonraki hâli: hedef bunun ötesinde olmalı ki kendiliğinden dolmasın. */
export function drift(me: Country, state: GameState): Country {
  const book = bookOf(state, me.id);
  const known = drifts.get(me);
  if (known && known.book === book) return known.end;
  const mods = book ? withFinance(state, me.id, diplomaticFiscalMods(state, me.id)) : undefined;
  let end = me;
  for (let i = 0; i < HORIZON; i++) end = stepEconomy(end, [], [], false, mods).next;
  drifts.set(me, { book, end });
  return end;
}
const neighborsOf = (state: GameState, me: Country): Country[] => (state.neighbors[me.id] ?? []).map((id) => state.countries[id]).filter((c): c is Country => c !== undefined);
const sanctioners = (state: GameState, id: string): number => Object.values(state.sanctions).filter((s) => s.target === id).length;
const tradePartners = (state: GameState, id: string): number => buildDiplomacyIndex(state).tradeCount[id] ?? 0;
/** Antlaşmalı ve savunma bloğundan müttefik sayısı; tek üyeli blok sayılmaz. */
const allies = (state: GameState, id: string): number =>
  (buildDiplomacyIndex(state).countsByType.alliance?.[id] ?? 0) +
  Object.values(state.blocs ?? {}).filter((b) => b.kind === 'defense' && b.members.length > 1 && b.members.includes(id)).length;
const ratio = (state: GameState, me: Country, other: Country): number => {
  const theirs = strength(other, state.customModels);
  return theirs > 0 ? strength(me, state.customModels) / theirs : 1;
};

export const PRIORITIES: Record<PriorityKind, PrioritySpec> = {
  endWar: {
    name: tx('Savaşı bitir'),
    area: 'foreign',
    reward: { capital: 20, support: 6 },
    find: (state, me) =>
      Object.values(state.wars)
        // Oyuncunun kendi açtığı ya da müttefiki için girdiği savaş öncelik olmaz; oyundan önce başlayan olur.
        .filter((w) => !w.allyOf && (w.defender === me.id || (w.attacker === me.id && w.since < 0)))
        .map((w) => ({ target: w.defender === me.id ? w.attacker : w.defender, from: 1, goal: 0, weight: 100 })),
    measure: (state, me, p) => (atWar(state, me.id, p.target!) ? 1 : 0),
    // Yenilgi barış sayılmaz: bağlanan, tazminat ödeyen ya da silahsızlandırılan ödül almaz.
    valid: (state, me, p) =>
      atWar(state, me.id, p.target!) ||
      (me.overlordId !== p.target && (me.demilitarizedUntil ?? 0) <= state.day && !state.reparations.some((r) => r.payer === me.id && r.receiver === p.target)),
  },
  sanctions: {
    name: tx('Yaptırımları azalt'),
    area: 'foreign',
    reward: { capital: 15 },
    find: (state, me) => {
      const n = sanctioners(state, me.id);
      return one(n < 3 ? null : { from: n, goal: n - Math.max(2, Math.round(n * 0.25)), weight: 60 + Math.min(20, n) });
    },
    measure: (state, me) => sanctioners(state, me.id),
  },
  mend: {
    name: tx('Komşuyla arayı düzelt'),
    area: 'foreign',
    reward: { capital: 15 },
    find: (state, me) =>
      neighborsOf(state, me)
        .filter((c) => !atWar(state, me.id, c.id) && getRelation(state, me.id, c.id) < COLD)
        .map((c) => {
          const now = Math.round(getRelation(state, me.id, c.id));
          return { target: c.id, from: now, goal: now + (now < -80 ? 15 : 25), weight: 40 + Math.min(20, -now / 4) + Math.min(10, (10 * c.gdp) / Math.max(1, me.gdp)) };
        }),
    measure: (state, me, p) => getRelation(state, me.id, p.target!),
    valid: friendly,
  },
  befriend: {
    name: tx('Güçlü bir dost edin'),
    area: 'foreign',
    reward: { capital: 10, credibility: 3 },
    find: (state, me) => {
      let best: Country | null = null;
      for (const c of Object.values(state.countries)) {
        if (c.id === me.id || (best && c.gdp <= best.gdp)) continue;
        const now = getRelation(state, me.id, c.id);
        if (now >= COLD && now <= WARM && !atWar(state, me.id, c.id) && !isSanctioning(state, c.id, me.id) && !isSanctioning(state, me.id, c.id)) best = c;
      }
      if (!best) return [];
      const now = Math.round(getRelation(state, me.id, best.id));
      return [{ target: best.id, from: now, goal: now + 30, weight: 24 }];
    },
    measure: (state, me, p) => getRelation(state, me.id, p.target!),
    valid: friendly,
  },
  partners: {
    name: tx('Yeni ticaret ortakları'),
    area: 'foreign',
    reward: { capital: 10 },
    find: (state, me) => {
      const n = tradePartners(state, me.id);
      return one(n + 2 > MAX_TRADE_PARTNERS ? null : { from: n, goal: Math.min(MAX_TRADE_PARTNERS, n + 3), weight: 30 - n });
    },
    measure: (state, me) => tradePartners(state, me.id),
  },
  council: {
    name: tx("Güvenlik Konseyi'ne seçil"),
    area: 'foreign',
    reward: { capital: 10, credibility: 5 },
    find: (state, me) => one(!state.un || NON_MEMBERS.has(me.id) || me.overlordId || councilOf(state).includes(me.id) || (nextVacancy(state, me.id) ?? Infinity) > state.day + HORIZON ? null : { from: 0, goal: 1, weight: 22 }),
    measure: (state, me) => (councilOf(state).includes(me.id) ? 1 : 0),
  },
  debt: {
    name: tx('Borcu azalt'),
    area: 'economy',
    reward: { capital: 10, support: 3 },
    find: (state, me) => {
      const now = totalDebt(state, me);
      if (now < 0.6) return [];
      const goal = Math.min(now, totalDebt(state, drift(me, state))) - 0.05;
      return one(goal < now * 0.7 ? null : { from: now, goal, weight: 40 + Math.min(20, 15 * now) });
    },
    measure: totalDebt,
  },
  diversify: {
    name: tx('Tek satıcıya bağımlılığı azalt'),
    area: 'economy',
    reward: { capital: 10, support: 3 },
    find: (state, me) => {
      let best: Candidate | null = null;
      for (const good of GOOD_IDS) {
        if (dependency(state, me.id, good) <= 0) continue;
        for (const seller of Object.keys(state.trade!.supply[me.id][good].shares)) {
          const need = needFrom(state, me.id, seller, good);
          const weight = 36 + 30 * need - getRelation(state, me.id, seller) / 10;
          if (state.countries[seller] && !atWar(state, me.id, seller) && need >= RELIANT && (!best || weight > best.weight)) best = { target: seller, good, from: need, goal: need * 0.65, weight };
        }
      }
      return one(best);
    },
    measure: (state, me, p) => needFrom(state, me.id, p.target!, p.good!),
    valid: friendly,
  },
  science: {
    name: tx('Bilimde ilerle'),
    area: 'economy',
    reward: { capital: 10 },
    find: (_, me) => one(me.techs.length + 4 > TECH_MAX ? null : { from: me.techs.length, goal: me.techs.length + 3, weight: 28 }),
    measure: (_, me) => me.techs.length,
  },
  rank: {
    name: tx('Ekonomide öne geç'),
    area: 'economy',
    reward: { capital: 10, support: 4 },
    find: (state, me) => {
      let above: Country | null = null;
      for (const c of Object.values(state.countries)) if (c.gdp > me.gdp && (!above || c.gdp < above.gdp)) above = c;
      const now = above ? me.gdp / above.gdp : 1;
      return one(!above || now < NEAR || now > 0.97 ? null : { target: above.id, from: now, goal: 1, weight: 30 + 10 * now });
    },
    measure: (state, me, p) => me.gdp / Math.max(1, state.countries[p.target!].gdp),
  },
  army: {
    name: tx('Komşuya denk ordu'),
    area: 'defense',
    reward: { support: 5, credibility: 5 },
    find: (state, me) =>
      neighborsOf(state, me)
        .filter((c) => getRelation(state, me.id, c.id) < HOSTILE)
        .map((c) => ({ c, now: ratio(state, me, c) }))
        .filter(({ now }) => now >= 0.2 && now < 0.9)
        .map(({ c, now }) => ({ target: c.id, from: now, goal: Math.min(1, now * 1.3), weight: 50 - getRelation(state, me.id, c.id) / 5 })),
    measure: (state, me, p) => ratio(state, me, state.countries[p.target!]),
    valid: apart,
  },
  shield: {
    name: tx('Nükleer güvence bul'),
    area: 'defense',
    reward: { capital: 15 },
    find: (state, me) =>
      neighborsOf(state, me)
        .filter((c) => isArmed(state, c.id) && getRelation(state, me.id, c.id) < HOSTILE && !shieldOf(state, me.id, c.id))
        .map((c) => ({ target: c.id, from: 0, goal: 1, weight: 48 - getRelation(state, me.id, c.id) / 5 })),
    measure: (state, me, p) => (shieldOf(state, me.id, p.target) ? 1 : 0),
    valid: (state, _, p) => isArmed(state, p.target!),
  },
  ally: {
    name: tx('Bir müttefik kazan'),
    area: 'defense',
    reward: { support: 4, credibility: 5 },
    find: (state, me) => one(allies(state, me.id) > 0 ? null : { from: 0, goal: 1, weight: 33 }),
    measure: (state, me) => Math.min(1, allies(state, me.id)),
  },
  reserve: {
    name: tx('Stok kur'),
    area: 'defense',
    reward: { capital: 5 },
    find: (state, me) => {
      let best: Candidate | null = null;
      for (const good of GOOD_IDS) {
        if (good === 'chips' && (me.gdp < CHIP_USER || !(hasResource(me, 'tech') || hasResource(me, 'industry')))) continue;
        const need = dependency(state, me.id, good);
        const stock = Math.round(state.trade?.supply[me.id]?.[good].stock ?? RESERVE_DAYS);
        if (need >= RESERVE_NEED && stock + 15 <= RESERVE_DAYS && (!best || 20 + 12 * need > best.weight)) best = { good, from: stock, goal: RESERVE_DAYS, weight: 20 + 12 * need };
      }
      return one(best);
    },
    measure: (state, me, p) => state.trade?.supply[me.id]?.[p.good!].stock ?? 0,
  },
  stability: {
    name: tx('İstikrarı yükselt'),
    area: 'society',
    reward: { capital: 10, support: 4 },
    find: (state, me) => {
      const natural = drift(me, state).stability; // işsizlik düştükçe kendiliğinden varacağı yer
      return one(me.stability >= 50 || natural >= 58 ? null : { from: me.stability, goal: Math.max(me.stability + 12, natural + 6), weight: 45 + (50 - me.stability) / 2 });
    },
    measure: (_, me) => me.stability,
  },
  support: {
    name: tx('Halk desteğini kazan'),
    area: 'society',
    reward: { capital: 10 },
    find: (_, me) => one(me.support >= 50 ? null : { from: me.support, goal: me.support + 12, weight: 40 + (50 - me.support) / 2 }),
    measure: (_, me) => me.support,
  },
};

export const PRIORITY_KINDS = Object.keys(PRIORITIES) as PriorityKind[];
