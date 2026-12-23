// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { createArmyCostView } from '../../src/ui/armyCostView';
import { retire, setLean } from '../../src/sim/military/armyBudget';
import { declareWar } from '../../src/sim/military/war';
import { realStart } from '../realStart';

const start = realStart('TUR');
function open(state = start) {
  let time = 0;
  const calls = { onLean: vi.fn(), onRaise: vi.fn(), onRetire: vi.fn(), onClose: vi.fn() };
  const view = createArmyCostView({ ...calls, now: () => (time += 1000) });
  view.update(state);
  const find = (key: string) => view.el.querySelector<HTMLButtonElement>(`[data-key="${key}"]`)!;
  return { ...calls, view, find };
}

it('azaltma ikinci dokunuşta olur; açılışta bekleyen onay silinir', () => {
  const { find, onRetire, view } = open();
  find('cut-m60t').click();
  expect(onRetire).not.toHaveBeenCalled();
  expect(find('cut-m60t').textContent).toContain('Onayla');
  view.reset();
  expect(find('cut-m60t').textContent).toContain('%10 azalt');
  find('cut-m60t').click();
  find('cut-m60t').click();
  expect(onRetire).toHaveBeenCalledExactlyOnceWith('m60t');
  const before = view.el.textContent;
  view.update(retire(start, 'TUR', 'm60t'));
  expect(view.el.textContent).not.toBe(before);
});

it('bakım düğmesi iki yönlüdür, savaşta azaltma kilitlidir', () => {
  const { find, onLean, onRaise, view } = open();
  find('lean').click();
  expect(onLean).toHaveBeenLastCalledWith(true);
  view.update(setLean(start, 'TUR', true));
  expect(find('lean').textContent).toContain('Tam bakıma dön');
  find('lean').click();
  expect(onLean).toHaveBeenLastCalledWith(false);
  find('raise').click();
  expect(onRaise).toHaveBeenCalledOnce();
  view.update(declareWar(start, 'TUR', 'GRC'));
  expect(find('cut-infantry').disabled).toBe(true);
  expect(find('cut-infantry').textContent).toContain('Savaşta olmaz');
});
