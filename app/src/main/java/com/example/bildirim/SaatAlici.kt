package com.example.bildirim

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Saati gelen hatırlatmayı gösterir; telefon açılınca ve oyun güncellenince alarmları yeniden kurar. */
class SaatAlici : BroadcastReceiver() {
  override fun onReceive(c: Context, i: Intent) {
    when (i.action) {
      Intent.ACTION_BOOT_COMPLETED,
      Intent.ACTION_MY_PACKAGE_REPLACED -> Bildirim.plan(c)?.let { Bildirim.kur(c, it) }
      else -> i.getStringExtra(Bildirim.EK_METIN)?.let { Bildirim.hatirlat(c, it, i.getBooleanExtra(Bildirim.EK_ACIL, false)) }
    }
  }
}
