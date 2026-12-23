import { describe, expect, it } from 'vitest';
import { ELECTED_2025, groupOf, NON_MEMBERS, PERMANENT } from '../../../src/data/un2025';
import { councilOf, createUn, holdElection, isPermanent, unOf } from '../../../src/sim/un/council';
import { countries, realStart } from '../../realStart';

const start = realStart('TUR');

describe('Güvenlik Konseyi üyeleri', () => {
  it('Ocak 2025 listesiyle açılır: beş daimî, on seçilmiş', () => {
    expect(councilOf(start)).toEqual([...PERMANENT, ...Object.keys(ELECTED_2025)]);
    expect(councilOf(start)).toHaveLength(15);
    expect(isPermanent('FRA')).toBe(true);
    expect(isPermanent('PAK')).toBe(false);
  });

  it('her kod gerçek bir ülkedir; grup büyüklükleri gerçeğe yakındır', () => {
    const ids = countries.map((c: { id: string }) => c.id) as string[];
    for (const id of [...PERMANENT, ...Object.keys(ELECTED_2025), ...NON_MEMBERS]) expect(ids, id).toContain(id);
    const size = (g: string) => ids.filter((id) => groupOf(id) === g).length;
    expect(size('africa')).toBe(54);
    expect(size('east')).toBe(23);
    expect(size('latin')).toBe(33);
    expect(size('west')).toBe(29);
  });

  it('yılbaşında süresi dolan beşin yerine aynı gruplardan beş yeni üye iki yıllığına seçilir', () => {
    const un = holdElection({ ...start, day: 365 });
    const left = Object.keys(ELECTED_2025).filter((id) => ELECTED_2025[id] === 365);
    const joined = Object.keys(un.elected).filter((id) => !(id in ELECTED_2025));
    expect(Object.keys(un.elected)).toHaveLength(10);
    expect(joined).toHaveLength(5);
    for (const id of left) expect(un.elected[id], id).toBeUndefined();
    expect(joined.map(groupOf).sort()).toEqual(left.map(groupOf).sort());
    for (const id of joined) expect(un.elected[id]).toBe(1095);
    expect(un.elected.PAK).toBe(730);
  });

  it('seçim aynı tohumda aynı, başka tohumda başka sonuç verir; aday oyuncu öne geçer', () => {
    const pick = (s: ReturnType<typeof realStart>) => Object.keys(holdElection({ ...s, day: 365 }).elected).join();
    expect(pick(realStart('TUR'))).toBe(pick(start));
    expect(new Set([1, 2, 3, 4, 5].map((seed) => pick(realStart('TUR', seed)))).size).toBeGreaterThan(1);
    // Türkiye Batı grubundadır; o grubun yeri 2026 sonunda boşalır
    const later = { ...start, day: 730, un: { ...createUn(), candidate: true as const } };
    const un = holdElection(later);
    expect(Object.keys(un.elected)).toContain('TUR');
    expect(un.candidate).toBeUndefined();
  });

  it('haritadan silinen üye oy kullanmaz; eski kayıtta Konsey kendiliğinden kurulur', () => {
    const { PAK: _, ...rest } = start.countries;
    expect(councilOf({ ...start, countries: rest })).not.toContain('PAK');
    expect(councilOf({ ...start, countries: rest })).toHaveLength(14);
    const { un: _un, ...old } = start;
    expect(unOf(old).draft).toBeNull();
    expect(councilOf(old)).toHaveLength(15);
  });
});
