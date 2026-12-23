// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { AUTO_TASKS, restoreAuto, runAuto, toggleAuto } from '../../src/game/autopilot';
import { momentsBetween } from '../../src/game/moments';
import { SKIP_DAYS, stopReason } from '../../src/game/skip';
import { loadSave, saveGame } from '../../src/game/storage';
import { wheelItems } from '../../src/game/wheel';
import { TECHS } from '../../src/sim/tech/catalog';
import { advanceDays } from '../../src/sim/game';
import { resolveDecision } from '../../src/sim/events/engine';
import { declareWar } from '../../src/sim/military/war';
import { isSafeOffer } from '../../src/game/actionCards';
import { buildDiplomacyIndex } from '../../src/sim/diplomacy/effects';
import { imposeSanction, grantTreatyDirect, TREATY_SPECS } from '../../src/sim/diplomacy/treaties';
import type { Country, GameState, TreatyType } from '../../src/sim/types';
import { realStart } from '../realStart';

const start: GameState = { ...advanceDays(realStart('TUR'), 3), auto: { offers: false } }; // teklifler oyuncuda
const mine = (s: GameState, me: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, TUR: { ...s.countries.TUR, ...me } } });
const offer = (from: string, treatyType: TreatyType) => ({ id: `t-${from}`, from, to: 'TUR', kind: 'treaty' as const, treatyType, createdDay: start.day, expiresDay: start.day + 30, summary: 'Teklif' }) as unknown as GameState['incomingProposals'][number];

describe('sıradaki ana sarma', () => {
  it('sakin günde durmaz; savaş, yükümlülük getiren teklif, biten araştırma ve kesilen anlaşmada durur', () => {
    expect(stopReason(start, start)).toBeNull();
    expect(stopReason(start, { ...start, day: start.day + 1 })).toBeNull();
    expect(stopReason(start, declareWar(start, 'GRC', 'TUR'))).toMatchObject({ title: 'Savaş başladı', countryId: 'GRC' });
    expect(stopReason(start, { ...start, incomingProposals: [...start.incomingProposals, offer('EGY', 'alliance')] })).toMatchObject({ title: 'Yeni teklif', countryId: 'EGY' });
    expect(stopReason(start, { ...start, incomingProposals: [...start.incomingProposals, offer('EGY', 'trade')] })).toBeNull();
    const tech = start.countries.TUR.techs;
    expect(stopReason(mine(start, { techs: tech.slice(1) }), start)!.title).toContain('Araştırma bitti');
  });

  it('yanıtlanmamış teklif varken aynı türden yenisi durdurmaz, başka tür durdurur', () => {
    const waiting = { ...start, incomingProposals: [offer('EGY', 'trade')] };
    expect(stopReason(waiting, { ...waiting, incomingProposals: [...waiting.incomingProposals, offer('ITA', 'trade')] })).toBeNull();
    expect(stopReason(waiting, { ...waiting, incomingProposals: [...waiting.incomingProposals, offer('ITA', 'alliance')] })).toMatchObject({ title: 'Yeni teklif', countryId: 'ITA' });
  });

  it('yeni tedarik kesintisinde ve cephe dönüm noktalarında durur', () => {
    const cut = { ...start, trade: { ...start.trade!, alerts: { ...start.trade!.alerts, 'cut:chips:KOR': { day: start.day, shown: start.day } } } } as GameState;
    expect(stopReason(start, cut)).toMatchObject({ title: 'Tedarik kesintisi' });
    const war = declareWar(start, 'GRC', 'TUR');
    const [key, w] = Object.entries(war.wars).find(([, x]) => x.attacker === 'GRC' && x.defender === 'TUR')!;
    const at = (control: number): GameState => ({ ...war, wars: { ...war.wars, [key]: { ...w, control } } });
    expect(stopReason(at(40), at(60))).toMatchObject({ title: 'Cephe çöküyor', countryId: 'GRC' });
    expect(stopReason(at(-40), at(-60))).toMatchObject({ title: 'Cephe yarıldı', countryId: 'GRC' });
    expect(stopReason(at(-90), at(-100))).toMatchObject({ title: 'Barış masası hazır' });
    expect(stopReason(at(10), at(20))).toBeNull();
  });

  it('başkalarının işi durdurmaz', () => {
    expect(stopReason(start, imposeSanction(start, 'FRA', 'RUS'))).toBeNull();
  });

  it('gerçek oyunda bir sarma sınırı aşmadan bir yere varır', () => {
    let s = start;
    const waits: number[] = [];
    for (let i = 0; i < 5; i++) {
      let days = 0;
      while (days < SKIP_DAYS) {
        const next = advanceDays(s, 1);
        days++;
        const stop = stopReason(s, next) !== null || next.pendingDecision !== null;
        s = next.pendingDecision ? resolveDecision(next, 0) : next;
        if (stop) break;
      }
      waits.push(days);
    }
    expect(waits.reduce((a, b) => a + b, 0) / waits.length).toBeGreaterThan(3); // her gün durursa işe yaramaz
  }, 20_000);
});

describe('danışmana bırakılan işler', () => {
  const idle = mine(start, { research: [] });

  it('kapalıyken dokunmaz; açılınca boş laboratuvarı doldurur, doluyken beklemez', () => {
    expect(runAuto(idle).state).toBe(idle);
    const on = toggleAuto(idle, 'research');
    const { state, done } = runAuto(on);
    expect(state.countries.TUR.research.length).toBeGreaterThan(0);
    expect(done[0]).toMatchObject({ task: 'research' });
    expect(runAuto(state).state).toBe(state);
    expect(toggleAuto(on, 'research').auto).toEqual({ offers: false });
  });

  it('yalnız yükümlülük getirmeyen teklifi kabul eder', () => {
    const s = toggleAuto({ ...start, incomingProposals: [offer('EGY', 'researchPact'), offer('GEO', 'alliance')] }, 'offers');
    const { state } = runAuto(s);
    expect(state.incomingProposals.map((p) => p.from)).toEqual(['GEO']);
    expect(state.moves?.[0].icon).toBe('offer');
  });

  it('sınırlı anlaşmanın son boş yerini doldurmaz, saldırmazlığı kendiliğinden imzalamaz', () => {
    const from = Object.keys(start.countries).filter((id) => id !== 'TUR' && isSafeOffer(start, offer(id, 'researchPact')));
    const max = TREATY_SPECS.researchPact.maxPartners;
    expect(from.length).toBeGreaterThan(max);
    const s = toggleAuto({ ...start, incomingProposals: from.slice(0, max + 1).map((id) => offer(id, 'researchPact')) }, 'offers');
    const { state } = runAuto(s);
    expect(buildDiplomacyIndex(state).countsByType.researchPact!.TUR).toBe(max - 1);
    expect(runAuto(state).state).toBe(state);
    const nap = toggleAuto({ ...start, incomingProposals: [offer('ITA', 'nonAggression')] }, 'offers');
    expect(runAuto(nap).state).toBe(nap);
  });

  it('danışman yeni araştırma başlatamayınca sarma durur: yol ayrımı oyuncunundur', () => {
    const before = toggleAuto(mine(start, { techs: start.countries.TUR.techs.slice(1) }), 'research');
    const done = toggleAuto(start, 'research');
    const busy = runAuto(mine(done, { research: [] })).state;
    expect(stopReason(before, done, busy)).toBeNull();
    expect(stopReason(before, done, mine(done, { research: [] }))).toMatchObject({ title: 'Yeni araştırmayı sen seç' });
  });

  it('kayıtta kalır; bozuk değer atılır; eski kayıtta yoktur', () => {
    saveGame('slot-1', toggleAuto(start, 'research'), []);
    expect(loadSave('slot-1')!.state.auto).toEqual({ offers: false, research: true });
    expect(restoreAuto({ research: 'evet', offers: true, x: true })).toEqual({ offers: true });
    expect(restoreAuto(null)).toBeUndefined();
    expect(AUTO_TASKS).toEqual(['research', 'offers']);
  });

  it('geri dönüşü olmayan yol ayrımını oyuncuya bırakır', () => {
    let s = toggleAuto(idle, 'research');
    for (let i = 0; i < 90; i++) {
      s = runAuto(s).state;
      const now = s.countries.TUR.research.map((r) => r.techId);
      if (now.length === 0) break;
      for (const t of now) expect(TECHS[t].rival, t).toBeUndefined();
      s = mine(s, { research: [], techs: [...s.countries.TUR.techs, ...now] });
    }
    expect(s.countries.TUR.research).toEqual([]); // yalnız yol ayrımları kaldı
  });
});

describe('hızlı eylem çarkı', () => {
  it('ülkeye göre en çok yedi iş verir; hepsi bir yere gider', () => {
    for (const [s, id] of [[start, 'GRC'], [declareWar(start, 'TUR', 'GRC'), 'GRC'], [start, 'TUR']] as const) {
      const items = wheelItems(s, id);
      expect(items.length).toBeGreaterThan(3);
      expect(items.length).toBeLessThanOrEqual(7);
      expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    }
    expect(wheelItems(start, 'GRC').map((i) => i.id)).toContain('war');
    expect(wheelItems(declareWar(start, 'TUR', 'GRC'), 'GRC')[0].id).toBe('peaceTable');
    expect(wheelItems(start, 'YOK')).toEqual([]);
  });

  it('yapılamayan iş nedeni ile soluk durur', () => {
    const items = wheelItems(imposeSanction(start, 'TUR', 'RUS'), 'RUS');
    expect(items.find((i) => i.id === 'trade')).toMatchObject({ off: true });
    expect(items.find((i) => i.id === 'trade')!.note).not.toBe('');
  });
});

describe('kutlama anları', () => {
  it('biten araştırma ve ittifak sahne olur; ticaret anlaşması olmaz', () => {
    const tech = start.countries.TUR.techs;
    expect(momentsBetween(mine(start, { techs: tech.slice(1) }), start)[0]).toMatchObject({ icon: 'tech' });
    const ally = momentsBetween(start, grantTreatyDirect(start, 'TUR', 'GEO', 'alliance'));
    expect(ally[0]).toMatchObject({ countryId: 'GEO', notice: expect.stringContaining('treaty-') });
    expect(momentsBetween(start, grantTreatyDirect(start, 'TUR', 'EGY', 'trade'))).toEqual([]);
    expect(momentsBetween(start, start)).toEqual([]);
  });
});
