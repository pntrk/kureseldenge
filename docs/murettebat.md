# Piyadenin ağırlığı ve mürettebat (sürüm 10)

- **Piyade:** asker başına güç 1 yerine 0,6; bedeli de aynı oranda ucuzladı (0,9 → 0,65). Başlangıç ordusunda payı %49'dan %36'ya indi, tank, uçak, gemi ve İHA'nınki arttı. Piyadenin tanka, helikoptere ve İHA'ya etkisi azaldı; tank, uçak, helikopter ve İHA'nın piyadeye etkisi arttı (`arsenal.ts`, `EFFECT`). İHA sisteminin personeli 18'den 30'a çıktı.
- **Mürettebat kuralı:** tank, uçak, gemi ve İHA toplamı piyadenin onda birini geçemez (`units.ts`, `CREW_SHARE`). Yoldaki araç siparişi yer tutar, yoldaki piyade sayılmaz. Üretim ve silah alımı sınırda durur, araçların mürettebatı terhis edilemez.
- **Piyade erirse:** sınırı aşan araçlar savaşmaz; kolun gücü mürettebatı olan pay kadardır (`crewed`, `branchMult` içinde). Piyade gelince güç geri döner.
- Kural bütün ülkeler için geçerlidir. Başlangıçta oran %2,2'dir; sınır piyadesi eriyen ya da çok az piyadeyle araç biriktiren orduyu bağlar.
- Sınama: `node araclar/denge/murettebat_dene.mjs TUR 1`, `node araclar/denge/karne_dene.mjs`.
