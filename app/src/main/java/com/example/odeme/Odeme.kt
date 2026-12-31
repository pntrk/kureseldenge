package com.example.odeme

import android.app.Activity
import android.content.Context
import android.util.Log
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import org.json.JSONObject

private const val TAG = "KureselOdeme"

/**
 * Google Play ödeme ekranı ile oyun sayfası arasındaki köprü. Jeton burada verilmez ve satın alma burada tüketilmez:
 * makbuz sayfaya, oradan sunucuya gider; sunucu Google'a doğrulatıp jetonu yazar ve satın almayı tüketir.
 */
class Odeme(context: Context, private val haber: (String) -> Unit) {
  private val urunler = mutableMapOf<String, ProductDetails>()
  private var bagli = false
  private val bekleyenIs = mutableListOf<(Boolean) -> Unit>()

  private val client: BillingClient =
    BillingClient.newBuilder(context.applicationContext)
      .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
      .enableAutoServiceReconnection()
      .setListener { sonuc, satinAlmalar ->
        when (sonuc.responseCode) {
          BillingClient.BillingResponseCode.OK -> satinAlmalar?.forEach(::bildir)
          BillingClient.BillingResponseCode.USER_CANCELED -> haber(mesaj("vazgecti"))
          // Önceki alım tüketilmeden kalmış: makbuzu yeniden yollanır
          BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> bekleyenleriYolla()
          else -> hata("satın alma", sonuc)
        }
      }
      .build()

  private fun baglan(is_: (Boolean) -> Unit) {
    if (bagli) return is_(true)
    bekleyenIs += is_
    if (bekleyenIs.size > 1) return
    client.startConnection(
      object : BillingClientStateListener {
        override fun onBillingSetupFinished(sonuc: BillingResult) {
          bagli = sonuc.responseCode == BillingClient.BillingResponseCode.OK
          if (!bagli) Log.w(TAG, "bağlanamadı ${sonuc.responseCode} ${sonuc.debugMessage}")
          val isler = bekleyenIs.toList()
          bekleyenIs.clear()
          isler.forEach { it(bagli) }
        }

        // Bağlantıyı kitaplık kendisi yeniler
        override fun onBillingServiceDisconnected() = Unit
      }
    )
  }

  /** Ürünlerin bu ülkedeki fiyatı. Bulunamayan ürün yanıtta yer almaz. */
  fun fiyatlar(skular: List<String>) = baglan { tamam ->
    if (!tamam) return@baglan haber(fiyatMesaji(emptyMap()))
    val sorgu =
      skular.map {
        QueryProductDetailsParams.Product.newBuilder()
          .setProductId(it)
          .setProductType(BillingClient.ProductType.INAPP)
          .build()
      }
    client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(sorgu).build()) { _, yanit ->
      yanit.productDetailsList.forEach { urunler[it.productId] = it }
      haber(fiyatMesaji(yanit.productDetailsList.associate { it.productId to (teklif(it)?.formattedPrice ?: "") }))
    }
  }

  /** [hesap]: oyuncu kimliğinin özeti. Sunucu makbuzu yalnız bu hesaba işler. */
  fun al(activity: Activity, sku: String, hesap: String) = baglan { tamam ->
    val urun = urunler[sku]
    if (!tamam || urun == null) return@baglan haber(mesaj("hata"))
    val secim = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(urun)
    teklif(urun)?.offerToken?.let(secim::setOfferToken)
    val akis =
      BillingFlowParams.newBuilder()
        .setProductDetailsParamsList(listOf(secim.build()))
        .setObfuscatedAccountId(hesap)
        .build()
    val sonuc = client.launchBillingFlow(activity, akis)
    if (sonuc.responseCode != BillingClient.BillingResponseCode.OK) hata("ekran", sonuc)
  }

  /** Yarım kalan ya da sonradan onaylanan alımlar: uygulama açılınca ve mağazaya girince sorulur. */
  fun bekleyenleriYolla() = baglan { tamam ->
    if (!tamam) return@baglan
    client.queryPurchasesAsync(
      QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()
    ) { _, liste -> liste.forEach(::bildir) }
  }

  fun kapat() = client.endConnection()

  private fun teklif(urun: ProductDetails) = urun.oneTimePurchaseOfferDetailsList?.firstOrNull() ?: urun.oneTimePurchaseOfferDetails

  private fun bildir(p: Purchase) =
    haber(alimMesaji(p.purchaseState, p.products.firstOrNull().orEmpty(), p.purchaseToken))

  private fun hata(yer: String, sonuc: BillingResult) {
    Log.w(TAG, "$yer ${sonuc.responseCode} ${sonuc.debugMessage}")
    haber(mesaj("hata"))
  }

  companion object {
    fun mesaj(tur: String): String = JSONObject().put("tur", tur).toString()

    fun fiyatMesaji(fiyat: Map<String, String>): String =
      JSONObject().put("tur", "fiyat").put("fiyat", JSONObject(fiyat.filterValues { it.isNotEmpty() })).toString()

    /** Yalnız ödemesi bitmiş alımın makbuzu yollanır; bekleyen ödeme jeton vermez. */
    fun alimMesaji(durum: Int, sku: String, belirtec: String): String =
      if (durum == Purchase.PurchaseState.PURCHASED)
        JSONObject().put("tur", "alindi").put("sku", sku).put("belirtec", belirtec).toString()
      else mesaj("bekliyor")
  }
}
