import { find, QUICK, type FinderGoal, type Finding } from '../game/finder';
import type { GameState } from '../sim/types';
import { h, onOutsidePress } from './dom';
import { createCountryFlag } from './emblems';
import { createIcon } from './icons';

/** "Bul": ülke, pencere, eylem ve kavram tek kutuda. Boşken bütün pencerelerin kısa yolu görünür; oklarla gezilir. */
export function createFinder(onPick: (goal: FinderGoal) => void): {
  el: HTMLElement;
  button: HTMLButtonElement;
  open(): void;
  close(): boolean;
  setState(state: GameState, selected: string | null): void;
} {
  const button = h('button', { className: 'icon-btn hud-search-btn', type: 'button', title: 'Bul: ülke, pencere, eylem (/)', 'aria-label': 'Bul', 'aria-expanded': 'false' }, [createIcon('search'), h('span', { className: 'find-word', text: 'Bul' }), h('kbd', { text: '/' })]);
  const input = h('input', {
    type: 'search',
    className: 'hud-search-input',
    placeholder: 'Ne arıyorsun? “borç”, “Rusya yaptırım”…',
    'aria-label': 'Ülke, pencere ya da eylem bul',
    role: 'combobox',
    'aria-expanded': 'true',
    'aria-controls': 'find-results',
    autocomplete: 'off',
  });
  const results = h('ul', { className: 'hud-search-results', id: 'find-results', role: 'listbox', 'aria-label': 'Sonuçlar' });
  const el = h('div', { className: 'hud-search' }, [input, results]);
  el.hidden = true;
  let state: GameState | null = null;
  let selected: string | null = null;
  let shown: readonly Finding[] = [];
  let at = 0;
  let stopWatch = () => {};
  let opener: HTMLElement | null = null;

  function close(): boolean {
    if (el.hidden) return false;
    const inside = el.contains(document.activeElement);
    el.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    stopWatch();
    if (inside) opener?.focus({ preventScroll: true });
    if (el.contains(document.activeElement)) input.blur();
    return true;
  }
  function open(): void {
    const active = document.activeElement;
    if (el.hidden) {
      opener = active instanceof HTMLElement && active !== document.body ? active : null;
      stopWatch = onOutsidePress((t) => el.contains(t) || button.contains(t), close);
    }
    input.value = '';
    el.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    list();
    input.focus();
  }
  function pick(f: Finding | undefined): void {
    if (!f) return;
    if (f.goal.kind === 'fill') {
      input.value = f.goal.text;
      list();
      input.focus();
      return;
    }
    opener = null; // odak açılan yere geçsin
    close();
    onPick(f.goal);
  }
  function mark(next: number): void {
    at = shown.length === 0 ? 0 : (next + shown.length) % shown.length;
    [...results.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === at)));
    const row = results.children[at];
    if (row?.id) input.setAttribute('aria-activedescendant', row.id);
    else input.removeAttribute('aria-activedescendant');
    (row as HTMLElement | undefined)?.scrollIntoView?.({ block: 'nearest' });
  }
  function list(): void {
    const query = input.value.trim();
    const quick = query === '';
    shown = quick ? QUICK : state ? find(state, query, selected) : [];
    results.classList.toggle('is-quick', quick);
    results.replaceChildren(
      ...shown.map((f, i) => {
        const li = h('li', { role: 'option', id: `find-${i}`, 'data-id': f.id }, [
          f.countryId ? createCountryFlag(f.countryId, { size: 'sm' }) : createIcon(f.icon!),
          h('span', { className: 'find-label', text: f.label }),
          h('span', { className: 'hud-search-sub', text: f.sub }),
        ]);
        li.addEventListener('click', () => pick(f));
        return li;
      }),
      ...(shown.length === 0 ? [h('li', { className: 'hud-search-empty', text: 'Bulunamadı. Bir ülke, “vergi” ya da “savaş” yazmayı dene.' })] : []),
    );
    mark(0);
  }

  button.addEventListener('click', () => (el.hidden ? open() : close()));
  input.addEventListener('input', list);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      mark(at + (e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!e.isComposing) pick(shown[at]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // yalnız arama kapansın
      close();
    }
  });
  return {
    el,
    button,
    open,
    close,
    setState(s, id) {
      state = s;
      selected = id;
    },
  };
}
