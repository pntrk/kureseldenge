import { describe, expect, it } from 'vitest';
import { realWorld } from '../../realWorld';

const membersOf = (short: string) => Object.values(realWorld().blocs!).find((b) => b.short === short)!.members;

describe('gerçek dünyanın blokları', () => {
  it('NATO 32, AB 27, ASEAN 11 üyedir', () => {
    expect(membersOf('NATO')).toHaveLength(32);
    expect(membersOf('AB')).toHaveLength(27);
    expect(membersOf('ASEAN')).toHaveLength(11);
  });

  it('küçük üyeler de içeridedir', () => {
    expect(membersOf('NATO')).toEqual(expect.arrayContaining(['LUX', 'LTU', 'LVA', 'EST', 'SVK', 'SVN', 'ALB', 'HRV', 'MNE', 'MKD', 'ISL']));
    expect(membersOf('AB')).toEqual(expect.arrayContaining(['LUX', 'LTU', 'LVA', 'EST', 'SVN', 'CYP', 'MLT']));
    expect(membersOf('ASEAN')).toEqual(expect.arrayContaining(['MMR', 'KHM', 'LAO', 'BRN', 'TLS']));
  });
});
