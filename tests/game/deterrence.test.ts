import { describe, expect, it } from 'vitest';
import { cardsFor } from '../../src/game/actionCards';
import { adviseFor } from '../../src/game/advisor';
import { deterrenceView, shieldBadge, tableTerms } from '../../src/game/deterrence';
import { armyTiles, frontRows } from '../../src/game/forces';
import { noticesBetween, playerEventNotices } from '../../src/game/notifications';
import { outcomeOf } from '../../src/game/outcome';
import { runTile } from '../../src/game/tileCommands';
import { allTiles, findTile } from '../../src/game/tiles';
import { grantTreatyDirect } from '../../src/sim/diplomacy/treaties';
import { warKey } from '../../src/sim/military/war';
import { stepNuclear, strikeSite } from '../../src/sim/nuclear/program';
import type { GameState } from '../../src/sim/types';
import { classifyEntry } from '../../src/ui/logPanel';
import { at, patch } from '../sim/ambition/world';
import { arm, nuclearWorld, withProgram } from '../sim/nuclear/world';

const base = patch(nuclearWorld(), 'OYN', { diplomaticCapital: 100 });
const pressure = (s: GameState, id: string) => allTiles(s, id).find((g) => g.id === 'pressure')!.sections.flatMap((x) => x.tiles).map((t) => t.id);

describe('nükleer rozet', () => {
  it('silahlı, şemsiyeli, bilinen programlı; hiçbiri değilse yok', () => {
    expect(shieldBadge(base, 'ZAY')).toBeNull();
    expect(shieldBadge(arm(base, 'GUC'), 'GUC')).toEqual({ icon: 'nuclear', text: '100', by: null, tone: 'bad', label: 'Nükleer güç: yaklaşık 100 başlık' });
    expect(shieldBadge(grantTreatyDirect(arm(base, 'GUC'), 'GUC', 'ZAY', 'alliance'), 'ZAY')).toEqual({ icon: 'guarantee', text: '', by: 'GUC', tone: 'plain', label: 'GUC ülkesinin nükleer şemsiyesi altında' });
    expect(shieldBadge(withProgram(base, 'MER', { known: true, progress: 0.351 }), 'MER')).toEqual({ icon: 'nuclear', text: '%35', by: null, tone: 'plain', label: 'Nükleer program: %35' });
  });

  it('gizli program hiçbir yerde görünmez', () => {
    const secret = at(withProgram(base, 'MER', { progress: 0.6 }), 'OYN', 'MER', -60);
    const clean = at(base, 'OYN', 'MER', -60);
    expect(shieldBadge(secret, 'MER')).toBeNull();
    expect(allTiles(secret, 'MER')).toEqual(allTiles(clean, 'MER'));
    expect(adviseFor(secret, Infinity)).toEqual(adviseFor(clean, Infinity));
    expect(noticesBetween(clean, secret)).toEqual([]);
  });
});

describe('karolar', () => {
  const known = at(withProgram(base, 'MER', { known: true, progress: 0.4 }), 'OYN', 'MER', -60);

  it('bilinen programa karşı bıraktır ve vur; bilinmiyorsa yok', () => {
    expect(pressure(base, 'MER')).not.toContain('strikeSite');
    expect(pressure(known, 'MER')).toEqual(expect.arrayContaining(['ultimatum-endProgram', 'strikeSite']));
    expect(findTile(known, 'MER', 'strikeSite')).toMatchObject({ state: 'ready', icon: 'air', confirm: true });
    const weak = patch(known, 'OYN', { forces: { ...known.countries.OYN.forces, air: 0 } });
    expect(findTile(weak, 'MER', 'strikeSite')).toMatchObject({ state: 'locked', note: 'hava üstünlüğün yok' });
  });

  it('vur komutu ilerlemeyi yarılar, özeti bedeli gösterir', () => {
    const r = runTile(known, { kind: 'strikeSite', target: 'MER' });
    expect(r.ok).toBe(true);
    expect(r.state.nuclear!.programs.MER.progress).toBeCloseTo(0.2, 9);
    expect(runTile(r.state, { kind: 'strikeSite', target: 'MER' })).toMatchObject({ ok: false, message: 'Tesis yeni vuruldu' });
    const out = outcomeOf(known, { kind: 'strikeSite', target: 'MER' });
    expect(out.gains).toContainEqual({ icon: 'nuclear', text: '%40 → %20', tone: 'good' });
    expect(out.losses.some((c) => c.icon === 'relation')).toBe(true);
    expect(out.losses.some((c) => c.icon === 'threat')).toBe(true);
  });

  it('şemsiyeli hedefte koalisyon uyarısı düşmez', () => {
    const hot = patch(grantTreatyDirect(arm(base, 'GUC'), 'GUC', 'UZK', 'alliance'), 'OYN', { threat: 45 });
    const { notes } = outcomeOf(hot, { kind: 'war', target: 'UZK' });
    expect(notes[0]).toBe('GUC ülkesinin nükleer şemsiyesi altında');
    expect(notes).toContain('Bu tehditle sana karşı koalisyon kurulabilir');
  });

  it('cephe ilerleyince nükleer güce karşı masada olmayan şart vaat edilmez', () => {
    const w = (redLine?: number): GameState => ({ ...arm(base, 'UZK'), wars: { [warKey('OYN', 'UZK')]: { attacker: 'OYN', defender: 'UZK', since: 0, control: 60, kind: 'land', attackerStance: 'balanced', defenderStance: 'balanced', attackerCasualties: 0, defenderCasualties: 0, redLine } } });
    expect(tableTerms(base, 'UZK', true)).toBe('İlhak, uydu devlet, tazminat ya da silahsızlandırma isteyebilirsin.');
    expect(tableTerms(base, 'UZK', false)).toBe('Tazminat ya da silahsızlandırma isteyebilirsin.');
    expect(tableTerms(w(), 'UZK', false)).toBe('Tazminat isteyebilirsin; silahsızlandırma son kırmızı çizgiden sonra açılır.');
    expect(tableTerms(w(2), 'UZK', true)).toBe('Tazminat isteyebilirsin; silahsızlandırma son kırmızı çizgiden sonra açılır.');
    expect(tableTerms(w(3), 'UZK', true)).toBe('Silahsızlandırıp nükleer silahını alabilir ya da tazminat isteyebilirsin.');
  });

  it('savaş ilanı özeti nükleer gücü ve şemsiyeyi söyler; silahlıdan toprak alınmaz', () => {
    const armed = outcomeOf(arm(base, 'UZK'), { kind: 'war', target: 'UZK' });
    expect(armed.notes[0]).toBe('Nükleer güç: ülkenin yarısına varınca nükleer kriz çıkar, ilhak edilemez');
    expect(armed.gains.map((c) => c.text)).not.toContain('Toprak');
    const covered = outcomeOf(grantTreatyDirect(arm(base, 'GUC'), 'GUC', 'UZK', 'alliance'), { kind: 'war', target: 'UZK' });
    expect(covered.notes[0]).toBe('GUC ülkesinin nükleer şemsiyesi altında');
    expect(outcomeOf(base, { kind: 'war', target: 'UZK' }).gains.map((c) => c.text)).toContain('Toprak');
  });
});

describe('ordu paneli', () => {
  it('caydırıcılık karosu kalkanı bir bakışta söyler', () => {
    const note = (s: GameState) => armyTiles(s).find((t) => t.id === 'deterrence')!.note;
    expect(note(base)).toBe('Kalkanın yok');
    expect(note(arm(base, 'OYN'))).toBe('Nükleer güç · 100');
    expect(note(grantTreatyDirect(arm(base, 'GUC'), 'GUC', 'OYN', 'alliance'))).toBe('GUC şemsiyesi');
    expect(note(withProgram(base, 'OYN', { progress: 0.4 }))).toBe('Program %40');
    expect(armyTiles({ ...base, nuclear: undefined }).some((t) => t.id === 'deterrence')).toBe(false);
  });

  it('görünüm: süre, yıllık bedel, gizlilik ve engel', () => {
    const v = deterrenceView(base)!;
    expect(v).toMatchObject({ shield: null, warheads: 0, program: null, block: null, years: 4 });
    expect(v.yearlyCost).toBeCloseTo(base.countries.OYN.gdp * 0.004, 0);
    expect(deterrenceView(withProgram(base, 'OYN', { progress: 0.4 }))!.program).toEqual({ progress: 0.4, known: false, stalled: false, yearsLeft: 2.4, slowed: false });
    expect(deterrenceView(patch(withProgram(base, 'OYN', { progress: 0.4 }), 'OYN', { treasury: 0 }))!.program!.stalled).toBe(true);
    expect(deterrenceView(patch(base, 'OYN', { overlordId: 'GUC' }))!.block).toBe('Bağlı olduğun güç izin vermez');
  });

  it('cephe satırı düşmanın kırmızı çizgisini taşır', () => {
    const war = { attacker: 'OYN', defender: 'UZK', since: 0, control: 20, kind: 'land' as const, attackerStance: 'balanced' as const, defenderStance: 'balanced' as const, attackerCasualties: 0, defenderCasualties: 0 };
    const s = { ...base, wars: { 'OYN:UZK': war } };
    expect(frontRows(s)[0].redLine).toBeNull();
    expect(frontRows(arm(s, 'UZK'))[0].redLine).toBe(50);
  });
});

describe('danışman ve bildirim', () => {
  it('aranın bozuk olduğu ülkenin bilinen programını ve kendi programının ortaya çıkmasını bildirir', () => {
    const known = at(withProgram(base, 'MER', { known: true, progress: 0.4 }), 'OYN', 'MER', -30);
    const card = cardsFor(known, new Map(), 9).find((c) => c.id === 'nuclear-MER')!;
    expect(card).toMatchObject({ icon: 'nuclear', title: 'Nükleer silah peşinde', flags: ['MER'], chips: [{ icon: 'nuclear', text: '%40', tone: 'bad' }] });
    expect(adviseFor(at(known, 'OYN', 'MER', 10), Infinity).some((a) => a.id === 'nuclear-MER')).toBe(false);
    const text = (s: GameState) => adviseFor(s, Infinity).find((a) => a.id === 'nuclear-MER')!.text;
    expect(text(known)).toContain('Yalnız nükleer güçlerin yaptırımı yavaşlatır');
    expect(text(arm(known, 'OYN'))).toContain('Yaptırımın programı yavaşlatır');
    const mine = cardsFor(withProgram(base, 'OYN', { known: true, progress: 0.4 }), new Map(), 9).find((c) => c.id === 'reactor')!;
    expect(mine).toMatchObject({ icon: 'nuclear', title: 'Programın ortaya çıktı' });
    expect(adviseFor(withProgram(base, 'OYN', { progress: 0.4 }), Infinity).some((a) => a.id === 'reactor')).toBe(false);
  });

  it('ortaya çıkan program, yeni nükleer güç ve sana baskın kart verir', () => {
    const hidden = withProgram(base, 'MER', { progress: 0.4 });
    const shown = withProgram(base, 'MER', { known: true, progress: 0.4 });
    expect(noticesBetween(hidden, shown)).toEqual([expect.objectContaining({ tone: 'alert', title: 'Gizli nükleer program', countryId: 'MER' })]);
    expect(noticesBetween(shown, { ...shown, nuclear: { ...shown.nuclear!, programs: {}, arms: { MER: { base: 8, since: 5 } } } })).toEqual([expect.objectContaining({ tone: 'alert', title: 'Yeni nükleer güç', countryId: 'MER' })]);
    const target = patch(at(withProgram(base, 'OYN', { known: true, progress: 0.6 }), 'GUC', 'OYN', -60), 'OYN', { forces: { ...base.countries.OYN.forces, air: 0 } });
    const hit = strikeSite({ ...target, playerId: 'ZAY' }, 'GUC', 'OYN');
    const before = { ...target, playerId: 'OYN' };
    expect(noticesBetween(before, { ...hit, playerId: 'OYN' })).toContainEqual(expect.objectContaining({ tone: 'alert', title: 'Nükleer tesisin vuruldu', text: 'GUC vurdu: programın ilerlemesinin yarısı yok oldu.', countryId: 'GUC' }));
  });

  it('felaket okunması gereken pencereyle bildirilir', () => {
    const after = { ...base, nuclear: { ...base.nuclear!, fallout: 730 }, log: [...base.log, { day: 0, countryId: 'UZK', text: 'UZK nükleer silah kullandı. İki ülke de ağır yıkıma uğradı, savaş durdu' }] };
    expect(playerEventNotices(base, after)).toEqual([expect.objectContaining({ kind: 'nuclearDisaster', countryId: 'UZK', label: 'Nükleer felaket' })]);
    expect(playerEventNotices(after, after)).toEqual([]);
  });

  it('günlükte nükleer haberler Savaş süzgecindedir', () => {
    for (const t of ['MER ülkesinin gizli nükleer programı ortaya çıktı', 'MER nükleer silaha sahip oldu', 'MER, ZAY ülkesinin nükleer eşiğinde durdu']) expect(classifyEntry(t)).toBe('war');
  });
});

it('stepNuclear program yokken durumu değiştirmez', () => {
  expect(stepNuclear(base)).toBe(base);
});
