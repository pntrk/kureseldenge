import { describe, expect, it } from 'vitest';
import { runAi } from '../../../src/sim/ai';
import { armsDeliveryModel, armsPackagePrice } from '../../../src/sim/diplomacy/arms';
import { createGame } from '../../../src/sim/game';
import { branchPower } from '../../../src/sim/military/forces';
import { bestBuildableModel, canBuildModel, modelDef, modelPowerFactor, modelUnitCost } from '../../../src/sim/military/models';
import {
  BRANCH_TRAITS,
  cancelProgram,
  canStartProgram,
  canStartUpgradeProgram,
  defaultProgramModelName,
  MAX_ACTIVE_PROGRAMS,
  MAX_PROGRAM_NAME_LEN,
  programCostAndDays,
  startProgram,
  startUpgradeProgram,
  stepPrograms,
  upgradeableModels,
} from '../../../src/sim/military/programs';
import { orderUnits, processRecruitment } from '../../../src/sim/military/recruit';
import type { Country, TechId } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';

const rich = (over: Partial<Country> = {}) =>
  makeCountry({
    id: 'BRA',
    name: 'Brezilya',
    coastal: true,
    gdp: 1.5e12,
    treasury: 2e11,
    exports: ['agriculture'],
    techs: ['ind_ports', 'ind_modular', 'ind_automation', 'ind_logistics', 'mil_infantry', 'mil_armor', 'mil_air', 'mil_hypersonic', 'cyb_shield', 'cyb_satellites', 'def_engine', 'def_munitions'],
    ...over,
  });

describe('yerli savunma sanayii programı — şartlar ve bedel', () => {
  it('nesil süreleri ve maliyetleri tabloya uyar; sanayi/teknoloji ihracatçısında süre −%20', () => {
    const plain = rich({ gdp: 1e12, exports: ['agriculture'] });
    const g2 = programCostAndDays(plain, 2, 'new');
    expect(g2.totalDays).toBe(Math.round(3 * 365)); // 1095
    expect(g2.totalCost).toBeCloseTo(1e12 * 0.01);
    expect(g2.dailyCost).toBeCloseTo(g2.totalCost / g2.totalDays);

    const g3 = programCostAndDays(plain, 3, 'new');
    expect(g3.totalDays).toBe(Math.round(4.5 * 365)); // 1643
    expect(g3.totalCost).toBeCloseTo(1e12 * 0.02);

    const g4 = programCostAndDays(plain, 4, 'new');
    expect(g4.totalDays).toBe(Math.round(6 * 365)); // 2190
    expect(g4.totalCost).toBeCloseTo(1e12 * 0.035);

    const ind = rich({ gdp: 1e12, exports: ['industry'] });
    const tech = rich({ gdp: 1e12, exports: ['tech'] });
    expect(programCostAndDays(ind, 2, 'new').totalDays).toBe(Math.round(1095 * 0.8));
    expect(programCostAndDays(tech, 3, 'new').totalDays).toBe(Math.round(Math.round(4.5 * 365) * 0.8));
    expect(programCostAndDays(ind, 2, 'new').totalCost).toBeCloseTo(g2.totalCost);

    // geliştirme programı: yarı süre ve yarı maliyet
    const up = programCostAndDays(plain, 3, 'upgrade');
    expect(up.totalDays).toBe(Math.round(g3.totalDays / 2));
    expect(up.totalCost).toBeCloseTo(g3.totalCost * 0.5);
  });

  it('2. nesil: Modüler Savunma Sanayii ve GSYİH ≥ 100B $ ister', () => {
    const noTech = rich({ gdp: 2e11, techs: [] });
    expect(canStartProgram(noTech, 'armor', 2, 'armored')).toContain('Modüler Savunma Sanayii');

    const smallGdp = rich({ gdp: 8e10, techs: ['ind_modular'] });
    expect(canStartProgram(smallGdp, 'armor', 2, 'armored')).toContain('GSYİH');

    const ok = rich({ gdp: 1.1e11, techs: ['ind_modular'] });
    expect(canStartProgram(ok, 'armor', 2, 'armored')).toBeNull();
  });

  it('3. nesil: Endüstriyel Otomasyon + kol teknolojisi ve GSYİH ≥ 400B $ ister', () => {
    const base = (techs: TechId[], gdp = 5e11) => rich({ gdp, techs });
    expect(canStartProgram(base(['ind_automation', 'mil_armor'], 3.5e11), 'armor', 3, 'armored')).toContain('GSYİH');
    expect(canStartProgram(base(['mil_armor']), 'armor', 3, 'armored')).toContain('Endüstriyel Otomasyon');
    expect(canStartProgram(base(['ind_automation']), 'armor', 3, 'armored')).toContain('Reaktif Zırh');
    expect(canStartProgram(base(['ind_automation']), 'air', 3, 'stealth')).toContain('5. Nesil Hava');
    expect(canStartProgram(base(['ind_automation']), 'navy', 3, 'antiShip')).toContain('Akıllı Liman');
    expect(canStartProgram(base(['ind_automation']), 'drones', 3, 'antiArmor')).toContain('Uydu Keşif');

    expect(canStartProgram(base(['ind_automation', 'mil_armor']), 'armor', 3, 'armored')).toBeNull();
    expect(canStartProgram(base(['ind_automation', 'cyb_satellites']), 'drones', 3, 'antiArmor')).toBeNull();
  });

  it('4. nesil: o kolda kendi 3. nesil modeli + (Stratejik Lojistik veya Hipersonik) + GSYİH ≥ 1T $ ister', () => {
    // BRA başlangıçta zırhlıda kendi 3. nesil modeline sahip değil
    const noGen3 = rich({ gdp: 1.2e12, techs: ['ind_logistics'] });
    expect(canStartProgram(noGen3, 'armor', 4, 'armored')).toContain('3. nesil');

    // Katalogda kendi 3. nesil zırhlısı olan TUR (Altay) bunu karşılar
    const turNoTech = rich({ id: 'TUR', name: 'Türkiye', gdp: 1.2e12, techs: ['mil_armor'] });
    expect(canStartProgram(turNoTech, 'armor', 4, 'armored')).toMatch(/Stratejik Lojistik|Hipersonik/);

    const turSmallGdp = rich({ id: 'TUR', name: 'Türkiye', gdp: 9e11, techs: ['ind_logistics'] });
    expect(canStartProgram(turSmallGdp, 'armor', 4, 'armored')).toContain('GSYİH');

    const turLogistics = rich({ id: 'TUR', name: 'Türkiye', gdp: 1.1e12, techs: ['ind_logistics'] });
    expect(canStartProgram(turLogistics, 'armor', 4, 'armored')).toBeNull();

    const turHypersonic = rich({ id: 'TUR', name: 'Türkiye', gdp: 1.1e12, techs: ['mil_hypersonic'] });
    expect(canStartProgram(turHypersonic, 'armor', 4, 'armored')).toBeNull();
  });

  it('kıyısız ülke deniz programı başlatamaz; kola uygun olmayan özellik reddedilir', () => {
    const landlocked = rich({ coastal: false });
    expect(canStartProgram(landlocked, 'navy', 2, 'antiShip')).toContain('Kıyı');
    expect(BRANCH_TRAITS.armor).not.toContain('carrier');
    expect(canStartProgram(rich(), 'armor', 2, 'carrier')).toContain('özellik');
  });

  it('aynı anda en fazla 2 program, her kolda en fazla 1 program yürür', () => {
    let g = createGame([rich()], 'BRA');
    g = startProgram(g, 'BRA', { branch: 'armor', generation: 2, trait: 'armored' });
    expect(g.countries.BRA.programs).toHaveLength(1);
    // Aynı kolda ikinci program reddedilir
    expect(canStartProgram(g.countries.BRA, 'armor', 3, 'mobile', g.customModels)).toContain('kol');
    expect(startProgram(g, 'BRA', { branch: 'armor', generation: 3, trait: 'mobile' })).toBe(g);

    // İkinci kolda izin verilir
    g = startProgram(g, 'BRA', { branch: 'air', generation: 2, trait: 'mobile' });
    expect(g.countries.BRA.programs).toHaveLength(MAX_ACTIVE_PROGRAMS);

    // Üçüncü program reddedilir
    expect(canStartProgram(g.countries.BRA, 'drones', 2, 'antiArmor', g.customModels)).toContain('en fazla 2');
    expect(startProgram(g, 'BRA', { branch: 'drones', generation: 2, trait: 'antiArmor' })).toBe(g);
  });
});

describe('yerli savunma sanayii programı — yürütme, tamamlanma ve geliştirme', () => {
  it('varsayılan ad biçimi doğru ve özel ad 24 karakterle kırpılır', () => {
    const c = rich({ name: 'Türkiye' });
    expect(defaultProgramModelName(c, 'armor', 3)).toBe('Türkiye Yerli Tankı (3. nesil)');
    let g = createGame([rich()], 'BRA');
    g = startProgram(g, 'BRA', {
      branch: 'armor',
      generation: 3,
      trait: 'armored',
      name: '  Çok Uzun Bir Yerli Ana Muharebe Tankı Adı Denemesi  ',
    });
    expect(g.countries.BRA.programs[0].name.length).toBeLessThanOrEqual(MAX_PROGRAM_NAME_LEN);
  });

  it('her gün maliyet hazineden düşer; hazine yetmezse o gün ilerlemez; iptalde para iade edilmez', () => {
    let g = createGame([rich({ treasury: 1e11 })], 'BRA');
    g = startProgram(g, 'BRA', { branch: 'armor', generation: 2, trait: 'armored', name: 'Osório II' });
    const prog = g.countries.BRA.programs[0];
    const before = g.countries.BRA.treasury;

    // 1 gün ilerleme
    g = stepPrograms(g);
    expect(g.countries.BRA.programs[0].progress).toBe(1);
    expect(g.countries.BRA.treasury).toBeCloseTo(before - prog.dailyCost);

    // Hazine yetersizken ilerlemez ve para düşmez
    const lowTreasury = prog.dailyCost * 0.4;
    const broke = { ...g, countries: { ...g.countries, BRA: { ...g.countries.BRA, treasury: lowTreasury } } };
    const afterBroke = stepPrograms(broke);
    expect(afterBroke.countries.BRA.programs[0].progress).toBe(1);
    expect(afterBroke.countries.BRA.treasury).toBeCloseTo(lowTreasury);

    // İptal: program silinir, harcanan para geri gelmez
    const afterCancel = cancelProgram(g, 'BRA', prog.id);
    expect(afterCancel.countries.BRA.programs).toHaveLength(0);
    expect(afterCancel.countries.BRA.treasury).toBeCloseTo(g.countries.BRA.treasury);
  });

  it('tamamlanınca customModels içine ×0,9 güçlü, satılabilir model eklenir; üretilebilir ve ihraç edilebilir', () => {
    let g = createGame([rich({ treasury: 5e11 })], 'BRA');
    g = startProgram(g, 'BRA', { branch: 'armor', generation: 3, trait: 'mobile', name: 'Osório III' });
    const totalDays = g.countries.BRA.programs[0].totalDays;
    for (let d = 0; d < totalDays; d++) g = stepPrograms(g);

    expect(g.countries.BRA.programs).toHaveLength(0);
    const created = Object.values(g.customModels);
    expect(created).toHaveLength(1);
    const m = created[0];
    expect(m).toMatchObject({
      name: 'Osório III',
      branch: 'armor',
      generation: 3,
      origins: ['BRA'],
      traits: ['mobile'],
      exportable: true,
      custom: true,
      powerScale: 0.9,
    });
    expect(modelPowerFactor(m)).toBeCloseTo(1.35 * 0.9, 6);
    expect(canBuildModel(g.countries.BRA, m.id, g.customModels).ok).toBe(true);
    expect(bestBuildableModel(g.countries.BRA, 'armor', g.customModels)).toBe(m.id);
    expect(g.log.some((l) => l.text.includes('Osório III'))).toBe(true);

    // Bu 3. nesil yerli model artık 4. nesil program şartını da açar
    expect(canStartProgram(g.countries.BRA, 'armor', 4, 'armored', g.customModels)).toBeNull();

    // Üretim ve teslimat customModels ile çalışır
    let ordered = orderUnits(g, 'BRA', 'armor', 20);
    expect(ordered.recruitment[0].modelId).toBe(m.id);
    ordered = processRecruitment({ ...ordered, day: 10_000 });
    expect(ordered.countries.BRA.inventory[m.id]).toBeGreaterThanOrEqual(20);

    // Silah ihracatında teslim edilecek model artık bu yerli modeldir
    expect(armsDeliveryModel(g.countries.BRA, 'armor', g.customModels)).toBe(m.id);
    expect(armsPackagePrice(g.countries.BRA, 'armor', g.customModels)).toBeCloseTo(80 * modelUnitCost(g.countries.BRA, m.id, g.customModels) * 1.18);
  });

  it('geliştirme programı yarı süre ve yarı maliyetle gücü ×0,9dan ×1,0a çıkarır ve ordu gücüne yansır', () => {
    let g = createGame([rich({ treasury: 5e11 })], 'BRA');
    g = startProgram(g, 'BRA', { branch: 'armor', generation: 3, trait: 'armored', name: 'Osório III' });
    const newDays = g.countries.BRA.programs[0].totalDays;
    const newCost = g.countries.BRA.programs[0].totalCost;
    for (let d = 0; d < newDays; d++) g = stepPrograms(g);

    const mId = Object.keys(g.customModels)[0];
    // Ülkenin tüm zırhlı envanterini bu yerli model yapalım ki güç artışını doğrudan ölçelim
    const bra = g.countries.BRA;
    g = {
      ...g,
      countries: {
        ...g.countries,
        BRA: { ...bra, inventory: { [mId]: bra.forces.armor } },
      },
    };
    const powerBefore = branchPower(g.countries.BRA, 'armor', g.customModels);

    expect(upgradeableModels(g.countries.BRA, g.customModels).map((m) => m.id)).toEqual([mId]);
    expect(canStartUpgradeProgram(g.countries.BRA, mId, g.customModels)).toBeNull();

    g = startUpgradeProgram(g, 'BRA', mId);
    const upProg = g.countries.BRA.programs[0];
    expect(upProg.kind).toBe('upgrade');
    expect(upProg.totalDays).toBe(Math.round(newDays / 2));
    expect(upProg.totalCost).toBeCloseTo(newCost / 2);

    for (let d = 0; d < upProg.totalDays; d++) g = stepPrograms(g);
    expect(g.countries.BRA.programs).toHaveLength(0);
    expect(modelDef(mId, g.customModels)?.powerScale).toBe(1);
    expect(modelPowerFactor(modelDef(mId, g.customModels)!)).toBeCloseTo(1.35, 6);

    const powerAfter = branchPower(g.countries.BRA, 'armor', g.customModels);
    expect(powerAfter / powerBefore).toBeCloseTo(1 / 0.9, 6);

    // Zaten ×1,0 olan model tekrar geliştirilemez
    expect(upgradeableModels(g.countries.BRA, g.customModels)).toEqual([]);
    expect(canStartUpgradeProgram(g.countries.BRA, mId, g.customModels)).not.toBeNull();
  });
});

describe('yapay zekâ savunma sanayii kararları', () => {
  it('şartları sağlayan ve hazinesi toplam maliyetin 1,5 katından fazla olan YZ en zayıf kolunda doktrinine göre program başlatır', () => {
    const aiCountry = rich({
      id: 'BRA',
      coastal: false,
      doctrine: 'maneuver',
      doctrineChangedDay: 0, // doktrin soğuma süresinde: sabit maneuver kalır
      gdp: 5e11,
      // 3. nesil toplam maliyet = 500B × %2 = 10B; 1,5 katı = 15B → 20B hazine yeterli
      treasury: 2e10,
      // Hava kolunu sıfıra indirerek en zayıf kol yapalım
      forces: { infantry: 200_000, armor: 800, air: 0, navy: 0, drones: 400 },
    });
    const g = createGame([makeCountry({ id: 'TUR', name: 'Türkiye' }), aiCountry], 'TUR');
    const after = runAi(g, 'BRA');
    const progs = after.countries.BRA.programs;
    expect(progs).toHaveLength(1);
    expect(progs[0]).toMatchObject({
      kind: 'new',
      branch: 'air',
      generation: 3, // BRA'nın kendi 3. nesil uçağı yok, en yüksek uygun nesil 3
      trait: 'mobile', // maneuver doktrininde hava özelliği
    });
  });

  it('hazinesi toplam maliyetin 1,5 katının altındaysa veya o kol ve nesilde zaten kendi modeli varsa program başlatmaz', () => {
    const lowTreasury = rich({
      id: 'BRA',
      coastal: false,
      gdp: 2e11,
      techs: ['ind_modular'], // yalnızca 2. nesil açık: maliyet 2B, 1,5× = 3B
      treasury: 2.5e9,
    });
    const g1 = createGame([makeCountry({ id: 'TUR' }), lowTreasury], 'TUR');
    expect(runAi(g1, 'BRA').countries.BRA.programs).toHaveLength(0);

    // ABD'nin zırhlı, hava ve denizde zaten kendi 4. nesil modelleri var; SİHA'da ise yalnızca 3. nesil (MQ-9 / Patriot) var.
    // Dolayısıyla ABD yalnız eksik olduğu SİHA kolunda 4. nesil program başlatır, 4. nesil katalog modeli olan kollarda başlatmaz.
    const usa = rich({
      id: 'USA',
      name: 'ABD',
      gdp: 2e13,
      treasury: 5e12,
    });
    const g2 = createGame([makeCountry({ id: 'TUR' }), usa], 'TUR');
    const usaProgs = runAi(g2, 'USA').countries.USA.programs;
    expect(usaProgs.map((p) => `${p.branch}:${p.generation}`)).toEqual(['drones:4']);
  });

  it('YZ mevcut ×0,9 güçlü yerli modeli için hazinesi yettiğinde geliştirme programı başlatır', () => {
    let g = createGame([makeCountry({ id: 'TUR' }), rich({ id: 'BRA', gdp: 5e11, treasury: 5e10, techs: ['ind_modular'] })], 'TUR');
    g = startProgram(g, 'BRA', { branch: 'armor', generation: 2, trait: 'armored' });
    const days = g.countries.BRA.programs[0].totalDays;
    for (let d = 0; d < days; d++) g = stepPrograms(g);
    expect(g.countries.BRA.programs).toHaveLength(0);

    const after = runAi(g, 'BRA');
    expect(after.countries.BRA.programs).toHaveLength(1);
    expect(after.countries.BRA.programs[0].kind).toBe('upgrade');
  });
});
