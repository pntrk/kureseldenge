// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { cardsFor } from '../../src/game/actionCards';
import { menuBadges } from '../../src/game/indicators';
import { adjustRelation } from '../../src/sim/diplomacy/relations';
import { createGame } from '../../src/sim/game';
import type { GameState } from '../../src/sim/types';
import { createActionCards } from '../../src/ui/actionCards';
import { createCountryCard } from '../../src/ui/countryCard';
import { createHud } from '../../src/ui/hud';
import { createNewsStrip } from '../../src/ui/newsStrip';
import { createSideMenu } from '../../src/ui/sideMenu';
import { makeCountry } from '../helpers';

const none = () => {};

/** `[hidden]` altında kalmayan metin. */
function visibleText(root: Element): string {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const out: string[] = [];
  while (walker.nextNode()) if (!walker.currentNode.parentElement!.closest('[hidden]')) out.push(walker.currentNode.textContent!);
  return out.join(' ');
}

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
    const hud = createHud({ onSpeed: none, onJumpCountry: none, onRankings: none, onSettings: none, onOpen: none, onMenu: none });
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
});
