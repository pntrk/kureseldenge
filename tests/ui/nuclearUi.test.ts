// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { grantTreatyDirect } from '../../src/sim/diplomacy/treaties';
import { resolveCombat } from '../../src/sim/military/combat';
import { warKey } from '../../src/sim/military/war';
import type { GameState } from '../../src/sim/types';
import { createCountryCard } from '../../src/ui/countryCard';
import { createDeterrenceView } from '../../src/ui/deterrenceView';
import { createFrontBar } from '../../src/ui/gauges';
import { createMilitaryPanel } from '../../src/ui/militaryPanel';
import { createPeaceModal } from '../../src/ui/peaceModal';
import { createStandoffDialog } from '../../src/ui/standoffDialog';
import { createWarStrip } from '../../src/ui/warStrip';
import { patch } from '../sim/ambition/world';
import { arm, nuclearWorld, withProgram } from '../sim/nuclear/world';

const base = patch(nuclearWorld(), 'OYN', { diplomaticCapital: 100 });
const fighting = (control: number, redLine?: number): GameState => ({
  ...arm(base, 'UZK'),
  wars: { [warKey('OYN', 'UZK')]: { attacker: 'OYN', defender: 'UZK', since: 0, control, kind: 'land', attackerStance: 'balanced', defenderStance: 'balanced', attackerCasualties: 0, defenderCasualties: 0, ...(redLine ? { redLine } : {}) } },
  deployments: { 'OYN>UZK': 50_000 },
});

describe('kartta nükleer rozet', () => {
  const setup = (s: GameState, id: string) => {
    const card = createCountryCard({ details: document.createElement('div'), onClose() {}, onDetails() {}, onCommand() {} });
    card.update(s, id);
    return { card, badge: () => card.el.querySelector<HTMLElement>('.card-shield')! };
  };

  it('silahlıda başlık, şemsiyelide koruyanın bayrağı; adı erişilebilir', () => {
    const armed = setup(arm(base, 'GUC'), 'GUC').badge();
    expect(armed.hidden).toBe(false);
    expect(armed.textContent).toBe('100');
    expect(armed.getAttribute('aria-label')).toBe('Nükleer güç: yaklaşık 100 başlık');
    expect(armed.title).toBe(armed.getAttribute('aria-label'));
    const under = setup(grantTreatyDirect(arm(base, 'GUC'), 'GUC', 'ZAY', 'alliance'), 'ZAY').badge();
    expect(under.querySelector('.country-flag, img, [class*="flag"]')).not.toBeNull();
  });

  it('kalkansızda ve gizli programda görünmez; ülke değişince güncellenir', () => {
    const { card, badge } = setup(withProgram(arm(base, 'GUC'), 'MER'), 'MER');
    expect(badge().hidden).toBe(true);
    expect(card.el.innerHTML).not.toMatch(/ükleer/);
    card.update(arm(base, 'GUC'), 'GUC');
    expect(badge().hidden).toBe(false);
  });
});

describe('kırmızı çizgi penceresi', () => {
  const open = (control: number, redLine?: number) => {
    const calls: boolean[] = [];
    let t = 0;
    const state = resolveCombat(patch(fighting(control, redLine), 'UZK', { regime: 'democracy' }));
    const el = createStandoffDialog(state, (press) => calls.push(press), () => t);
    document.body.replaceChildren(el);
    const button = (text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(text))!;
    return { el, calls, button, wait: () => (t += 1000) };
  };

  it('riski yüzdeyle söyler; iki seçenek sunar', () => {
    const { el, button, calls, wait } = open(52);
    expect(el.querySelector('[role="alertdialog"]')!.getAttribute('aria-label')).toContain('Kırmızı çizgi');
    expect(el.textContent).toContain('%12');
    expect(button('Dur').textContent).toContain('tazminat');
    wait();
    button('Dur').click();
    expect(calls).toEqual([false]);
  });

  it('açıldığı anda gelen tıklama karar sayılmaz', () => {
    const { button, calls, wait } = open(80, 1);
    button('Diren').click();
    expect(calls).toEqual([]);
    wait();
    expect(button('Diren').textContent).toContain('%25');
    button('Diren').click();
    expect(calls).toEqual([true]);
  });

  it('son çizgide atlatmanın getirisi yazılır', () => {
    expect(open(100, 2).button('Diren').textContent).toContain('nükleer silahını alabilirsin');
    expect(open(52).button('Diren').textContent).toContain('sonraki çizgi %75');
  });
});

describe('caydırıcılık görünümü', () => {
  const setup = (s: GameState) => {
    const calls: string[] = [];
    let t = 1000;
    const view = createDeterrenceView({ onStart: () => calls.push('start'), onAbandon: () => calls.push('abandon'), onClose: () => calls.push('close'), now: () => (t += 1000) });
    document.body.replaceChildren(view.el);
    view.update(s);
    const button = (text: string) => [...view.el.querySelectorAll('button')].find((b) => !b.closest('[hidden]') && b.textContent!.includes(text));
    return { view, calls, button, text: () => view.el.textContent! };
  };

  it('kalkanı ve programın bedelini söyler, başlatır', () => {
    const { calls, button, text } = setup(base);
    expect(text()).toContain('Kalkanın yok');
    expect(text()).toContain('4 yıl');
    button('Programı başlat')!.click();
    expect(calls).toEqual(['start']);
  });

  it('engel varsa düğme kapalı ve nedeni yazılı', () => {
    const { button, text } = setup(patch(base, 'OYN', { overlordId: 'GUC' }));
    expect(button('Programı başlat')!.disabled).toBe(true);
    expect(text()).toContain('Bağlı olduğun güç izin vermez');
  });

  it('süren programı bırakmak iki basış ister; ekran değişince soru geri alınır', () => {
    const s = withProgram(base, 'OYN', { progress: 0.4 });
    const { view, calls, button, text } = setup(s);
    expect(text()).toContain('%40');
    expect(text()).toContain('Gizli');
    button('Programı bırak')!.click();
    expect(calls).toEqual([]);
    button('Vazgeç, sürsün')!.click();
    expect(button('Programı bırak')).toBeDefined();
    button('Programı bırak')!.click();
    button('Evet, bırak')!.click();
    expect(calls).toEqual(['abandon']);
    view.update(withProgram(base, 'OYN', { progress: 0.5, known: true }));
    expect(text()).toContain('Dünya biliyor');
  });

  it('nükleer güçte program bölümü yoktur', () => {
    const { text, button } = setup(arm(base, 'OYN'));
    expect(text()).toContain('Nükleer güçsün');
    expect(button('Programı')).toBeUndefined();
  });
});

describe('cephe ve barış masası', () => {
  it('cephe çubuğu kırmızı çizgiyi gösterir', () => {
    const bar = createFrontBar();
    bar.update({ advantage: 20, text: '%20 lehine', redLine: 50 });
    const line = bar.el.querySelector<HTMLElement>('.front-line')!;
    expect(line.hidden).toBe(false);
    expect(bar.el.style.getPropertyValue('--line')).toBe('75%');
    expect(bar.el.getAttribute('aria-label')).toBe('Cephe: %20 lehine, nükleer kırmızı çizgi %50');
    bar.update({ advantage: 20, text: '%20 lehine' });
    expect(line.hidden).toBe(true);
    expect(bar.el.getAttribute('aria-label')).toBe('Cephe: %20 lehine');
  });

  it('ordu panelindeki cephe ve üst şerit de çizgiyi gösterir', () => {
    const panel = createMilitaryPanel(new Proxy({ now: () => 1e6 }, { get: (t, k) => (k === 'now' ? t.now : () => {}) }) as never);
    panel.update(fighting(20));
    expect(panel.el.querySelector<HTMLElement>('.front-line')!.hidden).toBe(false);
    panel.update({ ...fighting(20), nuclear: { arms: {}, programs: {}, strikes: {} } });
    expect(panel.el.querySelector<HTMLElement>('.front-line')!.hidden).toBe(true);
    const strip = createWarStrip({ onOpenWarRoom() {} } as never);
    strip.update(fighting(20));
    const line = strip.el.querySelector<HTMLElement>('.war-redline')!;
    expect(line.style.left).toBe('75%');
    strip.update(fighting(60, 1));
    expect(line.style.left).toBe('87.5%');
  });

  it('barış masasında nükleer güçte ilhak ve uydu kapalıdır, nedeni yazar', () => {
    const modal = createPeaceModal(() => fighting(100, 3), 'UZK', { onClose() {}, onSettle() {} });
    const cards = [...modal.el.querySelectorAll<HTMLElement>('.peace-option-card')];
    const card = (t: string) => cards.find((c) => c.textContent!.includes(t))!;
    expect(card('Tam İlhak').textContent).toContain('Nükleer güç ilhak edilemez');
    expect(card('Tam İlhak').querySelector('button')!.textContent).toBe('Kapalı');
    expect(card('Uydu Devlet').querySelector('button')!.disabled).toBe(true);
    expect(card('Silahsızlandırma').textContent).toContain('nükleer silahını da alır');
    expect(card('Silahsızlandırma').querySelector('button')!.disabled).toBe(false);
  });
});
