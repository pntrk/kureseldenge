import { h } from './dom';

export function createSourcesScreen(onClose: () => void): HTMLElement {
  const close = h('button', { text: 'Kapat' });
  close.addEventListener('click', onClose);
  return h('div', { className: 'overlay' }, [
    h('div', { className: 'dialog' }, [
      h('h2', { text: 'Kaynaklar' }),
      h('ul', {}, [
        h('li', { text: 'Nüfus, GSYİH, işsizlik, askeri harcama, silahlı kuvvetler ve borç verileri: Dünya Bankası Açık Verisi (CC BY 4.0).' }),
        h('li', { text: 'Ülke sınırları: Natural Earth (kamu malı), world-atlas paketi aracılığıyla.' }),
        h('li', { text: 'Türkçe ülke adları: i18n-iso-countries (MIT).' }),
      ]),
      h('p', { className: 'hint', text: 'Başlangıç verileri en son yayımlanan yıllardandır; oyun içindeki değerler simülasyonla değişir. Haritadaki sınırlar siyasi bir görüş bildirmez.' }),
      close,
    ]),
  ]);
}
