// Çelişen bağlar tek yerde çözülür: savaş, uyduluk, ittifak ya da ilhak değişince eski bağların kalıntısı dünyada durmaz.
// Kural sırası: savaş anlaşmayı ve korumayı düşürür; uyduluk ve ittifak yaptırımı, kuşatmayı ve karşı koalisyonu düşürür.
import { copyTable } from '../table';
import type { Coalition, Country, GameState } from '../types';
import { signPeace } from '../military/war';
import { hasTreaty } from './relations';
import { tidyJoint } from '../military/joint';

/** `a` ile `b` aynı safta mı: ittifak ya da efendi–uydu bağı. */
export function sameSide(state: GameState, a: string, b: string): boolean {
  const x = state.countries[a], y = state.countries[b];
  return !!x && !!y && (x.overlordId === b || y.overlordId === a || hasTreaty(state, a, b, 'alliance'));
}

/** `keep` dışında kalanları atar; değişiklik yoksa aynı tabloyu verir. */
function sift<T>(table: Record<string, T> | undefined, keep: (x: T, key: string) => boolean): Record<string, T> | undefined {
  if (!table) return table;
  let out: Record<string, T> | null = null;
  for (const k in table) if (!keep(table[k], k)) { out ??= copyTable(table); delete out[k]; }
  return out ?? table;
}
const siftList = <T>(list: T[] | undefined, keep: (x: T) => boolean): T[] | undefined => (list && list.some((x) => !keep(x)) ? list.filter(keep) : list);

export function settleTies(state: GameState): GameState {
  let next = state;
  /** Değişen bir şey varsa yazar; yoksa durum aynı nesne kalır. */
  const put = (patch: Partial<GameState>) => { for (const k in patch) if (patch[k as keyof GameState] !== next[k as keyof GameState]) { next = { ...next, ...patch }; return; } };
  const alive = (id: string | null | undefined) => !id || id in next.countries;

  // Uydunun uydusu olmaz: bağlanan ülkenin uyduları yeni efendiye geçer
  let countries: Record<string, Country> | null = null;
  for (const id in next.countries) {
    const up = next.countries[id].overlordId;
    if (!up) continue;
    let top: string | null = up in next.countries ? up : null;
    for (let i = 0; top && i < 5 && next.countries[top].overlordId; i++) top = next.countries[top].overlordId;
    if (top === id) top = null;
    if (top !== up) { countries ??= copyTable(next.countries); countries[id] = { ...countries[id], overlordId: top }; }
  }
  if (countries) put({ countries });
  next = tidyJoint(next);

  // Savaşırken aynı efendiye bağlanan ya da biri ötekinin uydusu olan iki ülkenin savaşı biter
  for (const k in next.wars) {
    const w = next.wars[k], x = next.countries[w.attacker], y = next.countries[w.defender];
    if (x && y && (x.overlordId === y.id || y.overlordId === x.id || (x.overlordId && x.overlordId === y.overlordId))) next = signPeace(next, w.attacker, w.defender);
  }

  // Savaşan iki ülke birbirini korumaz, elçi tutmaz
  if (Object.keys(next.wars).length > 0) {
    const fighting = new Set<string>();
    for (const k in next.wars) { const w = next.wars[k]; fighting.add(`${w.attacker}>${w.defender}`).add(`${w.defender}>${w.attacker}`); }
    put({ guarantees: sift(next.guarantees, (g) => !fighting.has(`${g.guarantor}>${g.target}`)), envoys: siftList(next.envoys, (e) => !fighting.has(`${e.from}>${e.to}`)) });
  }

  // Aynı safta duranlar birbirine yaptırım uygulamaz, birbirini sıkıştırmaz, birbirine karşı koalisyona girmez
  const apart = (a: string, b: string) => !sameSide(next, a, b);
  put({ sanctions: sift(next.sanctions, (x) => apart(x.by, x.target)), secondarySanctions: sift(next.secondarySanctions, (x) => apart(x.by, x.target)) });
  if (next.siege) {
    const moves = sift(next.siege.moves, (m) => alive(m.by) && alive(m.target) && apart(m.by, m.target))!, gauge = sift(next.siege.gauge, (_, id) => alive(id))!;
    if (moves !== next.siege.moves || gauge !== next.siege.gauge) put({ siege: { ...next.siege, moves, gauge } });
  }
  let coalitions: Record<string, Coalition> | null = null;
  for (const t in next.coalitions) {
    const c = next.coalitions[t], members = c.members.filter((m) => apart(m, t));
    if (members.length !== c.members.length) { coalitions ??= copyTable(next.coalitions); coalitions[t] = { ...c, members }; }
  }
  if (coalitions) put({ coalitions });

  // Haritadan silinen ülkenin izleri
  if (next.ambitions) {
    const active = sift(next.ambitions.active, (a) => alive(a.target))!;
    if (active !== next.ambitions.active) put({ ambitions: { ...next.ambitions, active } });
  }
  let warReactions: NonNullable<GameState['warReactions']> | null = null;
  for (const k in next.warReactions) {
    const r = next.warReactions[k], by = sift(r.by, (_, id) => alive(id))!;
    if (alive(r.attacker) && by === r.by) continue;
    warReactions ??= copyTable(next.warReactions);
    if (alive(r.attacker) && (Object.keys(by).length || k in next.wars)) warReactions[k] = { ...r, by }; else delete warReactions[k];
  }
  if (warReactions) put({ warReactions });
  if (next.plannedAttacks) put({ plannedAttacks: siftList(next.plannedAttacks, (p) => alive(p.target) && alive(p.by[0]) && (!p.pact || p.pact.split || alive(p.pact.ally))) });
  put({ incomingProposals: siftList(next.incomingProposals, (p) => alive(p.from)) });
  put({ envoys: siftList(next.envoys, (e) => alive(e.from) && alive(e.to)) });
  return fitFronts(next);
}

/** Ordusu cephe dışında küçülen ülkenin sınırlara dağıttığı asker elindekini aşmaz. */
function fitFronts(state: GameState): GameState {
  const total: Record<string, number> = {};
  for (const k in state.deployments) { const id = k.slice(0, k.indexOf('>')); total[id] = (total[id] ?? 0) + state.deployments[k]; }
  let deployments: Record<string, number> | null = null;
  for (const id in total) {
    const troops = state.countries[id]?.troops ?? 0;
    if (total[id] <= troops + 1e-6) continue;
    deployments ??= copyTable(state.deployments);
    for (const k in state.deployments) if (k.startsWith(`${id}>`)) { const v = state.deployments[k] * (troops / total[id]); if (v > 0) deployments[k] = v; else delete deployments[k]; }
  }
  return deployments ? { ...state, deployments } : state;
}
