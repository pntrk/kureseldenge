import { defineConfig } from 'vite'; import path from 'path'; const d = import.meta.dirname;
export default defineConfig({ root: d, base: './', publicDir: false, build: { outDir: path.join(d, 'cikti'), emptyOutDir: true, lib: { entry: path.join(d, process.env.NE === 'sahne' ? 'sahne.js' : 'resim.js'), formats: ['iife'], name: 'R', fileName: () => 'resim.js' } } });
