import { ELECTIONS_2025 } from './elections2025';
import { pairKey } from '../sim/diplomacy/relations';
import type { PersonalityId, StartWorld, TreatyType } from '../sim/types';
import { hash } from './history';
import { CAMPS, EXTRA_BLOCS, GUARANTEES, PAIRS, PERSONALITIES_2025, SANCTIONS, STABILITY, SUPPORT, MOBILIZED, THREATS, TREATIES, WARS } from './world2025';

const NEIGHBOR_RANGE = 20; // tabloda olmayan komşular: −20…20 arası sabit değer

/** `BAŞ: A B C` satırları. */
export function parseGroups(text: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const line of text.trim().split('\n')) {
    const [head, rest] = line.split(': ');
    out.set(head, rest.split(' '));
  }
  return out;
}

export interface PairEntry {
  a: string;
  b: string; // ülke ya da `@öbek`
  value: number;
}

/** `ÜLKE: değer A B; değer @öbek` satırları. */
export function parsePairs(text: string): PairEntry[] {
  const out: PairEntry[] = [];
  for (const line of text.trim().split('\n')) {
    const [a, rest] = line.split(': ');
    for (const group of rest.split('; ')) {
      const [value, ...others] = group.split(' ');
      for (const b of others) out.push({ a, b, value: Number(value) });
    }
  }
  return out;
}

/** `tür: A B, C D` satırları; her çift sıralı döner. */
export const parseTreaties = (text: string): [TreatyType, string, string][] =>
  [...text.trim().split('\n')].flatMap((line) => {
    const [type, rest] = line.split(': ');
    return rest.split(', ').map((pair): [TreatyType, string, string] => {
      const [a, b] = pair.split(' ').sort();
      return [type as TreatyType, a, b];
    });
  });

/** Ocak 2025 dünyası: yalnız verilen ülkeler. Yazılı çift, ülke–öbek, öbek içi, komşu çeşitliliği sırasıyla geçerlidir. */
export function realWorld(ids: readonly string[], neighbors: Record<string, string[]>): StartWorld {
  const has = new Set(ids);
  const relations: Record<string, number> = {};
  const put = (a: string, b: string, value: number) => {
    const key = pairKey(a, b);
    if (a !== b && has.has(a) && has.has(b) && !(key in relations)) relations[key] = value;
  };
  const pairs = parsePairs(PAIRS);
  for (const p of pairs) if (!p.b.startsWith('@')) put(p.a, p.b, p.value);
  for (const p of pairs) if (p.b.startsWith('@')) for (const b of CAMPS[p.b.slice(1)].members.split(' ')) put(p.a, b, p.value);
  for (const camp of Object.values(CAMPS)) {
    const members = camp.members.split(' ');
    for (const a of members) for (const b of camp.near ? (neighbors[a] ?? []).filter((n) => members.includes(n)) : members) put(a, b, camp.value);
  }
  for (const a of ids) for (const b of neighbors[a] ?? []) put(a, b, Math.round((hash(pairKey(a, b)) % (2 * NEIGHBOR_RANGE + 1)) - NEIGHBOR_RANGE));

  const present = (...list: string[]) => list.every((x) => has.has(x));
  const links = (text: string, flip = false): [string, string][] =>
    [...parseGroups(text)].flatMap(([head, others]) => others.map((x): [string, string] => (flip ? [x, head] : [head, x]))).filter(([a, b]) => present(a, b));
  const byMember = <T>(text: string, value: (head: string) => T): Record<string, T> =>
    Object.fromEntries([...parseGroups(text)].flatMap(([head, members]) => members.filter((m) => has.has(m)).map((m) => [m, value(head)])));
  return {
    relations,
    treaties: parseTreaties(TREATIES).filter(([, a, b]) => present(a, b)),
    sanctions: links(SANCTIONS, true),
    guarantees: links(GUARANTEES),
    wars: WARS.filter((w) => present(w.attacker, w.defender)),
    mobilized: Object.fromEntries(Object.entries(MOBILIZED).filter(([id]) => has.has(id))),
    threats: Object.fromEntries(Object.entries(THREATS).filter(([id]) => has.has(id))),
    stability: byMember(STABILITY, Number),
    support: byMember(SUPPORT, Number),
    personalities: byMember(PERSONALITIES_2025, (head) => head as PersonalityId),
    elections: Object.fromEntries(Object.entries(ELECTIONS_2025).filter(([id]) => has.has(id)).map(([id, e]) => [id, e.day])),
    blocs: EXTRA_BLOCS.map((b) => ({ ...b, members: b.members.split(' ') })),
  };
}
