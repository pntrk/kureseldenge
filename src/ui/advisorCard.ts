import type { Advice, AdviceAction } from '../game/advisor';
import { h } from './dom';

const COLLAPSE_KEY = 'kuresel-denge:advisor-collapsed';
const SEVERITY_LABEL: Record<Advice['severity'], string> = { critical: 'Kritik', warning: 'Uyarı', opportunity: 'Fırsat', info: 'Bilgi' };

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Haritanın sol üstündeki danışman kartı. Öneri kimlikleri değişmedikçe düğümler korunur, yalnız metin güncellenir. */
export function createAdvisorCard(opts: { onAction(action: AdviceAction): void }): { el: HTMLElement; update(advice: Advice[]): void } {
  let collapsed = readCollapsed();
  const count = h('span', { className: 'advisor-count' });
  const toggle = h('button', { className: 'advisor-toggle', type: 'button', 'aria-expanded': String(!collapsed), title: 'Danışmanı aç/kapat' }, [
    h('span', { className: 'advisor-title', text: 'Danışman' }),
    count,
  ]);
  const list = h('ul', { className: 'advisor-list' });
  const calm = h('p', { className: 'advisor-calm hint', text: 'Şu an acil bir konu yok.' });
  const body = h('div', { className: 'advisor-body' }, [list, calm]);
  body.hidden = collapsed;
  const el = h('aside', { className: 'advisor-card', 'aria-label': 'Danışman' }, [toggle, body]);

  toggle.addEventListener('click', () => {
    collapsed = !collapsed;
    body.hidden = collapsed;
    toggle.setAttribute('aria-expanded', String(!collapsed));
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      // depolama kapalıysa yalnız bu oturumda hatırlanır
    }
  });

  let signature = '';
  let current: Advice[] = [];
  let rows: { title: HTMLElement; text: HTMLElement }[] = [];

  const update = (advice: Advice[]) => {
    current = advice;
    const sig = advice.map((a) => a.id).join('|');
    count.textContent = advice.length > 0 ? String(advice.length) : '';
    calm.hidden = advice.length > 0;
    if (sig === signature) {
      advice.forEach((a, i) => {
        const row = rows[i];
        if (row.title.textContent !== a.title) row.title.textContent = a.title;
        if (row.text.textContent !== a.text) row.text.textContent = a.text;
      });
      return;
    }
    signature = sig;
    rows = [];
    list.replaceChildren(
      ...advice.map((a, i) => {
        const title = h('strong', { className: 'advice-title', text: a.title });
        const text = h('span', { className: 'advice-text', text: a.text });
        rows.push({ title, text });
        const item = h('li', { className: `advice-item sev-${a.severity}`, role: 'button', tabindex: 0, title: 'İlgili yere git' }, [
          h('span', { className: 'advice-sev', text: SEVERITY_LABEL[a.severity] }),
          title,
          text,
        ]);
        const go = () => opts.onAction(current[i].action);
        item.addEventListener('click', go);
        item.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            go();
          }
        });
        return item;
      }),
    );
  };
  update([]);
  return { el, update };
}
