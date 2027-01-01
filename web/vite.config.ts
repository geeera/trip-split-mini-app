import { defineConfig } from 'vite';

export default defineConfig({
  root: import.meta.dirname,
  build: { outDir: '../dist-web', emptyOutDir: true },
  server: { proxy: { '/api': 'http://localhost:8788' } },
});
