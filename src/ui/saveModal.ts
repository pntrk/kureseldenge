import { deleteSave, listSaves, SAVE_SLOTS, type SaveRecord, type SaveSlotId } from '../game/storage';
import { h } from './dom';
import { createCountryFlag } from './emblems';
import { formatDate, formatDecimal, formatMoney } from './format';
import { createSceneBanner } from './visualAssets';

const savedTimeFormat = new Intl.DateTimeFormat('tr-TR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export interface SaveModalOptions {
  canSave: boolean;
  onSave?(slotId: SaveSlotId): SaveRecord | null;
  onLoad(record: SaveRecord): void;
  onReturnToMenu?(): void;
  onClose(): void;
}

export function createSaveModal(opts: SaveModalOptions): HTMLElement {
  const listEl = h('div', { className: 'save-slots' });
  const feedbackEl = h('p', { className: 'save-feedback hint' });
  let confirmMenu = false;
  const footerLeft = h('div', { className: 'save-footer-left' });

  function showFeedback(text: string, isError = false): void {
    feedbackEl.textContent = text;
    feedbackEl.className = `save-feedback ${isError ? 'neg' : 'pos'}`;
  }

  function renderFooter(): void {
    if (!opts.onReturnToMenu) {
      footerLeft.replaceChildren();
      return;
    }
    if (confirmMenu) {
      const cancel = h('button', { className: 'btn-subtle', text: 'Vazgeç' });
      cancel.addEventListener('click', () => {
        confirmMenu = false;
        renderFooter();
      });
      const go = h('button', { className: 'btn-danger', text: 'Ana Menüye Dön' });
      go.addEventListener('click', () => {
        opts.onClose();
        opts.onReturnToMenu?.();
      });
      footerLeft.replaceChildren(h('span', { className: 'hint', text: 'Kaydedilmemiş ilerleme kaybolabilir: ' }), cancel, go);
    } else {
      const menuBtn = h('button', { className: 'btn-danger-subtle', text: 'Ana Menüye Dön' });
      menuBtn.addEventListener('click', () => {
        confirmMenu = true;
        renderFooter();
      });
      footerLeft.replaceChildren(menuBtn);
    }
  }

  function renderSlots(): void {
    const saves = listSaves();
    listEl.replaceChildren(
      ...SAVE_SLOTS.map(({ id, label }) => {
        const rec = saves[id];
        const actions: HTMLElement[] = [];
        if (opts.canSave && id !== 'autosave' && opts.onSave) {
          const saveBtn = h('button', { className: 'btn-primary btn-xs', text: rec ? 'Üzerine Yaz' : 'Kaydet' });
          saveBtn.addEventListener('click', () => {
            const saved = opts.onSave?.(id);
            if (saved) showFeedback(`${label} kaydedildi.`);
            else showFeedback('Kayıt yapılamadı (tarayıcı depolaması dolu olabilir).', true);
            renderSlots();
          });
          actions.push(saveBtn);
        }
        if (rec) {
          const loadBtn = h('button', { className: 'btn-xs', text: 'Yükle' });
          loadBtn.addEventListener('click', () => {
            opts.onClose();
            opts.onLoad(rec);
          });
          const delBtn = h('button', { className: 'btn-danger-subtle btn-xs', text: 'Sil' });
          delBtn.addEventListener('click', () => {
            deleteSave(id);
            showFeedback(`${label} silindi.`);
            renderSlots();
          });
          actions.push(loadBtn, delBtn);
        }

        let info: HTMLElement;
        if (rec) {
          const stabPct = Math.max(0, Math.min(100, rec.summary.stability));
          const stabFill = h('div', {
            className: `save-stab-fill ${stabPct >= 60 ? 'pos' : stabPct <= 35 ? 'neg' : 'warn'}`,
          });
          stabFill.style.width = `${stabPct.toFixed(1)}%`;

          info = h('div', { className: 'save-slot-populated' }, [
            createCountryFlag(rec.summary.playerId, { size: 'md', name: rec.summary.playerName }),
            h('div', { className: 'save-slot-meta' }, [
              h('strong', { text: `${rec.summary.playerName} · ${formatDate(rec.summary.day)}` }),
              h('span', {
                className: 'hint mono',
                text: `GSYİH ${formatMoney(rec.summary.gdp)} · İstikrar ${formatDecimal(rec.summary.stability)} · ${savedTimeFormat.format(new Date(rec.savedAt))}`,
              }),
              h('div', { className: 'save-stab-track', 'aria-hidden': 'true' }, [stabFill]),
            ]),
          ]);
        } else {
          info = h('div', { className: 'save-slot-meta' }, [
            h('span', {
              className: 'hint',
              text:
                id === 'autosave'
                  ? 'Henüz otomatik kayıt oluşturulmadı (her 30 günde bir kaydedilir).'
                  : 'Boş kayıt yuvası',
            }),
          ]);
        }

        return h('div', { className: `save-slot ${rec ? 'is-populated' : 'is-empty'}` }, [
          h('div', { className: 'save-slot-main' }, [h('span', { className: 'save-slot-label mono', text: label }), info]),
          h('div', { className: 'save-slot-actions' }, actions),
        ]);
      }),
    );
  }

  const closeBtn = h('button', { className: 'btn-subtle', text: 'Kapat' });
  closeBtn.addEventListener('click', opts.onClose);

  const archiveBanner = createSceneBanner({
    scene: 'briefing',
    compact: true,
    className: 'modal-scene-banner save-hero-banner',
    kicker: 'DİPLOMATİK ARŞİV VE KAYIT DEFTERİ',
    title: opts.canSave ? 'Kayıt ve Yükleme' : 'Kayıtlı Oyunlar',
    subtitle: 'Kayıtlar bu tarayıcıda yerel olarak saklanır.',
    rightNode: closeBtn,
  });

  const dialog = h('div', { className: 'dialog save-dialog' }, [
    archiveBanner,
    feedbackEl,
    listEl,
    h('div', { className: 'save-footer' }, [footerLeft]),
  ]);

  const overlay = h('div', { className: 'overlay' }, [dialog]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) opts.onClose();
  });

  renderSlots();
  renderFooter();
  return overlay;
}
