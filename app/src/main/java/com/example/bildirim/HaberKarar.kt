package com.example.bildirim

import org.json.JSONArray
import org.json.JSONObject

/**
 * Sunucudan gelen küçük haberi, oyuncunun son bıraktığı durumla karşılaştırır. Bütün metinler oyunun kendi dilinde plandan
 * gelir; burada yalnız neyin yeni olduğuna karar verilir.
 */
object HaberKarar {
  data class Sonuc(
    val satirlar: List<String>,
    val bilinen: Set<String>,
    val acil: Boolean,
    val bitti: Boolean,
    val baslangic: Long?,
  )

  fun geceMi(saat: Int): Boolean = saat >= 23 || saat < 8

  /** [yanit] null: koltuk artık oyuncunun değil (iki gün girilmedi ya da ayrıldı). */
  fun karar(plan: JSONObject, yanit: JSONObject?, bilinen: Set<String>, saat: Int, simdi: Long): Sonuc {
    val metin = plan.optJSONObject("m") ?: JSONObject()
    val adlar = plan.optJSONObject("adlar") ?: JSONObject()
    if (yanit == null) return Sonuc(listOfNotNull(metin.yaz("devraldi")), bilinen, acil = false, bitti = true, baslangic = null)

    val durum = yanit.optString("durum")
    if (durum == "bitti") {
      val yer = yanit.optInt("yer", 0)
      val satir = if (yer > 0) metin.yaz("bitti", n = yer) else metin.yaz("bittiYok")
      return Sonuc(listOfNotNull(satir), bilinen, acil = false, bitti = true, baslangic = null)
    }
    if (durum == "bekliyor") {
      val basla = yanit.optLong("basla", 0L) * 1000
      return Sonuc(emptyList(), bilinen, acil = false, bitti = false, baslangic = basla.takeIf { it > simdi })
    }

    val yeni = LinkedHashSet<String>()
    val acilSatir = ArrayList<String>()
    val sakinSatir = ArrayList<String>()
    fun ekle(anahtar: String, acil: Boolean, satir: String?) {
      if (satir == null || anahtar in bilinen || !yeni.add(anahtar)) return
      (if (acil) acilSatir else sakinSatir).add(satir)
    }
    fun ad(kod: String) = adlar.optString(kod, kod)

    if (plan.optBoolean("bekliyor")) ekle("basladi", true, metin.yaz("basladi"))
    val haber = yanit.optJSONObject("haber") ?: JSONObject()
    val adim = yanit.optInt("adim")
    haber.optJSONArray("s").herBiri { ekle("s:$it", true, metin.yaz("savas", ad(it.toString()))) }
    yanit.optJSONArray("hamle").herBiri {
      val h = it as? JSONArray ?: return@herBiri
      val kim = h.optString(1)
      when (h.optString(2)) {
        "savasAc" -> if ("s:$kim" !in yeni) ekle("y:$kim", true, metin.yaz("ilan", ad(kim)))
        "baris", "barisIste" -> ekle("b:$kim", false, metin.yaz("baris", ad(kim)))
        "anlas", "davet" -> if (plan.optBoolean("teklif", true)) ekle("t:$kim", false, metin.yaz("teklif", ad(kim)))
      }
    }
    haber.optJSONArray("y").herBiri {
      val y = it as? JSONArray ?: return@herBiri
      val kim = y.optString(0)
      val kalan = y.optInt(1) - adim
      if (kalan > 0 && "s:$kim" !in yeni) ekle("y:$kim", true, metin.yaz("yiginak", ad(kim), kalan))
    }
    if (plan.optBoolean("teklif", true)) {
      haber.optJSONArray("t").herBiri {
        val t = it as? JSONArray ?: return@herBiri
        ekle("t:${t.optString(1)}", false, metin.yaz("teklif", ad(t.optString(1))))
      }
    }

    // Gece yalnız saldırı haberi verilir; ötekiler sabahki ilk yoklamada yeniden görülür
    val sessiz = plan.optBoolean("gece", true) && geceMi(saat)
    if (sessiz && acilSatir.isEmpty()) return Sonuc(emptyList(), bilinen, acil = false, bitti = false, baslangic = null)
    return Sonuc(acilSatir + sakinSatir, bilinen + yeni, acilSatir.isNotEmpty(), bitti = false, baslangic = null)
  }

  private fun JSONObject.yaz(ad: String, ulke: String = "", n: Int = 0): String? =
    optString(ad).takeIf { it.isNotEmpty() }?.replace("{u}", ulke)?.replace("{n}", n.toString())

  private inline fun JSONArray?.herBiri(f: (Any) -> Unit) {
    if (this != null) for (i in 0 until length()) if (!isNull(i)) f(get(i))
  }
}
