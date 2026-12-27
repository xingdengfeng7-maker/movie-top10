import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    // 预留 TMDB 同源开发代理（Stage 2 由 Codex 正式接入）
    // 避免前端直连 api.themoviedb.org 或导出 PNG 时触发 image.tmdb.org CORS 污染
    proxy: {
      '/tmdb-api': {
        target: 'https://api.themoviedb.org/3',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/tmdb-api/, ''),
      },
      '/tmdb-img': {
        target: 'https://image.tmdb.org/t/p',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/tmdb-img/, ''),
      },
    },
  },
});
