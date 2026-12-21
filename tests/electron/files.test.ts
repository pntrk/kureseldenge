import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { createFileStore } = require('../../electron/files.cjs');

const fresh = () => {
  const dir = mkdtempSync(join(tmpdir(), 'kd-files-'));
  return { dir, store: createFileStore(join(dir, 'saves')) };
};

describe('masaüstü dosya deposu', () => {
  it('yazar, okur, listeler, siler', () => {
    const { store } = fresh();
    expect(store.write('slot-1.json', '{"a":1}')).toBe(true);
    expect(store.read('slot-1.json')).toBe('{"a":1}');
    expect(store.list()).toEqual(['slot-1.json']);
    store.remove('slot-1.json');
    expect(store.read('slot-1.json')).toBeNull();
    expect(store.list()).toEqual([]);
  });

  it('geçersiz adları reddeder (yol geçişi, klasör, büyük harf, uzantı)', () => {
    const { dir, store } = fresh();
    writeFileSync(join(dir, 'gizli.json'), 'sır');
    for (const bad of ['../gizli.json', 'a/b.json', 'a\\b.json', 'X.json', 'a.txt', '', '.json']) {
      expect(store.write(bad, 'x')).toBe(false);
      expect(store.read(bad)).toBeNull();
      store.remove(bad);
    }
    expect(readFileSync(join(dir, 'gizli.json'), 'utf8')).toBe('sır');
  });

  it('yazma başarısız olursa false döner ve eski kayıt korunur', () => {
    const { dir, store } = fresh();
    store.write('slot-2.json', 'eski');
    mkdirSync(join(dir, 'saves', '.slot-2.json.tmp')); // geçici dosya yazılamaz
    expect(store.write('slot-2.json', 'yeni')).toBe(false);
    expect(store.read('slot-2.json')).toBe('eski');
    expect(store.list()).toEqual(['slot-2.json']);
  });
});
