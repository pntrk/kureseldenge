import { describe, expect, it } from 'vitest';
import { newAchievements } from '../../src/game/achievements';
import { noticesBetween } from '../../src/game/notifications';
import { imposedTerms, warEndBanner } from '../../src/game/warEnd';
import { annex, resolveCombat, settlePeace } from '../../src/sim/military/combat';
import { warKey } from '../../src/sim/military/war';
import type { GameState } from '../../src/sim/types';
import { ambitionWorld, patch } from '../sim/ambition/world';
import { arm, nuclearWorld } from '../sim/nuclear/world';

const none = new Set<string>();
/** OYN (oyuncu) ile UZK savaşta; cephe `control` OYN'nin lehine. */
const fighting = (control: number, base: GameState = { ...ambitionWorld(), ambitions: { active: {}, rest: {} } }): GameState => ({
  ...base,
  wars: { [warKey('OYN', 'UZK')]: { attacker: 'OYN', defender: 'UZK', since: 0, control, kind: 'land', attackerStance: 'balanced', defenderStance: 'balanced', attackerCasualties: 0, defenderCasualties: 0 } },
  deployments: { 'OYN>UZK': 10_000, 'UZK>OYN': 900_000 },
});
/** Cephe tamamen çöktüğü gün. */
function rout(base?: GameState): [GameState, GameState] {
  const before = fighting(-99.9, base);
  return [before, resolveCombat(before)];
}

describe('savaşın bitişi', () => {
  it('ağır yenilgide dayatılan koşullar sayılır', () => {
    const [before, after] = rout();
    expect(after.wars).toEqual({});
    expect(imposedTerms(before, after, 'UZK')).toEqual(['ordun silahsızlandırıldı, beş yıl ağır silah yok']); // savaşı OYN başlatmıştı
    const paid = settlePeace(fighting(-60), 'UZK', 'OYN', 'reparations').state;
    expect(imposedTerms(fighting(-60), paid, 'UZK')).toEqual(['üç yıl savaş tazminatı ödeyeceksin']);
    const vassal = settlePeace(fighting(-99.9), 'UZK', 'OYN', 'vassal').state;
    expect(imposedTerms(fighting(-99.9), vassal, 'UZK')).toEqual(['uydu devleti oldun']);
  });

  it('beyaz barış, kazanılan savaş ve ilhak yenilgi sayılmaz', () => {
    expect(imposedTerms(fighting(0), settlePeace(fighting(0), 'UZK', 'OYN', 'whitePeace').state, 'UZK')).toEqual([]);
    expect(imposedTerms(fighting(80), settlePeace(fighting(80), 'OYN', 'UZK', 'reparations').state, 'UZK')).toEqual([]);
    expect(imposedTerms(fighting(100), annex(fighting(100), 'OYN', 'UZK'), 'UZK')).toEqual([]);
  });

  it('yenilgi Barışçı başarımını açmaz, bildirimi uyarıdır ve koşulları yazar', () => {
    const [before, after] = rout();
    expect(newAchievements(before, after, none)).not.toContain('PEACEMAKER');
    expect(newAchievements(fighting(0), settlePeace(fighting(0), 'OYN', 'UZK', 'whitePeace').state, none)).toContain('PEACEMAKER');
    const [note] = noticesBetween(before, after);
    expect(note).toMatchObject({ tone: 'alert', title: 'Savaşı kaybettin' });
    expect(note.text).toBe('UZK ile savaş ağır koşullarla bitti: ordun silahsızlandırıldı, beş yıl ağır silah yok.');
  });

  it('nükleer felaketle biten savaş barış sayılmaz', () => {
    const before = fighting(60, arm({ ...nuclearWorld(), ambitions: { active: {}, rest: {} } }, 'UZK'));
    const after: GameState = { ...before, wars: {}, nuclear: { ...before.nuclear!, fallout: 700 } };
    expect(newAchievements(before, after, none)).not.toContain('PEACEMAKER');
    expect(noticesBetween(before, after).map((n) => n.title)).not.toContain('Savaş sona erdi');
    expect(warEndBanner(before, after, 'UZK', 'Uzak')).toMatchObject({ tone: 'alert', kicker: 'Nükleer Felaket', title: 'Kazananı Olmayan Savaş' });
  });

  it('ekran şeridi yenilgide zafer kutlamaz', () => {
    const [before, after] = rout();
    expect(warEndBanner(before, after, 'UZK', 'Uzak')).toEqual({ tone: 'alert', kicker: 'Ağır Yenilgi', title: 'Uzak Karşısında Yenildin', detail: 'Barışın bedeli: ordun silahsızlandırıldı, beş yıl ağır silah yok.' });
    expect(warEndBanner(fighting(0), settlePeace(fighting(0), 'OYN', 'UZK', 'whitePeace').state, 'UZK', 'Uzak')).toMatchObject({ tone: 'victory', title: 'Uzak ile Savaş Sonlandı' });
    expect(warEndBanner(fighting(100), annex(fighting(100), 'OYN', 'UZK'), 'UZK', 'Uzak')).toMatchObject({ tone: 'victory', kicker: 'Cephe Zaferi' });
  });

  it('silahsızlandırılan oyuncunun ordu grupları yeni mevcuda sığar', () => {
    const armed = patch(ambitionWorld(), 'OYN', { forces: { infantry: 400_000, armor: 2_000, air: 400, navy: 60, drones: 300 } });
    const groups = { ...armed, ambitions: { active: {}, rest: {} }, armyGroups: [{ ...armed.armyGroups[0], ownerId: 'OYN', assignedTo: null, forces: { infantry: 390_000, armor: 1_900, air: 390, navy: 55, drones: 290 } }] } as GameState;
    const [, after] = rout(groups);
    const held = after.armyGroups.filter((g) => g.ownerId === 'OYN');
    for (const u of ['infantry', 'armor', 'air', 'navy', 'drones'] as const) expect(held.reduce((n, g) => n + g.forces[u], 0), u).toBeLessThanOrEqual(after.countries.OYN.forces[u] + 0.01);
  });
});
