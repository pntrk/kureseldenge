// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim/game';
import { startProgram, stepPrograms } from '../../src/sim/military/programs';
import { createMilitaryPanel, type MilitaryHandlers } from '../../src/ui/militaryPanel';
import { createProgramModal } from '../../src/ui/programModal';
import { makeCountry } from '../helpers';

let clock = 0;
const baseHandlers = (calls: string[], over: Partial<MilitaryHandlers> = {}): MilitaryHandlers => ({
  onOrderUnits: (u, n, m) => calls.push(m ? `order:${u}:${n}:${m}` : `order:${u}:${n}`),
  onSupplier: () => {}, onResearch: () => {}, onStock: () => {}, onModernize: () => {}, onLean: () => {}, onRaiseArmy: () => {}, onRetire: () => {}, onAssignGroup: (gid, t) => calls.push(`assign:${gid}:${t}`),
  onOpenHq: (tab) => calls.push(`hq:${tab}`),
  onOpenWarRoom: (e) => calls.push(`room:${e}`),
  onOpenPeaceTable: (e) => calls.push(`masa:${e}`),
  onSetOccupationPolicy: () => {},
  onJumpCountry: () => {},
  onSetStance: (e, st) => calls.push(`stance:${e}:${st}`),
  onStartNuclear() {},
  onAbandonNuclear() {},
  onOpenProgramModal: () => calls.push('openProgram'),
  onCancelProgram: (pid) => calls.push(`cancelProgram:${pid}`),
  onUpgradeModel: (mid) => calls.push(`upgradeModel:${mid}`),
  ...over,
});

describe('askeri panel — savunma sanayii bölümü', () => {
  it('Program Başlat düğmesi; yürüyen program ilerleme çubuğu, iptal ikinci adım ister', () => {
    const calls: string[] = [];
    let g = createGame(
      [
        makeCountry({
          id: 'TUR',
          name: 'Türkiye',
          coastal: true,
          gdp: 1.2e12,
          treasury: 1e11,
          techs: ['ind_ports', 'ind_modular'],
        }),
      ],
      'TUR',
    );
    const panel = createMilitaryPanel(baseHandlers(calls, { now: () => (clock += 1000) }));
    panel.update(g);
    panel.el.querySelector<HTMLButtonElement>('.details-toggle')!.click();
    expect(panel.el.textContent).toContain('Savunma Sanayii');
    const openBtn = [...panel.el.querySelectorAll('button')].find((b) => b.textContent === 'Program başlat')!;
    expect(openBtn).toBeDefined();
    openBtn.click();
    expect(calls).toEqual(['openProgram']);

    // Aktif program ekle ve birkaç gün ilerlet
    g = startProgram(g, 'TUR', { branch: 'armor', generation: 2, trait: 'armored', name: 'Anadolu Tankı' });
    for (let d = 0; d < 100; d++) g = stepPrograms(g);
    panel.update(g);

    expect(panel.el.textContent).toContain('Anadolu Tankı');
    expect(panel.el.querySelector('.program-card .tech-bar-fill')).not.toBeNull();

    // Hazine sıfırlanınca duraklama uyarısı gösterilir
    const paused = { ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, treasury: 0 } } };
    panel.update(paused);
    expect(panel.el.textContent).toContain('Hazine yetersiz');

    // İptal düğmesi çalışır
    const press = (text: string) => [...panel.el.querySelectorAll<HTMLButtonElement>('.program-card button')].find((b) => b.textContent === text)!.click();
    press('İptal');
    expect(panel.el.textContent).toContain('geri gelmez');
    expect(panel.el.querySelector('.program-card button')!.textContent).toBe('Vazgeç');
    press('Vazgeç');
    expect(calls).toEqual(['openProgram']);
    press('İptal');
    expect(panel.back()).toBe(true); // Esc onayı kapatır
    press('İptal');
    press('İptal et');
    expect(calls.at(-1)).toBe(`cancelProgram:${g.countries.TUR.programs[0].id}`);
  });

  it('iptal onayında odak Vazgeç’e, kapanınca İptal’e geçer', () => {
    const g = startProgram(
      createGame([makeCountry({ id: 'TUR', coastal: true, gdp: 1.2e12, treasury: 1e11, techs: ['ind_ports', 'ind_modular'] })], 'TUR'),
      'TUR',
      { branch: 'armor', generation: 2, trait: 'armored', name: 'Anadolu Tankı' },
    );
    const panel = createMilitaryPanel(baseHandlers([], { now: () => (clock += 1000) }));
    document.body.replaceChildren(panel.el);
    panel.update(g);
    panel.el.querySelector<HTMLButtonElement>('.details-toggle')!.click();
    const cancel = panel.el.querySelector<HTMLButtonElement>('.program-card button')!;
    cancel.focus();
    cancel.click();
    expect(document.activeElement!.textContent).toBe('Vazgeç');
    expect(panel.back()).toBe(true);
    expect(document.activeElement!.textContent).toBe('İptal');
    (document.activeElement as HTMLElement).click();
    const yes = [...panel.el.querySelectorAll<HTMLButtonElement>('.program-card button')].find((b) => b.textContent === 'İptal et')!;
    yes.focus();
    yes.click();
    panel.update({ ...g, countries: { ...g.countries, TUR: { ...g.countries.TUR, programs: [] } } });
    expect(document.activeElement!.textContent).toBe('Program başlat');
  });

  it('tamamlanmış ×0,9 yerli model varsa Geliştir kısayolunu gösterir', () => {
    const calls: string[] = [];
    let g = createGame(
      [
        makeCountry({
          id: 'BRA',
          name: 'Brezilya',
          coastal: true,
          gdp: 6e11,
          treasury: 1e11,
          techs: ['ind_ports', 'ind_modular'],
        }),
      ],
      'BRA',
    );
    g = startProgram(g, 'BRA', { branch: 'armor', generation: 2, trait: 'mobile', name: 'Osório II' });
    const days = g.countries.BRA.programs[0].totalDays;
    for (let d = 0; d < days; d++) g = stepPrograms(g);

    const panel = createMilitaryPanel(baseHandlers(calls, { now: () => (clock += 1000) }));
    panel.update(g);
    panel.el.querySelector<HTMLButtonElement>('.details-toggle')!.click();
    expect(panel.el.textContent).toContain('Osório II');
    const upBtn = [...panel.el.querySelectorAll('button')].find((b) => b.textContent?.includes('Geliştir'))!;
    expect(upBtn).toBeDefined();
    upBtn.click();
    const customId = Object.keys(g.customModels)[0];
    expect(calls).toEqual([`upgradeModel:${customId}`]);
  });
});

describe('program başlatma penceresi (programModal)', () => {
  it('kol, nesil, özellik ve ad seçtirir; şart sağlanmıyorsa gerekçeyi gösterir ve başlatmayı kilitler', () => {
    const started: unknown[] = [];
    let closed = 0;
    let state = createGame(
      [
        makeCountry({
          id: 'BRA',
          name: 'Brezilya',
          coastal: true,
          gdp: 5e11,
          treasury: 5e10,
          exports: ['industry'],
          techs: ['ind_ports', 'ind_modular'], // 2. nesil açık, 3. nesil kilitli (Endüstriyel Otomasyon eksik)
        }),
      ],
      'BRA',
    );

    const modal = createProgramModal(() => state, {
      onStartProgram: (opts) => started.push(opts),
      onStartUpgrade: () => {},
      onClose: () => closed++,
    });

    // Varsayılan olarak 2. nesil seçili ve açık, sanayi ihracatı indirimi belirtilir
    expect(modal.el.textContent).toContain('Savunma Sanayii Programı');
    expect(modal.el.textContent).toContain('−%20');
    const startBtn = () => modal.el.querySelector<HTMLButtonElement>('button.program-submit-btn')!;
    expect(startBtn().disabled).toBe(false);

    // 3. nesil sekmesine tıklayınca gerekçe gösterilir ve düğme kilitlenir
    const gen3Btn = [...modal.el.querySelectorAll('button')].find((b) => b.textContent?.includes('3. Nesil'))!;
    gen3Btn.click();
    expect(modal.el.textContent).toContain('Endüstriyel Otomasyon gerekir');
    expect(startBtn().disabled).toBe(true);

    // Tekrar 2. nesle dön, Hava kolunu, Hayalet özelliğini ve özel adı seçip başlat
    const gen2Btn = [...modal.el.querySelectorAll('button')].find((b) => b.textContent?.includes('2. Nesil'))!;
    gen2Btn.click();
    const airBtn = [...modal.el.querySelectorAll('button')].find((b) => b.textContent === 'Hava')!;
    airBtn.click();
    const stealthBtn = [...modal.el.querySelectorAll('button')].find((b) => b.textContent === 'Hayalet')!;
    stealthBtn.click();

    const input = modal.el.querySelector<HTMLInputElement>('input.program-name-input')!;
    expect(input.maxLength).toBe(24);
    input.value = 'Brezilya Kartalı';
    input.dispatchEvent(new Event('input'));

    startBtn().click();
    expect(started).toEqual([{ branch: 'air', generation: 2, trait: 'stealth', name: 'Brezilya Kartalı' }]);
    expect(closed).toBe(1);
  });
});
