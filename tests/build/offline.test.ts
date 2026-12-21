import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('çevrimdışı çalışma', () => {
  it('index.html dış adrese bağlanan link ya da script içermez', () => {
    const html = readFileSync('index.html', 'utf8');
    const tags = html.match(/<(link|script)\b[^>]*>/g) ?? [];
    for (const tag of tags) expect(tag).not.toMatch(/https?:\/\//);
  });

  it('dört yazı tipi ailesi pakete gömülü', () => {
    const fonts = readFileSync('src/fonts.ts', 'utf8');
    for (const family of ['ibm-plex-mono', 'manrope', 'newsreader', 'plus-jakarta-sans']) expect(fonts).toContain(`@fontsource/${family}`);
    expect(readFileSync('src/main.ts', 'utf8')).toMatch(/import '\.\/fonts';/);
  });

  it('derleme göreli yollarla yapılır (masaüstü kabuğu için)', () => {
    expect(readFileSync('vite.config.ts', 'utf8')).toMatch(/base:\s*'\.\/'/);
  });
});
