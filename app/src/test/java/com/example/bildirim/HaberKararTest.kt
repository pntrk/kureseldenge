package com.example.bildirim

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class HaberKararTest {
  private fun plan(ek: String = "") =
    JSONObject(
      """{"adim":10,"adlar":{"DEU":"Almanya","GRC":"Yunanistan"},"m":{"savas":"{u} savaşta","ilan":"{u} ilan etti","yiginak":"{u} {n} saat","teklif":"{u} teklif","baris":"{u} barış","basladi":"Başladı","bitti":"{n}. bitti","bittiYok":"Bitti","devraldi":"Devraldı"}$ek}"""
    )

  private fun yanit(haber: String = "{}", hamle: String = "[]", ek: String = "") =
    JSONObject("""{"durum":"suruyor","adim":12,"yer":3,"haber":$haber,"hamle":$hamle$ek}""")

  private fun karar(p: JSONObject, y: JSONObject?, b: Set<String> = emptySet(), saat: Int = 12) = HaberKarar.karar(p, y, b, saat, 1_000L)

  @Test
  fun `yeni savas bir kez haber verilir`() {
    val y = yanit("""{"s":["DEU"],"y":[],"t":[]}""")
    val r = karar(plan(), y)
    assertEquals(listOf("Almanya savaşta"), r.satirlar)
    assertTrue(r.acil)
    assertTrue(karar(plan(), y, r.bilinen).satirlar.isEmpty())
  }

  @Test
  fun `ilan edilen savas yiginakla iki kez soylenmez`() {
    val r = karar(plan(), yanit("""{"s":[],"y":[["DEU",20],["GRC",18],["GRC",11]],"t":[]}""", """[[1,"DEU","savasAc"]]"""))
    assertEquals(listOf("Almanya ilan etti", "Yunanistan 6 saat"), r.satirlar)
  }

  @Test
  fun `gece teklif sabaha kalir saldiri kalmaz`() {
    val teklif = yanit("""{"s":[],"y":[],"t":[["p1","GRC"]]}""")
    val gece = karar(plan(), teklif, saat = 2)
    assertTrue(gece.satirlar.isEmpty())
    assertEquals(listOf("Yunanistan teklif"), karar(plan(), teklif, gece.bilinen, 9).satirlar)
    assertEquals(2, karar(plan(), yanit("""{"s":["DEU"],"y":[],"t":[["p1","GRC"]]}"""), saat = 2).satirlar.size)
    assertEquals(1, karar(plan(""","gece":false"""), teklif, saat = 2).satirlar.size)
  }

  @Test
  fun `teklif bildirimi kapatilabilir`() {
    val y = yanit("""{"s":[],"y":[],"t":[["p1","GRC"]]}""", """[[1,"DEU","anlas"],[2,"DEU","barisIste"]]""")
    assertEquals(listOf("Almanya barış"), karar(plan(""","teklif":false"""), y).satirlar)
  }

  @Test
  fun `bekleyen sezonun baslangici kurulur ve baslayinca soylenir`() {
    val p = plan(""","bekliyor":true""")
    assertEquals(5_000L, karar(p, JSONObject("""{"durum":"bekliyor","basla":5}""")).baslangic)
    assertEquals(null, karar(p, JSONObject("""{"durum":"bekliyor","basla":null}""")).baslangic)
    val r = karar(p, yanit("null"))
    assertEquals(listOf("Başladı"), r.satirlar)
    assertFalse(r.bitti)
  }

  @Test
  fun `sezon bitince ve ulke devredilince takip durur`() {
    val bitti = karar(plan(), yanit().put("durum", "bitti"))
    assertEquals(listOf("3. bitti"), bitti.satirlar)
    assertTrue(bitti.bitti)
    val yok = karar(plan(), null)
    assertEquals(listOf("Devraldı"), yok.satirlar)
    assertTrue(yok.bitti)
  }
}
