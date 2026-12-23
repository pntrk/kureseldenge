// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { endorse, makePromise } from '../../src/sim/elections/player';
import type { Country, ElectionResult, GameState } from '../../src/sim/types';
import { createElectionNight } from '../../src/ui/electionNight';
import { createElectionsModal } from '../../src/ui/electionsModal';
import { quiet, realStart } from '../realStart';

const patch = (s: GameState, id: string, p: Partial<Country>): GameState => ({ ...s, countries: { ...s.countries, [id]: { ...s.countries[id], ...p } } });
const base = quiet({ ...realStart('TUR'), day: 1000 });
const tur: GameState = { ...base, countries: Object.fromEntries(Object.entries(base.countries).map(([id, c]) => [id, c.nextElection === null ? c : { ...c, nextElection: id === 'TUR' ? 1100 : id === 'GRC' ? 1030 : 1900 }])) };

function open(state: GameState, target?: string) {
  let clock = 0;
  const calls = { onPromise: vi.fn(), onCall: vi.fn(), onEndorse: vi.fn(), onCountry: vi.fn(), onClose: vi.fn() };
  const modal = createElectionsModal(state, { ...calls, target, now: () => clock });
  document.body.replaceChildren(modal.el);
  const get = (key: string) => modal.el.querySelector<HTMLButtonElement>(`[data-key="${key}"]`);
  const press = (key: string, wait = 1000) => {
    clock += wait;
    get(key)!.click();
  };
  return { ...calls, ...modal, get, press, text: () => modal.el.textContent ?? '' };
}

describe('Seçimler penceresi', () => {
  it('anket çubuğu destek, sapma bandı ve eşik çentiğini gösterir', () => {
    const m = open(patch(tur, 'TUR', { support: 48 }));
    const bar = m.el.querySelector<HTMLElement>('.poll.is-big')!;
    expect(bar.getAttribute('aria-label')).toBe('Anket %48, gereken %40. Önde');
    expect(bar.style.getPropertyValue('--share')).toBe('48%');
    expect(bar.style.getPropertyValue('--needed')).toBe('40%');
    expect(m.text()).toContain('100 gün');
  });

  it('vaat kartına basınca vaat verilir; verilince kartlar yerine sözün durumu', () => {
    const m = open(tur);
    const cards = m.el.querySelectorAll('.vow');
    expect(cards).toHaveLength(3);
    m.press((cards[0] as HTMLElement).dataset.key!);
    expect(m.onPromise).toHaveBeenCalledWith((cards[0] as HTMLElement).dataset.key!.replace('vow-', ''));
    m.update(makePromise(tur, 'health'));
    expect(m.el.querySelectorAll('.vow')).toHaveLength(0);
    expect(m.text()).toContain('Daha iyi sağlık');
    expect(m.text()).toContain('seçimden sonra sayılır');
  });

  it('kampanya öncesi vaatler kilitli, erken seçim açık; bedeli yazılı', () => {
    const m = open(patch(tur, 'TUR', { nextElection: 1500, stability: 60, diplomaticCapital: 60 }));
    expect([...m.el.querySelectorAll<HTMLButtonElement>('.vow')].every((b) => b.disabled)).toBe(true);
    expect(m.text()).toContain('320 gün sonra');
    expect(m.get('early')!.disabled).toBe(false);
    m.press('early');
    expect(m.onCall).toHaveBeenCalledOnce();
  });

  it('dünyadaki seçimde iktidar ve muhalefet düğmeleri; tutulan taraf işaretli', () => {
    const m = open(tur);
    m.press('side-GRC--1');
    expect(m.onEndorse).toHaveBeenCalledWith('GRC', -1);
    m.press('land-GRC');
    expect(m.onCountry).toHaveBeenCalledWith('GRC');
    m.update(endorse(tur, 'GRC', 1));
    expect(m.get('side-GRC-1')).toBeNull();
    expect(m.text()).toContain('İktidarı tuttun');
  });

  it('engelli ülkede düğme yerine neden; ülke kartından gelen satır vurgulanır', () => {
    const m = open(patch(tur, 'TUR', { diplomaticCapital: 0 }), 'GRC');
    expect(m.get('side-GRC-1')).toBeNull();
    expect(m.el.querySelector('.vote-row.is-aimed')!.textContent).toMatch(/sermaye eksik/);
  });

  it('seçimsiz rejimde yalnız dünya; hiç seçim yoksa kısa not', () => {
    const m = open(patch(tur, 'TUR', { regime: 'authoritarian', nextElection: null }));
    expect(m.el.querySelector('.poll.is-big')).toBeNull();
    expect(m.text()).toContain('Rejiminde seçim yok');
    m.update(patch(patch(tur, 'TUR', { regime: 'authoritarian', nextElection: null }), 'GRC', { nextElection: 1800 }));
    expect(m.text()).toContain('180 gün içinde seçim yok');
  });

  it('son sonuçlar yeni tutumla', () => {
    const past: ElectionResult[] = [{ id: 'DEU', day: 900, share: 41.2, needed: 45, won: false, temper: 'pacifist' }, { id: 'USA', day: 880, share: 51, needed: 45, won: true, backed: 1 }];
    const m = open({ ...tur, elections: { backed: {}, past } });
    const rows = [...m.el.querySelectorAll('.vote-result')].map((r) => r.textContent);
    expect(rows[0]).toMatch(/Almanya.*%41.*Barışsever/);
    expect(rows[1]).toMatch(/ABD.*%51.*Kaldı/);
  });

  it('içerik değişmedikçe düğmeler yeniden kurulmaz', () => {
    const m = open(tur);
    const before = m.get('side-GRC-1');
    m.update({ ...tur, countries: { ...tur.countries } });
    expect(m.get('side-GRC-1')).toBe(before);
  });
});

describe('seçim gecesi', () => {
  const night = (won: boolean, state = tur) => {
    const onClose = vi.fn();
    const el = createElectionNight(state, { id: 'TUR', day: 1000, share: won ? 52.4 : 31.6, needed: 40, won }, onClose);
    return { el, onClose };
  };
  it('kazanınca sonuç, çubuk, kazançlar ve sözün hesap günü', () => {
    const promised: GameState = { ...tur, elections: { backed: {}, past: [], promise: { kind: 'health', from: 0.05, goal: 0.06, day: 990, due: 1365 } } };
    const { el, onClose } = night(true, promised);
    expect(el.textContent).toContain('İktidarda kaldın');
    expect(el.textContent).toContain('%52');
    expect(el.textContent).toContain('Daha iyi sağlık');
    expect(el.querySelector('.poll')!.getAttribute('aria-label')).toContain('gereken %40');
    el.querySelector('button')!.click();
    expect(onClose).toHaveBeenCalledOnce();
  });
  it('kaybedince iktidar değişir, politika sıfırlanır', () => {
    const { el } = night(false);
    expect(el.textContent).toContain('İktidar değişti');
    expect(el.textContent).toContain('Vergi ve harcamalar');
  });
});
