import { describe, expect, it } from 'vitest';
import { cardsFor, runCardCommand } from '../../src/game/actionCards';
import { adviseFor } from '../../src/game/advisor';
import { ambitionLine } from '../../src/game/ambitions';
import { outcomeOf } from '../../src/game/outcome';
import { runTile } from '../../src/game/tileCommands';
import { ambitionTiles, findTile } from '../../src/game/tiles';
import { capitalCostFor } from '../../src/sim/diplomacy/geopolitics';
import { declareWar } from '../../src/sim/military/war';
import type { GameState } from '../../src/sim/types';
import { classifyEntry } from '../../src/ui/logPanel';
import { ambitionWorld, at, patch, withAmbition } from '../sim/ambition/world';

const base = patch(ambitionWorld(), 'OYN', { diplomaticCapital: 60 });
const secret = withAmbition(at(at(base, 'MER', 'ZAY', -60), 'MER', 'OYN', 10), 'MER', { kind: 'dominate', target: 'ZAY' });
const open = withAmbition(secret, 'MER', { kind: 'dominate', target: 'ZAY', known: true });
const tile = (s: GameState, id: string) => ambitionTiles(s, 'MER').find((t) => t.id === id)!;

describe('niyet satırı', () => {
  it('gizli niyetin türünü, hedefini ve ölçüsünü hiçbir alanda söylemez', () => {
    const line = ambitionLine(secret, 'MER')!;
    expect(line).toMatchObject({ known: false, label: 'Niyeti gizli', target: null, progress: 0 });
    expect(JSON.stringify(line)).not.toMatch(/ZAY|dominate|contain|Boyun|Çevrele|kat/);
    expect(line).toEqual(ambitionLine(withAmbition(base, 'MER', { kind: 'contain', target: 'GUC' }), 'MER'));
  });

  it('bilinen niyet: ad, hedef, ilerleme ve ölçü; hedefi olmayanda ve sende yoktur', () => {
    expect(ambitionLine(open, 'MER')).toMatchObject({ known: true, kind: 'dominate', label: 'Boyun eğdirmek', target: 'ZAY', detail: expect.stringMatching(/^Güç/) });
    expect(ambitionLine(withAmbition(base, 'MER', { kind: 'circle', target: null }), 'MER')).toMatchObject({ known: true, label: 'Dost çemberi', target: null, detail: 'Ortak 0/3' });
    expect(ambitionLine(base, 'MER')).toBeNull();
    expect(ambitionLine(open, 'OYN')).toBeNull();
  });
});

describe('niyet karoları', () => {
  it('gizliyken yalnız öğrenmek açık; öğrenince ifşa ve destek açılır', () => {
    expect(ambitionTiles(secret, 'MER').map((t) => [t.id, t.state])).toEqual([['probe', 'ready'], ['expose', 'locked'], ['back', 'locked']]);
    expect(ambitionTiles(open, 'MER').map((t) => [t.id, t.state])).toEqual([['expose', 'ready'], ['back', 'ready']]);
    expect(tile(secret, 'probe').cost!.text).toBe(String(capitalCostFor(base, 'probe')));
    expect(tile(open, 'expose').confirm && tile(open, 'back').confirm).toBe(true);
    expect(findTile(open, 'MER', 'back')?.id).toBe('back');
    expect(ambitionTiles(base, 'MER')).toEqual([]);
  });

  it('açık türde ifşa yoktur; sermaye yetmezse kilitlidir', () => {
    expect(ambitionTiles(withAmbition(base, 'MER', { kind: 'circle', target: null }), 'MER').map((t) => t.id)).toEqual(['back']);
    expect(tile(patch(open, 'OYN', { diplomaticCapital: 2 }), 'expose')).toMatchObject({ state: 'locked', note: expect.stringContaining('sermaye') });
  });

  it('komutlar çalışır, ikinci kez reddedilir; destek verilmişse karo işaretlidir', () => {
    const learned = runTile(secret, { kind: 'probe', target: 'MER' });
    expect(learned).toMatchObject({ ok: true, message: 'MER ülkesinin niyeti: Boyun eğdirmek (ZAY)' });
    expect(runTile(learned.state, { kind: 'probe', target: 'MER' }).ok).toBe(false);
    const backed = runTile(open, { kind: 'back', target: 'MER' }).state;
    expect(ambitionTiles(backed, 'MER').find((t) => t.id === 'back')).toMatchObject({ state: 'info', note: 'Destekliyorsun' });
    expect(runTile(backed, { kind: 'back', target: 'MER' })).toMatchObject({ ok: false, state: backed });
  });

  it('onay özeti kimin kızacağını ve kazancı gösterir', () => {
    const expose = outcomeOf(open, { kind: 'expose', target: 'MER' });
    expect(expose.gains).toContainEqual({ icon: 'relation', text: 'ZAY +10', tone: 'good' });
    expect(expose.losses).toContainEqual({ icon: 'relation', text: '−12', tone: 'bad' });
    expect(expose.notes[0]).toContain('bir yıl');
    const mine = outcomeOf(withAmbition(base, 'MER', { kind: 'dominate', target: 'OYN', known: true }), { kind: 'expose', target: 'MER' });
    expect(mine.gains).toEqual([{ icon: 'war', text: 'Saldırması zorlaşır', tone: 'good' }]);
    const ring = outcomeOf(withAmbition(base, 'MER', { kind: 'contain', target: 'OYN', known: true }), { kind: 'expose', target: 'MER' });
    expect(ring.gains).toEqual([{ icon: 'blockade', text: 'Kimseyi çeviremez', tone: 'good' }]);
    const back = outcomeOf(open, { kind: 'back', target: 'MER' });
    expect(back.angry).toEqual([{ id: 'ZAY', delta: -12 }]);
    expect(back.notes[0]).toContain('+15');
  });
});

describe('danışman', () => {
  const ids = (s: GameState) => adviseFor(s, Infinity).map((a) => a.id);
  const near = { ...base, neighbors: { ...base.neighbors, OYN: ['UZK', 'MER'], MER: [...base.neighbors.MER, 'OYN'] } };
  const hostile = at(near, 'MER', 'OYN', -40);

  it('seni hedef aldığı bilinen ülkeyi bildirir; gizliyken hedefi ele vermeden niyetini sorgulatır', () => {
    const aimed = (known: boolean) => withAmbition(hostile, 'MER', { kind: 'dominate', target: 'OYN', ...(known ? { known: true as const } : {}) });
    expect(ids(aimed(false))).toContain('secret-MER');
    expect(ids(aimed(false))).not.toContain('aimed-MER');
    const quiet = adviseFor(withAmbition(hostile, 'MER', { kind: 'dominate', target: 'ZAY' }), Infinity).find((a) => a.id === 'secret-MER');
    expect(adviseFor(aimed(false), Infinity).find((a) => a.id === 'secret-MER')).toEqual(quiet);
    expect(ids(aimed(true))).toContain('aimed-MER');
    expect(ids(aimed(true))).not.toContain('secret-MER');
    expect(ids(withAmbition(hostile, 'MER', { kind: 'dominate', target: 'OYN', known: true, exposed: 0 }))).not.toContain('aimed-MER');
    expect(ids({ ...withAmbition(hostile, 'MER', { kind: 'dominate', target: 'OYN', known: true, exposed: 0 }), day: 365 })).toContain('aimed-MER'); // ifşanın etkisi bitti
    expect(ids(declareWar(aimed(true), 'MER', 'OYN'))).not.toContain('aimed-MER'); // savaş başladı: bu öğüt geç kaldı
    expect(ids(withAmbition(hostile, 'MER', { kind: 'contain', target: 'OYN', known: true }))).toContain('aimed-MER');
  });

  it('dost ya da uzak ülkenin gizlisi dert edilmez', () => {
    expect(ids(withAmbition(near, 'MER', { kind: 'dominate', target: 'OYN' }))).not.toContain('secret-MER');
    expect(ids(withAmbition(at(base, 'GUC', 'OYN', -60), 'GUC', { kind: 'dominate', target: 'MER' }))).not.toContain('secret-GUC');
  });

  it('kartları vardır; "Niyetini öğren" tek tıkla çalışır', () => {
    const s = withAmbition(hostile, 'MER', { kind: 'dominate', target: 'OYN' });
    const card = cardsFor(s, new Map(), 9).find((c) => c.id === 'secret-MER')!;
    expect(card).toMatchObject({ flags: ['MER'], main: { label: 'Niyetini öğren', command: { kind: 'probe', id: 'MER' }, blocked: null } });
    const done = runCardCommand(s, { kind: 'probe', id: 'MER' });
    expect(done.ok).toBe(true);
    const alarm = cardsFor(done.state, new Map(), 9).find((c) => c.id === 'aimed-MER')!;
    expect(alarm).toMatchObject({ severity: 'warning', title: 'Seni gözüne kestirdi', flags: ['MER'], main: { label: 'Karşılık ver', command: { kind: 'open', action: { kind: 'country', id: 'MER', aim: true } } } });
  });
});

describe('günlük', () => {
  it('hedef haberleri doğru süzgeçte: boyun eğdirmek savaş, öne geçmek ekonomi, ötekiler diplomasi', () => {
    expect(classifyEntry('MER hedefine ulaştı: ZAY boyun eğdi')).toBe('war');
    expect(classifyEntry('MER ekonomide OYN ülkesini geçti')).toBe('economy');
    expect(classifyEntry('MER artık enerji için OYN ülkesine muhtaç değil')).toBe('economy');
    expect(classifyEntry('MER hedefine ulaştı: GUC çevrelendi')).toBe('diplomacy');
    expect(classifyEntry('MER kendine güçlü bir koruyucu buldu')).toBe('diplomacy');
    expect(classifyEntry('MER çevresinde bir dost çemberi kurdu')).toBe('diplomacy');
  });
});
