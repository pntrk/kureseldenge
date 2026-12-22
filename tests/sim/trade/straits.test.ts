import { describe, expect, it } from 'vitest';
import { capitalCostFor } from '../../../src/sim/diplomacy/geopolitics';
import { getRelation, treatyKey } from '../../../src/sim/diplomacy/relations';
import { tick } from '../../../src/sim/game';
import { annex } from '../../../src/sim/military/combat';
import { declareWar } from '../../../src/sim/military/war';
import { needCut, stepTrade } from '../../../src/sim/trade/flow';
import { canControl, closeBlock, closeStrait, controllersOf, forceBlock, forceOpen, openStrait, seaPower, stepStraits, straitNeed } from '../../../src/sim/trade/straits';
import type { Country, GameState } from '../../../src/sim/types';
import { realWorld } from '../../realWorld';
import { close, war } from './world';

const g: GameState = { ...realWorld(), difficulty: 'realistic' };
const day = (s: GameState, n = 1): GameState => {
  for (let i = 0; i < n; i++) s = stepTrade(stepStraits({ ...s, day: s.day + 1 }));
  return s;
};
const patch = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
const texts = (s: GameState) => s.log.map((l) => l.text);
/** Donanma gücü, `other`'ın gücünün `ratio` katı olacak kadar gemi verir. */
const navyFor = (s: GameState, id: string, other: string, ratio: number): GameState => {
  const probe = patch(s, id, { forces: { ...s.countries[id].forces, navy: 1000 } });
  const ships = Math.round((1000 * ratio * seaPower(s, other)) / seaPower(probe, id));
  return patch(s, id, { forces: { ...s.countries[id].forces, navy: ships } });
};

describe('geçidin denetimi', () => {
  it('kıyıdaş, onu ilhak eden ve efendisi denetler', () => {
    expect(controllersOf(g, 'hormuz')).toEqual(['IRN', 'OMN']);
    expect(canControl(g, 'bosphorus', 'TUR')).toBe(true);
    expect(canControl(g, 'bosphorus', 'RUS')).toBe(false);
    const egypt = annex(g, 'TUR', 'EGY');
    expect(controllersOf(egypt, 'suez')).toEqual(['TUR']);
    expect(closeStrait(egypt, 'suez', 'TUR', null).trade!.closures!['suez:TUR']).toMatchObject({ by: 'TUR', targets: null });
    const vassal = patch(g, 'PAN', { overlordId: 'USA' });
    expect(canControl(vassal, 'panama', 'USA')).toBe(true);
    expect(canControl(vassal, 'panama', 'PAN')).toBe(true);
  });

  it('geçide ihtiyaç, en çok ondan geçen maldır; çip sayılmaz', () => {
    const bgr = straitNeed(g, 'BGR', 'bosphorus');
    expect(bgr.need).toBeGreaterThan(0.4);
    expect(bgr.good).toBe('industry');
    expect(straitNeed(g, 'TUR', 'bosphorus')).toEqual({ need: 0, good: null });
    expect(straitNeed(g, 'YOK', 'bosphorus')).toEqual({ need: 0, good: null });
  });
});

describe('tam kapatma', () => {
  it('muhtaç ülkelerle ilişki, itibar ve sermaye düşer, tehdit artar; Boğazlarda barışta itibar kaybı iki kattır', () => {
    const s = closeStrait(g, 'bosphorus', 'TUR', null);
    const before = g.countries.TUR;
    const after = s.countries.TUR;
    expect(getRelation(s, 'TUR', 'BGR')).toBe(getRelation(g, 'TUR', 'BGR') - 25);
    const serbia = straitNeed(g, 'ALB', 'bosphorus').need;
    expect(serbia).toBeGreaterThan(0.05);
    expect(serbia).toBeLessThan(0.25);
    expect(getRelation(s, 'TUR', 'ALB')).toBe(getRelation(g, 'TUR', 'ALB') - Math.round(serbia * 100));
    expect(straitNeed(g, 'JPN', 'bosphorus').need).toBeLessThan(0.05);
    expect(getRelation(s, 'TUR', 'JPN')).toBe(getRelation(g, 'TUR', 'JPN'));
    expect(after.credibility! - (before.credibility ?? 75)).toBe(-30);
    expect(after.threat! - (before.threat ?? 0)).toBe(15);
    expect(before.diplomaticCapital! - after.diplomaticCapital!).toBe(capitalCostFor(g, 'closeStrait'));
    expect(texts(s).at(-1)).toContain('Türk Boğazları');
    expect(needCut(day(s), 'BGR', 'industry')).toBeGreaterThan(0.4);
  });

  it('savaştaki ülkenin Boğazlar için itibar kaybı 15, öteki geçitlerde hep 15tir', () => {
    const fighting = closeStrait(war(g, 'TUR', 'GRC'), 'bosphorus', 'TUR', null);
    expect(fighting.countries.TUR.credibility! - (g.countries.TUR.credibility ?? 75)).toBe(-15);
    const egypt: GameState = { ...g, playerId: 'EGY' };
    expect(closeStrait(egypt, 'suez', 'EGY', null).countries.EGY.credibility! - (g.countries.EGY.credibility ?? 75)).toBe(-15);
  });

  it('oyuncu 30 günde bir sermaye öder; yetmeyince geçit açılır', () => {
    const rich = day(closeStrait(patch(g, 'TUR', { diplomaticCapital: 100 }), 'bosphorus', 'TUR', null), 29);
    const paid = day(rich);
    expect(rich.countries.TUR.diplomaticCapital! - paid.countries.TUR.diplomaticCapital!).toBe(capitalCostFor(g, 'holdStrait'));
    expect(paid.trade!.closures).toHaveProperty('bosphorus:TUR');
    const broke = day(patch(rich, 'TUR', { diplomaticCapital: 5 }));
    expect(broke.trade!.closures ?? {}).toEqual({});
    expect(broke.countries.TUR.diplomaticCapital).toBe(5);
    expect(texts(broke).at(-1)).toBe('Diplomatik sermaye bitti: Türk Boğazları yeniden açıldı');
    expect(needCut(broke, 'BGR', 'industry')).toBe(0);
  });

  it('seçici kapatmanın yerine geçer; açınca iz kalmaz', () => {
    const s = closeStrait(closeStrait(g, 'bosphorus', 'TUR', 'RUS'), 'bosphorus', 'TUR', null);
    expect(s.trade!.closures!['bosphorus:TUR'].targets).toBeNull();
    const opened = openStrait(s, 'bosphorus', 'TUR');
    expect(opened.trade!.closures).toEqual({});
    expect(texts(opened).at(-1)).toBe('Türk Boğazları geçidini açtın');
    expect(openStrait(opened, 'bosphorus', 'TUR')).toBe(opened);
  });
});

describe('seçici kapatma', () => {
  it('savaştaki düşmana bedelsizdir, barışta ilişki ve itibar götürür', () => {
    const fighting = war(g, 'TUR', 'RUS');
    const free = closeStrait(fighting, 'bosphorus', 'TUR', 'RUS');
    expect({ ...free, trade: null, log: null }).toEqual({ ...fighting, trade: null, log: null });
    expect(free.trade!.closures!['bosphorus:TUR'].targets).toEqual({ RUS: 'war' });
    const peace = closeStrait(g, 'bosphorus', 'TUR', 'RUS');
    expect(getRelation(peace, 'TUR', 'RUS')).toBe(getRelation(g, 'TUR', 'RUS') - 25);
    expect(peace.countries.TUR.credibility! - (g.countries.TUR.credibility ?? 75)).toBe(-5);
    expect(peace.countries.TUR.diplomaticCapital).toBe(g.countries.TUR.diplomaticCapital);
    expect(peace.trade!.closures!['bosphorus:TUR'].targets).toEqual({ RUS: 'peace' });
  });

  it('barış olunca savaş hedefi ertesi gün kalkar, barış hedefi kalır', () => {
    let s = closeStrait(closeStrait(war(g, 'TUR', 'RUS'), 'bosphorus', 'TUR', 'RUS'), 'bosphorus', 'TUR', 'UKR');
    s = day(s);
    expect(s.trade!.closures!['bosphorus:TUR'].targets).toEqual({ RUS: 'war', UKR: 'peace' });
    s = day({ ...s, wars: {} });
    expect(s.trade!.closures!['bosphorus:TUR'].targets).toEqual({ UKR: 'peace' });
    expect(openStrait(s, 'bosphorus', 'TUR', 'UKR').trade!.closures).toEqual({});
    const alone = day({ ...closeStrait(war(g, 'TUR', 'RUS'), 'bosphorus', 'TUR', 'RUS'), wars: {} });
    expect(alone.trade!.closures).toEqual({});
  });
});

describe('kapatma engelleri', () => {
  const forced: GameState = { ...g, trade: { ...g.trade!, forced: { bosphorus: { by: 'USA', against: 'TUR', until: 40 } } } };
  it.each([
    ['Bu geçidi sen denetlemiyorsun', g, 'suez', null],
    ['Geçit zaten kapalı', close(g, 'bosphorus', 'TUR'), 'bosphorus', null],
    ['Geçit zaten kapalı', close(g, 'bosphorus', 'TUR'), 'bosphorus', 'RUS'],
    ['Geçit bu ülkeye zaten kapalı', close(g, 'bosphorus', 'TUR', { RUS: 'peace' }), 'bosphorus', 'RUS'],
    ['Geçidi ABD açık tutuyor (40 gün)', forced, 'bosphorus', null],
    ['Diplomatik sermaye yetersiz (3/20)', patch(g, 'TUR', { diplomaticCapital: 3 }), 'bosphorus', null],
    ['Geçersiz hedef', g, 'bosphorus', 'TUR'],
    ['Geçersiz hedef', g, 'bosphorus', 'YOK'],
  ] as const)('%s', (text, state, strait, target) => {
    expect(closeBlock(state, strait, 'TUR', target)).toBe(text.replace('ABD', g.countries.USA.name));
    expect(closeStrait(state, strait, 'TUR', target)).toBe(state);
  });
});

describe('zorla açma', () => {
  const shut = close({ ...g, day: 10 }, 'hormuz', 'IRN');

  it('donanma en az 1,5 kat olmalıdır; açılan geçit 90 gün kapatılamaz', () => {
    const weak = navyFor(shut, 'TUR', 'IRN', 1.4);
    expect(forceBlock(weak, 'hormuz', 'TUR')).toBe('Donanman yetersiz (×1,4 · gereken ×1,5)');
    expect(forceOpen(weak, 'hormuz', 'TUR')).toBe(weak);
    const strong = navyFor(shut, 'TUR', 'IRN', 1.6);
    expect(forceBlock(strong, 'hormuz', 'TUR')).toBeNull();
    const s = forceOpen(strong, 'hormuz', 'TUR');
    expect(s.trade!.closures).toEqual({});
    expect(s.trade!.forced).toEqual({ hormuz: { by: 'TUR', against: 'IRN', until: 100 } });
    expect(getRelation(s, 'TUR', 'IRN')).toBe(Math.max(-100, getRelation(g, 'TUR', 'IRN') - 40));
    expect(closeBlock({ ...s, day: 99 }, 'hormuz', 'OMN', null)).toContain('açık tutuyor (1 gün)');
    expect(closeBlock(day({ ...s, day: 99 }), 'hormuz', 'OMN', null)).toBeNull();
  });

  it('açık geçit ve kendi kapattığı geçit zorla açılamaz; kendisine kapalı olan açılır', () => {
    expect(forceBlock(g, 'hormuz', 'TUR')).toBe('Geçit sana açık');
    expect(forceBlock(close(g, 'bosphorus', 'TUR'), 'bosphorus', 'TUR')).toBe('Bu geçidi sen kapattın');
  });

  it('zorla açılan geçit herkese açılır: adıyla kapatılan başka ülkelere de', () => {
    const named = navyFor(close(close(g, 'hormuz', 'IRN', { TUR: 'peace', JPN: 'peace' }), 'hormuz', 'OMN', { KOR: 'peace' }), 'TUR', 'IRN', 2);
    const s = forceOpen(named, 'hormuz', 'TUR');
    expect(s.trade!.closures).toEqual({});
    expect(getRelation(s, 'TUR', 'OMN')).toBe(getRelation(g, 'TUR', 'OMN') - 40); // kapatması zorla kalkan herkesle
  });

  it('zorla açan kendi kapatmasını da kaldırır, kendisiyle ilişkisi değişmez', () => {
    const both = navyFor(close(close(g, 'hormuz', 'IRN'), 'hormuz', 'OMN'), 'OMN', 'IRN', 2);
    const s = forceOpen(both, 'hormuz', 'OMN');
    expect(s.trade!.closures).toEqual({});
    expect(s.trade!.forced!.hormuz).toMatchObject({ by: 'OMN', against: 'IRN' });
  });

  it('geçidi kapatanların en güçlüsünü yenmek gerekir, o ülke açana kapatmamış olsa da', () => {
    const omanStrong = navyFor(close(close(g, 'hormuz', 'IRN', { TUR: 'peace' }), 'hormuz', 'OMN', { KOR: 'peace' }), 'OMN', 'IRN', 3);
    expect(forceBlock(navyFor(omanStrong, 'TUR', 'IRN', 2), 'hormuz', 'TUR')).toContain('Donanman yetersiz');
    expect(forceBlock(navyFor(omanStrong, 'TUR', 'OMN', 1.6), 'hormuz', 'TUR')).toBeNull();
  });

  it('kapatan, geçidi zorla açana 90 gün itibar kaybetmeden savaş açabilir', () => {
    const pact = { [treatyKey('nonAggression', 'IRN', 'TUR')]: { type: 'nonAggression' as const, a: 'IRN', b: 'TUR', since: 0 } };
    const s = forceOpen(navyFor({ ...shut, treaties: { ...shut.treaties, ...pact } }, 'TUR', 'IRN', 2), 'hormuz', 'TUR');
    const credibility = s.countries.IRN.credibility ?? 75;
    expect(declareWar(s, 'IRN', 'TUR').countries.IRN.credibility ?? 75).toBe(credibility);
    expect(declareWar(day({ ...s, day: 99 }), 'IRN', 'TUR').countries.IRN.credibility).toBe(credibility - 20);
  });
});

describe('geçit metinleri', () => {
  it('oran aşağı yuvarlanır: gerekenle aynı görünüp reddedilmez', () => {
    const near = navyFor(close(g, 'hormuz', 'IRN'), 'TUR', 'IRN', 1.49);
    expect(forceBlock(near, 'hormuz', 'TUR')).toBe('Donanman yetersiz (×1,4 · gereken ×1,5)');
  });

  it('başka denetleyici kapatmayı sürdürüyorsa "açtı" denmez', () => {
    const both = close(close(g, 'hormuz', 'IRN'), 'hormuz', 'OMN');
    const omani = { ...both, playerId: 'OMN' };
    expect(texts(openStrait(omani, 'hormuz', 'OMN')).at(-1)).toBe(`Hürmüz geçidindeki kapatmanı kaldırdın; ${g.countries.IRN.name} hâlâ kapalı tutuyor`);
    const iran = openStrait(both, 'hormuz', 'IRN');
    expect(texts(iran).at(-1)).toBe(`${g.countries.IRN.name} Hürmüz geçidindeki kapatmasını kaldırdı; ${g.countries.OMN.name} hâlâ kapalı tutuyor`);
    expect(texts(openStrait(iran, 'hormuz', 'OMN')).at(-1)).toBe(`${g.countries.OMN.name} Hürmüz geçidini açtı`);
  });

  it('ada açılan geçidi başkası o ülkeye kapalı tutuyorsa bunu yazar', () => {
    const named = { ...close(close(g, 'hormuz', 'IRN', { KOR: 'peace' }), 'hormuz', 'OMN', { KOR: 'peace', JPN: 'peace' }), playerId: 'OMN' };
    expect(texts(openStrait(named, 'hormuz', 'OMN', 'KOR')).at(-1)).toContain(`${g.countries.IRN.name} hâlâ kapalı tutuyor`);
    expect(texts(openStrait(named, 'hormuz', 'OMN', 'JPN')).at(-1)).toBe(`Hürmüz geçidini açtın (${g.countries.JPN.name})`);
  });

  it('adıyla kapattıklarını topluca açınca biri başkasınca hâlâ engelliyse bunu yazar', () => {
    const named = { ...close(close(g, 'hormuz', 'IRN', { IND: 'peace', CHN: 'peace' }), 'hormuz', 'OMN', { IND: 'peace' }), playerId: 'OMN' };
    expect(texts(openStrait(named, 'hormuz', 'OMN')).at(-1)).toBe(`Hürmüz geçidindeki kapatmanı kaldırdın; ${g.countries.IRN.name} hâlâ kapalı tutuyor`);
  });

  it('süresi dolan, sermayesi biten ve denetimi kalkan kapatmada da öteki yazar', () => {
    const both = close(close({ ...g, day: 10 }, 'hormuz', 'IRN'), 'hormuz', 'OMN');
    const expired = day({ ...both, day: 189, trade: { ...both.trade!, closures: { ...both.trade!.closures, 'hormuz:OMN': { ...both.trade!.closures!['hormuz:OMN'], since: 150 } } }, wars: war(war(g, 'IRN', 'IRQ'), 'OMN', 'YEM').wars });
    expect(texts(expired).join()).toContain(`${g.countries.OMN.name} hâlâ kapalı tutuyor`);
    const broke = day({ ...patch(both, 'OMN', { diplomaticCapital: 0 }), playerId: 'OMN', day: 39, wars: war(g, 'IRN', 'IRQ').wars });
    expect(texts(broke).join()).toMatch(new RegExp(`Diplomatik sermaye bitti: Hürmüz geçidindeki kapatman kalktı; ${g.countries.IRN.name} hâlâ kapalı tutuyor`));
    const vassal = close(close({ ...patch(g, 'IRN', { overlordId: 'TUR' }), wars: war(g, 'OMN', 'YEM').wars }, 'hormuz', 'TUR'), 'hormuz', 'OMN');
    const gone = day(patch(vassal, 'IRN', { overlordId: undefined }));
    expect(texts(gone).join()).toContain(`${g.countries.OMN.name} hâlâ kapalı tutuyor`);
  });
});

describe('sahipsiz kayıt kalmaz', () => {
  it('kapatan ilhak edilince geçit açılır', () => {
    const s = day(annex(day(close(g, 'hormuz', 'IRN')), 'TUR', 'IRN'));
    expect(s.trade!.closures).toEqual({});
    expect(needCut(s, 'KWT', 'food')).toBe(0);
    expect(JSON.stringify([s.trade!.closures, s.trade!.forced, s.trade!.detours])).not.toContain('IRN');
  });

  it('hedef ya da zorla açan ilhak edilince kaydı silinir', () => {
    const s: GameState = close(g, 'bosphorus', 'TUR', { BGR: 'peace', ROU: 'peace' });
    const forced: GameState = { ...s, trade: { ...s.trade!, forced: { suez: { by: 'BGR', against: 'EGY', until: 90 }, hormuz: { by: 'USA', against: 'IRN', until: 90 } } } };
    const after = annex(forced, 'GRC', 'BGR').trade!;
    expect(after.closures!['bosphorus:TUR'].targets).toEqual({ ROU: 'peace' });
    expect(after.forced).toEqual({ hormuz: { by: 'USA', against: 'IRN', until: 90 } });
    expect(annex(close(g, 'bosphorus', 'TUR', { BGR: 'peace' }), 'GRC', 'BGR').trade!.closures).toEqual({});
  });

  it('uydu bağımsızlaşınca efendinin kapattığı geçit açılır', () => {
    const vassal = day(close(patch(g, 'EGY', { overlordId: 'TUR' }), 'suez', 'TUR'));
    expect(vassal.trade!.closures).toHaveProperty('suez:TUR');
    expect(vassal.trade!.detours!.needs.YEM).toBeGreaterThan(0);
    const free = day(patch(vassal, 'EGY', { overlordId: undefined }));
    expect(free.trade!.closures).toEqual({});
    expect(free.trade).not.toHaveProperty('detours');
  });

  it('kapatma yokken günlük adım aynı nesneyi döndürür; oyun döngüsü geçidi işler', () => {
    expect(stepStraits(g)).toBe(g);
    const s = tick(close(g, 'hormuz', 'IRN', { JPN: 'war' })); // savaş yok: hedef düşer
    expect(s.trade!.closures).toEqual({});
  });
});
