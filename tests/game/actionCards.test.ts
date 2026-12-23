import { describe, expect, it } from 'vitest';
import { cardsFor, MAX_CARDS, MAX_CHANCES, runCardCommand, snoozeFor, safeOffers, SNOOZE_DAYS, type ActionCard, type StateCommand } from '../../src/game/actionCards';
import { adviseFor } from '../../src/game/advisor';
import { adjustRelation, getRelation, hasTreaty, pairKey } from '../../src/sim/diplomacy/relations';
import { createGame } from '../../src/sim/game';
import { evaluatePeaceOption, PEACE_OPTION_IDS } from '../../src/sim/military/strategy';
import { rankResearch } from '../../src/sim/tech/choice';
import { TECHS } from '../../src/sim/tech/catalog';
import { stepTrade } from '../../src/sim/trade/flow';
import type { Country, GameState, IncomingProposal, TreatyType } from '../../src/sim/types';
import { makeCountry } from '../helpers';
import { realWorld } from '../realWorld';
import { close, sanction, seal, setSupply, tradeWorld, war } from '../sim/trade/world';

const IDS = ['TUR', 'GRC', 'BGR', 'ITA', 'ESP'];
const world = (): GameState => createGame(IDS.map((id) => makeCountry({ id, name: id, debt: 0 })), 'TUR', { TUR: ['GRC', 'BGR'], GRC: ['TUR'], BGR: ['TUR'] });
const patch = (g: GameState, id: string, c: Partial<Country>): GameState => ({ ...g, countries: { ...g.countries, [id]: { ...g.countries[id], ...c } } });
const strong = (g: GameState, id: string) => patch(g, id, { troops: 2_000_000, forces: { ...g.countries[id].forces, infantry: 2_000_000 } });
const offer = (from: string, treatyType?: TreatyType, kind: IncomingProposal['kind'] = 'treaty'): IncomingProposal => ({ id: `${from}-${treatyType ?? kind}`, from, kind, treatyType, createdDay: 0, expiresDay: 60, summary: 'x' });
const withOffers = (g: GameState, ...list: IncomingProposal[]): GameState => ({ ...g, incomingProposals: list });
const none = new Map<string, number>();
const card = (g: GameState, id: string): ActionCard => cardsFor(g, none, Infinity).find((c) => c.id.startsWith(id))!;
const run = (g: GameState, c: ActionCard) => runCardCommand(g, c.main.command as StateCommand);
const cutBy = (g: GameState) => stepTrade({ ...g, day: 1 });

describe('eylem kartları', () => {
  it('en önemli üç kart; susturulan kart until gününe kadar görünmez, kritik kart susturulmaz', () => {
    const g = adjustRelation(withOffers(patch(world(), 'TUR', { stability: 30, debt: 0.95e12 }), offer('GRC', 'trade')), 'TUR', 'BGR', 50);
    const ids = (s: GameState, snoozed = none) => cardsFor(s, snoozed).map((c) => c.id);
    expect(ids(g)).toEqual(['stability', 'debt', 'research']);
    const snoozed = new Map([['stability', 30], ['debt', SNOOZE_DAYS]]);
    expect(ids(g, snoozed)).toEqual(['stability', 'research', 'proposals']);
    expect(ids({ ...g, day: 29 }, snoozed)).not.toContain('debt');
    expect(ids({ ...g, day: 30 }, snoozed)).toContain('debt');
  });

  it('aynı anda en çok bir fırsat kartı; uyarılar ona yer bırakmaz', () => {
    const g = adjustRelation(withOffers(world(), offer('GRC', 'trade')), 'TUR', 'BGR', 50);
    const ids = (s: GameState, snoozed = none) => cardsFor(s, snoozed, MAX_CARDS, MAX_CHANCES).map((c) => c.id);
    expect(ids(g)).toEqual(['research']);
    expect(ids(g, new Map([['chance:research', 30]]))).toEqual(['proposals']);
    expect(ids(patch(g, 'TUR', { stability: 30, debt: 0.95e12 }))).toEqual(['stability', 'debt', 'research']);
  });

  it('"Sonra" denen fırsatın türü uzun süre susar: başka ülkeyle geri gelmez', () => {
    const g = adjustRelation(adjustRelation(world(), 'TUR', 'BGR', 50), 'TUR', 'GRC', 50);
    const trade = card(g, 'trade');
    const { key, until } = snoozeFor(trade, g.day);
    expect(until - g.day).toBeGreaterThan(SNOOZE_DAYS);
    const hidden = new Map([[key, until]]);
    const other = patch(g, trade.id.slice(-3), { gdp: 1 });
    expect(card(other, 'trade').id).not.toBe(trade.id);
    expect(cardsFor(other, hidden, Infinity).some((c) => c.id.startsWith('trade'))).toBe(false);
    expect(snoozeFor(card(patch(g, 'TUR', { debt: 0.95e12 }), 'debt'), 10)).toEqual({ key: 'debt', until: 10 + SNOOZE_DAYS });
  });

  it('susturulan fırsat ne aynı konunun uyarısını ne başka bir Konsey tasarısını gizler; iş kartı 30 günde döner', () => {
    const key = (id: string, severity: ActionCard['severity']) => snoozeFor({ id, severity }, 0);
    expect(key('election', 'opportunity').key).not.toBe(key('election', 'warning').key);
    expect(key('council-ally-3', 'opportunity').key).not.toBe(key('council-victim-4', 'opportunity').key);
    for (const id of ['research', 'proposals', 'council-ally-3', 'election']) expect(key(id, 'opportunity').until).toBe(SNOOZE_DAYS);
  });

  it('acil teklif boş laboratuvarın önüne geçer', () => {
    const g = withOffers(world(), offer('GRC', undefined, 'protect'));
    expect(cardsFor(g, none, MAX_CARDS, MAX_CHANCES).map((c) => c.id)).toEqual(['proposals']);
  });

  it('dört Ar-Ge teklifi tek tıkla kabul edilir', () => {
    // Ar-Ge ortaklığı üst sınırı 3: dördüncüyü saldırmazlık tamamlar
    const g = withOffers(world(), offer('GRC', 'researchPact'), offer('BGR', 'researchPact'), offer('ITA', 'researchPact'), offer('ESP', 'nonAggression'));
    const c = card(g, 'proposals');
    expect(c).toMatchObject({ title: '4 teklif bekliyor', flags: ['GRC', 'BGR', 'ITA', 'ESP'], main: { label: 'Hepsini kabul et', blocked: null } });
    expect(c.chips.length).toBeLessThanOrEqual(2);
    const r = run(g, c);
    expect(r.ok).toBe(true);
    expect(r.state.incomingProposals).toEqual([]);
    for (const id of ['GRC', 'BGR', 'ITA']) expect(hasTreaty(r.state, 'TUR', id, 'researchPact')).toBe(true);
    expect(hasTreaty(r.state, 'TUR', 'ESP', 'nonAggression')).toBe(true);
  });

  it('ittifak ve blok daveti toplu kabule girmez; karışık listede sayı yazar', () => {
    const g = withOffers(world(), offer('GRC', 'trade'), offer('BGR', 'researchPact'), offer('ITA', 'alliance'), offer('ESP', undefined, 'blocInvite'));
    expect(safeOffers(g)).toEqual(['GRC-trade', 'BGR-researchPact']);
    const c = card(g, 'proposals');
    expect(c.main.label).toBe('2 tanesini kabul et');
    const r = run(g, c);
    expect(r.state.incomingProposals.map((p) => p.from)).toEqual(['ITA', 'ESP']);
    expect(hasTreaty(r.state, 'TUR', 'ITA', 'alliance')).toBe(false);
  });

  it('garanti tek başına kabul edilebilir; yalnız ittifak varsa düğme İncele olur ve hiçbir şeyi kabul etmez', () => {
    expect(card(withOffers(world(), offer('GRC', undefined, 'guarantee')), 'proposals').main.label).toBe('Kabul et');
    const g = withOffers(world(), offer('ITA', 'alliance'));
    const c = card(g, 'proposals');
    expect(c.main).toEqual({ label: 'İncele', command: { kind: 'open', action: { kind: 'tab', tab: 'diplomacy' } }, blocked: null });
    expect(c.look).toBeNull();
    expect(runCardCommand(g, { kind: 'acceptOffers', ids: ['ITA-alliance'] })).toMatchObject({ ok: false, state: g });
  });

  it('sınıra takılan teklifin bayrağı kartta yoktur; ileti kimin dışarıda kaldığını söyler', () => {
    // Üst sınır 3: iki ortak varken üç teklif gelirse ilki sınırı doldurur
    let g = world();
    for (const id of ['GRC', 'BGR']) g = run(withOffers(g, offer(id, 'researchPact')), card(withOffers(g, offer(id, 'researchPact')), 'proposals')).state;
    g = withOffers(g, offer('ITA', 'researchPact'), offer('ESP', 'researchPact'));
    const c = card(g, 'proposals');
    expect(c.main.label).toBe('1 tanesini kabul et'); // düğme gerçekten olacak olanı yazar
    expect(c.flags).toEqual(['ITA']);
    const r = run(g, c);
    expect(r.state.incomingProposals.map((p) => p.from)).toEqual(['ESP']);
    expect(r.message).toBe('1 teklif kabul edildi, ESP anlaşma sınırına takıldı');
  });

  it('araştırma süresi, puan süren projelerle bölüşülünce uzar', () => {
    const days = (g: GameState) => parseInt(card(g, 'research').chips.at(-1)!.text);
    const g = patch(world(), 'TUR', { techs: Object.keys(TECHS).filter((id) => TECHS[id as keyof typeof TECHS].effects.extraResearchSlot) as Country['techs'] });
    const top = rankResearch(g, 'TUR');
    const busy = patch(g, 'TUR', { research: [{ techId: top.at(-1)!, progress: 0, cost: 1e6 }] });
    expect(rankResearch(busy, 'TUR')[0]).toBe(top[0]);
    expect(Math.abs(days(busy) - 2 * days(g))).toBeLessThanOrEqual(1);
  });

  it('araştır, yapay zekânın sıralamasındaki ilk teknolojiyi başlatır', () => {
    const g = world();
    const c = card(g, 'research');
    expect(c).toMatchObject({ note: TECHS.eco_digital.short, main: { label: 'Araştır', command: { kind: 'research', tech: rankResearch(g, 'TUR')[0] } }, look: { kind: 'tab', tab: 'tech' } });
    expect(c.chips.at(-1)!.text).toMatch(/^\d+ gün$/);
    expect(c.chips.length).toBeLessThanOrEqual(3);
    expect(run(g, c).state.countries.TUR.research.map((r) => r.techId)).toEqual(['eco_digital']);
  });

  it('ticaret teklifi tek tıkla imzalanır', () => {
    const g = adjustRelation(world(), 'TUR', 'BGR', 50);
    const c = card(g, 'trade-');
    expect(c).toMatchObject({ flags: ['BGR'], main: { label: 'Teklif et', blocked: null } });
    expect(c.chips.at(-1)).toEqual({ icon: 'capital', text: '6', tone: 'cost' });
    const r = run(g, c);
    expect(r.ok).toBe(true);
    expect(hasTreaty(r.state, 'TUR', 'BGR', 'trade')).toBe(true);
  });

  it('sermaye yetmeyince Teklif et kapalı ve eksik yazar', () => {
    const g = patch(adjustRelation(world(), 'TUR', 'BGR', 50), 'TUR', { diplomaticCapital: 2 });
    const c = card(g, 'trade-');
    expect(c.main.blocked).toBe('4 sermaye eksik');
    const r = run(g, c);
    expect(r.ok).toBe(false);
    expect(r.state).toBe(g);
  });

  it('karşı taraf reddedecekse teklif gönderilmez, sermaye harcanmaz', () => {
    const g = adjustRelation(world(), 'TUR', 'BGR', -70);
    const r = runCardCommand(g, { kind: 'propose', id: 'BGR' });
    expect(r).toMatchObject({ ok: false });
    expect(r.state).toBe(g);
  });

  it('tehlikeli komşuya elçi gider; görevdeyken ve üç elçi doluyken düğme kapalı', () => {
    const g = adjustRelation(strong(world(), 'GRC'), 'TUR', 'GRC', -60);
    const c = card(g, 'threat-');
    expect(c).toMatchObject({ flags: ['GRC'], main: { label: 'Elçi gönder', blocked: null }, look: { kind: 'country', id: 'GRC' } });
    expect(c.chips.map((x) => x.icon)).toEqual(['army', 'relation', 'capital']);
    expect(c.chips[1].text).toBe('−60');
    const sent = run(g, c);
    expect(sent.state.envoys).toMatchObject([{ from: 'TUR', to: 'GRC', mission: 'improve' }]);
    expect(card(sent.state, 'threat-').main.blocked).toBe('Elçi görevde');
    const full = { ...g, envoys: ['BGR', 'ITA', 'ESP'].map((to) => ({ from: 'TUR', to, mission: 'improve' as const, since: 0 })) };
    expect(card(full, 'threat-').main.blocked).toBe('Elçi yuvası dolu');
  });

  it('barış masasının bütün seçenekleri kapalıysa savaş kartı orduyu açar', () => {
    const locked = (g: GameState, enemy: string) => PEACE_OPTION_IDS.every((o) => !evaluatePeaceOption(g, 'TUR', enemy, o).available);
    const lost = (g: GameState, enemy: string): GameState => {
      const key = pairKey('TUR', enemy);
      const w = g.wars[key];
      return { ...g, wars: { ...g.wars, [key]: { ...w, since: g.day, control: w.attacker === 'TUR' ? -60 : 60 } } };
    };
    const g = lost(war(strong(world(), 'GRC'), 'GRC', 'TUR'), 'GRC');
    expect(locked(g, 'GRC')).toBe(true);
    expect(card(g, 'war-losing')).toMatchObject({ main: { label: 'Orduyu aç', command: { kind: 'open', action: { kind: 'tab', tab: 'military' } } }, look: null });
    const s = lost(cutBy(war(tradeWorld(), 'IRQ', 'TUR')), 'IRQ');
    expect(locked(s, 'IRQ')).toBe(true);
    expect(card(s, 'supply-').main).toMatchObject({ label: 'Orduyu aç', command: { kind: 'open', action: { kind: 'tab', tab: 'military' } } });
  });

  it.each<[string, GameState, string, object]>([
    ['kendi yaptırımın', sanction(tradeWorld(), 'TUR', 'IRQ'), 'Yaptırımı kaldır', { kind: 'liftSanction', id: 'IRQ' }],
    ['savaş', war(tradeWorld(), 'IRQ', 'TUR'), 'Barış masası', { kind: 'peaceTable', id: 'IRQ' }],
    ['abluka', seal(tradeWorld(), 'RUS', 'TUR'), 'Geçitleri aç', { kind: 'open', action: { kind: 'trade', tab: 'straits' } }],
    ['karşı tarafın yaptırımı', sanction(tradeWorld(), 'IRQ', 'TUR'), 'Ticareti aç', { kind: 'open', action: { kind: 'trade', tab: 'supply' } }],
    ['karşılıklı yaptırım', sanction(sanction(tradeWorld(), 'IRQ', 'TUR'), 'TUR', 'IRQ'), 'Ticareti aç', { kind: 'open', action: { kind: 'trade', tab: 'supply' } }],
  ])('kesinti nedeni %s → %s', (_name, g, label, command) => {
    const c = card(cutBy(g), 'supply-');
    expect(c.title).toMatch(/ kesik$/);
    expect(c).toMatchObject({ main: { label, command, blocked: null } });
    expect(c.note).not.toBe('');
    expect(c.chips[0].text).toMatch(/^\d+ gün$/);
  });

  it('kapalı geçitten kesilen mal geçitler sekmesini açar ve geçidin adını yazar', () => {
    const g = setSupply(tradeWorld(), 'TUR', { energy: { shares: { DEU: 1 } } });
    const blocked = cutBy(close(close(g, 'gibraltar', 'IRQ'), 'suez', 'IRQ'));
    expect(card(blocked, 'supply-')).toMatchObject({ main: { label: 'Geçitleri aç' } });
    expect(card(blocked, 'supply-').note).toMatch(/kapalı$/);
  });

  it('yaptırımı kaldırınca kesinti kartı gider', () => {
    const g = cutBy(sanction(tradeWorld(), 'TUR', 'IRQ'));
    const r = run(g, card(g, 'supply-'));
    expect(r.ok).toBe(true);
    expect(r.state.sanctions).toEqual({});
    expect(getRelation(r.state, 'TUR', 'IRQ')).toBeGreaterThan(getRelation(g, 'TUR', 'IRQ'));
    expect(card(r.state, 'supply-')).toBeUndefined();
  });

  it('stok bitince rozet "Bitti" yazar', () => {
    const g = setSupply(cutBy(sanction(tradeWorld(), 'IRQ', 'TUR')), 'TUR', { energy: { stock: 0 } });
    expect(card(g, 'supply-')).toMatchObject({ severity: 'critical', chips: [{ text: 'Bitti', tone: 'bad' }] });
  });

  it('her öneri türünün kartı vardır; düğme metni en çok üç kelimedir', () => {
    const base = world();
    const own = { food: { self: 1, shares: {} }, industry: { self: 1, shares: {} }, chips: { self: 1, shares: {} } };
    const warm = (s: GameState) => ['IRQ', 'RUS'].reduce((x, id) => adjustRelation(x, 'TUR', id, 30 - getRelation(x, 'TUR', id)), s);
    /** Lesotho denize yalnız Güney Afrika'dan çıkar. */
    const inland = () => {
      const s = setSupply({ ...realWorld(), playerId: 'LSO' }, 'LSO', { energy: { self: 0.64, stock: 60, target: 60, shares: { SAU: 1 } }, ...own });
      return adjustRelation(adjustRelation(s, 'LSO', 'SAU', 40), 'LSO', 'ZAF', -40 - getRelation(s, 'LSO', 'ZAF'));
    };
    const states: [string, GameState][] = [
      ['war-losing', war(strong(base, 'GRC'), 'GRC', 'TUR')],
      ['stability', { ...patch(base, 'TUR', { stability: 30 }), lastChanges: [{ stat: 'stability', delta: -0.3, reasons: [{ label: 'Kamu', amount: 0.1 }, { label: 'İşsizlik', amount: -0.1 }, { label: 'Vergi', amount: -0.3 }] }] }],
      ['debt', patch(base, 'TUR', { debt: 0.95e12 })],
      ['debt', patch(base, 'TUR', { treasury: 0, debt: 0.3e12 })],
      ['supply-', cutBy(sanction(tradeWorld(), 'IRQ', 'TUR'))],
      ['threat-', adjustRelation(strong(base, 'GRC'), 'TUR', 'GRC', -60)],
      ['reliance-', setSupply(tradeWorld(), 'TUR', { energy: { shares: { IRQ: 0.6, RUS: 0.4 } }, chips: { self: 1, shares: {} } })],
      ['lowstock-', adjustRelation(warm(setSupply(tradeWorld(), 'TUR', { energy: { stock: 12, shares: { IRQ: 0.6, RUS: 0.4 } }, ...own })), 'TUR', 'RUS', -60)],
      ['route-', inland()],
      ['election', patch(base, 'TUR', { nextElection: 62, support: 41 })],
      ['proposals', withOffers(base, offer('GRC', 'trade'))],
      ['research', base],
      ['trade-', adjustRelation(base, 'TUR', 'BGR', 50)],
      ['victory-', { ...patch(base, 'TUR', { gdp: 9e12 }), victory: { ...base.victory!, streaks: { economic: 200, peace: 0 } } }],
    ];
    for (const [id, g] of states) {
      const c = card(g, id);
      expect(c, id).toBeDefined();
      expect(c.title.split(' ').length, id).toBeLessThanOrEqual(3);
      expect(c.main.label.split(' ').length, id).toBeLessThanOrEqual(3);
      expect(c.hint, id).toBe(adviseFor(g, Infinity).find((a) => a.id === c.id)!.text);
      expect(c.main.command.kind === 'open' && c.look, id).toBeFalsy();
    }
    expect(card(states[0][1], 'war-losing')).toMatchObject({ flags: ['GRC'], main: { command: { kind: 'peaceTable', id: 'GRC' } } });
    expect(card(states[1][1], 'stability').note).toBe('Vergi');
    expect(card(states[2][1], 'debt')).toMatchObject({ title: 'Borç ağır', chips: [{ text: '%95' }] });
    expect(card(states[3][1], 'debt').title).toBe('Hazine boş');
    expect(card(states[6][1], 'reliance-')).toMatchObject({ icon: 'energy', flags: ['IRQ'], chips: [{ icon: 'energy', text: '%43', tone: 'bad' }], main: { label: 'Ticareti aç' } });
    expect(card(states[7][1], 'lowstock-')).toMatchObject({ icon: 'energy', chips: [{ icon: 'supply', text: '12 gün', tone: 'bad' }] });
    expect(card(states[8][1], 'route-')).toMatchObject({ icon: 'energy', chips: [{ text: '%36' }], note: `${realWorld().countries.ZAF.name} ile ilişki gergin` });
    expect(card(states[9][1], 'election')).toMatchObject({ note: '62 gün', chips: [{ icon: 'people', text: expect.stringMatching(/^41\/\d+$/) }] });
  });

  it('komut durumu yerinde değiştirmez ve rng ilerlemez', () => {
    const g = adjustRelation(withOffers(sanction(world(), 'TUR', 'ITA'), offer('GRC', 'trade')), 'TUR', 'BGR', 50);
    const before = JSON.stringify(g);
    const commands: StateCommand[] = [{ kind: 'envoy', id: 'GRC' }, { kind: 'acceptOffers', ids: ['GRC-trade'] }, { kind: 'research', tech: 'eco_digital' }, { kind: 'propose', id: 'BGR' }, { kind: 'liftSanction', id: 'ITA' }];
    for (const c of commands) {
      const r = runCardCommand(g, c);
      expect(r.ok, c.kind).toBe(true);
      expect(r.message, c.kind).not.toBe('');
      expect(r.state.rng, c.kind).toBe(g.rng);
    }
    expect(JSON.stringify(g)).toBe(before);
  });
});
