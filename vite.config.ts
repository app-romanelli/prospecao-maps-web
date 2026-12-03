import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 3789,
    host: '127.0.0.1',
    strictPort: true,
  },
  build: {
    outDir: 'public',
    emptyOutDir: true,
  },
  publicDir: 'static',
});