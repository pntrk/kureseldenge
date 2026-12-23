import { describe, expect, it } from 'vitest';
import { ARMS_COOLDOWN_DAYS, ARMS_DELIVERY_DAYS, ARMS_PACKAGES, armsDeliveryModel, armsPackagePrice, buyArms, buyLicense, evaluateArmsBuy, evaluateArmsExport, evaluateLicense, exportArms, licensePrice, sellableModels } from '../../../src/sim/diplomacy/arms';
import { adjustRelation, getRelation, treatyKey } from '../../../src/sim/diplomacy/relations';
import { imposeSanction } from '../../../src/sim/diplomacy/treaties';
import { createGame } from '../../../src/sim/game';
import { canBuildModel, modelUnitCost } from '../../../src/sim/military/models';
import { pendingTroops, processRecruitment } from '../../../src/sim/military/recruit';
import { UNITS } from '../../../src/sim/military/units';
import { declareWar } from '../../../src/sim/military/war';
import { makeCountry } from '../../helpers';
import { realStart } from '../../realStart';

// P: oyuncu (alıcı), S: ileri teknolojili büyük satıcı
const world = (rel = 20) =>
  adjustRelation(
    createGame(
      [makeCountry({ id: 'P', name: 'Oyuncu', treasury: 1e11 }), makeCountry({ id: 'S', name: 'Satıcı', gdp: 2e13, population: 3e8, techs: ['ind_ports', 'ind_modular'] })],
      'P',
      { P: ['S'], S: ['P'] },
    ),
    'P',
    'S',
    rel,
  );

describe('silah ticareti', () => {
  it('fiyat satıcının üretim maliyeti + %18', () => {
    const s = world().countries.S;
    expect(armsPackagePrice(s, 'armor')).toBeCloseTo(80 * modelUnitCost(s, 'generic-armor') * 1.18);
  });

  it('kabul edilen alım: hazineden ödenir, 30 günde gelir, ilişki artar, bekleme başlar', () => {
    const g = world();
    const price = armsPackagePrice(g.countries.S, 'armor');
    const { state, result } = buyArms(g, 'P', 'S', 'armor');
    expect(result.accepted).toBe(true);
    expect(state.countries.P.treasury).toBeCloseTo(1e11 - price);
    expect(state.countries.S.treasury).toBeCloseTo(g.countries.S.treasury + price);
    expect(state.recruitment).toEqual([{ countryId: 'P', unitType: 'armor', modelId: 'generic-armor', count: 80, arrives: ARMS_DELIVERY_DAYS, source: 'import' }]);
    expect(pendingTroops(state, 'P')).toBe(80 * UNITS.armor.manpowerPerUnit);
    expect(getRelation(state, 'P', 'S')).toBe(26);
    expect(state.log.at(-1)?.text).toContain('satın alındı');
    expect(evaluateArmsBuy(state, 'P', 'S', 'armor').reasons[0].label).toContain('bekleme süresi');
    const arrived = processRecruitment({ ...state, day: ARMS_DELIVERY_DAYS });
    expect(arrived.countries.P.forces.armor).toBe(g.countries.P.forces.armor + ARMS_PACKAGES.armor.count);
    expect(evaluateArmsBuy({ ...state, day: ARMS_COOLDOWN_DAYS }, 'P', 'S', 'armor').blocked).toBeUndefined();
  });

  it('kötü ilişkide ret: durum değişmez, puan ve eşik döner', () => {
    const g = world(-40);
    const { state, result } = buyArms(g, 'P', 'S', 'air');
    expect(result.accepted).toBe(false);
    expect(result.threshold).toBe(5);
    expect(state).toBe(g);
  });

  it('savaş, yaptırım, kıyı ve hazine engelleri', () => {
    const g = world();
    expect(evaluateArmsBuy(declareWar(g, 'S', 'P'), 'P', 'S', 'armor').reasons[0].label).toBe('Savaştasınız');
    expect(evaluateArmsBuy(imposeSanction(g, 'S', 'P'), 'P', 'S', 'armor').reasons[0].label).toContain('Yaptırım');
    expect(evaluateArmsBuy(g, 'P', 'S', 'navy').reasons[0].label).toContain('kıyısı');
    const broke = { ...g, countries: { ...g.countries, P: { ...g.countries.P, treasury: 0 } } };
    expect(evaluateArmsBuy(broke, 'P', 'S', 'armor').reasons[0].label).toBe('Hazine yetersiz');
    expect(evaluateArmsBuy(g, 'P', 'P', 'armor').blocked).toBe(true);
  });

  it('ihracat: teknoloji üstünlüğü ve alıcının savaşta olması kabulü kolaylaştırır', () => {
    const g = adjustRelation(
      createGame(
        [makeCountry({ id: 'P', techs: ['ind_ports', 'ind_modular', 'mil_infantry'] }), makeCountry({ id: 'B', treasury: 1e11 }), makeCountry({ id: 'E' })],
        'P',
        { P: ['B'], B: ['P', 'E'], E: ['B'] },
      ),
      'P',
      'B',
      5,
    );
    const calm = evaluateArmsExport(g, 'P', 'B', 'drones');
    const urgent = evaluateArmsExport(declareWar(g, 'E', 'B'), 'P', 'B', 'drones');
    expect(urgent.score - calm.score).toBe(25);
    const { state, result } = exportArms(declareWar(g, 'E', 'B'), 'P', 'B', 'drones');
    expect(result.accepted).toBe(true);
    expect(state.recruitment.at(-1)).toMatchObject({ countryId: 'B', unitType: 'drones', source: 'import' });
    expect(state.log.at(-1)?.text).toContain('ihraç edildi');
  });

  it('ABD’den zırhlı paketi M1A2 Abrams olarak teslim edilir, fiyatı Abrams maliyetiyle hesaplanır', () => {
    const g = createGame(
      [makeCountry({ id: 'P', treasury: 1e11 }), makeCountry({ id: 'USA', name: 'ABD', gdp: 2e13, population: 3e8, techs: ['ind_modular'] })],
      'P',
      { P: ['USA'], USA: ['P'] },
    );
    const usa = g.countries.USA;
    expect(armsDeliveryModel(usa, 'armor')).toBe('m1a2-abrams');
    expect(armsPackagePrice(usa, 'armor')).toBeCloseTo(80 * modelUnitCost(usa, 'm1a2-abrams') * 1.18);
    const { state, result } = buyArms(adjustRelation(g, 'P', 'USA', 40), 'P', 'USA', 'armor');
    expect(result.accepted).toBe(true);
    expect(state.recruitment[0].modelId).toBe('m1a2-abrams');
    const arrived = processRecruitment({ ...state, day: ARMS_DELIVERY_DAYS });
    expect((arrived.countries.P.inventory?.['m1a2-abrams'] ?? 0) - (g.countries.P.inventory?.['m1a2-abrams'] ?? 0)).toBe(80);
  });

  it('F-22 hiçbir pakette teslim edilmez (satılmaz)', () => {
    const usa = makeCountry({ id: 'USA', techs: ['mil_air', 'mil_hypersonic', 'mil_armor'] });
    expect(armsDeliveryModel(usa, 'air')).not.toBe('f-22');
    expect(armsDeliveryModel(usa, 'air')).toBeTruthy();
  });

  it('kendi ihraç modeli olmayan satıcı genel modele düşer', () => {
    expect(armsDeliveryModel(makeCountry({ id: 'XXX' }), 'drones')).toBe('generic-drones');
  });
});

describe('model seçerek alım ve lisans', () => {
  const pair = (rel = 40) =>
    adjustRelation(
      createGame([makeCountry({ id: 'P', name: 'Oyuncu', treasury: 1e12 }), makeCountry({ id: 'USA', name: 'ABD', gdp: 2e13, population: 3e8, techs: ['ind_modular'] })], 'P', { P: ['USA'], USA: ['P'] }),
      'P',
      'USA',
      rel,
    );
  const ally = (g: ReturnType<typeof pair>) => ({ ...g, treaties: { [treatyKey('alliance', 'P', 'USA')]: { type: 'alliance' as const, a: 'P', b: 'USA', since: 0 } } });
  const why = (r: { reasons: { label: string }[] }) => r.reasons[0].label;

  it('liste satıcının ihraç modelleridir, yenisi önde; seçilen model teslim edilir', () => {
    const g = pair();
    expect(sellableModels(g.countries.USA, 'air').map((m) => m.id).slice(0, 3)).toEqual(['f-35', 'f-15ex', 'f-16-b70']);
    const { state, result } = buyArms(g, 'P', 'USA', 'air', 'f-16-b70');
    expect(result.accepted).toBe(true);
    expect(state.recruitment[0].modelId).toBe('f-16-b70');
    expect(g.countries.P.treasury - state.countries.P.treasury).toBeCloseTo(16 * modelUnitCost(g.countries.USA, 'f-16-b70') * 1.18);
  });

  it('4. nesli yalnız müttefik alır; model seçilmezse satılabilenin en iyisi gelir', () => {
    const g = pair();
    expect(why(evaluateArmsBuy(g, 'P', 'USA', 'air', 'f-35'))).toBe('4. nesil yalnız müttefike satılır');
    expect(buyArms(g, 'P', 'USA', 'air').state.recruitment[0].modelId).toBe('f-15ex');
    expect(buyArms(ally(g), 'P', 'USA', 'air').state.recruitment[0].modelId).toBe('f-35');
    expect(why(evaluateArmsBuy(g, 'P', 'USA', 'air', 'rafale'))).toBe('Bu modeli satmıyor');
  });

  it('lisans: ilişki 30 ya da ittifak, paketin 3 katı; bir kez alınır ve üretim hakkı verir', () => {
    expect(why(evaluateLicense(pair(29), 'P', 'USA', 'f-15ex'))).toBe('İlişki en az 30 olmalı');
    expect(evaluateLicense(ally(pair(0)), 'P', 'USA', 'f-15ex').accepted).toBe(true);
    const g = pair(30);
    const price = licensePrice(g.countries.USA, 'f-15ex');
    expect(price).toBeCloseTo(3 * 16 * modelUnitCost(g.countries.USA, 'f-15ex') * 1.18);
    const { state } = buyLicense(g, 'P', 'USA', 'f-15ex');
    expect(state.countries.P.licenses).toEqual(['f-15ex']);
    expect(state.countries.P.treasury).toBeCloseTo(1e12 - price);
    expect(state.countries.USA.treasury).toBeCloseTo(g.countries.USA.treasury + price);
    expect(canBuildModel(state.countries.P, 'f-15ex').ok).toBe(true);
    expect(why(evaluateLicense(state, 'P', 'USA', 'f-15ex'))).toBe('Lisansın var');
    expect(sellableModels(state.countries.P, 'air').map((m) => m.id)).toEqual(['generic-air']); // lisanslı model satılamaz
    const broke = { ...g, countries: { ...g.countries, P: { ...g.countries.P, treasury: 0 } } };
    expect(why(evaluateLicense(broke, 'P', 'USA', 'f-15ex'))).toBe('Hazine yetersiz');
    expect(buyLicense(broke, 'P', 'USA', 'f-15ex').state).toBe(broke);
  });
});

describe('inceleme: lisans ve 4. nesil', () => {
  const start = realStart('TUR');
  const me = { ...start, countries: { ...start.countries, TUR: { ...start.countries.TUR, treasury: 1e13 } } };
  const near = (id: string) => adjustRelation(me, 'TUR', id, 60 - getRelation(me, 'TUR', id));

  it('lisans, silah paketiyle aynı diplomatik tepkiyi çeker', () => {
    const g = near('RUS');
    const before = getRelation(g, 'TUR', 'USA');
    const { state, result } = buyLicense(g, 'TUR', 'RUS', 'su-35');
    expect(result.accepted).toBe(true);
    expect(getRelation(state, 'TUR', 'USA')).toBeLessThan(before - 5);
  });

  it('üretilemeyecek modelin lisansı satılmaz', () => {
    const g = { ...near('USA'), treaties: { ...me.treaties, [treatyKey('alliance', 'TUR', 'USA')]: { type: 'alliance' as const, a: 'TUR', b: 'USA', since: 0 } } };
    const usa = { ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, techs: [] }, USA: { ...g.countries.USA, techs: [...g.countries.USA.techs, 'mil_armor' as const] } } };
    expect(evaluateLicense(usa, 'TUR', 'USA', 'm1e3').reasons[0].label).toMatch(/gerekir$/);
  });

  it('silahsızlandırılmış ülke lisans alamaz', () => {
    const g = near('RUS');
    const bound = { ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, demilitarizedUntil: 90 } } };
    expect(evaluateLicense(bound, 'TUR', 'RUS', 'su-35').reasons[0].label).toContain('Silahsızlandırma');
  });

  it('4. nesil kuralı model seçilmeden de geçerlidir', () => {
    const g = near('KAZ');
    const tur = { ...g, treaties: {}, countries: { ...g.countries, TUR: { ...g.countries.TUR, techs: [...g.countries.TUR.techs, 'mil_air' as const] }, KAZ: { ...g.countries.KAZ, treasury: 1e13 } } };
    expect(sellableModels(tur.countries.TUR, 'air').map((m) => m.id)).toEqual(['kaan']);
    expect(evaluateArmsBuy(tur, 'KAZ', 'TUR', 'air').reasons[0].label).toBe('4. nesil yalnız müttefike satılır');
  });
});
