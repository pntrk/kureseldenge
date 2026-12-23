import { describe, expect, it } from 'vitest';
import { countryMatches } from '../../src/ui/countrySearch';
import { countries } from '../realStart';

const find = (query: string): string[] => countries.filter((c: { id: string; name: string }) => countryMatches(c, query)).map((c: { id: string }) => c.id);

describe('ülke arama', () => {
  it('Türkçe adın parçası, aksansız yazım ve boş arama', () => {
    expect(find('türk')).toEqual(expect.arrayContaining(['TUR', 'TKM']));
    expect(find('turkiye')).toEqual(['TUR']);
    expect(find('  ')).toHaveLength(countries.length);
    expect(find('zzz')).toEqual([]);
  });

  it('yaygın başka adlar, İngilizce adlar ve kısaltmalar', () => {
    const known: [string, string][] = [['amerika', 'USA'], ['Birleşik Devletler', 'USA'], ['ingiltere', 'GBR'], ['Turkey', 'TUR'], ['germany', 'DEU'], ['çekya', 'CZE'], ['belarus', 'BLR'], ['kıbrıs', 'CYP'], ['burma', 'MMR'], ['bae', 'ARE'], ['dubai', 'ARE'], ['uk', 'GBR'], ['egypt', 'EGY'], ['filistin', 'PSE'], ['eswatini', 'SWZ'], ['greece', 'GRC'], ['kongo', 'COD'], ['america', 'USA'], ['afghanistan', 'AFG'], ['gambia', 'GMB']];
    for (const [query, id] of known) expect(find(query), query).toContain(id);
  });

  it('başka adlar yalnız başından eşleşir; kısa aramada ilgisiz ülke gelmez', () => {
    expect(find('usa')).toEqual(['USA']);
    expect(find('key')).toEqual([]); // "Turkey"in sonu değil
  });
});
