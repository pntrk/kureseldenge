Panel resimleri (`public/birim/*.webp`) oyundaki 3B modellerden üretilir.

    vite build -c araclar/gorsel/vite.config.mjs      # araclar/gorsel/cikti/
    node araclar/gorsel/cek.mjs                       # public/birim/*.webp

`resim.js` içindeki `L` listesine yeni ad eklenince aynı iki komutla resmi de üretilir.

Pencere sahneleri (`public/sahne/*.webp`) aynı iki komutla, `NE=sahne` ortam değişkeniyle üretilir. `AD=deprem,grev` yalnız o sahneleri çizer.
