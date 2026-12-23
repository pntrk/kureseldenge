import { EVENTS } from '../sim/events/catalog';
import { getRelation } from '../sim/diplomacy/relations';
import { TECHS } from '../sim/tech/catalog';
import type { GameState } from '../sim/types';
import { TREATY_TILES } from './tiles';

export type FxTone = 'good' | 'bad' | 'gold' | 'blue';

/** Haritada bir kez oynayan olay: iki ülke arasında çizilen yay, yerinde yayılan halka ya da ülkenin parlaması. */
export interface MapEffect {
  kind: 'link' | 'strike' | 'ring' | 'glow';
  from?: string;
  to: string;
  tone: FxTone;
  label?: string;
}

const MAX_PER_STEP = 4;
const BIG_POWERS = 20; // başkalarının işi yalnız büyük ülkelerde görünür
const RELATION_JOLT = 3;
const MAX_GLOWS = 12;

/** Tablodaki yeni anahtarlar; tablo değişmediyse taranmaz. */
const added = <T>(before: Record<string, T> | undefined, after: Record<string, T> | undefined): T[] => {
  if (!after || before === after) return [];
  return Object.keys(after).filter((k) => !(k in (before ?? {}))).map((k) => after[k]);
};

/** İki durum arasında dünyada olanlar; oyuncununki önde, en çok dört. */
export function mapEffects(prev: GameState, next: GameState): MapEffect[] {
  if (prev === next) return [];
  const me = next.playerId;
  const found: { fx: MapEffect; mine: boolean }[] = [];
  let big: Set<string> | null = null;
  const matters = (id: string) => (big ??= new Set(Object.values(next.countries).sort((a, b) => b.gdp - a.gdp).slice(0, BIG_POWERS).map((c) => c.id))).has(id);
  const add = (fx: MapEffect) => {
    const mine = fx.to === me || fx.from === me;
    if (!next.countries[fx.to] || (fx.from && !next.countries[fx.from])) return;
    if (mine || matters(fx.to) || (fx.from !== undefined && matters(fx.from))) found.push({ fx, mine });
  };

  for (const w of added(prev.wars, next.wars)) add({ kind: 'strike', from: w.attacker, to: w.defender, tone: 'bad', label: 'Savaş' });
  for (const w of added(next.wars, prev.wars)) add({ kind: 'link', from: w.attacker, to: w.defender, tone: 'good', label: 'Savaş bitti' });
  if (prev.annexed !== next.annexed) for (const id in next.annexed) if (prev.annexed[id] !== next.annexed[id]) add({ kind: 'glow', to: next.annexed[id], tone: 'gold', label: 'İlhak' });
  if (prev.sanctions !== next.sanctions) for (const key in next.sanctions) if (!prev.sanctions[key]) {
    const s = next.sanctions[key];
    add({ kind: 'strike', from: s.by, to: s.target, tone: 'bad', label: 'Yaptırım' });
  }
  for (const id of Object.keys(next.nuclear?.arms ?? {})) if (prev.nuclear && !prev.nuclear.arms[id]) add({ kind: 'ring', to: id, tone: 'bad', label: 'Nükleer güç' });
  for (const t of added(prev.treaties, next.treaties)) {
    const mine = t.a === me || t.b === me;
    if (mine || t.type === 'alliance') add({ kind: 'link', from: t.a === me ? t.a : t.b, to: t.a === me ? t.b : t.a, tone: t.type === 'alliance' ? 'blue' : 'good', label: TREATY_TILES[t.type].label });
  }
  if (next.finance && prev.finance && prev.finance !== next.finance) {
    for (const l of next.finance.loans) if (l.id >= prev.finance.nextLoan && (l.from === me || l.to === me)) add({ kind: 'link', from: l.from, to: l.to, tone: 'gold', label: 'Kredi' });
    for (const c of next.finance.crises) if (!prev.finance.crises.includes(c) && c.day > prev.day && c.kind === 'default') add({ kind: 'ring', to: c.id, tone: 'bad', label: 'İflas' });
  }
  if (prev.elections?.past !== next.elections?.past) for (const e of next.elections?.past ?? []) if (e.day > prev.day) add({ kind: 'ring', to: e.id, tone: 'blue', label: 'Seçim' });
  if (prev.recentEvents !== next.recentEvents) {
    const known = new Set(prev.recentEvents);
    for (const e of next.recentEvents) if (!known.has(e)) add({ kind: 'ring', to: e.countryId, tone: 'gold', label: EVENTS[e.kind].label });
  }
  if (me && next.countries[me] && prev.countries[me] && prev.countries[me].techs !== next.countries[me].techs) {
    for (const t of next.countries[me].techs) if (!prev.countries[me].techs.includes(t)) add({ kind: 'ring', to: me, tone: 'blue', label: TECHS[t]?.name });
  }
  const seen = new Set<string>();
  return [...found.filter((x) => x.mine), ...found.filter((x) => !x.mine)]
    .map((x) => x.fx)
    .filter((fx) => {
      const key = `${fx.kind}:${fx.from ?? ''}:${fx.to}`;
      return !seen.has(key) && seen.add(key);
    })
    .slice(0, MAX_PER_STEP);
}

/** Oyuncunun hamlesine tepki veren ülkeler: ilişkisi belirgin değişenler yeşil ya da kırmızı yanar. */
export function reactionEffects(before: GameState, after: GameState): MapEffect[] {
  const me = after.playerId;
  if (!me || before === after) return [];
  return Object.keys(after.countries)
    .filter((id) => id !== me && before.countries[id])
    .map((id) => ({ id, delta: getRelation(after, me, id) - getRelation(before, me, id) }))
    .filter((x) => Math.abs(x.delta) >= RELATION_JOLT)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, MAX_GLOWS)
    .map(({ id, delta }): MapEffect => ({ kind: 'glow', to: id, tone: delta > 0 ? 'good' : 'bad' }));
}
