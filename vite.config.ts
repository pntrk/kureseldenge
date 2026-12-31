import { defineConfig } from 'vite';

/** Oyun kodu sözlükten sonra çalışır ama onunla birlikte inmeye başlasın diye sayfaya yazılır. */
const onYukle = {
  name: 'oyun-on-yukle',
  transformIndexHtml: { order: 'post' as const, handler: (_: string, c: { bundle?: Record<string, { type: string; name?: string }> }) => Object.entries(c.bundle ?? {}).filter(([, b]) => b.type === 'chunk' && b.name === 'sahne').map(([f]) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${f}` }, injectTo: 'head' as const })) },
};

export default defineConfig({
  plugins: [onYukle],
  base: './',
  server: { port: 3000, host: '0.0.0.0' },
  build: { target: 'esnext', chunkSizeWarningLimit: 4000 },
});
