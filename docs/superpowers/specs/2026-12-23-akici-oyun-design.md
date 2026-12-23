# Akıcı oyun: az tıklama, canlı dünya

**İstek:** "Oyunu pratik oynanabilir geliştirmelerle süsle, arayüz ve görsel animasyon vb geliştirmelerle devam et."

## Neden
Günlerin çoğu sakin geçer: oyuncu bekler, aynı iki işi (boş laboratuvar, güvenli teklif) tekrar tekrar onaylar, ülkeye bir şey yapmak için haritayla kart arasında gidip gelir. Güzel anlar (teknoloji, öncelik, ittifak) ise küçük bir bildirimle geçer.

## Yaklaşımlar
- **Daha yüksek hız düğmesi:** ucuz ama önemli an kaçar.
- **Tam otomatik vali:** az tıklama, ama oyunu oyuncudan alır.
- **Seçilen:** önemli ana kadar saran düğme, yalnız sıkıcı iki işi devralan danışman ve harita üstünde hızlı eylem. Kararlar oyuncuda kalır.

## Parçalar
1. **Sıradaki ana sar** (`N`, hız düğmelerinin yanında): günler hızlı akar; oyuncuyu ilgilendiren ilk olayda ya da 60 günde durur, önceki hıza döner ve neden durduğunu söyler. Boşluk, Esc ve düğme hemen durdurur. Pencere açılırsa sarma biter.
2. **Danışmana bırak:** Laboratuvar ve teklif kartındaki "Hep yap" düğmesi. Araştırma boşalınca önerilen teknoloji başlar; yükümlülük getirmeyen teklifler kabul edilir. Açık olanlar kartların yanında rozet olarak durur, basınca kapanır. Kayıtla saklanır; simülasyon okumaz.
3. **Hızlı eylem çarkı:** haritada sağ tık, telefonda uzun basış ya da `Q`. Ülkenin en sık altı işi ve kartı. Seçilen iş yine kazanç–bedel özetiyle açılır; tek dokunuşla savaş çıkmaz.
4. **Kutlama anları:** biten araştırma, tamamlanan öncelik, ittifak, kazanılan savaş ve zafer eşiği üstte birkaç saniyelik sahneyle gösterilir. Oyunu durdurmaz, aynı şey ayrıca bildirim olmaz.
5. **Yaşayan harita:** yollardaki noktalar yerine gemi, uçak ve tanker; mod ve sınır değişince renkler yumuşak geçer.
6. **Arayüz:** tarihin altında ay çizgisi, ülke değişince sırayla gelen güç çubukları.

## Kurallar
- Simülasyon sonucu değişmez; yeni hiçbir şey `state.rng` kullanmaz.
- Sürekli dönen arayüz canlandırması yok; "Canlandırmalar" kapalıyken ya da sistem hareketi azaltmak isterken hiçbiri oynamaz, sahne yalnız görünür ve kaybolur.
- Eski kayıtlar açılır.
