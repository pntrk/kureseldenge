package com.example.bildirim

import android.Manifest
import android.app.ActivityManager
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.AtomicFile
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.example.MainActivity
import com.example.R
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * Telefon bildirimleri. Oyun her değişiklikte bir plan bırakır: saati belli hatırlatmalar telefonun kendi alarmıyla çalar,
 * sen yokken gelen saldırı ve teklifler için sunucuya birkaç saatte bir küçük bir soru sorulur.
 *
 * Alarm ve yoklama ayrı bir süreçte (`:haber`) çalışır: oyunun WebView'i arka planda kapansa da haber gelir ve oyun boşuna
 * belleğe yüklenmez. Süreçler arası kayıt bu yüzden dosyadadır; SharedPreferences öteki sürecin yazdığını görmeyebilir.
 */
object Bildirim {
  private const val TAG = "KureselBildirim"
  private const val PLAN = "bildirim-plan.json"
  private const val BILINEN = "bildirim-bilinen.json"
  private const val IS_NO = 4101
  private const val EN_COK_ALARM = 10
  private const val BASLANGIC_ALARMI = 0 // bekleme odasının planındaki tek alarmla aynı yer: başlangıç iki kez çalmaz
  private const val HABER_NO = 1
  private const val HATIRLATMA_NO = 2
  private const val YOKLAMA_ARASI = 3 * 60 * 60 * 1000L
  private const val YOKLAMA_PAYI = 60 * 60 * 1000L
  const val KANAL_SAVAS = "savas"
  const val KANAL_OYUN = "oyun"
  const val EK_METIN = "metin"
  const val EK_ACIL = "acil"

  /** Oyun ekrandayken bildirim gösterilmez. */
  fun ekrandaMi(c: Context): Boolean =
    c.getSystemService(ActivityManager::class.java).runningAppProcesses.orEmpty().any {
      it.processName == c.packageName && it.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
    }

  private fun oku(c: Context, ad: String): String? =
    try {
      AtomicFile(File(c.filesDir, ad)).readFully().toString(Charsets.UTF_8)
    } catch (e: FileNotFoundException) {
      null
    }

  private fun yaz(c: Context, ad: String, metin: String) {
    val d = AtomicFile(File(c.filesDir, ad))
    val akis = d.startWrite()
    try {
      akis.write(metin.toByteArray())
      d.finishWrite(akis)
    } catch (e: IOException) {
      d.failWrite(akis)
      Log.w(TAG, "$ad yazılamadı", e)
    }
  }

  fun plan(c: Context): JSONObject? =
    oku(c, PLAN)?.let {
      try {
        JSONObject(it)
      } catch (e: JSONException) {
        Log.w(TAG, "Plan okunamadı", e)
        null
      }
    }

  fun bilinen(c: Context): Set<String> =
    try {
      val a = JSONArray(oku(c, BILINEN) ?: "[]")
      buildSet { for (i in 0 until a.length()) add(a.getString(i)) }
    } catch (e: JSONException) {
      emptySet()
    }

  fun bilinenYaz(c: Context, b: Set<String>) = yaz(c, BILINEN, JSONArray(b).toString())

  fun planYaz(c: Context, metin: String) {
    val p =
      try {
        JSONObject(metin)
      } catch (e: JSONException) {
        Log.w(TAG, "Geçersiz plan", e)
        return
      }
    yaz(c, BILINEN, (p.optJSONArray("bilinen") ?: JSONArray()).toString())
    yaz(c, PLAN, p.toString())
    kur(c, p)
  }

  fun sil(c: Context) {
    takibiBirak(c)
    NotificationManagerCompat.from(c).cancelAll()
  }

  /** Sezon bitti ya da ülke devredildi: gösterilen son haber kalır, takip durur. */
  fun takibiBirak(c: Context) {
    for (ad in listOf(PLAN, BILINEN)) AtomicFile(File(c.filesDir, ad)).delete()
    for (i in 0 until EN_COK_ALARM) alarmSil(c, i)
    c.getSystemService(JobScheduler::class.java).cancel(IS_NO)
  }

  /** Alarmlar telefon yeniden başlayınca silinir; açılışta ve güncellemede plandan yeniden kurulur. */
  fun kur(c: Context, p: JSONObject) {
    val simdi = System.currentTimeMillis()
    val z = p.optJSONArray("zamanli")
    for (i in 0 until EN_COK_ALARM) {
      val o = z?.optJSONObject(i)
      val t = o?.optLong("t") ?: 0L
      if (o != null && t > simdi) alarmKur(c, i, t, o.optString("m"), o.optBoolean("acil")) else alarmSil(c, i)
    }
    val js = c.getSystemService(JobScheduler::class.java)
    if (p.optString("kod").isEmpty()) return js.cancel(IS_NO)
    if (js.getPendingJob(IS_NO) != null) return // yeniden kurmak süreyi baştan başlatır
    js.schedule(
      JobInfo.Builder(IS_NO, ComponentName(c, YoklamaIsi::class.java))
        .setPeriodic(YOKLAMA_ARASI, YOKLAMA_PAYI)
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
        .setPersisted(true)
        .build()
    )
  }

  fun baslangicKur(c: Context, t: Long, metin: String) = alarmKur(c, BASLANGIC_ALARMI, t, metin, acil = true)

  private fun alarmNiyeti(c: Context, i: Int) =
    Intent(c, SaatAlici::class.java).setAction("com.example.bildirim.SAAT_$i")

  private fun alarmKur(c: Context, i: Int, t: Long, metin: String, acil: Boolean) {
    val n = alarmNiyeti(c, i).putExtra(EK_METIN, metin).putExtra(EK_ACIL, acil)
    val p = PendingIntent.getBroadcast(c, i, n, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    c.getSystemService(AlarmManager::class.java).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, p)
  }

  private fun alarmSil(c: Context, i: Int) {
    val p =
      PendingIntent.getBroadcast(c, i, alarmNiyeti(c, i), PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE)
        ?: return
    c.getSystemService(AlarmManager::class.java).cancel(p)
    p.cancel()
  }

  fun izinVar(c: Context): Boolean =
    NotificationManagerCompat.from(c).areNotificationsEnabled() &&
      (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
        ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)

  private fun kanallar(c: Context, p: JSONObject?) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val m = p?.optJSONObject("m")
    val app = c.getString(R.string.app_name)
    c.getSystemService(NotificationManager::class.java)
      .createNotificationChannels(
        listOf(
          NotificationChannel(KANAL_SAVAS, m?.optString("kanalSavas").orEmpty().ifEmpty { app }, NotificationManager.IMPORTANCE_HIGH),
          NotificationChannel(KANAL_OYUN, m?.optString("kanalOyun").orEmpty().ifEmpty { app }, NotificationManager.IMPORTANCE_DEFAULT),
        )
      )
  }

  fun haberGoster(c: Context, satirlar: List<String>, acil: Boolean) = goster(c, HABER_NO, satirlar, acil)

  fun hatirlat(c: Context, metin: String, acil: Boolean) {
    // Başlangıç alarmla söylendiyse sonraki yoklama yinelemez
    if (plan(c)?.optBoolean("bekliyor") == true) bilinenYaz(c, bilinen(c) + "basladi")
    goster(c, HATIRLATMA_NO, listOf(metin), acil)
  }

  private fun goster(c: Context, no: Int, satirlar: List<String>, acil: Boolean) {
    if (satirlar.isEmpty() || !izinVar(c) || ekrandaMi(c)) return
    val p = plan(c)
    kanallar(c, p)
    val ac =
      PendingIntent.getActivity(
        c,
        0,
        Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    val baslik = p?.optString("baslik").orEmpty().ifEmpty { c.getString(R.string.app_name) }
    val b =
      NotificationCompat.Builder(c, if (acil) KANAL_SAVAS else KANAL_OYUN)
        .setSmallIcon(R.drawable.ic_bildirim)
        .setColor(0xFF4FD1C5.toInt())
        .setContentTitle(baslik)
        .setContentText(satirlar.first())
        .setStyle(NotificationCompat.BigTextStyle().bigText(satirlar.take(5).joinToString("\n")))
        .setPriority(if (acil) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
        .setContentIntent(ac)
        .setAutoCancel(true)
        .build()
    try {
      NotificationManagerCompat.from(c).notify(no, b)
    } catch (e: SecurityException) {
      Log.w(TAG, "Bildirim izni yok", e)
    }
  }

  fun ekranaGeldi(c: Context) = NotificationManagerCompat.from(c).cancelAll()
}
