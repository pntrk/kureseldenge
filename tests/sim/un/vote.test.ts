import { describe, expect, it } from 'vitest';
import type { GameState, UnDraft } from '../../../src/sim/types';
import { assemblyTally, tally, voteOf, voteReasons } from '../../../src/sim/un/vote';
import { realStart } from '../../realStart';

const start = realStart('TUR');
const draft = (d: Partial<UnDraft>): UnDraft => ({ kind: 'condemn', target: 'RUS', victim: 'UKR', by: 'DNK', day: 0, voteDay: 21, lobbied: {}, ...d });

describe('Konsey oylaması', () => {
  it('Rusya kendi kınamasını veto eder; Batı evet der, Rusya’nın dostları evet demez', () => {
    const t = tally(start, draft({}));
    expect(t.vetoes).toEqual(['RUS']);
    expect(t.passes).toBe(false);
    expect(t.yes).toEqual(expect.arrayContaining(['USA', 'FRA', 'GBR', 'DNK', 'GRC', 'KOR', 'SVN']));
    expect(t.yes.length).toBeGreaterThanOrEqual(9);
    expect(voteOf(start, draft({}), 'CHN')).toBe('abstain');
  });

  it('Genel Kurul’da büyük çoğunluk kınar, küçük bir azınlık karşı çıkar', () => {
    const a = assemblyTally(start, draft({}));
    expect(a.passed).toBe(true);
    expect(a.yes).toBeGreaterThan(80);
    expect(a.no).toBeLessThan(20);
    expect(a.yes + a.no + a.abstain).toBe(191);
  });

  it('ABD, İsrail’e ambargoyu veto eder', () => {
    expect(tally(start, draft({ kind: 'embargo', target: 'ISR', victim: 'LBN', by: 'DZA' })).vetoes).toContain('USA');
  });

  it('daimî üye uzak bir hedefe yalnız soğuk değil diye veto etmez: çekimser kalır', () => {
    expect(tally(start, draft({ target: 'SDN', victim: 'TCD', by: 'SLE' })).vetoes).toEqual([]);
  });

  it('küçük bir saldırganın kınanması geçer', () => {
    const war: GameState = { ...start, countries: { ...start.countries, ERI: { ...start.countries.ERI, threat: 40 } } };
    expect(tally(war, draft({ target: 'ERI', victim: 'DJI', by: 'SOM' })).passes).toBe(true);
  });

  it('kulis oyu çevirir; daimî üyede etkisi yarımdır; nedeni yazılıdır', () => {
    const d = draft({ target: 'SDN', victim: 'TCD', by: 'SLE' });
    const amount = (member: string) => voteReasons(start, { ...d, lobbied: { [member]: 1 } }, member).find((r) => r.label === 'Kulis')!.amount;
    expect(amount('PAK')).toBe(2 * amount('CHN'));
    const swayed = ['PAK', 'PAN', 'GUY', 'KOR'].filter((m) => voteOf(start, d, m) !== voteOf(start, { ...d, lobbied: { [m]: -1 } }, m));
    expect(swayed.length).toBeGreaterThan(0);
  });

  it('hedef her zaman hayır, getiren her zaman evet der; oyuncu yalnız kendi seçtiğini kullanır', () => {
    const d = draft({ target: 'PAK', victim: 'IND', by: 'GRC' });
    expect(voteOf(start, d, 'PAK')).toBe('no');
    expect(voteOf(start, d, 'GRC')).toBe('yes');
    const usa = realStart('USA');
    expect(voteOf(usa, draft({}), 'USA')).toBe('abstain');
    expect(tally(usa, draft({ target: 'SDN', victim: 'TCD', by: 'SLE', myVote: 'no' })).vetoes).toEqual(['USA']);
  });
});
