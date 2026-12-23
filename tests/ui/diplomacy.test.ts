// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { relationColor } from '../../src/map/renderer';
import { createGame } from '../../src/sim/game';
import { createUn } from '../../src/sim/un/council';
import type { GameState, IncomingProposal } from '../../src/sim/types';
import { createDiplomacyPanel } from '../../src/ui/diplomacyPanel';
import { createTabs } from '../../src/ui/tabs';
import { roundParts } from '../../src/ui/format';
import { makeCountry } from '../helpers';
import { visibleText } from './visible';

const NAMES: Record<string, string> = { TUR: 'Türkiye', GRC: 'Yunanistan', BGR: 'Bulgaristan', CAF: 'Orta Afrika Cumhuriyeti', IRQ: 'Irak' };
const offer = (id: string, from: string, over: Partial<IncomingProposal> = {}): IncomingProposal => ({ id, from, kind: 'treaty', treatyType: 'trade', createdDay: 20, expiresDay: 60, summary: 'Teklif', ...over });
const bloc = (over: Partial<GameState['blocs'][string]> = {}) => ({ id: 'b', name: 'Balkan Birliği', short: 'BB', kind: 'economic' as const, leaderId: 'GRC', members: ['TUR', 'GRC'], formedDay: 0, ...over });

const setup = (over: Partial<GameState> = {}) => {
  const calls: string[] = [];
  const clock = { t: 0 };
  const g: GameState = { ...createGame(Object.entries(NAMES).map(([id, name]) => makeCountry({ id, name })), 'TUR'), blocs: {}, day: 30, ...over };
  const panel = createDiplomacyPanel({
    now: () => clock.t,
    onRespondProposal: (id, accept) => calls.push(`respond:${id}:${accept}`),
    onRecallEnvoy: (id) => calls.push(`recall:${id}`),
    onJoinBloc: (id) => {
      calls.push(`join:${id}`);
      return { accepted: false, score: 5, threshold: 25, reasons: [{ label: 'Lider ile ilişki', amount: 5 }] };
    },
    onLeaveBloc: (id) => calls.push(`leave:${id}`),
    onCreateBloc: (name, kind) => {
      calls.push(`create:${name}:${kind}`);
      return { ok: true, message: `${name} kuruldu` };
    },
    onJumpCountry: (id) => calls.push(`go:${id}`),
    onCouncil: () => calls.push('council'),
    onElections: () => calls.push('elections'),
  });
  document.body.replaceChildren(panel.el);
  const find = (key: string) => panel.el.querySelector<HTMLButtonElement>(`[data-key="${key}"]`);
  /** Çift tıklama koruması dolduktan sonra basar. */
  const press = (key: string) => {
    clock.t += 1000;
    find(key)!.click();
  };
  panel.update(g);
  return { calls, clock, g, panel, find, press };
};

describe('diplomasi paneli', () => {
  it('dört kutu; iki teklif ve üç anlaşmayla ilk görünüm en çok 45 kelime', () => {
    const { panel } = setup({
      incomingProposals: [offer('a', 'GRC'), offer('b', 'BGR', { treatyType: 'researchPact' })],
      treaties: Object.fromEntries((['trade', 'energyPact', 'alliance'] as const).map((type) => [type, { a: 'TUR', b: 'GRC', type, since: 1 }])),
      blocs: { b: bloc() },
      envoys: [{ from: 'TUR', to: 'GRC', mission: 'improve', since: 1 }],
    });
    expect([...panel.el.querySelectorAll('.dip-box:not([hidden]) h3')].map((x) => x.firstChild!.textContent)).toEqual(['Gelen', 'Elçiler', 'Bloklar', 'Anlaşmalar']);
    expect((visibleText(panel.el).match(/\p{L}{2,}/gu) ?? []).length).toBeLessThanOrEqual(45);
  });

  it('Güvenlik Konseyi girişi: masa boşken sade, tasarı varken hedef ve kalan gün; oyuncu bekleniyorsa vurgulu', () => {
    const { calls, g, panel, find, press } = setup();
    expect(find('council')!.textContent).toContain('masa boş');
    press('council');
    expect(calls).toEqual(['council']);
    panel.update({ ...g, un: { ...createUn(), draft: { kind: 'condemn', target: 'TUR', victim: 'IRQ', by: 'GRC', day: 28, voteDay: 49, lobbied: {} } } });
    expect(find('council')!.textContent).toContain('19 gün');
    expect(find('council')!.classList.contains('is-waiting')).toBe(true);
  });

  it('Seçimler girişi: yakındaki seçimin ülkesi ve günü; vaat verilebiliyorsa vurgulu', () => {
    const { calls, g, panel, find, press } = setup();
    press('elections');
    expect(calls).toEqual(['elections']);
    panel.update({ ...g, personalities: g.personalities ?? {}, countries: { ...g.countries, TUR: { ...g.countries.TUR, nextElection: g.day + 45 } } });
    expect(find('elections')!.textContent).toContain('45 gün');
    expect(find('elections')!.classList.contains('is-waiting')).toBe(true);
  });

  it('güvenli teklif tek tıkla kabul edilir; ittifak teklifi ikinci onay ister', () => {
    const { calls, clock, panel, find, press } = setup({ incomingProposals: [offer('a', 'GRC'), offer('b', 'BGR', { treatyType: 'alliance' })] });
    press('accept-a');
    expect(calls).toEqual(['respond:a:true']);
    press('accept-b');
    expect(calls).toHaveLength(1);
    expect(visibleText(panel.el)).toContain('Kabul et?');
    expect(visibleText(panel.el)).toContain('Savaş çağrısı yükümlülüğü');
    const [first, second] = panel.el.querySelectorAll<HTMLButtonElement>('.dip-choice button');
    expect(first.textContent).toBe('Vazgeç');
    clock.t += 100; // çift tıklamanın ikincisi
    second.click();
    expect(calls).toHaveLength(1);
    press('no-b');
    expect(find('accept-b')).not.toBeNull();
    press('accept-b');
    press('yes-b');
    expect(calls).toEqual(['respond:a:true', 'respond:b:true']);
  });

  it('listenin kaydığı an basılan düğme yeni gelen teklife yanıt vermez; düşen teklifin onayı kapanır', () => {
    const { calls, clock, g, panel, find, press } = setup({ incomingProposals: [offer('b', 'BGR', { treatyType: 'alliance' })] });
    press('accept-b');
    clock.t += 5000;
    panel.update({ ...g, incomingProposals: [offer('c', 'GRC')] });
    expect(panel.el.querySelector('.dip-choice')).toBeNull();
    find('accept-c')!.click();
    expect(calls).toEqual([]);
    press('accept-c');
    expect(calls).toEqual(['respond:c:true']);
  });

  it('ret, geri çağırma, ayrılma ve blok kurma işleyicileri çağrılır', () => {
    const { calls, panel, find, press } = setup({
      incomingProposals: [offer('a', 'GRC')],
      envoys: [{ from: 'TUR', to: 'IRQ', mission: 'undermine', since: 1 }],
      blocs: { b: bloc() },
    });
    press('reject-a');
    expect(find('envoy-IRQ')!.getAttribute('aria-label')).toContain('Irak');
    press('envoy-IRQ');
    expect(calls).toEqual(['respond:a:false']);
    press('yes-envoy-IRQ');
    press('more-blocs');
    press('leave-b');
    expect(calls).toHaveLength(2);
    press('yes-leave-b');
    const input = panel.el.querySelector('input')!;
    input.value = 'Akdeniz Birliği';
    press('kind-strategic');
    press('create');
    expect(calls).toEqual(['respond:a:false', 'recall:IRQ', 'leave:b', 'create:Akdeniz Birliği:strategic']);
    expect(visibleText(panel.el)).toContain('Akdeniz Birliği kuruldu');
    expect(input.value).toBe('');
  });

  it('blok başvurusunun reddi nedenleriyle yazılır', () => {
    const { calls, panel, press } = setup({ blocs: { b: bloc({ members: ['GRC', 'BGR'] }) } });
    press('more-blocs');
    press('join-b');
    expect(calls).toEqual(['join:b']);
    expect(visibleText(panel.el)).toContain('Lider ile ilişki');
  });

  it('sadakatin tam sayısı ve elçinin günlük etkisi ipucundadır', () => {
    const { panel, find } = setup({ envoys: [{ from: 'TUR', to: 'IRQ', mission: 'undermine', since: 1 }] });
    expect(panel.el.querySelector<HTMLElement>('.power-bar')!.title).toBe('Blok sadakati: 85/100');
    expect(find('envoy-IRQ')!.title).toContain('0,30');
  });

  it('boş elçi yuvası nereden elçi gönderileceğini söyler', () => {
    const { panel, press } = setup();
    expect(panel.el.querySelectorAll('.dip-slot')).toHaveLength(3);
    expect(visibleText(panel.el)).not.toContain('Bir ülke seç');
    press('slot-0');
    expect(visibleText(panel.el)).toContain('Bir ülke seç');
  });

  it('bütün bayraklar ülkeye götürür; altıdan fazlası sayıyla yazılır', () => {
    const ids = ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF', 'GGG', 'HHH'];
    const base = createGame([makeCountry({ id: 'TUR' }), ...ids.map((id) => makeCountry({ id, name: id }))], 'TUR');
    const { calls, panel, press } = setup({ countries: base.countries, treaties: Object.fromEntries(ids.map((id) => [id, { a: 'TUR', b: id, type: 'trade' as const, since: 1 }])) });
    const row = panel.el.querySelector('.dip-deal')!;
    expect(row.querySelectorAll('.dip-flag')).toHaveLength(6);
    expect(row.textContent).toContain('+2');
    press('deal-trade-BBB');
    expect(calls).toEqual(['go:BBB']);
  });

  it('ayrıntıda anlaşmalar tarihiyle, ikincil yaptırım nedeniyle yazar', () => {
    const { panel, press } = setup({
      treaties: { t: { a: 'TUR', b: 'GRC', type: 'trade', since: 0 } },
      secondarySanctions: { z: { by: 'BGR', target: 'TUR', partnerId: 'IRQ', untilDay: 400 } } as unknown as GameState['secondarySanctions'],
    });
    expect(panel.el.querySelector('.dip-alarm')!.textContent).toContain('İkincil yaptırım');
    expect(visibleText(panel.el)).not.toMatch(/20\d\d/);
    press('more-deals');
    const rows = [...panel.el.querySelectorAll('.dip-detail .dip-row')].map((r) => r.textContent!);
    expect(rows.find((r) => r.includes('Yunanistan'))).toMatch(/Ticaret.*20\d\d/);
    expect(rows.find((r) => r.includes('Bulgaristan'))).toContain('Irak');
  });

  it('36 harflik blok adı ve uzun ülke adı kesilerek yazılır, tam ad title’dadır', () => {
    const name = 'Doğu Akdeniz ve Karadeniz İşbirliği Ö';
    const { panel, press } = setup({ blocs: { b: bloc({ name, short: 'DAVKİ' }) }, treaties: { t: { a: 'TUR', b: 'CAF', type: 'trade', since: 0 } } });
    expect(visibleText(panel.el)).not.toContain(name);
    press('more-blocs');
    press('more-deals');
    for (const full of [name, NAMES.CAF]) {
      const el = [...panel.el.querySelectorAll<HTMLElement>('.clip')].find((x) => x.textContent === full)!;
      expect(el.title).toBe(full);
    }
  });

  it('yazılmakta olan blok adı günlük güncellemede silinmez, odak kaybolmaz', () => {
    const { g, panel, press } = setup({ blocs: { b: bloc() } });
    press('more-blocs');
    const input = panel.el.querySelector('input')!;
    input.focus();
    input.value = 'Karadeniz';
    panel.update({ ...g, day: 31, blocs: { b: bloc({ members: ['TUR', 'GRC', 'BGR'] }) } });
    expect(panel.el.querySelector('input')).toBe(input);
    expect(input.value).toBe('Karadeniz');
    expect(document.activeElement).toBe(input);
  });

  it('yapısal değişiklik yoksa düğmeler yeniden kurulmaz', () => {
    const { g, panel, find } = setup({ incomingProposals: [offer('a', 'GRC')], treaties: { t: { a: 'TUR', b: 'GRC', type: 'trade', since: 1 } } });
    const before = ['accept-a', 'deal-trade-GRC', 'more-deals'].map(find);
    expect(panel.el.textContent).toContain('30 gün');
    panel.update({ ...g, day: 35, relations: { 'GRC|TUR': 7 } });
    expect(['accept-a', 'deal-trade-GRC', 'more-deals'].map(find)).toEqual(before);
    expect(find('accept-a')).toBe(before[0]);
    expect(panel.el.textContent).toContain('25 gün');
  });

  it('oyuncu ülkesi yoksa panel boş kalır', () => {
    const { g, panel } = setup();
    const { TUR: _gone, ...countries } = g.countries;
    panel.update({ ...g, countries });
    expect(visibleText(panel.el).trim()).toBe('');
  });
});

describe('sekmeler ve renkler', () => {
  it('yuvarlanmış nedenlerin toplamı yuvarlanmış puana eşittir', () => {
    expect(roundParts([10.26, 10.26, 10.26])).toEqual([10.3, 10.3, 10.2]);
    expect(roundParts([-12.5, 0.04, 30])).toEqual([-12.5, 0, 30]);
    const sum = roundParts([3.33, 3.33, 3.33]).reduce((a, b) => a + b, 0);
    expect(Math.round(sum * 10) / 10).toBe(10);
  });

  it('sekmeler tek paneli gösterir', () => {
    const a = document.createElement('div');
    const b = document.createElement('div');
    const t = createTabs([
      { id: 'eco', label: 'Ekonomi', el: a },
      { id: 'dip', label: 'Diplomasi', el: b },
    ]);
    expect(t.current).toBe('eco');
    expect(b.hidden).toBe(true);
    [...t.el.querySelectorAll('button')].find((x) => x.textContent === 'Diplomasi')!.click();
    expect(t.current).toBe('dip');
    expect(a.hidden).toBe(true);
    expect(b.hidden).toBe(false);
  });

  it('sekme açılınca haber verir: gizli panel o an yenilenir', () => {
    const opened: string[] = [];
    const t = createTabs(
      ['a', 'b'].map((id) => ({ id, label: id, el: document.createElement('div') })),
      (id) => opened.push(id),
    );
    expect(opened).toEqual([]);
    t.el.querySelectorAll('button')[1].click();
    t.select('a');
    expect(opened).toEqual(['b', 'a']);
  });

  it('ilişki renkleri uçlarda ve ortada sabit', () => {
    expect([-100, 0, 100].map(relationColor)).toEqual(['#c4483a', '#25374a', '#3d8e64']);
    expect(relationColor(-500)).toBe(relationColor(-100));
  });
});
