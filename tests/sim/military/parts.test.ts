import { describe, expect, it } from 'vitest';
import { MODELS } from '../../../src/data/models';
import { tick } from '../../../src/sim/game';
import { adjustRelation, getRelation } from '../../../src/sim/diplomacy/relations';
import { imposeSanction, liftSanction } from '../../../src/sim/diplomacy/treaties';
import { bestProducible, canProduce, modelParts, PART_IDS, PART_TECHS, partLevel, partTechsFor, productionCost, productionDays, stepPartOrders, supplierChoices, switchSupplier } from '../../../src/sim/military/parts';
import { modelBuildDays, modelUnitCost } from '../../../src/sim/military/models';
import { orderModel, orderUnits } from '../../../src/sim/military/recruit';
import { annex } from '../../../src/sim/military/combat';
import { declareWar } from '../../../src/sim/military/war';
import { TECHS } from '../../../src/sim/tech/catalog';
import { rankResearch } from '../../../src/sim/tech/choice';
import type { Country, GameState, TechId } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';
import { realStart } from '../../realStart';

const start = realStart('TUR');
const withTechs = (s: GameState, id: string, techs: TechId[]): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], techs } } });
const engine = (s: GameState, id = 'TUR', model = 'altay') => modelParts(s, id, model).find((p) => p.part === 'engine')!;
const relation = (s: GameState, a: string, b: string, to: number) => adjustRelation(s, a, b, to - getRelation(s, a, b));
/** Türkiye'nin Altay siparişi, motoru Kore'den. */
function altayOrder(): GameState {
  let s = relation(relation(start, 'TUR', 'KOR', 70), 'TUR', 'DEU', 30);
  s = orderModel(s, 'TUR', 'altay', 10);
  expect(s.recruitment.at(-1)).toMatchObject({ modelId: 'altay', parts: { engine: 'KOR' } });
  return s;
}
const last = (s: GameState) => s.recruitment.at(-1)!;

describe('kritik parçalar', () => {
  it('düzey: herkeste 1, sanayi ülkesinde 2, teknoloji 3 ve 4 yapar; başlangıç tablosu geriletmez', () => {
    const c = (o: Partial<Country> = {}) => makeCountry({ id: 'XXX', ...o });
    for (const p of PART_IDS) {
      expect(partLevel(c(), p)).toBe(1);
      expect(partLevel(c({ exports: ['industry'] }), p)).toBe(2);
      expect(partLevel(c({ techs: ['ind_modular'] }), p)).toBe(2);
      expect(partLevel(c({ techs: [PART_TECHS[p][3]] }), p)).toBe(3);
      expect(partLevel(c({ techs: [PART_TECHS[p][4]] }), p)).toBe(4);
      expect(partLevel(start.countries.USA, p)).toBe(4);
      expect(TECHS[PART_TECHS[p][3]].cost).toBeLessThan(TECHS[PART_TECHS[p][4]].cost + 1);
    }
  });

  it('Altay: motoru dışarıdan, ötekiler yerli; yerli motor teknolojisi dışa bağı bitirir', () => {
    expect(modelParts(start, 'TUR', 'altay').map((p) => [p.part, p.own])).toEqual([['hull', true], ['engine', false], ['electronics', true], ['munitions', true]]);
    expect(engine(start).supplier).not.toBeNull();
    const done = withTechs(start, 'TUR', [...start.countries.TUR.techs, 'ind_modular', 'def_engine']);
    expect(engine(done)).toMatchObject({ own: true, supplier: null });
    expect(productionCost(done, 'TUR', 'altay')).toBeCloseTo(modelUnitCost(done.countries.TUR, 'altay'));
  });

  it('dış parça fiyatı ve süreyi artırır, satıcıya gelir yazar', () => {
    const me = start.countries.TUR;
    expect(productionCost(start, 'TUR', 'altay')).toBeCloseTo(modelUnitCost(me, 'altay') * 1.08);
    expect(productionDays(start, 'TUR', 'altay')).toBe(Math.round(modelBuildDays(me, 'altay') * 1.1));
    const seller = engine(start).supplier!;
    const next = orderModel(start, 'TUR', 'altay', 10);
    expect(next.countries.TUR.treasury).toBeCloseTo(me.treasury - 10 * productionCost(start, 'TUR', 'altay'), -3);
    expect(next.countries[seller].treasury).toBeGreaterThan(start.countries[seller].treasury);
  });

  it('genel model parça istemez; kimse silahsız kalmaz', () => {
    const lone = Object.keys(start.countries).reduce((s, id) => (id === 'TUR' ? s : relation(s, 'TUR', id, -50)), start);
    expect(canProduce(lone, 'TUR', 'altay').ok).toBe(false);
    expect(canProduce(lone, 'TUR', 'altay').reason).toContain('Motor');
    expect(bestProducible(lone, 'TUR', 'armor')).toBe('m60t');
    expect(modelParts(lone, 'TUR', 'generic-armor')).toEqual([]);
    expect(orderModel(lone, 'TUR', 'altay', 10)).toBe(lone);
    expect(last(orderUnits(lone, 'TUR', 'armor', 10)).modelId).toBe('m60t');
  });

  it('tedarikçi: yeterli düzey, barış, yaptırımsız ve ilişki en az 0; 4. nesilde 40 ya da ittifak', () => {
    const s = relation(relation(start, 'TUR', 'KOR', 20), 'TUR', 'DEU', -5);
    const three = supplierChoices(s, 'TUR', 'engine', 3).map((x) => x.id);
    expect(three).toContain('KOR');
    expect(three).not.toContain('DEU');
    expect(three).not.toContain('TUR');
    expect(supplierChoices(imposeSanction(s, 'KOR', 'TUR'), 'TUR', 'engine', 3).map((x) => x.id)).not.toContain('KOR');
    expect(supplierChoices(declareWar(s, 'TUR', 'KOR'), 'TUR', 'engine', 3).map((x) => x.id)).not.toContain('KOR');
    for (const { id } of supplierChoices(relation(s, 'TUR', 'FRA', 10), 'TUR', 'engine', 4)) expect(id).not.toBe('FRA');
    expect(supplierChoices(relation(s, 'TUR', 'FRA', 45), 'TUR', 'engine', 4).map((x) => x.id)).toContain('FRA');
  });

  it('oyuncunun seçtiği tedarikçi önce gelir', () => {
    const s = relation(relation(start, 'TUR', 'KOR', 70), 'TUR', 'DEU', 30);
    expect(engine(s).supplier).toBe('KOR');
    expect(engine(switchSupplier(s, 'TUR', 'engine', 'DEU')).supplier).toBe('DEU');
    expect(switchSupplier(s, 'TUR', 'engine', 'GRC')).toBe(s); // yetmeyen düzey
  });

  it('yaptırım siparişi bekletir, kalkınca sürer; oyuncunun yerine tedarikçi değişmez', () => {
    const s = altayOrder();
    expect(stepPartOrders(s)).toBe(s);
    const cut = stepPartOrders(imposeSanction(s, 'KOR', 'TUR'));
    expect(last(cut)).toMatchObject({ waiting: 'engine', arrives: last(s).arrives + 1, parts: { engine: 'KOR' } });
    expect(last(stepPartOrders(cut)).arrives).toBe(last(s).arrives + 2);
    const back = stepPartOrders(liftSanction(cut, 'KOR', 'TUR'));
    expect(last(back).waiting).toBeUndefined();
    expect(last(back).arrives).toBe(last(cut).arrives);
  });

  it('yeni tedarikçi 30 gün ekler ve hattı başlatır', () => {
    const cut = stepPartOrders(imposeSanction(altayOrder(), 'KOR', 'TUR'));
    const moved = switchSupplier(cut, 'TUR', 'engine', 'DEU');
    expect(last(moved)).toMatchObject({ parts: { engine: 'DEU' }, arrives: last(cut).arrives + 30 });
    expect(last(moved).waiting).toBeUndefined();
    expect(last(stepPartOrders(moved))).toEqual(last(moved));
  });

  it('biten teknoloji bekleyen hattı yerlileştirir', () => {
    const cut = stepPartOrders(imposeSanction(altayOrder(), 'KOR', 'TUR'));
    const done = stepPartOrders(withTechs(cut, 'TUR', [...cut.countries.TUR.techs, 'def_engine']));
    expect(last(done).waiting).toBeUndefined();
    expect(last(done).parts).toBeUndefined();
    expect(last(done).arrives).toBe(last(cut).arrives);
  });

  it('küçük ilişki dalgası süren hattı kesmez, soğuma keser', () => {
    const s = altayOrder();
    expect(last(stepPartOrders(relation(s, 'TUR', 'KOR', -10))).waiting).toBeUndefined();
    expect(last(stepPartOrders(relation(s, 'TUR', 'KOR', -30))).waiting).toBe('engine');
  });

  it('yapay zekâ kesilen parçayı başka ülkeden bulur', () => {
    let s = relation(relation({ ...start, playerId: 'BRA' }, 'TUR', 'KOR', 70), 'TUR', 'DEU', 30);
    s = imposeSanction(orderModel(s, 'TUR', 'altay', 10), 'KOR', 'TUR');
    const next = last(stepPartOrders(s));
    expect(next.parts!.engine).not.toBe('KOR');
    expect(next.waiting).toBeUndefined();
  });

  it('gerçek dünyada üreticiler oyuna kendi modelleriyle başlar', () => {
    const seen: string[] = [];
    for (const m of Object.values(MODELS))
      for (const id of m.origins) if (!m.requires && start.countries[id] && !canProduce(start, id, m.id).ok) seen.push(`${id} ${m.name}: ${canProduce(start, id, m.id).reason}`);
    expect(seen).toEqual([]);
  });

  it('Ar-Ge sırası kendi silahının dış parçasını öne alır, bekleyen hat daha da öne', () => {
    const ready = withTechs(start, 'TUR', ['eco_digital', 'mil_infantry', 'ind_modular', 'ind_ports']);
    expect([...partTechsFor(ready.countries.TUR)]).toEqual(['def_engine']);
    const at = (s: GameState) => rankResearch(s, 'TUR').indexOf('def_engine');
    const waiting: GameState = { ...ready, recruitment: [{ countryId: 'TUR', unitType: 'armor', modelId: 'altay', count: 5, arrives: 90, parts: { engine: 'KOR' }, waiting: 'engine' }] };
    expect(at(waiting)).toBeLessThan(at(ready));
    expect([...partTechsFor(start.countries.TUR)].sort()).toEqual(['def_engine', 'ind_modular', 'ind_ports']);
  });

  it('bekleyen sipariş çip eksiğiyle ikinci kez ertelenmez', () => {
    const cut = stepPartOrders(imposeSanction(altayOrder(), 'KOR', 'TUR'));
    expect(tick(cut).recruitment.find((r) => r.waiting)!.arrives).toBe(last(cut).arrives + 1);
  });
});

describe('inceleme: ilhak edilen tedarikçi', () => {
  it('tedarikçisini ilhak edenin parçası yerli olur, hattı durmaz', () => {
    const s = stepPartOrders(annex(altayOrder(), 'TUR', 'KOR'));
    expect(partLevel(s.countries.TUR, 'engine')).toBe(3);
    expect(last(s).waiting).toBeUndefined();
    expect(last(s).parts).toBeUndefined();
  });
  it('tedarikçiyi üçüncü ülke ilhak ederse parça ondan gelir', () => {
    const s = annex(altayOrder(), 'JPN', 'KOR');
    expect(last(s).parts).toEqual({ engine: 'JPN' });
  });
});
