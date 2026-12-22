import { STRAIT_NAMES } from '../sim/trade/goods';
import { closeStrait, forceOpen, FORCED_DAYS, openStrait, ratioText, seaPower } from '../sim/trade/straits';
import { blockadeRows, closureImpact, straitRows, straitTargets, type StraitRow } from '../sim/trade/view';
import type { GameState, StraitId } from '../sim/types';
import { formatShare } from '../ui/format';
import { costChip, down } from './actionCards';
import type { Chip } from './indicators';
import { changesBetween, type Outcome } from './outcome';
import { blockadeTile, ready, unless, type StateTileCommand, type Tile } from './tiles';

/** `target` null: herkes için. */
export type StraitCommand =
  | { kind: 'closeStrait'; strait: StraitId; target: string | null }
  | { kind: 'openStrait'; strait: StraitId; target: string | null }
  | { kind: 'forceStrait'; strait: StraitId; target: null };
export type PickTarget = { kind: 'pickTarget'; strait: StraitId };
export type StraitTile = Tile<StraitCommand | PickTarget>;

/** Oyuncunun yedi geçitteki durumu. */
export const playerStraits = (state: GameState): StraitRow[] => (state.countries[state.playerId ?? ''] ? straitRows(state, state.playerId!) : []);

/** Geçidin adıyla kapatılabileceği, henüz kapatılmamış ülkeler. */
export function closeTargets(state: GameState, row: StraitRow): { id: string; name: string; note: string }[] {
  const closed = new Set(row.targets.map((t) => t.id));
  return straitTargets(state, row.strait, state.playerId!)
    .filter((t) => !closed.has(t.id))
    .map((t) => ({ id: t.id, name: t.name, note: t.war ? 'savaşta, bedelsiz' : formatShare(t.need) }));
}

/** Oyuncunun bu geçitte yapabilecekleri; her karo kendi kilit nedenini taşır. */
export function straitTiles(state: GameState, strait: StraitId, row = playerStraits(state).find((r) => r.strait === strait)): StraitTile[] {
  if (!row) return [];
  const tiles: StraitTile[] = [];
  if (row.mine && !row.shut) {
    if (closeTargets(state, row).length > 0) {
      tiles.push(unless(row.namedBlock, { id: 'closeOne', icon: 'sanction', label: 'Tek ülkeye kapat', effects: [down('relation')], hint: 'Savaştaki düşmana bedelsiz; barışta ilişki ve itibar düşer', command: { kind: 'pickTarget', strait } }));
    }
    tiles.push(
      unless(row.closeBlock, {
        id: 'closeAll',
        icon: 'lock',
        label: 'Herkese kapat',
        cost: costChip(state, 'closeStrait'),
        effects: [down('credibility'), { icon: 'threat', text: '▲', tone: 'bad' }],
        hint: 'Geçitten kimse geçemez',
        command: { kind: 'closeStrait', strait, target: null },
        confirm: true,
      }),
    );
  }
  for (const t of row.targets) {
    tiles.push(ready({ id: `open:${t.id}`, icon: 'access', label: t.name, note: t.war ? 'savaşta · yeniden aç' : 'yeniden aç', hint: `${row.name} geçidini ${t.name} gemilerine aç`, command: { kind: 'openStrait', strait, target: t.id } }));
  }
  if (row.shut || row.targets.length > 1) tiles.push(ready({ id: 'openAll', icon: 'access', label: 'Herkese aç', hint: 'Kendi kapatmanı kaldır', command: { kind: 'openStrait', strait, target: null } }));
  if (row.against) {
    tiles.push(unless(row.forceBlock, { id: 'force', icon: 'army', label: 'Zorla aç', effects: [down('relation')], hint: 'Donanmanla geçidi herkese açarsın', command: { kind: 'forceStrait', strait, target: null }, confirm: true }));
  }
  return tiles;
}

/** Komutu uygular; engel varsa durum aynı nesne kalır. */
export function runStrait(state: GameState, c: StraitCommand): GameState {
  const me = state.playerId;
  if (!me || !state.countries[me]) return state;
  switch (c.kind) {
    case 'closeStrait':
      return closeStrait(state, c.strait, me, c.target);
    case 'openStrait':
      return openStrait(state, c.strait, me, c.target ?? undefined);
    case 'forceStrait':
      return forceOpen(state, c.strait, me);
  }
}

/** Onaydan önceki özet: kopya durumda çalıştırılan komutun farkı ve süren bedeli. */
export function straitOutcome(state: GameState, c: StraitCommand): Outcome {
  const me = state.playerId!;
  const changes = changesBetween(state, runStrait(state, c), me, c.target);
  const gains: Chip[] = [];
  const losses: Chip[] = [];
  const notes: string[] = [];
  if (c.kind === 'closeStrait' && c.target === null) {
    const { price, hold } = closureImpact(state, c.strait, me);
    gains.push({ icon: 'trade', text: 'Onlara ▼', tone: 'good' });
    if (price > 0) losses.push({ icon: 'energy', text: `Fiyat +${formatShare(price)}`, tone: 'bad' });
    notes.push(`30 günde bir ${hold} sermaye`);
  }
  if (c.kind === 'forceStrait') {
    gains.push({ icon: 'trade', text: 'Yol açılır', tone: 'good' });
    notes.push(`${FORCED_DAYS} gün açık kalır`);
  }
  return { headings: ['Kazanç', 'Kayıp'], ...changes, gains: [...gains, ...changes.gains], losses: [...changes.losses, ...losses], dropped: [], notes };
}

export const straitName = (strait: StraitId): string => STRAIT_NAMES[strait];

/** Savaştaki düşmanlar ve seni ablukaya alanlar, düşmanın adıyla; kilitliler sonda. */
export function blockadeTiles(state: GameState): Tile<StateTileCommand>[] {
  const me = state.playerId;
  if (!me || !state.countries[me]) return [];
  const tiles = blockadeRows(state, me).map((row) => {
    const tile = blockadeTile(state, row.id) as Tile<StateTileCommand>;
    const power = seaPower(state, row.id) > 0 ? `donanman ${ratioText(row.ratio)}` : 'donanması yok';
    const note = row.against ? 'seni ablukada tutuyor' : tile.state === 'ready' ? power : tile.note;
    return { ...tile, id: `blockade:${row.id}`, label: row.name, note, hint: tile.state === 'locked' ? `${tile.hint} · ${power}` : tile.hint };
  });
  return tiles.sort((a, b) => Number(a.state === 'locked') - Number(b.state === 'locked'));
}
