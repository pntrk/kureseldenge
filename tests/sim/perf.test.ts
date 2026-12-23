import { describe, expect, it } from 'vitest';
import { pairKey } from '../../src/sim/diplomacy/relations';
import { createGame, tick } from '../../src/sim/game';
import { makeCountry } from '../helpers';
import { readFileSync } from 'node:fs';
import type { Topology } from 'topojson-specification';
import world50m from 'world-atlas/countries-50m.json';
import { historicalRelations } from '../../src/data/history';
import { realWorld } from '../../src/data/startWorld';
import { computeNeighbors, mergeDependencies } from '../../src/data/neighbors';
import { resolveDecision } from '../../src/sim/events/engine';

// Ağır testler tek dosyada: dosya içi testler sırayla koşar, birbirinin süresini bozmaz.
const ring = (prefix: string) => {
  const ids = Array.from({ length: 211 }, (_, i) => `${prefix}${String(i).padStart(3, '0')}`);
  const neighbors = Object.fromEntries(ids.map((id, i) => [id, [ids[(i + 1) % 211], ids[(i + 210) % 211]]]));
  return { ids, neighbors };
};

describe('performans ve uzun dünya', () => {
  it('211 ülkeli 10 yıl: her yıl 3 saniyeden kısa, çoğu ülke ayakta, oyuncuya dokunulmaz', () => {
    const { ids, neighbors } = ring('K');
    const history = Object.fromEntries(ids.map((id, i) => [pairKey(id, ids[(i + 1) % 211]), ((i * 37) % 121) - 60]));
    // Oyuncu otoriter: seçim yok (kaybedilen seçim politikaları değiştirir; burada yalnızca yapay zekânın dokunmadığı sınanır).
    let g = createGame(ids.map((id, i) => makeCountry({ id, gdp: 1e10 * ((i % 50) + 1), troops: 20_000 * ((i % 7) + 1), ...(i === 0 ? { regime: 'authoritarian' as const } : {}) })), ids[0], neighbors, history);
    const player = g.countries[ids[0]];
    let worstYear = 0;
    for (let year = 0; year < 10; year++) {
      const t0 = performance.now();
      for (let d = 0; d < 365; d++) g = tick(g);
      worstYear = Math.max(worstYear, performance.now() - t0);
    }
    expect(worstYear).toBeLessThan(3000);
    expect(Object.keys(g.countries).length).toBeGreaterThan(150);
    const me = g.countries[ids[0]];
    expect(me).toBeDefined();
    expect(me.taxRate).toBe(player.taxRate);
    expect(me.spending).toEqual(player.spending);
    expect(Object.keys(g.deployments).some((k) => k.startsWith(`${ids[0]}>`))).toBe(false);
    expect(g.recruitment.some((r) => r.countryId === ids[0])).toBe(false);
    expect(Object.values(g.treaties).some((t) => t.a === ids[0] || t.b === ids[0])).toBe(false);
  }, 120_000);

  it.each([
    ['tutumlar kapalı, Standart', false, 'standard'],
    ['tutumlar açık, Standart', true, 'standard'],
    ['tutumlar açık, Gerçekçi (gerçek oyunun varsayılanı)', true, 'realistic'],
  ] as const)('gerçek veride olaylar durgunluğu kırar ama dünya savaşa boğulmaz (%s): 3 tohumda ortalama 10 yılın en az 7\'sinde (her tohumda en az 4) yeni savaş, her tohumda en az 8, toplamda en az 26 yılında yeni anlaşma; tohum başına en fazla 100 yeni savaş kaydı', (_label, personalities, difficulty) => {
    const file = JSON.parse(readFileSync('public/data/countries.json', 'utf8'));
    const nb = mergeDependencies(computeNeighbors(world50m as unknown as Topology, file.numericToId), file.dependencies);
    const hist = historicalRelations(nb);
    let worstYear = 0;
    let totalWarYears = 0;
    let totalTreatyYears = 0;
    for (const seed of [1, 7, 42]) {
      let g = createGame(file.countries, 'TUR', nb, hist, file.dependencies, seed, difficulty, { personalities });
      let warYears = 0;
      let treatyYears = 0;
      const warEntries = new Set<string>(); // müttefik katılımları dahil her yeni savaş kaydı
      for (let year = 0; year < 10; year++) {
        const wars = new Set(Object.entries(g.wars).map(([k, w]) => k + '@' + w.since));
        const treaties = new Set(Object.keys(g.treaties));
        let newWar = false;
        let newTreaty = false;
        const t0 = performance.now();
        for (let d = 0; d < 365; d++) {
          g = tick(g);
          if (g.pendingDecision) g = resolveDecision(g, 0);
          for (const [k, w] of Object.entries(g.wars)) {
            if (wars.has(k + '@' + w.since)) continue;
            newWar = true;
            warEntries.add(k + '@' + w.since);
          }
          for (const k of Object.keys(g.treaties)) if (!treaties.has(k)) newTreaty = true;
        }
        worstYear = Math.max(worstYear, performance.now() - t0);
        if (newWar) warYears++;
        if (newTreaty) treatyYears++;
      }
      // Savaşlar yıllara kümelenebilir: 20 tohumluk ölçümde 4–9 yıl, ortalama ~7,4. Durgunluğu asıl aşağıdaki toplam yakalar.
      expect({ seed, warYears: warYears >= 4, treatyYears: treatyYears >= 8 }).toEqual({ seed, warYears: true, treatyYears: true });
      // Zincirleme koalisyon savaşı sınırı: 12 tohumluk ölçümde olağan on yıl 40–92 kayıt; barıştaki büyük güce her yıl
      // koalisyon saldırdığında 100–167 kayda çıkıyordu.
      expect(warEntries.size, `tohum ${seed}: 10 yılda yeni savaş kaydı`).toBeLessThanOrEqual(100);
      totalWarYears += warYears;
      totalTreatyYears += treatyYears;
    }
    expect(totalWarYears).toBeGreaterThanOrEqual(21);
    // Anlaşma yılları da aynı şekilde: tek tohumda 8 olağan (8 tohumluk ölçümde ortalama ~8,9, en az 8), üç tohumda toplam en az 26.
    expect(totalTreatyYears).toBeGreaterThanOrEqual(26);
    expect(worstYear).toBeLessThan(3000);
  }, 300_000);

  it('gerçek dünya başlangıcı: savaşlar seyrek ama var, süren savaş ilhakla bitmez, dünya savaşa boğulmaz', () => {
    const file = JSON.parse(readFileSync('public/data/countries.json', 'utf8'));
    const nb = mergeDependencies(computeNeighbors(world50m as unknown as Topology, file.numericToId), file.dependencies);
    const world = realWorld(file.countries.map((c: { id: string }) => c.id), nb);
    let warYears = 0;
    for (const seed of [1, 7, 42]) {
      let g = createGame(file.countries, 'TUR', nb, historicalRelations(nb), file.dependencies, seed, 'realistic', { personalities: true, world });
      const known = new Set(Object.values(g.wars).map((w) => `${w.attacker}>${w.defender}@${w.since}`));
      const started = known.size;
      let treatyYears = 0;
      for (let year = 0; year < 10; year++) {
        const before = known.size;
        const treaties = new Set(Object.keys(g.treaties));
        for (let d = 0; d < 365; d++) {
          g = tick(g);
          if (g.pendingDecision) g = resolveDecision(g, 0);
          for (const w of Object.values(g.wars)) known.add(`${w.attacker}>${w.defender}@${w.since}`);
        }
        if (known.size > before) warYears++;
        if (Object.keys(g.treaties).some((k) => !treaties.has(k))) treatyYears++;
        if (year === 0) expect(g.countries.UKR, `tohum ${seed}: Ukrayna ilk yılın sonunda`).toBeDefined();
      }
      expect(treatyYears, `tohum ${seed}: yeni anlaşma yılı`).toBeGreaterThanOrEqual(8);
      // 12 tohumluk ölçüm: on yılda ortalama 9, en çok 19 yeni savaş kaydı; yeni savaş görülen yıl ortalama 2,4 (bu üç tohumda toplam 6)
      expect(known.size - started, `tohum ${seed}: yeni savaş kaydı`).toBeLessThanOrEqual(60);
    }
    expect(warYears).toBeGreaterThanOrEqual(4);
  }, 300_000);
});
