import { describe, expect, it } from 'vitest';
import { pursueAmbition } from '../../../src/sim/ambition/conduct';
import { stepAmbition } from '../../../src/sim/ambition/engine';
import { measure, warTemper } from '../../../src/sim/ambition/measure';
import { ambitionKnown, backAmbition, backBlock, exposeAmbition, exposeBlock, learnAmbition, learnBlock } from '../../../src/sim/ambition/player';
import { respondToProposal, sendEnvoy } from '../../../src/sim/diplomacy/actions';
import { capitalCostFor } from '../../../src/sim/diplomacy/geopolitics';
import { getRelation, isGuaranteeing } from '../../../src/sim/diplomacy/relations';
import { grantTreatyDirect } from '../../../src/sim/diplomacy/treaties';
import { declareWar } from '../../../src/sim/military/war';
import type { GameState } from '../../../src/sim/types';
import { setSupply, tradeWorld } from '../trade/world';
import { ambitionWorld, at, patch, withAmbition } from './world';

const world = patch(ambitionWorld(), 'OYN', { diplomaticCapital: 60 });
const plotting = withAmbition(at(at(world, 'MER', 'ZAY', -60), 'MER', 'OYN', 10), 'MER', { kind: 'dominate', target: 'ZAY' });
const capital = (s: GameState) => s.countries.OYN.diplomaticCapital!;
const known = (s: GameState, id = 'MER') => withAmbition(s, id, { ...s.ambitions!.active[id], known: true });

describe('niyetini öğren', () => {
  it('gizli hedefi bir kez, bedeliyle açar; açık hedefte ve hedefsizde iş yoktur', () => {
    expect(ambitionKnown(plotting, 'MER')).toBe(false);
    const s = learnAmbition(plotting, 'MER');
    expect(ambitionKnown(s, 'MER')).toBe(true);
    expect(capital(s)).toBe(60 - capitalCostFor(world, 'probe'));
    expect(learnBlock(s, 'MER')).toBe('Niyeti zaten biliniyor');
    expect(learnAmbition(s, 'MER')).toBe(s);
    expect(learnBlock(withAmbition(world, 'MER', { kind: 'circle', target: null }), 'MER')).toBe('Niyeti zaten biliniyor');
    expect(learnBlock(world, 'MER')).toBe('Belirli bir hedefi yok');
    const poor = patch(plotting, 'OYN', { diplomaticCapital: 3 });
    expect(learnAmbition(poor, 'MER')).toBe(poor);
  });

  it('ittifak, istihbarat paylaşımı ya da oradaki elçi niyeti kendiliğinden açar; ticaret açmaz', () => {
    expect(ambitionKnown(grantTreatyDirect(plotting, 'OYN', 'MER', 'alliance'), 'MER')).toBe(true);
    expect(ambitionKnown(grantTreatyDirect(plotting, 'OYN', 'MER', 'intelSharing'), 'MER')).toBe(true);
    expect(ambitionKnown(sendEnvoy(plotting, 'OYN', 'MER', 'improve').state, 'MER')).toBe(true);
    expect(ambitionKnown(grantTreatyDirect(plotting, 'OYN', 'MER', 'trade'), 'MER')).toBe(false);
  });
});

describe('ifşa et', () => {
  it('ülkeyi yalnızlaştırır, hedefindekini sana yaklaştırır ve savaşını zorlaştırır', () => {
    const before = known(plotting);
    const s = exposeAmbition(before, 'MER');
    const moved = (a: string, b: string) => Math.round(getRelation(s, a, b) - getRelation(before, a, b));
    expect(moved('MER', 'OYN')).toBe(-12);
    expect(moved('MER', 'ZAY')).toBe(-10);
    expect(moved('MER', 'GUC')).toBe(-5);
    expect(moved('ZAY', 'OYN')).toBe(10);
    expect(s.countries.MER.threat! - (before.countries.MER.threat ?? 0)).toBeCloseTo(8, 6);
    expect(capital(s)).toBe(60 - capitalCostFor(world, 'expose'));
    expect(warTemper(s, 'MER', 'ZAY').hate).toBeLessThan(warTemper(before, 'MER', 'ZAY').hate);
    expect(exposeBlock(s, 'MER')).toBe('Zaten ifşa edildi');
    expect(exposeAmbition(s, 'MER')).toBe(s);
  });

  it('etkisi bir yıl sürer; sonra yeniden ifşa edilebilir', () => {
    const s = { ...known(plotting), day: 10 };
    const told = exposeAmbition(s, 'MER');
    expect(exposeBlock({ ...told, day: 374 }, 'MER')).toBe('Zaten ifşa edildi');
    expect(exposeBlock({ ...told, day: 375 }, 'MER')).toBeNull();
    expect(warTemper({ ...told, day: 375 }, 'MER', 'ZAY')).toEqual(warTemper(s, 'MER', 'ZAY'));
  });

  it('çevreleyen ifşa edilince bir yıl kimseye yanaşamaz, garanti veremez', () => {
    const rival = at(at(known(withAmbition(world, 'GUC', { kind: 'contain', target: 'MER' }), 'GUC'), 'GUC', 'ZAY', 60), 'GUC', 'MER', -60);
    const told = exposeAmbition(rival, 'GUC');
    const helps = (s: GameState) => isGuaranteeing(pursueAmbition(s, 'GUC'), 'GUC', 'ZAY');
    expect(helps(rival)).toBe(true);
    expect(helps(told)).toBe(false);
    expect(helps({ ...told, day: told.day + 366 })).toBe(true);
  });

  it('hedefiyle savaşanı ifşa etmek boşunadır; desteklediğini ifşa edemezsin, ifşa ettiğini destekleyemezsin', () => {
    expect(exposeBlock(declareWar(known(plotting), 'MER', 'ZAY'), 'MER')).toBe('Hedefiyle zaten savaşıyor');
    expect(exposeBlock(backAmbition(known(plotting), 'MER'), 'MER')).toBe('Destekliyorsun');
    const told = exposeAmbition(known(plotting), 'MER');
    expect(backBlock(at(told, 'MER', 'OYN', 10), 'MER')).toBe('Niyetini ifşa ettin');
  });

  it('bilinmeyen ya da gizli olmayan niyet ifşa edilmez; hedef sensen de ifşa edebilirsin', () => {
    expect(exposeBlock(plotting, 'MER')).toBe('Önce öğren');
    expect(exposeBlock(withAmbition(world, 'MER', { kind: 'circle', target: null }), 'MER')).toBe('Gizli bir niyeti yok');
    const mine = known(withAmbition(world, 'MER', { kind: 'dominate', target: 'OYN' }));
    const s = exposeAmbition(mine, 'MER');
    expect(Math.round(getRelation(s, 'MER', 'OYN') - getRelation(mine, 'MER', 'OYN'))).toBe(-12);
    expect(s.ambitions!.active.MER.exposed).toBe(0);
  });
});

describe('destekle', () => {
  it('iki yanın ilişkisini değiştirir, hedefi kolaylaştırır; bir kez alınır', () => {
    const before = known(plotting);
    const s = backAmbition(before, 'MER');
    expect(getRelation(s, 'MER', 'OYN') - getRelation(before, 'MER', 'OYN')).toBe(12);
    expect(getRelation(s, 'ZAY', 'OYN') - getRelation(before, 'ZAY', 'OYN')).toBe(-12);
    expect(capital(s)).toBe(60 - capitalCostFor(world, 'back'));
    expect(warTemper(s, 'MER', 'ZAY').ratio).toBeLessThan(warTemper(before, 'MER', 'ZAY').ratio);
    expect(backBlock(s, 'MER')).toBe('Zaten destekliyorsun');
    expect(s.ambitions!.active.MER.known).toBe(true); // ittifak bitse de desteklediğin niyet açık kalır
    expect(backAmbition(s, 'MER')).toBe(s);
  });

  it('her türde ilerlemeyi hemen artırır', () => {
    const progress = (s: GameState, id = 'MER') => measure(s, id, s.ambitions!.active[id]).progress;
    const scaled = (share: number) => Object.fromEntries(Object.entries(world.countries.MER.forces).map(([k, n]) => [k, n * share])) as GameState['countries'][string]['forces'];
    const cases: [GameState, string][] = [
      [known(patch(plotting, 'ZAY', { forces: scaled(0.6) })), 'MER'], // üstünlüğü 2,2 kat: henüz yetmiyor
      [withAmbition(at(world, 'UZK', 'GUC', -40), 'UZK', { kind: 'contain', target: 'GUC', known: true }), 'UZK'],
      [withAmbition(at(world, 'MER', 'GUC', -60), 'MER', { kind: 'shelter', target: 'GUC' }), 'MER'],
      [withAmbition(patch(world, 'MER', { gdp: 2.6e12 }), 'MER', { kind: 'surpass', target: 'UZK', base: 0.85 }), 'MER'],
      [withAmbition(world, 'MER', { kind: 'circle', target: null }), 'MER'],
    ];
    for (const [s, id] of cases) {
      const backed = backAmbition(s, id);
      expect(backed, s.ambitions!.active[id].kind).not.toBe(s);
      expect(progress(backed, id), s.ambitions!.active[id].kind).toBeGreaterThan(progress(s, id));
    }
    const buyer: GameState = { ...setSupply(tradeWorld(), 'GEO', { energy: { self: 0.4, shares: { RUS: 1 } } }), personalities: { GEO: 'balanced' } };
    const thirsty = withAmbition(at(buyer, 'GEO', 'RUS', -20), 'GEO', { kind: 'selfRely', target: 'RUS', good: 'energy', base: 0.6 });
    expect(progress(backAmbition(thirsty, 'GEO'), 'GEO')).toBeGreaterThan(progress(thirsty, 'GEO'));
  });

  it('hedef sensen, müttefikinse, savaştaysanız ya da aranız soğuksa desteklenmez', () => {
    const s = known(plotting);
    expect(backBlock(plotting, 'MER')).toBe('Önce öğren');
    expect(backBlock(known(withAmbition(world, 'MER', { kind: 'dominate', target: 'OYN' })), 'MER')).toBe('Hedefi sensin');
    expect(backBlock(grantTreatyDirect(s, 'OYN', 'ZAY', 'alliance'), 'MER')).toBe('Hedefi müttefikin');
    expect(backBlock(at(s, 'MER', 'OYN', -1), 'MER')).toBe('Aranız soğuk');
    const near = { ...s, neighbors: { ...s.neighbors, MER: [...s.neighbors.MER, 'OYN'], OYN: [...s.neighbors.OYN, 'MER'] } };
    expect(backBlock(declareWar(near, 'OYN', 'MER'), 'MER')).toBe('Savaştasınız');
  });

  it('desteklenen ülke ulaşınca sana +15; bıraktığı hedefin desteği yenisine geçmez', () => {
    const racing = withAmbition(patch(world, 'MER', { gdp: 3.1e12 }), 'MER', { kind: 'surpass', target: 'UZK', base: 0.9, backed: true });
    const done = stepAmbition(racing, 'MER');
    expect(getRelation(done, 'MER', 'OYN') - getRelation(racing, 'MER', 'OYN')).toBe(15);
    const dropped = stepAmbition(patch({ ...racing, day: 5000 }, 'MER', { gdp: 2.8e12 }), 'MER');
    expect(getRelation(dropped, 'MER', 'OYN')).toBe(getRelation(racing, 'MER', 'OYN'));
    const again = stepAmbition({ ...dropped, day: 5200 }, 'MER');
    expect(again.ambitions!.active.MER).toBeDefined();
    expect(again.ambitions!.active.MER.backed).toBeUndefined();
  });
});

describe('koruma isteği', () => {
  const asked: GameState = { ...world, incomingProposals: [{ id: 'p', from: 'MER', kind: 'protect', createdDay: 0, expiresDay: 60, summary: 'Koruma isteği' }] };
  it('kabul bedelsiz garanti verir; ret ilişkiyi biraz soğutur', () => {
    const yes = respondToProposal(asked, 'p', true);
    expect(isGuaranteeing(yes, 'OYN', 'MER')).toBe(true);
    expect(capital(yes)).toBe(60);
    const no = respondToProposal(asked, 'p', false);
    expect(isGuaranteeing(no, 'OYN', 'MER')).toBe(false);
    expect(getRelation(no, 'OYN', 'MER') - getRelation(asked, 'OYN', 'MER')).toBe(-3);
  });
});
