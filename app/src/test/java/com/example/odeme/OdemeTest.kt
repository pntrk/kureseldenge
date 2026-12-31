package com.example.odeme

import com.android.billingclient.api.Purchase
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class OdemeTest {
  @Test
  fun `odemesi biten alimin makbuzu yollanir`() {
    val j = JSONObject(Odeme.alimMesaji(Purchase.PurchaseState.PURCHASED, "jeton_500", "a.b\"c"))
    assertEquals("alindi", j.getString("tur"))
    assertEquals("jeton_500", j.getString("sku"))
    assertEquals("a.b\"c", j.getString("belirtec"))
  }

  @Test
  fun `bekleyen odemenin makbuzu yollanmaz`() {
    val j = JSONObject(Odeme.alimMesaji(Purchase.PurchaseState.PENDING, "jeton_500", "x"))
    assertEquals("bekliyor", j.getString("tur"))
    assertFalse(j.has("belirtec"))
  }

  @Test
  fun `fiyati bilinmeyen urun listeye girmez`() {
    val f = JSONObject(Odeme.fiyatMesaji(mapOf("jeton_500" to "₺49,99", "jeton_1200" to ""))).getJSONObject("fiyat")
    assertEquals("₺49,99", f.getString("jeton_500"))
    assertFalse(f.has("jeton_1200"))
  }
}
