import { h } from './dom';

export function createSourcesScreen(onClose: () => void): HTMLElement {
  const close = h('button', { className: 'btn-subtle', text: 'Kapat' });
  close.addEventListener('click', onClose);
  const overlay = h('div', { className: 'overlay' }, [
    h('div', { className: 'dialog' }, [
      h('div', { className: 'dialog-head' }, [
        h('div', {}, [h('h2', { text: 'Veri Kaynakları' }), h('p', { className: 'hint', text: 'Küresel Denge açık veri altyapısı' })]),
        close,
      ]),
      h('ul', { className: 'clean-list' }, [
        h('li', { text: 'Nüfus, GSYİH, işsizlik, askeri harcama, silahlı kuvvetler ve borç verileri: Dünya Bankası Açık Verisi (CC BY 4.0).' }),
        h('li', { text: 'Nükleer başlık sayıları: SIPRI Yıllığı 2025 (Ocak 2025, yaklaşık değerler).' }),
        h('li', { text: 'Ocak 2025 ilişkileri, ittifaklar, yaptırımlar, istikrar ve karakterler: kamuya açık antlaşma ve yaptırım kayıtlarından oyun için derlendi; tutumlar yaklaşık puanlardır.' }),
        h('li', { text: 'Ülke sınırları: Natural Earth (kamu malı), world-atlas paketi aracılığıyla.' }),
        h('li', { text: 'Bayraklar: flag-icons, Panayiotis Lipiridis (MIT).' }),
        h('li', { text: 'Türkçe ülke adları: i18n-iso-countries (MIT).' }),
      ]),
      h('p', { className: 'hint', text: 'Başlangıç verileri en son yayımlanan yıllardandır; oyun içindeki değerler simülasyonla değişir. Haritadaki sınırlar siyasi bir görüş bildirmez.' }),
    ]),
  ]);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) onClose();
  });
  return overlay;
}
