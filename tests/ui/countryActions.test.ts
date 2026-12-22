// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { TileCommand } from '../../src/game/tiles';
import { adjustRelation, getRelation } from '../../src/sim/diplomacy/relations';
import { grantTreatyDirect } from '../../src/sim/diplomacy/treaties';
import { createGame } from '../../src/sim/game';
import type { Country, GameState } from '../../src/sim/types';
import { createCountryActions } from '../../src/ui/countryActions';
import { makeCountry } from '../helpers';
import { war } from '../sim/trade/world';

const patch = (g: GameState, id: string, c: Partial<Country>): GameState => ({ ...g, countries: { ...g.countries, [id]: { ...g.countries[id], ...c } } });
const made = createGame(['TUR', 'GRC', 'BGR'].map((id) => makeCountry({ id, name: id })), 'TUR', { TUR: ['GRC', 'BGR'], GRC: ['TUR'], BGR: ['TUR'] });
const cold: GameState = { ...made, blocs: {} };
const friendly = adjustRelation(cold, 'TUR', 'GRC', 60 - getRelation(cold, 'TUR', 'GRC'));

const setup = (state = friendly) => {
  const clock = { t: 1000 };
  const got: TileCommand[] = [];
  const a = createCountryActions({ now: () => clock.t, onCommand: (c) => got.push(c) });
  document.body.replaceChildren(a.el, a.more);
  const shown = (sel: string) => [...document.body.querySelectorAll<HTMLElement>(sel)].filter((x) => !x.closest('[hidden]'));
  const buttons = () => shown('button') as HTMLButtonElement[];
  const find = (text: string) => buttons().find((b) => (b.querySelector('.tile-label') ?? b).textContent === text);
  /** Koruma süresi geçmiş gibi basar. */
  const press = (text: string) => {
    clock.t += 1000;
    const b = find(text);
    if (!b) throw new Error(`${text} yok: ${buttons().map((x) => x.textContent).join(' | ')}`);
    b.click();
  };
  const update = (s: GameState, id = 'GRC') => a.update(s, id);
  update(state);
  return { a, got, clock, shown, buttons, find, press, update };
};

describe('ülke kartının eylemleri', () => {
  it('risksiz karo tek tıkla komut verir', () => {
    const t = setup();
    t.press('Ticaret');
    expect(t.got).toEqual([{ kind: 'treaty', target: 'GRC', type: 'trade' }]);
  });

  it('savaş önce özet açar; ilk düğme Vazgeç, komut ancak onayla gider', () => {
    const t = setup();
    t.press('Savaş');
    expect(t.got).toEqual([]);
    expect(t.buttons()[0].textContent).toBe('Vazgeç');
    expect(t.shown('.outcome-side')).toHaveLength(2);
    t.press('Vazgeç');
    expect(t.find('Ticaret')).toBeDefined();
    t.press('Savaş');
    t.press('Savaş ilan et');
    expect(t.got).toEqual([{ kind: 'war', target: 'GRC' }]);
    expect(t.find('Ticaret')).toBeDefined(); // ana karolara döner
  });

  it('savaşa girecek ülkenin adı görünür metindir', () => {
    const t = setup(grantTreatyDirect(friendly, 'GRC', 'BGR', 'alliance'));
    t.press('Savaş');
    expect(t.shown('.outcome-countries.neg')[0].textContent).toBe('Savaşa girerBGR');
  });

  it('seçili ülke ilhak edilip kart başka ülkeye geçince hemen gelen tıklama çalışmaz', () => {
    const t = setup();
    for (const from of ['ana', 'özet']) {
      t.update(friendly);
      if (from === 'özet') t.press('Savaş');
      t.clock.t += 5000;
      t.update(adjustRelation(friendly, 'TUR', 'BGR', 60), 'BGR');
      t.find('Ticaret')!.click();
      expect(t.got, from).toEqual([]);
    }
    t.press('Ticaret');
    expect(t.got).toEqual([{ kind: 'treaty', target: 'BGR', type: 'trade' }]);
  });

  it('çift tıklama özeti geçemez; onaya çift basmak yerine gelen karoyu çalıştırmaz', () => {
    const t = setup();
    t.press('Savaş');
    t.find('Savaş ilan et')!.click(); // aynı anda ikinci tıklama
    expect(t.got).toEqual([]);
    t.press('Savaş ilan et');
    t.find('Ticaret')!.click();
    expect(t.got).toHaveLength(1);
  });

  it('özet açıkken sermaye biterse onay kapanır, neden yazar', () => {
    const t = setup();
    t.press('İttifak');
    expect(t.find('Teklif et')).toBeDefined();
    t.update(patch(friendly, 'TUR', { diplomaticCapital: 1 }));
    expect(t.find('Teklif et')).toBeUndefined();
    expect(t.shown('.tile-reasons')[0].textContent).toContain('Yetersiz diplomatik sermaye');
    t.press('Geri');
    expect(t.find('İttifak')).toBeDefined();
    expect(t.got).toEqual([]);
  });

  it('özet açıkken savaş çıkarsa ana görünüm savaş karolarına döner ve hemen basılamaz', () => {
    const t = setup();
    t.press('Savaş');
    t.clock.t += 5000;
    t.update(war(friendly, 'GRC', 'TUR'));
    expect(t.find('Savaş ilan et')).toBeUndefined();
    t.find('Barış masası')!.click();
    expect(t.got).toEqual([]); // görünüm az önce kendiliğinden değişti
    t.press('Barış masası');
    expect(t.got).toEqual([{ kind: 'peaceTable', target: 'GRC' }]);
  });

  it('reddedilen karo puanı ve nedenleri açar, komut göndermez', () => {
    const t = setup(adjustRelation(friendly, 'TUR', 'GRC', -90));
    t.press('İttifak');
    const box = t.shown('.tile-reasons')[0];
    expect(box.textContent).toMatch(/\/ 40 puan/);
    expect(box.textContent).toContain('İlişki');
    expect(t.got).toEqual([]);
    t.press('Geri');
    expect(t.find('İttifak')).toBeDefined();
  });

  it('bütün eylemler: grup sekmeleri; ülke değişince grup korunur, görünüm ana karolara döner', () => {
    const t = setup();
    t.press('Bütün eylemler');
    expect(t.shown('.action-tabs button').map((b) => b.textContent)).toEqual(['Ekonomi', 'Savunma', 'Bilim', 'Baskı', 'Yardım']);
    expect(t.find('Kredi hattı')).toBeDefined();
    t.press('Savunma');
    expect(t.find('Kredi hattı')).toBeUndefined();
    expect(t.shown('.tile-section h4').map((x) => x.textContent)).toEqual(['Silah al', 'Silah sat']);
    t.press('Garanti');
    t.press('Vazgeç');
    expect(t.find('Garanti')).toBeDefined(); // geldiği gruba döner
    t.update(friendly, 'BGR');
    expect(t.shown('.action-tabs')).toHaveLength(0);
    t.press('Bütün eylemler');
    expect(t.find('Garanti')).toBeDefined();
  });

  it('back alt görünümü kapatır, anadayken false', () => {
    const t = setup();
    expect(t.a.back()).toBe(false);
    t.press('Bütün eylemler');
    t.press('Savunma');
    t.press('Garanti');
    expect(t.a.back()).toBe(true);
    expect(t.shown('.action-tabs')).toHaveLength(1);
    expect(t.a.back()).toBe(true);
    expect(t.find('Savaş')).toBeDefined();
    expect(t.a.back()).toBe(false);
  });

  it('günlük güncellemede karo düğümü ve odak korunur; özet açılınca odak Vazgeç’e, dönünce karoya gelir', () => {
    const t = setup();
    const b = t.find('Savaş')!;
    b.focus();
    t.update({ ...friendly, day: 9 });
    expect(t.find('Savaş')).toBe(b);
    expect(document.activeElement).toBe(b);
    t.press('Savaş');
    expect(document.activeElement!.textContent).toBe('Vazgeç');
    const [cancel] = t.buttons();
    t.update({ ...friendly, day: 10 });
    expect(t.buttons()[0]).toBe(cancel);
    t.press('Vazgeç');
    expect(document.activeElement).toBe(b);
  });

  it('kendi ülkende karo ve düğme yok', () => {
    const t = setup();
    t.update(friendly, 'TUR');
    expect(t.buttons()).toEqual([]);
  });
});
