import { createRequire } from 'node:module';
import { join, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { mimeType, resolveAppPath } = require('../../electron/protocol.cjs');
const root = resolve('dist-test-root');
const inside = (p: string | null) => p === null || p === root || p.startsWith(root + sep);

describe('app:// protokolü', () => {
  it('kök index.html, varlıklar doğru dosyaya çözülür', () => {
    expect(resolveAppPath(root, 'app://game/')).toBe(join(root, 'index.html'));
    expect(resolveAppPath(root, 'app://game/assets/a.js')).toBe(join(root, 'assets', 'a.js'));
    expect(resolveAppPath(root, 'app://game/assets/K%C3%BCresel.css')).toBe(join(root, 'assets', 'Küresel.css'));
  });

  it('kök dışına çıkan yollar reddedilir', () => {
    for (const url of ['app://game/..%2f..%2fgizli.txt', 'app://game/..%5c..%5cgizli.txt', 'app://game/%2e%2e%2f%2e%2e%2fgizli', 'http://game/index.html', 'bozuk adres', 'app://game/a%00b']) {
      expect(resolveAppPath(root, url)).toBeNull();
    }
    expect(inside(resolveAppPath(root, 'app://game/../../etc/passwd'))).toBe(true);
  });

  it('içerik türleri', () => {
    expect(mimeType('a.js')).toBe('text/javascript');
    expect(mimeType('a.css')).toBe('text/css');
    expect(mimeType('a.html')).toBe('text/html');
    expect(mimeType('a.json')).toBe('application/json');
    expect(mimeType('a.woff2')).toBe('font/woff2');
    expect(mimeType('a.jpg')).toBe('image/jpeg');
    expect(mimeType('a.svg')).toBe('image/svg+xml');
    expect(mimeType('a.bilinmez')).toBe('application/octet-stream');
  });
});
