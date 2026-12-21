import { describe, expect, it } from 'vitest';
import {
  applyToJoinBloc,
  blocsOf,
  createBloc,
  enqueueIncomingProposal,
  envoysOf,
  guaranteeIndependence,
  inviteToBloc,
  leaveBloc,
  MAX_ENVOYS,
  recallEnvoy,
  requestTechTransfer,
  respondToProposal,
  revokeGuarantee,
  sendDiplomaticNote,
  sendEnvoy,
  sendUltimatum,
} from '../../../src/sim/diplomacy/actions';
import {
  diplomaticFiscalMods,
  diplomaticGrowth,
  diplomaticIntelBonus,
  diplomaticResearchBonus,
  diplomaticSupplyBonus,
  driftRelations,
  energyPactShield,
} from '../../../src/sim/diplomacy/effects';
import { adjustRelation, getRelation, hasTreaty, isGuaranteeing } from '../../../src/sim/diplomacy/relations';
import { cancelTreaty, proposeTreaty } from '../../../src/sim/diplomacy/treaties';
import { resourceGrowth } from '../../../src/sim/energy';
import { createGame } from '../../../src/sim/game';
import { fuelSupplyFactor } from '../../../src/sim/military/strategy';
import { declareWar, isAtWar } from '../../../src/sim/military/war';
import { startResearch, stepResearch } from '../../../src/sim/tech/engine';
import { makeCountry } from '../../helpers';

describe('gelişmiş ekonomi, savunma ve bilim anlaşmaları', () => {
  it('gümrük birliği ticaret önkoşulu ister, vergi verimliliği ve ek büyüme verir; ticaret iptalinde düşer', () => {
    let g = createGame(
      [makeCountry({ id: 'A', exports: ['industry'] }), makeCountry({ id: 'B', exports: ['agriculture'] })],
      'A',
      { A: ['B'], B: ['A'] },
    );
    g = adjustRelation(g, 'A', 'B', 50);

    const blocked = proposeTreaty(g, 'A', 'B', 'customsUnion');
    expect(blocked.result.blocked).toBe(true);
    expect(blocked.result.accepted).toBe(false);

    g = proposeTreaty(g, 'A', 'B', 'trade').state;
    const cu = proposeTreaty(g, 'A', 'B', 'customsUnion');
    expect(cu.result.accepted).toBe(true);
    g = cu.state;

    const mods = diplomaticFiscalMods(g, 'A');
    expect(mods.taxBonus).toBeGreaterThan(0.04);
    expect(diplomaticGrowth(g, 'A', 2e12).some((r) => r.label === 'Gümrük birliği')).toBe(true);

    // Ticaret iptal edilince gümrük birliği de düşer
    g = cancelTreaty(g, 'A', 'B', 'trade');
    expect(hasTreaty(g, 'A', 'B', 'customsUnion')).toBe(false);
  });

  it('enerji anlaşması ihracatçı gerektirir, ithalatçıyı fiyat şokundan korur ve cephe yakıtını yükseltir', () => {
    let g = createGame(
      [makeCountry({ id: 'IMP', exports: ['industry'] }), makeCountry({ id: 'EXP', exports: ['oil', 'gas'] }), makeCountry({ id: 'NO', exports: ['tourism'] })],
      'IMP',
    );
    g = { ...g, energyPrice: 1.8 };
    g = adjustRelation(g, 'IMP', 'EXP', 40);
    g = adjustRelation(g, 'IMP', 'NO', 40);

    // İki ithalatçı arasında enerji anlaşması engellenir
    expect(proposeTreaty(g, 'IMP', 'NO', 'energyPact').result.blocked).toBe(true);

    const baseHit = resourceGrowth(g, 'IMP').find((r) => r.label === 'Enerji fiyatı')!.amount;
    const baseFuel = fuelSupplyFactor(g, 'IMP');

    const res = proposeTreaty(g, 'IMP', 'EXP', 'energyPact');
    expect(res.result.accepted).toBe(true);
    g = res.state;

    expect(energyPactShield(g, 'IMP')).toBeGreaterThan(0.3);
    const shieldedHit = resourceGrowth(g, 'IMP').find((r) => r.label === 'Enerji fiyatı')!.amount;
    expect(shieldedHit).toBeGreaterThan(baseHit); // daha az negatif
    expect(fuelSupplyFactor(g, 'IMP')).toBeGreaterThan(baseFuel);
  });

  it('kredi hattı borç faizini düşürür; istihbarat ve askeri üs savaş bonusları verir', () => {
    let g = createGame([makeCountry({ id: 'A', gdp: 3e12 }), makeCountry({ id: 'B', gdp: 5e11 })], 'A');
    g = adjustRelation(g, 'A', 'B', 60);
    g = proposeTreaty(g, 'A', 'B', 'creditLine').state;
    expect(diplomaticFiscalMods(g, 'B').interestCut).toBeGreaterThan(0.004);

    // Askeri üs önce geçiş veya ittifak ister
    expect(proposeTreaty(g, 'A', 'B', 'militaryBase').result.blocked).toBe(true);
    g = proposeTreaty(g, 'A', 'B', 'militaryAccess').state;
    g = proposeTreaty(g, 'A', 'B', 'militaryBase').state;
    g = proposeTreaty(g, 'A', 'B', 'intelSharing').state;

    expect(diplomaticSupplyBonus(g, 'A')).toBeGreaterThan(0.07);
    expect(diplomaticIntelBonus(g, 'A')).toBeGreaterThan(0.04);
  });

  it('Ar-Ge ortaklığı araştırma hızını artırır ve teknoloji transferi ilerleme kazandırır', () => {
    let g = createGame(
      [
        makeCountry({ id: 'A', treasury: 5e10, techs: [] }),
        makeCountry({ id: 'B', exports: ['tech'], techs: ['eco_digital', 'mil_infantry'] }),
      ],
      'A',
    );
    g = adjustRelation(g, 'A', 'B', 55);
    g = startResearch(g, 'A', 'eco_digital');

    const slowStep = stepResearch(g);
    const slowProg = slowStep.countries.A.research[0].progress;

    g = proposeTreaty(g, 'A', 'B', 'researchPact').state;
    expect(diplomaticResearchBonus(g, 'A')).toBeGreaterThan(0.15);
    const fastStep = stepResearch(g);
    expect(fastStep.countries.A.research[0].progress).toBeGreaterThan(slowProg);

    const tx = requestTechTransfer(g, 'A', 'B');
    expect(tx.result.accepted).toBe(true);
    expect(tx.state.countries.A.research[0].progress).toBeGreaterThan(40);
  });
});

describe('elçiler, garantiler, çok taraflı bloklar, ültimatom ve gelen teklifler', () => {
  it('elçi görevlendirme 3 yuva ile sınırlıdır ve ilişkileri kaydırır', () => {
    let g = createGame(
      ['A', 'B', 'C', 'D', 'E'].map((id) => makeCountry({ id })),
      'A',
    );
    expect(sendEnvoy(g, 'A', 'B', 'improve').ok).toBe(true);
    g = sendEnvoy(g, 'A', 'B', 'improve').state;
    g = sendEnvoy(g, 'A', 'C', 'improve').state;
    g = sendEnvoy(g, 'A', 'D', 'undermine').state;
    expect(envoysOf(g, 'A')).toHaveLength(MAX_ENVOYS);
    expect(sendEnvoy(g, 'A', 'E', 'improve').ok).toBe(false);

    const drifted = driftRelations(g, 10);
    expect(getRelation(drifted, 'A', 'B')).toBeGreaterThan(2);
    expect(getRelation(drifted, 'A', 'D')).toBeLessThan(-2);

    g = recallEnvoy(g, 'A', 'B');
    expect(envoysOf(g, 'A')).toHaveLength(2);
  });

  it('bağımsızlık garantisi ve savunma bloğu saldırıda koruyucuları savaşa çağırır', () => {
    let g = createGame(
      [makeCountry({ id: 'ATT' }), makeCountry({ id: 'DEF' }), makeCountry({ id: 'GUA' }), makeCountry({ id: 'BLK' })],
      'ATT',
      { ATT: ['DEF', 'GUA', 'BLK'], DEF: ['ATT'], GUA: ['ATT'], BLK: ['ATT'] },
    );
    g = guaranteeIndependence(g, 'GUA', 'DEF');
    expect(isGuaranteeing(g, 'GUA', 'DEF')).toBe(true);

    g = adjustRelation(g, 'BLK', 'DEF', 60);
    const created = createBloc(g, 'BLK', 'Kuzey Savunma Paktı', 'defense');
    expect(created.ok).toBe(true);
    g = created.state;
    const blocId = blocsOf(g, 'BLK')[0].id;
    const inv = inviteToBloc(g, 'BLK', 'DEF', blocId);
    expect(inv.result.accepted).toBe(true);
    g = inv.state;

    const atWar = declareWar(g, 'ATT', 'DEF');
    expect(isAtWar(atWar, 'ATT', 'GUA')).toBe(true);
    expect(isAtWar(atWar, 'ATT', 'BLK')).toBe(true);

    // Garanti kaldırılabilir ve bloktan ayrılınabilir
    const rev = revokeGuarantee(g, 'GUA', 'DEF');
    expect(isGuaranteeing(rev, 'GUA', 'DEF')).toBe(false);
    const left = leaveBloc(g, 'DEF', blocId);
    expect(blocsOf(left, 'DEF')).toHaveLength(0);
  });

  it('bloğa katılma, diplomatik nota, ültimatom ve gelen teklif kabulü çalışır', () => {
    let g = createGame(
      [
        makeCountry({ id: 'BIG', gdp: 4e12, troops: 400_000 }),
        makeCountry({ id: 'SML', gdp: 8e10, troops: 15_000, stability: 40 }),
        makeCountry({ id: 'MID', gdp: 8e11 }),
      ],
      'BIG',
      { BIG: ['SML', 'MID'], SML: ['BIG'], MID: ['BIG'] },
    );
    const created = createBloc(g, 'MID', 'Akdeniz Birliği', 'economic');
    expect(created.ok).toBe(true);
    g = adjustRelation(created.state, 'BIG', 'MID', 50);
    const blocId = blocsOf(g, 'MID')[0].id;
    const joined = applyToJoinBloc(g, 'BIG', blocId);
    expect(joined.result.accepted).toBe(true);
    g = joined.state;
    expect(blocsOf(g, 'BIG')).toHaveLength(1);

    // Diplomatik nota hedefin istikrarını düşürür
    const stabBefore = g.countries.SML.stability;
    const note = sendDiplomaticNote(g, 'BIG', 'SML');
    expect(note.ok).toBe(true);
    expect(note.state.countries.SML.stability).toBeLessThan(stabBefore);
    g = note.state;

    // Ezici güçle ültimatom kabul edilir
    const ult = sendUltimatum(g, 'BIG', 'SML', 'openTrade');
    expect(ult.result.accepted).toBe(true);
    expect(hasTreaty(ult.state, 'BIG', 'SML', 'trade')).toBe(true);
    expect(hasTreaty(ult.state, 'BIG', 'SML', 'militaryAccess')).toBe(true);

    // Gelen teklif kabul edildiğinde anlaşma doğrudan eklenir
    g = enqueueIncomingProposal(g, {
      id: 'prop:test:1',
      from: 'MID',
      kind: 'treaty',
      treatyType: 'investment',
      createdDay: 0,
      expiresDay: 60,
      summary: 'Ortak yatırım paktı teklifi',
    });
    expect(g.incomingProposals).toHaveLength(1);
    g = respondToProposal(g, 'prop:test:1', true);
    expect(g.incomingProposals).toHaveLength(0);
    expect(hasTreaty(g, 'BIG', 'MID', 'investment')).toBe(true);
  });
});
