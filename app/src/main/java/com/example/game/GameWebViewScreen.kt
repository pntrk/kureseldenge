package com.example.game

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Public
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.core.content.ContextCompat
import com.example.bildirim.Bildirim
import com.example.odeme.Odeme
import org.json.JSONObject
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.webkit.WebViewAssetLoader
import com.example.R
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private const val TAG = "KureselDengeWeb"
private const val ASSET_HOST = "appassets.androidplatform.net"
private const val GAME_ENTRY_URL = "https://$ASSET_HOST/assets/www/index.html"

private const val BACK_DISMISS_SCRIPT =
  """
  (function() {
    var soru = document.getElementById('soru');
    var soruOpen = soru && soru.classList.contains('on');
    var ayarlar = document.getElementById('ayarlar');
    var ayarOpen = ayarlar && ayarlar.classList.contains('on');
    var panel = document.getElementById('panel');
    var panelOpen = panel && panel.classList.contains('on');
    var inSelection = document.body && (document.body.classList.contains('secim') || document.body.classList.contains('komuta'));
    var cleanMap = document.body && document.body.classList.contains('temiz-harita');
    var katMenu = document.getElementById('haritaMenu');
    var katOpen = katMenu && !katMenu.hidden;
    var uyariBar = document.getElementById('uyariBar');
    var uyariOpen = uyariBar && !uyariBar.hidden;
    var basla = document.getElementById('basla');
    var ulkeSeciyor = basla && basla.classList.contains('on') && !basla.classList.contains('ana');
    var karne = document.getElementById('karne');
    var karneOpen = karne && karne.classList.contains('on');
    var hizliMenu = document.getElementById('hizliMenu');
    var hizliOpen = hizliMenu && !hizliMenu.hidden;
    if (karneOpen || hizliOpen || ulkeSeciyor || soruOpen || ayarOpen || panelOpen || inSelection || cleanMap || katOpen || uyariOpen) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      return true;
    }
    return false;
  })();
  """

/** Ayarlar > Kayıt bölümünün yedek dosyası işleri: WebView indirme ve dosya seçme penceresini kendisi açamaz. */
private class BackupFiles {
  var pendingText: String? = null
  var pendingChooser: ValueCallback<Array<Uri>>? = null
  var askWhereToSave: (String) -> Unit = {}
  var askWhatToOpen: () -> Unit = {}
  var askNotifications: () -> Unit = {}

  fun answerChooser(uri: Uri?) {
    pendingChooser?.onReceiveValue(if (uri != null) arrayOf(uri) else null)
    pendingChooser = null
  }
}

private class BackupBridge(private val view: WebView, private val files: BackupFiles, private val odeme: Odeme) {
  /** Oyun sayfası çağırır; sonuç `__kureselYedek` ile geri bildirilir. */
  @JavascriptInterface
  fun yedekYaz(name: String, text: String) {
    view.post {
      files.pendingText = text
      files.askWhereToSave(name)
    }
  }

  @JavascriptInterface fun bildirimAcik(): Boolean = Bildirim.izinVar(view.context)

  /** İzni sorar; sonuç `__kureselBildirim` ile bildirilir. */
  @JavascriptInterface
  fun bildirimIste() {
    view.post { files.askNotifications() }
  }

  @JavascriptInterface fun bildirimPlan(plan: String) = Bildirim.planYaz(view.context.applicationContext, plan)

  @JavascriptInterface fun bildirimSil() = Bildirim.sil(view.context.applicationContext)

  /** Virgülle ayrılmış ürünler; yanıt ve satın alma sonucu `__kureselOdeme` ile bildirilir. */
  @JavascriptInterface
  fun odemeUrunler(skular: String) {
    view.post { odeme.fiyatlar(skular.split(',').filter(String::isNotBlank)) }
  }

  @JavascriptInterface
  fun odemeAl(sku: String, hesap: String) {
    view.post { (view.context as? Activity)?.let { odeme.al(it, sku, hesap) } }
  }

  @JavascriptInterface
  fun odemeBekleyen() {
    view.post { odeme.bekleyenleriYolla() }
  }
}

private fun notificationSettingsIntent(context: Context): Intent =
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
    Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
  } else {
    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))
  }

@Composable
fun GameWebViewScreen(
  modifier: Modifier = Modifier,
  viewModel: GameHostViewModel = viewModel(),
) {
  val state by viewModel.state.collectAsStateWithLifecycle()
  val context = LocalContext.current
  val lifecycleOwner = LocalLifecycleOwner.current
  var webViewRef by remember { mutableStateOf<WebView?>(null) }
  val scope = rememberCoroutineScope()
  val backupFiles = remember { BackupFiles() }
  val saveBackup =
    rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
      val text = backupFiles.pendingText
      backupFiles.pendingText = null
      scope.launch {
        val saved = uri != null && text != null && writeBackup(context, uri, text)
        webViewRef?.evaluateJavascript(
          "window.__kureselYedek && window.__kureselYedek($saved);",
          null,
        )
      }
    }
  val notificationAnswer = {
    webViewRef?.evaluateJavascript(
      "window.__kureselBildirim && window.__kureselBildirim(${Bildirim.izinVar(context)});",
      null,
    )
  }
  val openNotificationSettings =
    rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { notificationAnswer() }
  val requestNotifications =
    rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
      // Android izni ikinci retten sonra sormaz; o zaman uygulamanın bildirim ayarı açılır
      val canAskAgain =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
          (context as? Activity)?.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS) == true
      if (granted || canAskAgain) notificationAnswer()
      else openNotificationSettings.launch(notificationSettingsIntent(context))
    }
  backupFiles.askNotifications = {
    when {
      Bildirim.izinVar(context) -> notificationAnswer()
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED ->
        requestNotifications.launch(Manifest.permission.POST_NOTIFICATIONS)
      else -> openNotificationSettings.launch(notificationSettingsIntent(context))
    }
  }
  val openBackup =
    rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
      backupFiles.answerChooser(uri)
    }
  backupFiles.askWhereToSave = { name ->
    try {
      saveBackup.launch(name)
    } catch (e: ActivityNotFoundException) {
      Log.w(TAG, "No app can create documents", e)
      backupFiles.pendingText = null
      webViewRef?.evaluateJavascript("window.__kureselYedek && window.__kureselYedek(false);", null)
    }
  }
  // Dosya uygulamaları .json türünü farklı adlandırır; tür süzülmez, içeriği oyun denetler
  backupFiles.askWhatToOpen = {
    try {
      openBackup.launch(arrayOf("*/*"))
    } catch (e: ActivityNotFoundException) {
      Log.w(TAG, "No app can open documents", e)
      backupFiles.answerChooser(null)
    }
  }

  DisposableEffect(lifecycleOwner, webViewRef) {
    val observer = LifecycleEventObserver { _, event ->
      when (event) {
        Lifecycle.Event.ON_RESUME -> {
          webViewRef?.onResume()
          webViewRef?.evaluateJavascript(
            "window.__kureselDuraklat && window.__kureselDuraklat(false);",
            null,
          )
        }
        Lifecycle.Event.ON_PAUSE -> {
          webViewRef?.evaluateJavascript(
            "window.__kureselKaydet && window.__kureselKaydet(); window.__kureselDuraklat && window.__kureselDuraklat(true);",
            null,
          )
          webViewRef?.onPause()
        }
        else -> Unit
      }
    }
    lifecycleOwner.lifecycle.addObserver(observer)
    onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
  }

  BackHandler(enabled = true) {
    val activeWebView = webViewRef
    if (activeWebView == null || state.uiState is GameHostUiState.Error) {
      (context as? Activity)?.finish()
      return@BackHandler
    }
    // Gizlilik sayfasındayken geri tuşu uygulamayı kapatmaz, oyuna döner
    if (activeWebView.url?.contains("/gizlilik.html") == true) {
      activeWebView.loadUrl(GAME_ENTRY_URL)
      return@BackHandler
    }
    activeWebView.evaluateJavascript(BACK_DISMISS_SCRIPT) { result ->
      if (result != "true") {
        (context as? Activity)?.finish()
      }
    }
  }

  Box(
    modifier =
      modifier
        .fillMaxSize()
        .background(MaterialTheme.colorScheme.background)
        .windowInsetsPadding(WindowInsets.safeDrawing),
  ) {
    if (state.uiState !is GameHostUiState.Error) {
      key(state.reloadEpoch) {
        GameWebViewContainer(
          backupFiles = backupFiles,
          onWebViewReady = { webViewRef = it },
          onWebViewDisposed = { disposed ->
            if (webViewRef === disposed) {
              webViewRef = null
            }
          },
          onLoaded = viewModel::onGamePageLoaded,
          onError = viewModel::onGameError,
          modifier = Modifier.fillMaxSize().testTag("game_webview_container"),
        )
      }
    } else {
      val errorState = state.uiState as GameHostUiState.Error
      GameErrorFallback(
        detail = errorState.detail,
        onRetry = viewModel::retryLoad,
        modifier = Modifier.align(Alignment.Center).padding(24.dp),
      )
    }
  }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun GameWebViewContainer(
  backupFiles: BackupFiles,
  onWebViewReady: (WebView) -> Unit,
  onWebViewDisposed: (WebView) -> Unit,
  onLoaded: () -> Unit,
  onError: (String?) -> Unit,
  modifier: Modifier = Modifier,
) {
  val context = LocalContext.current
  val backgroundArgb = MaterialTheme.colorScheme.background.toArgb()
  val assetLoader = remember(context) { createGameAssetLoader(context) }

  AndroidView(
    modifier = modifier,
    onRelease = { wv ->
      onWebViewDisposed(wv)
      (wv.getTag(R.id.odeme) as? Odeme)?.kapat()
      wv.onPause()
      wv.stopLoading()
      wv.webChromeClient = null
      wv.destroy()
    },
    factory = { ctx ->
      WebView(ctx).apply {
        layoutParams =
          ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT,
          )
        setBackgroundColor(backgroundArgb)
        overScrollMode = View.OVER_SCROLL_NEVER
        isVerticalScrollBarEnabled = false
        isHorizontalScrollBarEnabled = false

        settings.apply {
          javaScriptEnabled = true
          domStorageEnabled = true
          useWideViewPort = true
          loadWithOverviewMode = true
          builtInZoomControls = false
          displayZoomControls = false
          setSupportZoom(false)
          mediaPlaybackRequiresUserGesture = false
          allowFileAccess = false
          allowContentAccess = false
          mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
          cacheMode = WebSettings.LOAD_DEFAULT
        }

        webChromeClient =
          object : WebChromeClient() {
            override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
              Log.d(
                TAG,
                "${consoleMessage.messageLevel()}: ${consoleMessage.message()} " +
                  "(${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})",
              )
              return true
            }

            override fun onShowFileChooser(
              webView: WebView,
              filePathCallback: ValueCallback<Array<Uri>>,
              fileChooserParams: FileChooserParams,
            ): Boolean {
              backupFiles.answerChooser(null)
              backupFiles.pendingChooser = filePathCallback
              backupFiles.askWhatToOpen()
              return true
            }
          }
        val odeme =
          Odeme(ctx) { mesaj ->
            post { evaluateJavascript("window.__kureselOdeme && window.__kureselOdeme(JSON.parse(${JSONObject.quote(mesaj)}));", null) }
          }
        setTag(R.id.odeme, odeme)
        addJavascriptInterface(BackupBridge(this, backupFiles, odeme), "KureselAndroid")

        webViewClient =
          object : WebViewClient() {
            override fun shouldInterceptRequest(
              view: WebView,
              request: WebResourceRequest,
            ): WebResourceResponse? {
              val url = request.url
              if (url.host != ASSET_HOST) {
                return super.shouldInterceptRequest(view, request)
              }
              val response = assetLoader.shouldInterceptRequest(url) ?: return null
              normalizeMimeType(url, response)
              return response
            }

            override fun shouldOverrideUrlLoading(
              view: WebView,
              request: WebResourceRequest,
            ): Boolean {
              val host = request.url.host
              return host != ASSET_HOST
            }

            override fun onPageFinished(view: WebView, url: String?) {
              super.onPageFinished(view, url)
              onLoaded()
            }

            override fun onReceivedError(
              view: WebView,
              request: WebResourceRequest,
              error: WebResourceError,
            ) {
              super.onReceivedError(view, request, error)
              if (request.isForMainFrame) {
                onError(error.description?.toString())
              }
            }

            override fun onRenderProcessGone(
              view: WebView,
              detail: RenderProcessGoneDetail,
            ): Boolean {
              Log.e(TAG, "WebView render process gone (didCrash=${detail.didCrash()})")
              onError(ctx.getString(R.string.game_webgl_warning))
              return true
            }
          }

        onWebViewReady(this)
        loadUrl(GAME_ENTRY_URL)
      }
    },
  )
}

@Composable
private fun GameErrorFallback(
  detail: String?,
  onRetry: () -> Unit,
  modifier: Modifier = Modifier,
) {
  Card(
    modifier = modifier.fillMaxWidth().widthIn(max = 420.dp),
    shape = RoundedCornerShape(20.dp),
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
  ) {
    Column(
      modifier = Modifier.fillMaxWidth().padding(24.dp),
      horizontalAlignment = Alignment.CenterHorizontally,
      verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
      Icon(
        imageVector = Icons.Filled.Public,
        contentDescription = stringResource(R.string.game_error_title),
        tint = MaterialTheme.colorScheme.primary,
        modifier = Modifier.size(48.dp),
      )
      Text(
        text = stringResource(R.string.game_error_title),
        style = MaterialTheme.typography.headlineSmall,
        fontWeight = FontWeight.Bold,
        color = MaterialTheme.colorScheme.onSurface,
        textAlign = TextAlign.Center,
      )
      Text(
        text = detail?.takeIf { it.isNotBlank() } ?: stringResource(R.string.game_error_body),
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        textAlign = TextAlign.Center,
      )
      Spacer(modifier = Modifier.height(4.dp))
      Button(
        onClick = onRetry,
        modifier = Modifier.fillMaxWidth().height(52.dp).testTag("retry_game_button"),
        shape = RoundedCornerShape(12.dp),
        colors =
          ButtonDefaults.buttonColors(
            containerColor = MaterialTheme.colorScheme.tertiary,
            contentColor = MaterialTheme.colorScheme.onTertiary,
          ),
      ) {
        Icon(
          imageVector = Icons.Filled.Refresh,
          contentDescription = null,
          modifier = Modifier.size(20.dp),
        )
        Spacer(modifier = Modifier.size(8.dp))
        Text(
          text = stringResource(R.string.game_retry_action),
          style = MaterialTheme.typography.labelLarge,
          fontWeight = FontWeight.SemiBold,
        )
      }
    }
  }
}

private suspend fun writeBackup(context: Context, uri: Uri, text: String): Boolean =
  withContext(Dispatchers.IO) {
    try {
      context.contentResolver.openOutputStream(uri, "wt")?.use { it.write(text.toByteArray()) } != null
    } catch (e: IOException) {
      Log.w(TAG, "Backup could not be written", e)
      false
    } catch (e: SecurityException) {
      Log.w(TAG, "Backup could not be written", e)
      false
    }
  }

private fun createGameAssetLoader(context: Context): WebViewAssetLoader =
  WebViewAssetLoader.Builder()
    .setDomain(ASSET_HOST)
    .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context))
    .build()

private fun normalizeMimeType(url: Uri, response: WebResourceResponse) {
  val path = url.path.orEmpty().lowercase()
  when {
    path.endsWith(".js") || path.endsWith(".mjs") -> response.mimeType = "application/javascript"
    path.endsWith(".css") -> response.mimeType = "text/css"
    path.endsWith(".json") -> response.mimeType = "application/json"
    path.endsWith(".webp") -> response.mimeType = "image/webp"
    path.endsWith(".html") -> response.mimeType = "text/html"
    path.endsWith(".svg") -> response.mimeType = "image/svg+xml"
    path.endsWith(".png") -> response.mimeType = "image/png"
    path.endsWith(".woff2") -> response.mimeType = "font/woff2"
  }
}
