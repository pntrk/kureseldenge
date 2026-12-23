// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { cardsFor } from '../../src/game/actionCards';
import { menuBadges } from '../../src/game/indicators';
import { adjustRelation } from '../../src/sim/diplomacy/relations';
import { createGame } from '../../src/sim/game';
import { declareWar, warKey } from '../../src/sim/military/war';
import type { GameState } from '../../src/sim/types';
import { createActionCards } from '../../src/ui/actionCards';
import { createCountryCard } from '../../src/ui/countryCard';
import { createHud } from '../../src/ui/hud';
import { createNewsStrip } from '../../src/ui/newsStrip';
import { createSideMenu } from '../../src/ui/sideMenu';
import { createEconomyPanel } from '../../src/ui/economyPanel';
import { createGoalsModal } from '../../src/ui/goalsModal';
import { createMilitaryPanel } from '../../src/ui/militaryPanel';
import { createTechPanel } from '../../src/ui/techPanel';
import { createTradeModal } from '../../src/ui/tradeModal';
import { makeCountry } from '../helpers';
import { realWorld } from '../realWorld';
import { visibleText } from './visible';

const none = () => {};
const words = (el: Element): number => (visibleText(el).match(/\p{L}{2,}/gu) ?? []).length;

describe('ana ekranın söz bütçesi', () => {
  it('üst çubuk, menü, ülke kartı, üç eylem kartı ve şerit birlikte en çok 80 kelime ve 40 sayı', () => {
    const base = createGame([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' }), makeCountry({ id: 'BGR', name: 'Bulgaristan' })], 'TUR');
    const state: GameState = adjustRelation(
      {
        ...base,
        day: 365,
        incomingProposals: ['GRC', 'BGR'].map((from) => ({ id: from, from, kind: 'treaty', treatyType: 'researchPact', createdDay: 360, expiresDay: 420, summary: 'Ar-Ge ortaklığı teklifi' })),
        log: ['Kamerun, Orta Afrika Cumhuriyeti ülkesini ilhak etti', 'İran, Azerbaycan ülkesini ilhak etti', 'Sınır olayı (Bulgaristan): Kuzey Makedonya ile ilişki -15, istikrar -3'].map((text, i) => ({ day: 350 + i, countryId: 'GRC', text })),
      },
      'TUR',
      'BGR',
      50,
    );
    const hud = createHud({ onSpeed: none, onFind: none, onRemedy: none, onRankings: none, onSettings: none, onOpen: none, onMenu: none });
    const menu = createSideMenu({ onSelect: none });
    const country = createCountryCard({ details: document.createElement('section'), onClose: none, onDetails: none, onCommand: none });
    const cards = createActionCards({ onCommand: none, onLook: none, onSnooze: none });
    const news = createNewsStrip({ panel: document.createElement('section'), onToggle: none });
    hud.update(state, 1);
    menu.setBadges(menuBadges(state));
    country.update(state, 'TUR');
    cards.update(cardsFor(state, new Map()));
    news.update(state.log);
    const screen = document.createElement('div');
    screen.append(hud.el, menu.el, country.el, cards.el, news.el);

    expect(screen.querySelectorAll('.action-card')).toHaveLength(3);
    const text = visibleText(screen);
    expect((text.match(/\p{L}{2,}/gu) ?? []).length).toBeLessThanOrEqual(80);
    expect((text.match(/\d[\d.,]*/g) ?? []).length).toBeLessThanOrEqual(40);
  });

  it('seçili ülkenin kartı karolarıyla en çok 45 kelime', () => {
    const state = createGame([makeCountry({ id: 'TUR', name: 'Türkiye' }), makeCountry({ id: 'GRC', name: 'Yunanistan' })], 'TUR', { TUR: ['GRC'], GRC: ['TUR'] });
    const card = createCountryCard({ details: document.createElement('section'), onClose: none, onDetails: none, onCommand: none });
    card.update(state, 'GRC');
    expect(card.el.querySelectorAll('.tile').length).toBeGreaterThanOrEqual(6);
    expect(words(card.el)).toBeLessThanOrEqual(45);
  });
});

describe('pencerelerin söz bütçesi', () => {
  const g: GameState = { ...realWorld(), day: 365 };
  const joined = declareWar(declareWar(g, 'TUR', 'SYR'), 'TUR', 'BGR');
  const pair = [warKey('TUR', 'SYR'), warKey('TUR', 'BGR')];
  const fighting: GameState = { ...joined, wars: Object.fromEntries(Object.entries(joined.wars).filter(([key]) => pair.includes(key))) }; // savaşa katılan müttefikler çıkarılır
  const economy = () => {
    const p = createEconomyPanel({ onTax: none, onSpending: none, onTrade: none });
    p.update(g);
    return p.el;
  };
  const tech = () => {
    const p = createTechPanel({ onStartResearch: none, onCancelResearch: none, onOpenTree: none });
    p.update(g);
    return p.el;
  };
  const military = () => {
    const p = createMilitaryPanel({
      onOrderUnits: none, onSupplier: () => {}, onResearch: () => {}, onStock: () => {}, onModernize: () => {}, onLean: () => {}, onRaiseArmy: () => {}, onRetire: () => {}, onAssignGroup: none, onOpenHq: none, onOpenWarRoom: none, onOpenPeaceTable: none, onSetOccupationPolicy: none,
      onSetStance: none, onStartNuclear: none, onAbandonNuclear: none, onOpenProgramModal: none, onCancelProgram: none, onUpgradeModel: none, onJumpCountry: none,
    });
    p.update(fighting);
    return p.el;
  };
  const trade = () => createTradeModal(g, { onStockTarget: none, onPrefer: none, onDomestic: none, onRestrict: none, onStrait: none, onTile: none, onSelectCountry: none, onClose: none }).el;
  const goals = () => createGoalsModal(g, [], { onClose: none }).el;

  it.each([
    ['Ekonomi', economy, 45],
    ['Ar-Ge', tech, 45],
    ['Ordu, iki savaşta', military, 45],
    ['Ticaret', trade, 60],
    ['Hedefler', goals, 45],
  ])('%s ilk görünümü gerçek dünyada sınırı aşmaz', (_, build, limit) => {
    const el = build();
    expect(words(el)).toBeGreaterThan(5);
    expect(words(el)).toBeLessThanOrEqual(limit);
  });

  it('Ordu ölçümü iki cepheyi de görür', () => {
    expect(military().querySelectorAll('.front')).toHaveLength(2);
  });
});
