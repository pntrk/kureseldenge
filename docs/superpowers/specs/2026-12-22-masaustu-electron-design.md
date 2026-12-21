# Küresel Denge — Steam masaüstü kabuğu, Faz 1 (tasarım)

*Tarih: 2026-12-22. Durum: kullanıcı yaklaşımı (Electron) ve Faz 1 kapsamını onayladı.*

## Amaç ve neden

Oyun Steam'de satılan bir masaüstü strateji oyunu olacak. Bugün tarayıcıda çalışan bir web uygulaması:
kayıtlar `localStorage`'da, yazı tipleri Google'dan geliyor, ayar menüsü yok, Steam entegrasyonu yok.
Faz 1, oyunu Steam'e yüklenebilir, çevrimdışı çalışan, ayarları ve diskte kayıtları olan bir Windows
uygulamasına çevirir.

## Hedefler

- **Electron kabuğu:** Windows x64; oyun `app://` özel protokolünden yüklenir (dosya yolu sorunları olmadan).
  Pencere en az 1280×720, boyut/konum hatırlanır.
- **Çevrimdışı:** çalışma anında hiçbir ağ isteği yok; yazı tipleri pakete gömülü.
- **Diske kayıt:** mevcut 4 yuva (otomatik + 3) kullanıcı veri klasöründe JSON dosyaları olarak; Steam
  Bulut'un Auto-Cloud özelliğiyle eşitlenebilir.
- **Ayarlar menüsü:** tam ekran, arayüz ölçeği (%75–150), ses seviyesi, sessiz; kalıcı. Esc ile açılır,
  F11 tam ekran. Masaüstünde "Oyundan çık".
- **Steamworks:** başarımlar (6 başlangıç başarımı), Steam arayüzü (overlay), Steam çalışmıyorsa oyun
  sorunsuz açılır.
- **Paketleme:** Steam deposu için klasör çıktısı ve doğrudan deneme için Windows kurulum dosyası.
- **Web sürümü bozulmaz:** köprü yoksa (tarayıcı, AI Studio) `localStorage` ile çalışmaya devam eder.

## Hedef dışı (sonraki fazlar)

Yerelleştirme/İngilizce, öğretici, Linux/macOS yapıları, kod imzalama sertifikası, denetleyici (Steam
Input) desteği, mağaza sayfası, otomatik güncelleme (Steam yapar).

## Anti-hedefler

- Güvenlik gevşetmek: Node'un oyun koduna açılması (nodeIntegration), sınırsız dosya erişimi.
- Bozuk kayıt ya da Steam'in olmaması yüzünden açılmayan oyun.
- Web/AI Studio sürümünün kırılması.

## Yaklaşımlar

| Yaklaşım | Artı | Eksi |
|---|---|---|
| **Electron + steamworks.js** (seçilen) | Olgun Steam entegrasyonu, Steam Deck'te sorunsuz, mevcut kod neredeyse aynen çalışır | Kurulum ~150 MB |
| Tauri + Rust Steam eklentisi | Kurulum ~10 MB | Steam entegrasyonu olgun değil, Rust gerekir |

## Kararlar (benim; uygulayıcıya bırakılmayanlar)

- Oyun kodu ile Electron arasındaki köprü (`window.desktop`) senkron IPC kullanır; mevcut senkron kayıt
  API'si değişmez. Bağlam yalıtımı açık, sandbox açık, Node erişimi kapalı.
- Dosya adları yalnızca `[a-z0-9_-]+.json`; yol geçişi (`..`) reddedilir. Yazma önce geçici dosyaya, sonra
  yeniden adlandırmayla (yarım kalan yazma eski kaydı bozmaz).
- Arayüz ölçeği Electron'un sayfa yakınlaştırmasıyla uygulanır (harita tıklamaları doğru kalır).
- Steam uygulama kimliği `steam_appid.txt`'den; geliştirmede Valve'ın test kimliği 480.
- Başarımlar: İlk Anlaşma, İlk İlhak, Yerli Savunma Sanayii, On Yıl, İlk 10 Ekonomi, Barışçı.
- Otomatik duman testi: `KD_SMOKE=1` ile Electron sayfayı yükler, köprüyü ve kayıt yazma/okumayı dener,
  ağ isteği sayar, sonucu yazıp çıkar.

## Kabul ölçütleri

- `npm run desktop:smoke` geliştirme ve paketlenmiş uygulamada 0 ile çıkar (köprü var, kayıt gidiş-dönüş
  çalışır, başlangıç ekranı yüklenir, `app:` dışı ağ isteği 0).
- `npm run desktop:dist` → `release/win-unpacked/KureselDenge.exe` ve kurulum dosyası.
- Tüm vitest testleri ve web derlemesi geçer.
