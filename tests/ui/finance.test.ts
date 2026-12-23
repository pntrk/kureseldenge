// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { adviseFor } from '../../src/game/advisor';
import { financeNotices, financeView } from '../../src/game/finance';
import { runTile } from '../../src/game/tileCommands';
import { allTiles } from '../../src/game/tiles';
import { adjustRelation, getRelation } from '../../src/sim/diplomacy/relations';
import * as M from '../../src/sim/finance/moves';
import { stepFinance } from '../../src/sim/finance/step';
import { warKey } from '../../src/sim/military/war';
import type { GameState } from '../../src/sim/types';
import { createFinanceModal } from '../../src/ui/financeModal';
import { createEconomyPanel } from '../../src/ui/economyPanel';
import { quiet, realStart } from '../realStart';

const base = quiet(realStart('TUR'));
const rich = adjustRelation({ ...base, countries: { ...base.countries, TUR: { ...base.countries.TUR, treasury: 5e10, diplomaticCapital: 90 } } }, 'TUR', 'AZE', 60 - getRelation(base, 'TUR', 'AZE'));

function open(state: GameState, tab?: 'links') {
  const got: string[] = [];
  let t = 0;
  const log = (k: string) => (x?: unknown) => void got.push(x === undefined ? k : `${k}:${x}`);
  const m = createFinanceModal(state, { ...(tab ? { tab } : {}), onStance: log('stance'), onMix: log('mix'), onMove: log('move'), onForgive: log('forgive'), onSettle: log('settle'), onCountry: log('country'), onClose: log('close'), now: () => (t += 1000) });
  const press = (key: string) => m.el.querySelector<HTMLButtonElement>(`[data-key="${key}"]`)!.click();
  return { m, got, press, text: () => m.el.textContent! };
}

describe('Maliye penceresi', () => {
  it('not, enflasyon ve bütçe görünür; göstergeye basınca nedeni açılır', () => {
    const { m, press, text } = open(base);
    expect(m.el.querySelectorAll('.fin-gauge')).toHaveLength(3);
    expect(text()).toContain('%42');
    expect(text()).not.toContain('Beklenti');
    press('why-inflation');
    expect(text()).toContain('Beklenti');
    press('why-inflation');
    expect(text()).not.toContain('Beklenti');
  });
  it('güvenli hamle tek, riskli hamle iki dokunuşla yapılır; geri tuşu onayı kapatır', () => {
    const { m, got, press, text } = open(base);
    press('stance-loose');
    press('stance-tight'); // zaten seçili
    press('move-bonds');
    expect(got).toEqual(['stance:loose', 'move:bonds']);
    press('move-print');
    expect(got).toHaveLength(2);
    expect(text()).toContain('Onaylamak için yeniden dokun');
    expect(m.back()).toBe(true);
    expect(m.back()).toBe(false);
    press('move-print');
    press('move-print');
    expect(got.at(-1)).toBe('move:print');
  });
  it('bekleme süresindeki seçim kapalıdır ve kalan günü yazar', () => {
    const { m, text } = open(M.setStance(base, 'TUR', 'neutral'));
    expect(m.el.querySelector<HTMLButtonElement>('[data-key="stance-tight"]')!.disabled).toBe(true);
    expect(text()).toContain('90 gün sonra');
  });
  it('Bağlar: ortaklar, kredi ve tesis; alacak iki dokunuşla silinir', () => {
    const s = M.openVenture(M.lend(rich, 'AZE'), 'AZE');
    expect(open(s, 'links').text()).toContain('365 gün');
    const { m, got, press, text } = open({ ...s, day: 365 }, 'links');
    expect(m.el.querySelectorAll('.fin-list')).toHaveLength(3);
    expect(text()).toContain('Azerbaycan');
    press('loan-1');
    press('loan-1');
    expect(got).toEqual(['forgive:1']);
  });
  it('kısa anlatır: açılışta en çok 75 kelime', () => {
    expect((open(base).text().match(/\p{L}{2,}/gu) ?? []).length).toBeLessThanOrEqual(75);
  });
});

describe('ekonomi paneli', () => {
  it('Maliye özeti ve sosyal ayarı yalnız maliyeli dünyada görünür', () => {
    const got: string[] = [];
    const p = createEconomyPanel({ onTax() {}, onSpending() {}, onTrade() {}, onFinance: () => got.push('open'), onSocial: (v) => got.push(`social:${v}`) });
    p.update(base);
    const row = p.el.querySelector<HTMLButtonElement>('.fin-open')!;
    row.click();
    const social = () => p.el.querySelector<HTMLInputElement>('input[name="social"]');
    const range = social()!;
    range.value = '9';
    range.dispatchEvent(new Event('input'));
    expect(got).toEqual(['open', 'social:0.09']);
    const { finance: _f, ...plain } = base;
    p.update(plain);
    expect([row.hidden, social()]).toEqual([true, null]);
  });
});

describe('karolar, öneri ve haber', () => {
  it('kredi ver, kredi iste ve ortak tesis karoları işler', () => {
    const tiles = () => allTiles(rich, 'AZE').find((g) => g.id === 'economy')!.sections[0].tiles;
    expect(tiles().map((t) => t.id)).toEqual(expect.arrayContaining(['lend', 'askLoan', 'venture']));
    const r = runTile(rich, { kind: 'lend', target: 'AZE' });
    expect(r.ok).toBe(true);
    expect(r.state.finance!.loans).toHaveLength(1);
    expect(runTile(r.state, { kind: 'lend', target: 'AZE' }).ok).toBe(false);
    expect(runTile(rich, { kind: 'venture', target: 'AZE' }).state.finance!.ventures).toHaveLength(1);
  });
  it('gevşek parada yüksek enflasyon öneri olur, sıkılaştırınca kalkar', () => {
    const ids = (s: GameState) => adviseFor(s, 20).map((a) => a.id);
    expect(ids(M.putBook(base, 'TUR', { stance: 'neutral' }))).toContain('inflation');
    expect(ids(base)).not.toContain('inflation');
  });
  it('yanan alacak, yitirilen tesis ve ortağın iflası haber olur; kendi sildiğin olmaz', () => {
    const s = M.openVenture(M.lend(rich, 'AZE'), 'AZE');
    const war = { ...s, wars: { [warKey('TUR', 'AZE')]: { attacker: 'AZE', defender: 'TUR', since: 0, control: 0, trenches: 0 } } } as unknown as GameState;
    expect(financeNotices(s, stepFinance(war)).map((n) => n.title)).toEqual(['Alacağın yandı', 'Ortak tesisin yitirildi']);
    expect(financeNotices({ ...s, day: 365 }, M.forgive({ ...s, day: 365 }, 1))).toEqual([]);
    const deu = { ...s, finance: { ...s.finance!, crises: [{ id: 'DEU', day: 1, kind: 'default' as const }] } };
    expect(financeNotices(s, deu)[0].title).toBe('Almanya iflas etti');
  });
  it('maliyesiz dünyada pencere boş döner', () => {
    const { finance: _f, ...plain } = base;
    expect(financeView(plain)).toBeNull();
  });
});
