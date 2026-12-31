package com.example.bildirim

import android.app.AlarmManager
import android.app.job.JobScheduler
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class BildirimAlarmTest {
  private val c = ApplicationProvider.getApplicationContext<Context>()
  private val alarmlar
    get() = shadowOf(c.getSystemService(AlarmManager::class.java)).scheduledAlarms

  private fun plan(n: Int): String {
    val t = System.currentTimeMillis() + 3_600_000
    val z = (1..n).joinToString(",") { """{"t":${t + it},"m":"h$it","acil":true}""" }
    return """{"kod":"k","m":{},"bilinen":["s:DEU"],"zamanli":[$z]}"""
  }

  @Test
  fun `yeni plan eski alarmlari kaldirir`() {
    Bildirim.planYaz(c, plan(3))
    assertEquals(3, alarmlar.size)
    Bildirim.planYaz(c, plan(1))
    assertEquals(1, alarmlar.size)
    assertEquals(setOf("s:DEU"), Bildirim.bilinen(c))
  }

  @Test
  fun `hesap silinince ne alarm ne yoklama kalir`() {
    Bildirim.planYaz(c, plan(2))
    assertEquals(1, c.getSystemService(JobScheduler::class.java).allPendingJobs.size)
    Bildirim.sil(c)
    assertEquals(0, alarmlar.size)
    assertEquals(0, c.getSystemService(JobScheduler::class.java).allPendingJobs.size)
    assertNull(Bildirim.plan(c))
  }
}
