package com.example.bildirim

import android.app.job.JobParameters
import android.app.job.JobService
import android.util.Log
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.Calendar
import org.json.JSONException
import org.json.JSONObject

/** Birkaç saatte bir çalışır: tek istek, birkaç yüz bayt. Oyun ekrandayken sormaz, çünkü oyun zaten eşitlenir. */
class YoklamaIsi : JobService() {
  @Volatile private var calisan: Thread? = null

  override fun onStartJob(params: JobParameters): Boolean {
    val plan = Bildirim.plan(this)
    if (plan == null || plan.optString("kod").isEmpty() || Bildirim.ekrandaMi(this)) return false
    calisan =
      Thread {
          try {
            yokla(plan)
          } catch (e: IOException) {
            Log.i(TAG, "Yoklama yapılamadı: ${e.message}")
          } catch (e: JSONException) {
            Log.w(TAG, "Beklenmeyen yanıt", e)
          }
          jobFinished(params, false) // başarısız yoklama bir sonraki sıraya kalır, yeniden denemek pil harcar
        }
        .apply { start() }
    return true
  }

  override fun onStopJob(params: JobParameters): Boolean {
    calisan?.interrupt()
    return false
  }

  private fun yokla(plan: JSONObject) {
    val ham = sor(plan)
    if (Bildirim.ekrandaMi(this)) return
    val simdi = System.currentTimeMillis()
    val saat = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
    val r = HaberKarar.karar(plan, ham, Bildirim.bilinen(this), saat, simdi)
    r.baslangic?.let { Bildirim.baslangicKur(this, it, plan.optJSONObject("m")?.optString("basladi").orEmpty()) }
    Bildirim.haberGoster(this, r.satirlar, r.acil)
    if (r.bitti) Bildirim.takibiBirak(this) else Bildirim.bilinenYaz(this, r.bilinen)
  }

  private fun sor(plan: JSONObject): JSONObject? {
    val url = URL(plan.getString("url") + "/rest/v1/rpc/cv_haber")
    if (url.protocol != "https") throw IOException("https değil")
    val b = url.openConnection() as HttpURLConnection
    try {
      b.requestMethod = "POST"
      b.connectTimeout = 10_000
      b.readTimeout = 10_000
      b.doOutput = true
      b.setRequestProperty("apikey", plan.getString("anahtar"))
      b.setRequestProperty("Content-Type", "application/json")
      val govde = JSONObject().put("p_kod", plan.getString("kod")).put("p_adim", plan.optInt("adim"))
      b.outputStream.use { it.write(govde.toString().toByteArray()) }
      if (b.responseCode != 200) throw IOException("yanıt ${b.responseCode}")
      val metin = b.inputStream.bufferedReader().use { it.readText() }.trim()
      return if (metin == "null" || metin.isEmpty()) null else JSONObject(metin)
    } finally {
      b.disconnect()
    }
  }

  private companion object {
    const val TAG = "KureselBildirim"
  }
}
