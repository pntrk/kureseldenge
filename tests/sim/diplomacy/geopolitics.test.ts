import { describe, expect, it } from 'vitest';
import { guaranteeIndependence } from '../../../src/sim/diplomacy/actions';
import { diplomaticFiscalMods, diplomaticGrowth } from '../../../src/sim/diplomacy/effects';
import {
  analyzeDiplomaticAction,
  canAffordCapital,
  capitalCostFor,
  customsUnemploymentPressure,
  DIFFICULTY_PROFILES,
  interestCompatibilityReasons,
  stepGeopoliticalBalance,
} from '../../../src/sim/diplomacy/geopolitics';
import { adjustRelation, getRelation, hasTreaty, sanctionKey, treatyKey } from '../../../src/sim/diplomacy/relations';
import { cancelTreaty, evaluateProposal, proposeTreaty } from '../../../src/sim/diplomacy/treaties';
import { advanceDays, createGame } from '../../../src/sim/game';
import { declareWar, isAtWar, respondToWarCall } from '../../../src/sim/military/war';
import type { DiplomaticBloc, GameState } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';

function makeGeopoliticsState(difficulty: 'standard' | 'realistic' | 'brutal' = 'realistic') {
  const tur = makeCountry({
    id: 'TUR',
    name: 'Türkiye',
    gdp: 1.1e12,
    regime: 'hybrid',
    stability: 70,
    support: 65,
    exports: ['agriculture'],
  });
  const usa = makeCountry({
    id: 'USA',
    name: 'ABD',
    gdp: 2.6e13,
    regime: 'democracy',
    stability: 75,
    exports: ['industry', 'oil'],
  });
  const rus = makeCountry({
    id: 'RUS',
    name: 'Rusya',
    gdp: 2.0e12,
    regime: 'authoritarian',
    stability: 68,
    exports: ['oil', 'gas'],
  });
  const irn = makeCountry({
    id: 'IRN',
    name: 'İran',
    gdp: 4.1e11,
    regime: 'authoritarian',
    stability: 60,
    exports: ['oil', 'gas'],
  });
  const deu = makeCountry({
    id: 'DEU',
    name: 'Almanya',
    gdp: 4.5e12,
    regime: 'democracy',
    stability: 80,
    exports: ['industry'],
  });
  const geo = makeCountry({
    id: 'GEO',
    name: 'Gürcistan',
    gdp: 3e10,
    regime: 'democracy',
    stability: 65,
    exports: ['agriculture'],
  });
  const grc = makeCountry({
    id: 'GRC',
    name: 'Yunanistan',
    gdp: 2.4e11,
    regime: 'democracy',
    stability: 70,
    exports: ['agriculture'],
  });

  const base = createGame(
    [tur, usa, rus, irn, deu, geo, grc],
    'TUR',
    {
      TUR: ['IRN', 'GEO', 'GRC'],
      IRN: ['TUR'],
      GEO: ['TUR', 'RUS'],
      RUS: ['GEO'],
      GRC: ['TUR'],
      USA: [],
      DEU: [],
    },
    {},
    {},
    42,
    difficulty,
  );

  const nato: DiplomaticBloc = {
    id: 'bloc_nato',
    name: 'Kuzey Atlantik İttifakı',
    short: 'NATO',
    kind: 'defense',
    leaderId: 'USA',
    members: ['USA', 'DEU', 'TUR'],
    formedDay: 0,
  };

  let state: GameState = {
    ...base,
    blocs: { bloc_nato: nato },
    sanctions: { ...base.sanctions, [sanctionKey('USA', 'IRN')]: { by: 'USA', target: 'IRN', since: 0 } },
  };
  state = adjustRelation(state, 'USA', 'RUS', -55);
  state = adjustRelation(state, 'TUR', 'RUS', 35);
  state = adjustRelation(state, 'TUR', 'IRN', 30);
  state = adjustRelation(state, 'TUR', 'DEU', 45);
  state = adjustRelation(state, 'TUR', 'GEO', 40);
  state = adjustRelation(state, 'TUR', 'USA', 20);
  return state;
}

describe('jeopolitik denge ve zorluk profilleri', () => {
  it('zorluk profilleri başlangıç sermayesini ve hamle maliyetini ölçekler', () => {
    const std = makeGeopoliticsState('standard');
    const real = makeGeopoliticsState('realistic');
    const brut = makeGeopoliticsState('brutal');

    expect(std.countries.TUR.diplomaticCapital).toBe(DIFFICULTY_PROFILES.standard.startingCapital);
    expect(real.countries.TUR.diplomaticCapital).toBe(DIFFICULTY_PROFILES.realistic.startingCapital);
    expect(brut.countries.TUR.diplomaticCapital).toBe(DIFFICULTY_PROFILES.brutal.startingCapital);

    expect(capitalCostFor(std, 'alliance')).toBeLessThan(capitalCostFor(real, 'alliance'));
    expect(capitalCostFor(real, 'alliance')).toBeLessThan(capitalCostFor(brut, 'alliance'));
  });

  it('çok boyutlu ulusal çıkarlar zıt eksen, zıt rejim ve düşük itibarı cezalandırır', () => {
    let state = makeGeopoliticsState('realistic');
    const opposingReasons = interestCompatibilityReasons(state, 'USA', 'RUS', 'alliance');
    expect(opposingReasons.some((r) => r.label.includes('eksen') && r.amount < 0)).toBe(true);
    expect(opposingReasons.some((r) => r.label.includes('Rejim') && r.amount < 0)).toBe(true);

    // Düşük itibar tüm teklif skorlarını düşürür
    state = {
      ...state,
      countries: { ...state.countries, TUR: { ...state.countries.TUR, credibility: 25 } },
    };
    const lowCredReasons = interestCompatibilityReasons(state, 'TUR', 'DEU', 'trade');
    expect(lowCredReasons.some((r) => r.label.includes('itibar') && r.amount < 0)).toBe(true);
  });

  it('diplomatik sermaye oyuncuyu kısıtlar, harcanır ve zamanla yenilenir', () => {
    let state = makeGeopoliticsState('realistic');
    const beforeCap = state.countries.TUR.diplomaticCapital;
    const cost = capitalCostFor(state, 'trade');
    const res = proposeTreaty(state, 'TUR', 'DEU', 'trade');
    expect(res.result.accepted).toBe(true);
    expect(res.state.countries.TUR.diplomaticCapital).toBeCloseTo(beforeCap - cost, 5);

    // Sermaye sıfırlanınca yeni teklif reddedilir
    state = {
      ...res.state,
      countries: { ...res.state.countries, TUR: { ...res.state.countries.TUR, diplomaticCapital: 2 } },
    };
    expect(canAffordCapital(state, 'TUR', 'alliance').ok).toBe(false);
    const blocked = proposeTreaty(state, 'TUR', 'GEO', 'alliance');
    expect(blocked.result.accepted).toBe(false);
    expect(blocked.result.reasons.some((r) => r.label.includes('sermaye'))).toBe(true);

    // Günler ilerledikçe sermaye yenilenir
    const later = advanceDays(state, 20);
    expect(later.countries.TUR.diplomaticCapital).toBeGreaterThan(2);
  });

  it('yaptırımlı ülkeyle ticaret anlaşması büyük güçten ikincil yaptırım ve büyüme cezası tetikler', () => {
    const state = makeGeopoliticsState('realistic');
    expect(state.sanctions[sanctionKey('USA', 'IRN')]).toBeDefined();

    const preview = analyzeDiplomaticAction(state, 'TUR', 'IRN', 'energyPact');
    expect(preview.secondarySanctioners.some((s) => s.id === 'USA')).toBe(true);
    expect(preview.riskLevel).toBe('high');

    const usaRelBefore = getRelation(state, 'USA', 'TUR');
    const res = proposeTreaty(state, 'TUR', 'IRN', 'energyPact');
    expect(res.result.accepted).toBe(true);
    expect(res.state.secondarySanctions['USA>TUR']).toBeDefined();
    expect(getRelation(res.state, 'USA', 'TUR')).toBeLessThan(usaRelBefore);

    const growth = diplomaticGrowth(res.state, 'TUR', 4e13);
    expect(growth.some((r) => r.label.includes('İkincil yaptırım') && r.amount < 0)).toBe(true);
  });

  it('NATO üyesinin rakip eksenle savunma paktı kurması blok sadakat krizine ve ihraca yol açar', () => {
    let state = makeGeopoliticsState('realistic');
    state = adjustRelation(state, 'TUR', 'RUS', 70);
    const preview = analyzeDiplomaticAction(state, 'TUR', 'RUS', 'militaryAccess');
    expect(preview.blocConflicts.some((b) => b.blocId === 'bloc_nato')).toBe(true);

    const loyaltyBefore = state.countries.TUR.blocLoyalty;
    const res = proposeTreaty(state, 'TUR', 'RUS', 'militaryAccess');
    expect(res.result.accepted).toBe(true);
    expect(res.state.countries.TUR.blocLoyalty).toBeLessThan(loyaltyBefore);

    // Sadakat kritik eşiğin altına düşerse 30. gün denetiminde bloktan ihraç edilir
    const lowLoyalty = {
      ...res.state,
      day: 30,
      countries: { ...res.state.countries, TUR: { ...res.state.countries.TUR, blocLoyalty: 15 } },
    };
    const afterCheck = stepGeopoliticalBalance(lowLoyalty);
    expect(afterCheck.blocs.bloc_nato.members).not.toContain('TUR');
    expect(afterCheck.countries.TUR.credibility).toBeLessThan(lowLoyalty.countries.TUR.credibility);
  });

  it('büyük gücün komşusuna garanti vermek bölgesel nüfuz sürtüşmesi yaratır', () => {
    const state = makeGeopoliticsState('realistic');
    // RUS, GEO'nun sınır komşusu ve TUR-RUS müttefik değil (ilişki 35 → 20 yapalım)
    const cooled = adjustRelation(state, 'TUR', 'RUS', -20);
    const rusRelBefore = getRelation(cooled, 'TUR', 'RUS');

    const preview = analyzeDiplomaticAction(cooled, 'TUR', 'GEO', 'guarantee');
    expect(preview.sphereRivals.some((r) => r.id === 'RUS')).toBe(true);

    const after = guaranteeIndependence(cooled, 'TUR', 'GEO');
    expect(getRelation(after, 'TUR', 'RUS')).toBeLessThan(rusRelBefore);
  });

  it('ekonomik ödünler: gümrük birliği işsizlik baskısı üretir; enerji paktı gerilince artık ayrı bir şok yoktur', () => {
    let state = makeGeopoliticsState('realistic');
    const trRes = proposeTreaty(state, 'TUR', 'DEU', 'trade');
    expect(trRes.result.accepted).toBe(true);
    const cuRes = proposeTreaty(trRes.state, 'TUR', 'DEU', 'customsUnion');
    expect(cuRes.result.accepted).toBe(true);
    expect(customsUnemploymentPressure(cuRes.state, 'TUR')).toBeGreaterThan(0);
    expect(diplomaticFiscalMods(cuRes.state, 'TUR').unemploymentPressure).toBeGreaterThan(0);

    // Enerji bağımlılığı: TUR ithalatçı, RUS ihracatçı
    state = adjustRelation(state, 'TUR', 'RUS', 15);
    const epRes = proposeTreaty(state, 'TUR', 'RUS', 'energyPact');
    expect(epRes.result.accepted).toBe(true);

    // Tedarikçinin akışı kısması ihracat kısıtlamasıdır ve ticaret ağından işler; burada ek ceza doğmaz
    let tense = adjustRelation(epRes.state, 'TUR', 'RUS', -60);
    tense = { ...tense, day: 30 };
    const afterShock = stepGeopoliticalBalance(tense);
    expect(afterShock).not.toHaveProperty('energyLeverage');
    expect(afterShock.countries.TUR.stability).toBe(tense.countries.TUR.stability);
    expect(diplomaticGrowth(afterShock, 'TUR', 4e13).some((r) => r.label.includes('Enerji tedarik'))).toBe(false);
  });

  it('müttefik saldırıya uğradığında oyuncuya savaş çağrısı ikilemi sunar; kabul ve red doğru sonuç verir', () => {
    let state = makeGeopoliticsState('realistic');
    // TUR ile GEO ittifak kursun, ayrıca TUR ile DEU da müttefik olsun
    state = {
      ...state,
      treaties: {
        ...state.treaties,
        [treatyKey('alliance', 'TUR', 'GEO')]: { type: 'alliance', a: 'GEO', b: 'TUR', since: 0 },
        [treatyKey('alliance', 'TUR', 'DEU')]: { type: 'alliance', a: 'DEU', b: 'TUR', since: 0 },
      },
    };
    const deuRelBefore = getRelation(state, 'TUR', 'DEU');

    // Rusya Gürcistan'a saldırır → oyuncu otomatik savaşa çekilmek yerine pendingWarCall alır
    const attacked = declareWar(state, 'RUS', 'GEO');
    expect(attacked.pendingWarCall).not.toBeNull();
    expect(attacked.pendingWarCall?.allyId).toBe('GEO');
    expect(attacked.pendingWarCall?.attackerId).toBe('RUS');
    expect(isAtWar(attacked, 'RUS', 'TUR')).toBe(false);

    // Senaryo A: Çağrıya uymak
    const honored = respondToWarCall(attacked, true);
    expect(honored.pendingWarCall).toBeNull();
    expect(isAtWar(honored, 'RUS', 'TUR')).toBe(true);
    expect(honored.countries.TUR.credibility).toBeGreaterThan(attacked.countries.TUR.credibility);

    // Senaryo B: Çağrıyı reddetmek
    const refused = respondToWarCall(attacked, false);
    expect(refused.pendingWarCall).toBeNull();
    expect(isAtWar(refused, 'RUS', 'TUR')).toBe(false);
    expect(hasTreaty(refused, 'TUR', 'GEO', 'alliance')).toBe(false);
    expect(refused.countries.TUR.credibility).toBeLessThanOrEqual(attacked.countries.TUR.credibility - 30);
    expect(getRelation(refused, 'TUR', 'DEU')).toBeLessThanOrEqual(deuRelBefore - 15);
  });

  it('anlaşmayı erken iptal etmek uluslararası itibarı düşürür', () => {
    const state = makeGeopoliticsState('realistic');
    const res = proposeTreaty(state, 'TUR', 'DEU', 'trade');
    expect(res.result.accepted).toBe(true);
    const credBefore = res.state.countries.TUR.credibility;
    const cancelled = cancelTreaty(res.state, 'TUR', 'DEU', 'trade');
    expect(cancelled.countries.TUR.credibility).toBeLessThan(credBefore);
    // Aynı zamanda evaluateProposal içinde düşük itibar yansımasını doğrulamak için çağrı temiz çalışır
    expect(evaluateProposal(cancelled, 'TUR', 'DEU', 'trade').reasons.length).toBeGreaterThan(0);
  });
});
