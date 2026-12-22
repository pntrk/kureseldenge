import { h } from './dom';

/** `onSelect`: sekme her açıldığında; gizliyken yenilenmeyen panel güncel durumu o an alır. */
export function createTabs(tabs: { id: string; label: string; el: HTMLElement }[], onSelect?: (id: string) => void): {
  el: HTMLElement;
  select(id: string): void;
  setLabel(id: string, label: string): void;
  readonly current: string;
} {
  let current = tabs[0]?.id ?? '';
  const buttons = tabs.map((t) => {
    const b = h('button', { text: t.label, className: 'tab' });
    b.addEventListener('click', () => select(t.id));
    return { b, id: t.id };
  });
  const el = h('div', { className: 'tabs' }, [h('nav', { className: 'tab-bar' }, buttons.map((x) => x.b)), ...tabs.map((t) => t.el)]);

  function select(id: string): void {
    if (!tabs.some((t) => t.id === id)) return;
    activate(id);
    onSelect?.(id);
  }

  function activate(id: string): void {
    current = id;
    for (const t of tabs) t.el.hidden = t.id !== id;
    for (const x of buttons) x.b.classList.toggle('active', x.id === id);
  }

  function setLabel(id: string, label: string): void {
    const found = buttons.find((x) => x.id === id);
    if (found && found.b.textContent !== label) found.b.textContent = label;
  }

  activate(current);

  return {
    el,
    select,
    setLabel,
    get current() {
      return current;
    },
  };
}
