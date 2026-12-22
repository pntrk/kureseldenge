import { describe, expect, it } from 'vitest';
import { MODELS } from '../../../src/data/models';
import { driftRelations } from '../../../src/sim/diplomacy/effects';
import { getRelation } from '../../../src/sim/diplomacy/relations';
import { proposeTreaty } from '../../../src/sim/diplomacy/treaties';
import { stepEconomy } from '../../../src/sim/economy';
import { createGame, tick } from '../../../src/sim/game';
import { annex, counterAdvantage, resolveCombat } from '../../../src/sim/military/combat';
import { militaryGrowth, militaryStability } from '../../../src/sim/military/effects';
import { distributeBranchLoss } from '../../../src/sim/military/models';
import { deployedTotal, setDeployment } from '../../../src/sim/military/forces';
import { orderTroops } from '../../../src/sim/military/recruit';
import { UNITS } from '../../../src/sim/military/units';
import { declareWar, warKey } from '../../../src/sim/military/war';
import type { GameState } from '../../../src/sim/types';
import { makeCountry } from '../../helpers';

const front = (aTroops: number, bTroops: number, extra: Partial<GameState> = {}) => {
  let g = createGame([makeCountry({ id: 'A', troops: aTroops }), makeCountry({ id: 'B', troops: bTroops }), makeCountry({ id: 'C' })], 'C', { A: ['B'], B: ['A', 'C'], C: ['B'] });
  g = setDeployment(setDeployment(declareWar(g, 'A', 'B'), 'A', 'B', aTroops), 'B', 'A', bTroops);
  return { ...g, ...extra };
};
const withControl = (g: GameState, control: number): GameState => ({ ...g, wars: { ...g.wars, [warKey('A', 'B')]: { ...g.wars[warKey('A', 'B')], control } } });

describe('çatışma ve ilhak', () => {
  it('güçlü saldıran ilerler, iki taraf da kayıp verir', () => {
    const g = resolveCombat(front(400_000, 100_000));
    expect(g.wars[warKey('A', 'B')].control).toBeGreaterThan(0);
    expect(g.countries.A.troops).toBeLessThan(400_000);
    expect(g.countries.B.troops).toBeLessThan(100_000);
    expect(g.deployments['B>A']).toBeLessThanOrEqual(g.countries.B.troops);
  });

  it('aynı gün birden çok savaş işlenince önceki durum değişmez', () => {
    let g = front(400_000, 300_000);
    g = setDeployment(setDeployment(declareWar(g, 'B', 'C'), 'B', 'A', 150_000), 'B', 'C', 100_000);
    const before = structuredClone(g);
    for (const table of [g.countries, g.deployments, g.wars, ...Object.values(g.countries)]) Object.freeze(table);
    const next = resolveCombat(g);
    expect(g).toEqual(before);
    for (const id of ['A', 'B', 'C']) expect(next.countries[id].troops).toBeLessThan(g.countries[id].troops);
    expect(resolveCombat(before)).toEqual(next);
  });

  it('savunan avantajı: eşit kuvvette saldıran geri düşer', () => {
    expect(resolveCombat(front(100_000, 100_000)).wars[warKey('A', 'B')].control).toBeLessThan(0);
  });

  // Her gün tüm ordusunu cepheye süren iki ülke (savunan varsayılan savunma duruşunda).
  const allIn = (g: GameState) =>
    setDeployment(setDeployment(g, 'A', 'B', g.countries.A?.troops ?? 0), 'B', 'A', g.countries.B?.troops ?? 0);
  const duel = (a: Partial<Parameters<typeof makeCountry>[0]>, b: Partial<Parameters<typeof makeCountry>[0]>, days: number) => {
    let g = declareWar(createGame([makeCountry({ id: 'A', ...a }), makeCountry({ id: 'B', ...b })], null, { A: ['B'], B: ['A'] }), 'A', 'B');
    for (let i = 0; i < days && g.countries.A && g.countries.B; i++) g = resolveCombat(allIn(g));
    return g;
  };

  it('kalabalık saldıran, sırf kalabalık olduğu için kat kat kayıp vermez', () => {
    // Aynı bütçeyle 4 kat asker: eskiden saldıran ~4 kat kayıp verip sonunda kendisi ilhak ediliyordu.
    const g = resolveCombat(front(400_000, 100_000));
    const w = g.wars[warKey('A', 'B')];
    expect(w.attackerCasualties).toBeLessThan(1.2 * w.defenderCasualties);
    expect(duel({ troops: 400_000 }, { troops: 100_000 }, 800).countries.B).toBeUndefined();
  });

  it('dört kat büyük ülke birkaç ay içinde ilhak eder; iki kat büyük ülke kazanır ama daha yavaş', () => {
    const big = duel({ troops: 400_000, gdp: 4e12, population: 3.2e8 }, { troops: 100_000 }, 365);
    expect(big.countries.B).toBeUndefined();
    const twice = duel({ troops: 200_000, gdp: 2e12, population: 1.6e8 }, { troops: 100_000 }, 365);
    expect(twice.countries.B).toBeDefined();
    expect(twice.wars[warKey('A', 'B')].control).toBeGreaterThan(30);
  });

  it('eşit güçte savaş cephe çizgisi civarında tıkanır; savunan bir yılda karşı ilhak yapamaz', () => {
    const g = duel({ troops: 100_000 }, { troops: 100_000 }, 365);
    expect(g.countries.A).toBeDefined();
    expect(Math.abs(g.wars[warKey('A', 'B')].control)).toBeLessThan(15);
  });

  it('cephe saldıranın topraklarına geçince toprak savunması avantajı ona geçer', () => {
    const base = front(100_000, 100_000);
    const onDefenderSoil = resolveCombat(withControl(base, 10)).wars[warKey('A', 'B')].lastBreakdown!;
    const onAttackerSoil = resolveCombat(withControl(base, -10)).wars[warKey('A', 'B')].lastBreakdown!;
    const share = (b: typeof onDefenderSoil) => b.attackerPower / (b.attackerPower + b.defenderPower);
    expect(share(onAttackerSoil)).toBeGreaterThan(share(onDefenderSoil));
    expect(onAttackerSoil.dailyDelta).toBeGreaterThan(-0.05); // geri itilen saldıran kendi topraklarında tutunur
  });

  it('küçük ülke, devin tek zayıf cephesini yense de onu ilhak edemez', () => {
    let g = createGame([makeCountry({ id: 'A', troops: 1_000_000 }), makeCountry({ id: 'B', troops: 30_000, gdp: 4e10 })], null, { A: ['B'], B: ['A'] });
    g = setDeployment(setDeployment(declareWar(g, 'A', 'B'), 'A', 'B', 10_000), 'B', 'A', 30_000);
    for (let i = 0; i < 3650; i++) g = resolveCombat(g);
    expect(g.countries.A).toBeDefined();
    expect(g.wars[warKey('A', 'B')].control).toBeGreaterThan(-50);
  });

  it('askeri kalmayan ülkenin boş konuşlandırma kaydı silinir', () => {
    let g = createGame([makeCountry({ id: 'A', troops: 0 }), makeCountry({ id: 'B' })], null, { A: ['B'], B: ['A'] });
    g = { ...declareWar(g, 'A', 'B'), deployments: { 'A>B': 100 } };
    expect(Object.keys(resolveCombat(g).deployments)).not.toContain('A>B');
  });

  it('çatışmada sıfıra inen konuşlandırma kaydı silinir', () => {
    let g = createGame([makeCountry({ id: 'A', troops: 300_000 }), makeCountry({ id: 'B', troops: 1_000_000 })], null, { A: ['B'], B: ['A'] });
    g = setDeployment(setDeployment(declareWar(g, 'A', 'B'), 'A', 'B', 300_000), 'B', 'A', 1e-6);
    expect(Object.keys(resolveCombat(g).deployments)).not.toContain('B>A');
  });

  it('komşu olmayan savaş deniz savaşıdır; donanmasız saldıran ilerleyemez', () => {
    let g = createGame([makeCountry({ id: 'A' }), makeCountry({ id: 'B' }), makeCountry({ id: 'D' })], 'A', { A: ['B'], B: ['A'], D: [] });
    const war = { attacker: 'A', defender: 'D', since: 0, control: 0, kind: 'naval' as const, attackerStance: 'balanced' as const, defenderStance: 'defense' as const, attackerCasualties: 0, defenderCasualties: 0 };
    g = setDeployment({ ...g, wars: { [warKey('A', 'D')]: war } }, 'A', 'D', 100_000);
    const n = resolveCombat(g);
    expect(n.countries.A.forces.navy).toBe(0);
    expect(n.wars[warKey('A', 'D')].control).toBeLessThan(0);
  });

  it('çatışma, savaş kaydına kayıpları ve günlük dökümü yazar', () => {
    const n = resolveCombat(front(400_000, 100_000)).wars[warKey('A', 'B')];
    expect(n.attackerCasualties).toBeGreaterThan(0);
    expect(n.defenderCasualties).toBeGreaterThan(0);
    expect(n.lastBreakdown?.dailyDelta).toBeCloseTo(n.control);
    expect(n.lastBreakdown?.attackerBranches.infantry).toBeGreaterThan(0);
  });

  it('cephe 100 olunca ilhak: referanslar temizlenir, komşuluk devralınır', () => {
    let g = front(400_000, 100_000);
    g = proposeTreaty(g, 'B', 'C', 'trade').state;
    g = orderTroops(g, 'B', 1000);
    g = withControl({ ...g, annexed: { X: 'B' } }, 99.99);
    const n = resolveCombat(g);
    expect(n.countries.B).toBeUndefined();
    expect(n.annexed).toEqual({ X: 'A', B: 'A' });
    expect(Object.keys(n.wars)).toEqual([]);
    expect(Object.keys(n.treaties).some((k) => k.includes('B'))).toBe(false);
    expect(Object.keys(n.deployments).some((k) => k.includes('B'))).toBe(false);
    expect(n.recruitment.some((r) => r.countryId === 'B')).toBe(false);
    expect(n.neighbors.A).toEqual(['C']);
    expect(n.neighbors.C).toEqual(['A']);
    expect(n.neighbors.B).toBeUndefined();
    expect(n.countries.A.population).toBe(160e6);
    expect(n.log.at(-1)?.text).toContain('ilhak etti');
  });

  it('çok cepheli savaşta değerler negatife düşmez ve konuşlandırma askeri aşmaz', () => {
    let g = createGame(['A', 'B', 'C'].map((id) => makeCountry({ id, troops: 100_000 })), null, { A: ['B', 'C'], B: ['A'], C: ['A'] });
    g = declareWar(declareWar(g, 'B', 'A'), 'C', 'A');
    g = setDeployment(setDeployment(g, 'B', 'A', 100_000), 'C', 'A', 100_000);
    g = setDeployment(setDeployment(g, 'A', 'B', 50_000), 'A', 'C', 50_000);
    for (let i = 0; i < 2000 && g.countries.A; i++) g = resolveCombat(g);
    for (const c of Object.values(g.countries)) expect(c.troops).toBeGreaterThanOrEqual(0);
    for (const [k, v] of Object.entries(g.deployments)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(g.countries[k.split('>')[0]].troops);
    }
    for (const id of Object.keys(g.countries)) expect(deployedTotal(g, id)).toBeLessThanOrEqual(g.countries[id].troops + 1e-6);
  });

  it('savaş ve işgal ekonomi ve istikrar nedenleri olarak görünür; toplam kuralı tutar', () => {
    const g = withControl(front(400_000, 100_000), 50);
    expect(militaryGrowth(g, 'B').map((r) => r.label)).toEqual(['Savaş', 'İşgal']);
    expect(militaryGrowth(g, 'B')[1].amount).toBeCloseTo(-0.025);
    expect(militaryStability(g, 'A').map((r) => r.label)).toEqual(['Savaş yorgunluğu']);
    const { changes } = stepEconomy(g.countries.B, militaryGrowth(g, 'B'), militaryStability(g, 'B'));
    const st = changes.find((c) => c.stat === 'stability')!;
    expect(st.reasons.map((r) => r.label)).toContain('İşgal');
    expect(Math.abs(st.reasons.reduce((s, r) => s + r.amount, 0) - st.delta)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(st.delta)));
  });

  it('oyuncu ilhak edilince tick çökmez ve günlüğe yazılır', () => {
    const g = withControl({ ...front(400_000, 100_000), playerId: 'B' }, 99.99);
    const n = tick(g);
    expect(n.countries.B).toBeUndefined();
    expect(n.lastChanges).toEqual([]);
    expect(n.log.some((e) => e.text.includes('Ülken'))).toBe(true);
    expect(() => tick(n)).not.toThrow();
  });

  it('savaşan çiftin ilişkisi −50 yönüne kayar', () => {
    const g = driftRelations(front(1, 1));
    expect(getRelation(g, 'A', 'B')).toBeCloseTo(-50);
  });

  describe('model özellikleri ve kayıp dağılımı', () => {
    const FORCES = { infantry: 60_000, armor: 20_000, air: 10_000, navy: 0, drones: 10_000 };
    const mk = (id: string, inventory: Record<string, number>, forces = FORCES, extra: Partial<Parameters<typeof makeCountry>[0]> = {}) =>
      makeCountry({ id, forces, troops: 1, inventory, ...extra });
    const arena = (a: ReturnType<typeof makeCountry>, b: ReturnType<typeof makeCountry>) => {
      let g = declareWar(createGame([a, b], null, { [a.id]: [b.id], [b.id]: [a.id] }), a.id, b.id);
      // her iki taraf da tüm ordusunu cepheye sürer
      g = setDeployment(setDeployment(g, a.id, b.id, g.countries[a.id].troops), b.id, a.id, g.countries[b.id].troops);
      return g;
    };
    const bd = (g: GameState) => resolveCombat(g).wars[warKey('A', 'B')].lastBreakdown!;

    it('hava savunması (S-400) olan savunan, düşman hava ağırlıklı saldırıda karşı-birlik farkını kendi lehine çevirir', () => {
      const airHeavy = { infantry: 45_000, armor: 0, air: 3_000, navy: 0, drones: 0 };
      const attacker = mk('A', { 'f-15ex': 3_000 }, airHeavy);
      const withS400 = mk('B', { 's-400': 1_500, 'type-99a': 5_000 }, { ...FORCES, armor: 5_000, air: 0, drones: 1_500 });
      const control = mk('B', { 'hermes-900': 1_500, 'type-99a': 5_000 }, { ...FORCES, armor: 5_000, air: 0, drones: 1_500 });
      const a = bd(arena(attacker, withS400));
      const b = bd(arena(attacker, control));
      expect(a.counterBonus).toBeLessThan(b.counterBonus);
      expect(a.counterBonus).toBeGreaterThan(-0.3);
      expect(b.counterBonus).toBeGreaterThan(0.05);
    });

    it('ağır zırhlı (zırhlı özellikli) zırhlı kolu aynı muharebede özelliksiz modelden daha az kayıp verir', () => {
      const attacker = mk('A', { 'type-99a': 20_000 });
      const lossShare = (model: string) => {
        const g = resolveCombat(arena(attacker, mk('B', { [model]: 20_000 })));
        return 1 - g.countries.B.forces.armor / 20_000;
      };
      expect(lossShare('challenger-3')).toBeLessThan(lossShare('type-99a'));
      expect(lossShare('challenger-3')).toBeGreaterThan(0);
    });

    it('carrier (TCG Anadolu) varken denizaşırı günlük ilerleme daha büyük', () => {
      const naval = (model: string) => {
        const a = mk('A', { [model]: 300 }, { ...FORCES, navy: 300 }, { coastal: true });
        const d = mk('D', {}, FORCES, { coastal: true });
        let g = createGame([a, d], null, { A: [], D: [] });
        const war = { attacker: 'A', defender: 'D', since: 0, control: 0, kind: 'naval' as const, attackerStance: 'balanced' as const, defenderStance: 'defense' as const, attackerCasualties: 0, defenderCasualties: 0 };
        g = setDeployment({ ...g, wars: { [warKey('A', 'D')]: war } }, 'A', 'D', g.countries.A.troops);
        g = setDeployment(g, 'D', 'A', 120_000);
        return resolveCombat(g).wars[warKey('A', 'D')].lastBreakdown!.dailyDelta;
      };
      expect(naval('tcg-anadolu')).toBeGreaterThan(naval('kolkata'));
    });

    it('savunmacı özellik yalnız toprak savunan tarafa güç ekler', () => {
      const attacker = mk('A', {});
      const defPower = (model: string, control: number) =>
        bd(withControl(arena(attacker, mk('B', { [model]: 20_000 })), control)).defenderPower;
      // saldıran ilerliyorsa savunan B toprak savunur
      expect(defPower('arjun-mk1a', 10) / defPower('type-99a', 10)).toBeGreaterThan(1.02);
      // cephe saldıranın topraklarındaysa B toprak savunmuyor: fark yok
      expect(defPower('arjun-mk1a', -10) / defPower('type-99a', -10)).toBeCloseTo(1, 6);
    });

    it('kayıp sonrası Σ inventory[kol] = forces[kol] (1e-6) ve negatif adet yok', () => {
      let g = arena(mk('A', { 'type-99a': 8_000, 'challenger-3': 12_000, 'f-15ex': 4_000, 'f-35': 6_000, 'hermes-900': 10_000 }), mk('B', { m60: 5_000, altay: 15_000, 'mig-29': 10_000, 'hq-9': 10_000 }));
      for (let i = 0; i < 40; i++) g = resolveCombat(g);
      for (const id of ['A', 'B']) {
        const c = g.countries[id];
        for (const branch of ['armor', 'air', 'navy', 'drones'] as const) {
          const sum = Object.entries(c.inventory).filter(([m]) => MODELS[m]?.branch === branch).reduce((s, [, n]) => s + n, 0);
          expect(Math.abs(sum - c.forces[branch])).toBeLessThan(1e-6);
        }
        for (const n of Object.values(c.inventory)) expect(n).toBeGreaterThanOrEqual(0);
      }
      expect(g.countries.B.forces.armor).toBeLessThan(20_000);
    });

    it('distributeBranchLoss: ağırlık adet × (zırhlı 0,75), model adedini aşmaz', () => {
      const c = mk('A', { 'type-99a': 10_000, 'challenger-3': 10_000, 'f-15ex': 10_000 }, { ...FORCES, armor: 20_000, air: 10_000 });
      const d = distributeBranchLoss(c, 'armor', 5_000);
      expect(d['f-15ex']).toBeUndefined();
      expect(d['type-99a'] + d['challenger-3']).toBeCloseTo(5_000);
      expect(d['challenger-3']).toBeCloseTo((5_000 * 0.75) / 1.75);
      const all = distributeBranchLoss(c, 'armor', 1e9);
      expect(all['type-99a']).toBeCloseTo(10_000);
      expect(all['challenger-3']).toBeCloseTo(10_000);
    });

    it('ilhakta kaybedenin envanteri kaybolur, kazananınki değişmez', () => {
      const a = mk('A', { 'type-99a': 20_000, 'f-15ex': 10_000, 'hermes-900': 10_000 });
      const g = arena(a, mk('B', { altay: 20_000 }));
      const n = annex(g, 'A', 'B');
      expect(n.countries.B).toBeUndefined();
      expect(n.countries.A.inventory).toBe(g.countries.A.inventory);
      expect(n.countries.A.inventory['type-99a']).toBe(20_000);
    });

    // Yoğun piyade varken bile kol bazlı paylar seyrelmez (cephe geneli payı burada ≈0,05 olurdu).
    const HEAVY = { infantry: 200_000, armor: 20_000, air: 3_000, navy: 0, drones: 0 };
    const odds = (adv: number) => (1 + adv) / (1 - adv);

    it('hayalet payı hava+SİHA kolları içinde ölçülür: yoğun piyadede de hava gücü ×1,15', () => {
      const defender = mk('B', { 'mig-29': 3_000, 'type-99a': 20_000 }, HEAVY);
      const adv = (model: string) => bd(arena(mk('A', { [model]: 3_000, 'type-99a': 20_000 }, HEAVY), defender)).airAdvantage;
      // F-35 (4. nesil, hayalet) / F-15EX (3. nesil): güç oranı 1,8/1,35, hayalet ×(1+0,15×1)
      expect(odds(adv('f-35')) / odds(adv('f-15ex'))).toBeCloseTo((1.8 / 1.35) * 1.15, 6);
    });

    it('gemisavar payı donanma kolunun profilinden: yoğun piyadede de deniz gücü ×1,2', () => {
      const navalSupport = (model: string) => {
        const a = mk('A', { [model]: 300, 'type-99a': 20_000 }, { ...HEAVY, navy: 300 }, { coastal: true });
        const d = mk('D', { 'kolkata': 300, 'type-99a': 20_000 }, { ...HEAVY, navy: 300 }, { coastal: true });
        let g = createGame([a, d], null, { A: [], D: [] });
        const war = { attacker: 'A', defender: 'D', since: 0, control: 0, kind: 'naval' as const, attackerStance: 'balanced' as const, defenderStance: 'defense' as const, attackerCasualties: 0, defenderCasualties: 0 };
        g = setDeployment({ ...g, wars: { [warKey('A', 'D')]: war } }, 'A', 'D', g.countries.A.troops);
        g = setDeployment(g, 'D', 'A', g.countries.D.troops);
        return resolveCombat(g).wars[warKey('A', 'D')].lastBreakdown!.navalSupport;
      };
      // İstif (3. nesil, gemisavar) / Kolkata (3. nesil, özelliksiz)
      expect(odds(navalSupport('istif-sinifi')) / odds(navalSupport('kolkata'))).toBeCloseTo(1.2, 6);
    });

    it('hareketli payı yalnız kara kollarında (piyade + zırhlı): ilerleme hızı ×(1+0,1×pay)', () => {
      const defender = mk('B', { 'type-99a': 2_000 }, { infantry: 20_000, armor: 2_000, air: 0, navy: 0, drones: 0 });
      const delta = (model: string) => bd(arena(mk('A', { [model]: 20_000, 'f-15ex': 3_000 }, HEAVY), defender)).dailyDelta;
      // K2 (3. nesil, hareketli) / Type 99A (3. nesil): aynı güç; kara gücü payı = zırhlı payı
      const armorPower = 20_000 * UNITS.armor.powerPerUnit * 1.35;
      const landShare = armorPower / (armorPower + 200_000 * UNITS.infantry.powerPerUnit);
      expect(delta('type-99a')).toBeGreaterThan(0);
      expect(delta('k2-kara-panter') / delta('type-99a')).toBeCloseTo(1 + 0.1 * landShare, 6);
    });

    it('düşman hava savunması hayalet modellere yarım uygulanır (hava+SİHA içindeki hayalet payı kadar)', () => {
      const zeroT = { armored: 0, mobile: 0, defensive: 0, antiArmor: 0, antiAir: 0, antiShip: 0, stealth: 0, carrier: 0, cheap: 0 };
      const mine = { infantry: 0.5, armor: 0, air: 0.3, navy: 0, drones: 0.2 };
      const enemy = { infantry: 1, armor: 0, air: 0, navy: 0, drones: 0 };
      const enemyT = { ...zeroT, antiAir: 0.4 };
      const plain = counterAdvantage(mine, enemy, zeroT, enemyT);
      const stealthy = counterAdvantage(mine, enemy, { ...zeroT, stealth: 0.6 }, enemyT);
      // hava savunma terimi: 0,4 × (0,3+0,2) × 0,3 × (1 − 0,5 × hayalet payı); piyade×SİHA terimi değişmez
      const aaTerm = 0.4 * 0.5 * 0.3;
      expect(stealthy - plain).toBeCloseTo(aaTerm * 0.5 * 0.6, 9);
      // simetrik: düşmanın hayalet payı benim hava savunma avantajımı yarıya indirir
      const mineAA = counterAdvantage(enemy, mine, enemyT, zeroT);
      const mineAAvsStealth = counterAdvantage(enemy, mine, enemyT, { ...zeroT, stealth: 0.6 });
      expect(mineAA - mineAAvsStealth).toBeCloseTo(aaTerm * 0.5 * 0.6, 9);
    });
  });
});
