// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { yearReportView } from '../../src/game/yearReport';
import type { GameState, YearReport } from '../../src/sim/types';
import { stepYearbook } from '../../src/sim/yearbook';
import { createGoalsModal } from '../../src/ui/goalsModal';
import { createReportCard, createYearReport } from '../../src/ui/yearReport';
import { realStart } from '../realStart';

const tur = realStart('TUR');
const report: YearReport = {
  year: 2026,
  partial: false,
  grade: 'B',
  score: 64,
  me: { growth: 0.052, worldGrowth: 0.041, rank: [9, 8], stability: [56, 53], support: [52, 52.2], debt: [0.21, 0.15], treaties: [12, 14], priorities: 2, atWar: false, lost: false, won: 0, victory: false },
  world: [
    { kind: 'warBegan', id: 'ETH', other: 'ERI' },
    { kind: 'warEnded', id: 'RUS', other: 'UKR' },
    { kind: 'annexed', id: 'ETH', other: 'DJI', name: 'Cibuti' },
    { kind: 'nuclear', id: 'IRN' },
    { kind: 'rise', id: 'VNM', by: 3 },
  ],
};

describe('rapor görünümü', () => {
  it('altı kutu: değer, değişim ve yönü', () => {
    const v = yearReportView(tur, report);
    expect(v).toMatchObject({ title: '2026 raporu', grade: 'B', headline: 'Güçlü bir yıl', note: '2 öncelik tamamlandı' });
    expect(v.tiles.map((t) => [t.label, t.value, t.change, t.tone])).toEqual([
      ['Ekonomi', '+%5,2', 'dünya +%4,1', 'good'],
      ['GSYİH sırası', '8.', '▲ 1', 'good'],
      ['İstikrar', '53', '▼ 3', 'bad'],
      ['Destek', '52', 'değişmedi', 'mid'],
      ['Borç', '%15', '▼ 6 puan', 'good'],
      ['Antlaşma', '14', '▲ 2', 'good'],
    ]);
  });

  it('dünyada olanlar bayrak ve kısa cümle', () => {
    expect(yearReportView(tur, report).world.map((w) => [w.flags.map((f) => f.id), w.text])).toEqual([
      [['ETH', 'ERI'], 'Etiyopya – Eritre savaşı başladı'],
      [['RUS', 'UKR'], 'Rusya – Ukrayna savaşı bitti'],
      [['DJI', 'ETH'], 'Cibuti ilhak edildi: Etiyopya'],
      [['IRN'], 'İran nükleer güç oldu'],
      [['VNM'], 'Vietnam ekonomide 3 sıra atladı'],
    ]);
  });

  it('kazanılan savaş, zafer ve yıl içinde bitip giden savaş yazılır', () => {
    const v = yearReportView(tur, { ...report, me: { ...report.me, priorities: 0, won: 1, victory: true }, world: [{ kind: 'warFought', id: 'TUR', other: 'GRC' }] });
    expect(v.note).toBe('Oyun kazanıldı · savaş kazanıldı');
    expect(v.world[0].text).toBe('Türkiye – Yunanistan savaşı başladı ve bitti');
    expect(yearReportView(tur, { ...report, me: { ...report.me, priorities: 0, won: 2 } }).note).toBe('2 savaş kazanıldı');
  });

  it('kısmi yıl, süren savaş ve yenilgi tek satırda yazılır', () => {
    expect(yearReportView(tur, { ...report, partial: true, me: { ...report.me, priorities: 0, atWar: true } }).note).toBe('Yılın bir bölümü · savaş sürüyor');
    expect(yearReportView(tur, { ...report, me: { ...report.me, priorities: 0, lost: true } }).note).toBe('Savaş kaybedildi');
    expect(yearReportView(tur, { ...report, me: { ...report.me, priorities: 0 }, world: [] })).toMatchObject({ note: '', world: [] });
  });
});

describe('rapor penceresi', () => {
  it('notu, kutuları ve dünyayı gösterir; tek düğmeyle kapanır', () => {
    const onClose = vi.fn();
    const el = createYearReport(tur, report, onClose);
    expect(el.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe('2026 raporu');
    expect(el.querySelector('.year-grade')!.getAttribute('aria-label')).toBe('Yılın notu: B');
    expect(el.querySelectorAll('.year-tile')).toHaveLength(6);
    expect(el.querySelectorAll('.year-world li')).toHaveLength(5);
    const buttons = el.querySelectorAll('button');
    expect(buttons).toHaveLength(1);
    buttons[0].click();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('karne: yıllar eskiden yeniye; harfe basınca o yılın raporu açılır', () => {
    const onOpen = vi.fn();
    const card = createReportCard(onOpen);
    const s: GameState = { ...tur, yearbook: { ...tur.yearbook!, reports: [report, { ...report, year: 2025, grade: 'D' }] } };
    card.update(s);
    expect(card.el.hidden).toBe(false);
    const buttons = [...card.el.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['2025D', '2026B']);
    expect(buttons[1].getAttribute('aria-label')).toBe('2026 raporu: not B');
    buttons[0].click();
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ year: 2025 }));
    card.update(tur);
    expect(card.el.hidden).toBe(true);
  });

  it('Hedefler penceresinde karne durur', () => {
    const onReport = vi.fn();
    const s = stepYearbook({ ...tur, day: 365 });
    const modal = createGoalsModal(s, [], { onClose: vi.fn(), onReport });
    modal.el.querySelector<HTMLButtonElement>('.year-card button')!.click();
    expect(onReport).toHaveBeenCalledWith(s.yearbook!.reports[0]);
  });
});
