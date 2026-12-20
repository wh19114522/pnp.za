import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  base: '/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), 'index.html'),
        checkout: resolve(process.cwd(), 'checkout.html'),
        order: resolve(process.cwd(), 'order.html'),
      },
    },
  },
  server: { port: 5180, host: '127.0.0.1' },
});
