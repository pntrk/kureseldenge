'use strict';
// KD_SMOKE=1: sayfayı yükler, köprüyü ve kayıt gidiş-dönüşünü dener, dış ağ isteklerini sayar, rapor yazıp çıkar.
function runSmokeChecks(app, win, session) {
  const external = [];
  const consoleErrors = [];
  win.webContents.on('console-message', (event) => {
    const level = event.level ?? event.params?.level;
    if (level === 'error' || level === 3) consoleErrors.push(String(event.message ?? event.params?.message ?? '').slice(0, 200));
  });
  session.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
    if (!/^(app|data|blob|devtools|chrome-extension):/.test(details.url)) external.push(details.url);
    callback({});
  });

  const finish = (report) => {
    report.consoleErrors = consoleErrors.length;
    report.consoleSample = consoleErrors.slice(0, 3);
    const ok = report.bridge && report.roundtrip && report.startScreen && report.externalRequests === 0 && report.consoleErrors === 0;
    process.stdout.write(`KD_SMOKE ${JSON.stringify({ ok, ...report })}\n`);
    app.exit(ok ? 0 : 1);
  };
  const timeout = setTimeout(() => finish({ bridge: false, roundtrip: false, startScreen: false, externalRequests: external.length, error: 'zaman aşımı' }), 30000);

  win.webContents.once('did-finish-load', () => {
    setTimeout(async () => {
      try {
        const result = await win.webContents.executeJavaScript(`(() => {
          const d = window.desktop;
          if (!d) return { bridge: false, roundtrip: false, startScreen: false };
          const wrote = d.files.write('smoke_test.json', '{"kd":1}');
          const back = d.files.read('smoke_test.json');
          const listed = d.files.list().includes('smoke_test.json');
          d.files.remove('smoke_test.json');
          const gone = d.files.read('smoke_test.json') === null;
          const blocked = d.files.write('../kacak.json', 'x') === false;
          return { bridge: true, roundtrip: wrote && back === '{"kd":1}' && listed && gone && blocked, startScreen: !!document.querySelector('.start-shell') };
        })()`);
        clearTimeout(timeout);
        finish({ ...result, externalRequests: external.length, external: external.slice(0, 5) });
      } catch (err) {
        clearTimeout(timeout);
        finish({ bridge: false, roundtrip: false, startScreen: false, externalRequests: external.length, error: String(err) });
      }
    }, 3000);
  });
}

module.exports = { runSmokeChecks };
