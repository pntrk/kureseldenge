import { zaman } from '../clock';
import { logForPlayer } from '../log';
import { isHuman } from '../seats';
import { copyTable } from '../table';
import type { Country, GameState } from '../types';
import { tx } from '../../i18n';
import { manpowerTotal } from './units';

/**
 * Toparlanma planı: ordusu dağılan ülke beş gün boyunca yalnız kendini onarır. Gideri düşer, borcu durur, yedekler döner;
 * karşılığında bu sürede saldırı savaşı açamaz. Kural oyuncuya da yapay zekâya da aynıdır.
 */
export const RECOVERY = {
  days: 120,
  below: 0.5, // sezon başındaki personelin bu payının altına inince açılır
  uses: 2,
  gap: 96, // iki plan arasındaki en kısa süre
  upkeep: 0.5, // maaş ve bakımın ödenen payı
  pace: 1.5, // sipariş bu kadar hızlı biter
  callup: 0.25, // dönen yedekler: eksik personelin payı, süreye yayılır
} as const;

export const recovering = (c: Country | undefined): boolean => c?.recovery?.on === true;
/** Bağlı topraklara ayrılan garnizon da ordunun parçasıdır. */
const strengthLeft = (state: GameState, c: Country): number => (c.troops + Object.values(state.provinces ?? {}).reduce((n, p) => n + (p.to === c.id ? p.garrison : 0), 0)) / Math.max(1, c.armyBase ?? c.troops);

export function recoveryBlock(state: GameState, id: string): string | null {
  const c = state.countries[id];
  if (!c) return tx('Bilinmeyen ülke');
  const r = c.recovery;
  if (r?.on) return tx`Plan sürüyor, ${zaman(r.until - state.day)} kaldı`;
  if ((r?.used ?? 0) >= RECOVERY.uses) return tx('Bu sezonki hakların bitti');
  if (r && state.day < r.until + RECOVERY.gap) return tx`Yeni plan için ${zaman(r.until + RECOVERY.gap - state.day)} gerek`;
  return strengthLeft(state, c) < RECOVERY.below ? null : tx`Asker mevcudun başlangıcın %${Math.round(RECOVERY.below * 100)} altına inerse açılır`;
}

export function startRecovery(state: GameState, id: string): GameState {
  if (recoveryBlock(state, id) !== null) return state;
  const c = state.countries[id];
  const callup = Math.floor((Math.max(0, (c.armyBase ?? c.troops) - c.troops) * RECOVERY.callup) / RECOVERY.days);
  const next: Country = { ...c, recovery: { on: true, until: state.day + RECOVERY.days, used: (c.recovery?.used ?? 0) + 1, callup } };
  // Yoldaki siparişin kalan süresi de kısalır
  const recruitment = state.recruitment.map((r) => (r.countryId === id && !r.elite && r.arrives > state.day ? { ...r, arrives: state.day + Math.max(1, Math.round((r.arrives - state.day) / RECOVERY.pace)) } : r));
  return logForPlayer({ ...state, recruitment, countries: { ...state.countries, [id]: next } }, [id], tx('Toparlanma planı başladı'));
}

/** Her saat: yedekler döner, süresi dolan plan biter. Yapay zekâ ülkesi şart oluşunca planını kendi açar. */
export function stepRecovery(state: GameState): GameState {
  let next = state;
  let countries: Record<string, Country> | null = null;
  const ended: string[] = [];
  const opens: string[] = [];
  for (const id in state.countries) {
    const c = state.countries[id];
    const r = c.recovery;
    if (r?.on) {
      countries ??= copyTable(state.countries);
      if (state.day >= r.until) {
        countries[id] = { ...c, recovery: { ...r, on: false } };
        ended.push(id);
      } else if (r.callup > 0) {
        const forces = { ...c.forces, infantry: c.forces.infantry + r.callup };
        countries[id] = { ...c, forces, troops: manpowerTotal(forces) };
      }
    } else if (state.personalities && strengthLeft(state, c) < RECOVERY.below && !isHuman(state, id) && recoveryBlock(state, id) === null) opens.push(id);
  }
  if (countries) next = { ...next, countries };
  for (const id of opens) next = startRecovery(next, id);
  return ended.length > 0 ? logForPlayer(next, ended, tx('Toparlanma planı bitti')) : next;
}
