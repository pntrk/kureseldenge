import { describe, expect, it } from 'vitest';
import { dealingsOf, offerRisk } from '../../src/game/dealings';
import { createGame } from '../../src/sim/game';
import type { GameState, IncomingProposal } from '../../src/sim/types';
import { makeCountry } from '../helpers';

const treaty = (a: string, b: string, type: 'trade' | 'alliance') => ({ a, b, type, since: 10 });
function world(over: Partial<GameState> = {}): GameState {
  const ids = ['TUR', 'GRC', 'BGR', 'USA', 'IRQ'];
  return { ...createGame(ids.map((id) => makeCountry({ id, name: id })), 'TUR'), blocs: {}, day: 30, ...over };
}
const offer = (over: Partial<IncomingProposal>): IncomingProposal => ({ id: 'o', from: 'GRC', kind: 'treaty', treatyType: 'trade', createdDay: 20, expiresDay: 60, summary: 'Teklif', ...over });

describe('diplomasi kutuları', () => {
  it('anlaşmaları türe göre toplar; iki yönlü yaptırım tek satırda iki kez sayılmaz', () => {
    const s = world({
      treaties: { a: treaty('GRC', 'TUR', 'alliance'), b: treaty('GRC', 'TUR', 'trade'), c: treaty('TUR', 'BGR', 'trade'), d: treaty('GRC', 'BGR', 'trade') },
      sanctions: { 'TUR>IRQ': { by: 'TUR', target: 'IRQ', since: 0 }, 'IRQ>TUR': { by: 'IRQ', target: 'TUR', since: 0 }, 'USA>IRQ': { by: 'USA', target: 'IRQ', since: 0 } },
    });
    expect(dealingsOf(s).deals.map((d) => [d.id, d.label, d.tone, d.countries])).toEqual([
      ['trade', 'Ticaret', 'plain', ['GRC', 'BGR']],
      ['alliance', 'İttifak', 'plain', ['GRC']],
      ['sanctions', 'Yaptırımlar', 'bad', ['IRQ']],
    ]);
  });

  it('bekleyen tazminat, uydu, garanti ve koalisyon doğru kutuya düşer', () => {
    const g = world();
    const s = world({
      countries: { ...g.countries, BGR: { ...g.countries.BGR, overlordId: 'TUR' } },
      guarantees: { x: { guarantor: 'TUR', target: 'GRC', since: 0 }, y: { guarantor: 'USA', target: 'TUR', since: 0 } },
      reparations: [
        { id: 'r1', payer: 'IRQ', receiver: 'TUR', share: 0.05, untilDay: 500 },
        { id: 'r2', payer: 'TUR', receiver: 'USA', share: 0.05, untilDay: 500 },
      ],
      coalitions: { TUR: { targetId: 'TUR', members: ['USA', 'GRC'], formedDay: 1 } } as unknown as GameState['coalitions'],
      secondarySanctions: { z: { by: 'USA', target: 'TUR', partnerId: 'IRQ', untilDay: 90 }, eski: { by: 'GRC', target: 'TUR', partnerId: 'IRQ', untilDay: 29 } } as unknown as GameState['secondarySanctions'],
    });
    const d = dealingsOf(s);
    expect(d.deals.map((x) => [x.id, x.tone, x.countries])).toEqual([
      ['protects', 'plain', ['GRC']],
      ['protected', 'good', ['USA']],
      ['vassals', 'good', ['BGR']],
      ['reparationsIn', 'good', ['IRQ']],
      ['reparationsOut', 'bad', ['USA']],
    ]);
    expect(d.alarms).toEqual([
      { id: 'coalition', label: 'Koalisyon', countries: ['USA', 'GRC'] },
      { id: 'secondary', label: 'İkincil yaptırım', countries: ['USA'] },
    ]);
  });

  it('teklif, elçi ve blokları verir; ilhak edilmiş ülke hiçbir kutuda kalmaz', () => {
    const { IRQ: _gone, ...countries } = world().countries;
    const s = world({
      countries,
      incomingProposals: [offer({}), offer({ id: 'x', from: 'IRQ' })],
      envoys: [{ from: 'TUR', to: 'GRC', mission: 'improve', since: 1 }, { from: 'USA', to: 'TUR', mission: 'improve', since: 1 }],
      sanctions: { 'TUR>IRQ': { by: 'TUR', target: 'IRQ', since: 0 } },
    });
    const d = dealingsOf(s);
    expect(d.offers.map((o) => o.id)).toEqual(['o']);
    expect(d.envoys.map((e) => e.to)).toEqual(['GRC']);
    expect(d.slots).toBe(3);
    expect(d.deals).toEqual([]);
  });

  it('güvenli teklifin riski boş, ittifakınki yükümlülüğü, blok davetininki bloğun işini yazar', () => {
    const s = world({ blocs: { b: { id: 'b', name: 'Blok', short: 'BLK', kind: 'defense', leaderId: 'GRC', members: ['GRC', 'BGR'], formedDay: 0 } } });
    expect(offerRisk(s, offer({}))).toBe('');
    expect(offerRisk(s, offer({ treatyType: 'alliance' }))).toContain('Savaş çağrısı yükümlülüğü');
    expect(offerRisk(s, offer({ kind: 'blocInvite', blocId: 'b', treatyType: undefined }))).toContain('kolektif savunma');
    expect(offerRisk(s, offer({ kind: 'guarantee', treatyType: undefined }))).toBe('');
  });
});
