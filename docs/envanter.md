# Kuvvetler ekranı

Ordu › Kuvvetler, bir birliğin siparişten emekliliğe yolunu tek ekranda gösterir. Eski Envanter ve Geliştir sekmeleri burada birleşti: üstte beş durak, altında beş kuvvet tek satır olarak durur, dokunulan açılır ve aynı anda yalnız biri açık kalır. Ordular sekmesi de aynı düzendedir. Panele yeni bilgi eklerken kapalı satırı uzatma, açılan karta koy. Sayılar `src/motor/hat.ts` dosyasından, çizim `src/harita/envanterUi.js` dosyasından gelir.

- **Üretim:** biten sipariş yedeğe katılır, orduya oyuncu ya da komutan bakanı dağıtır.
- **Yeni nesil:** program bitince model üretime açılır; eldekilerin yerine geçmez. Kasa yetmezse program durur.
- **Yenileme:** modelin bütün yenilenmemiş araçları 60 saatte yenilenir, bu sırada görevde kalır.
- **Yıpranma ve onarım:** parça gelmezse hazırlık düşer (en az %60). Bağ düzelince kendiliğinden toparlar; `araconar` hamlesi bedel karşılığı bir günde %100 yapar. Savaştaki olağan onarım, 1,6 katına çıkan bakımın içindedir.
- **Emeklilik:** kendiliğinden olmaz. `terhis` hamlesi %10, %50 ya da hepsini ayırır; yenilenmişler en sona kalır, savaşta kapalıdır.
- Sınama: `araclar/denge/hat_dene.mjs`.
