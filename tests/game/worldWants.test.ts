import { expect, it } from 'vitest';
import { worldWants } from '../../src/game/ambitions';
import { ambitionWorld, withAmbition } from '../sim/ambition/world';

it('dünyanın niyetleri: seni hedefleyen, komşun, sonra büyük ekonomiler', () => {
  let s = ambitionWorld();
  s = withAmbition(s, 'GUC', { kind: 'circle', target: null });
  s = withAmbition(s, 'UZK', { kind: 'circle', target: null }); // OYN'nin komşusu
  s = withAmbition(s, 'MER', { kind: 'circle', target: null });
  s = withAmbition(s, 'ZAY', { kind: 'surpass', target: 'OYN', base: 0.1 });
  expect(worldWants(s, 9).rows.map((r) => r.id)).toEqual(['ZAY', 'UZK', 'GUC', 'MER']);
});
