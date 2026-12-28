import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const key = mode === 'e2e' ? '' : loadEnv(mode, process.cwd()).VITE_TMDB_API_KEY?.trim();
  return {
    plugins: [react()],
    // 只向浏览器公开开关。开发和 preview 的代理在转发时才加入 v3 Key。
    envPrefix: 'VITE_PUBLIC_',
    define: { __TMDB_CONFIGURED__: Boolean(key) },
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      proxy: {
        '^/tmdb-api/(search/movie|movie/[0-9]+)\\?': {
          target: 'https://api.themoviedb.org/3',
          changeOrigin: true,
          rewrite: path => path.slice('/tmdb-api'.length),
          bypass(req) {
            if (req.method !== 'GET' || !(key || req.headers['x-tmdb-key'])) return false;
          },
          configure(proxy) {
            proxy.on('proxyReq', (out, req) => {
              out.removeHeader('cookie');
              out.removeHeader('x-tmdb-key');
              const apiKey = key || String(req.headers['x-tmdb-key']);
              out.path += '&api_key=' + encodeURIComponent(apiKey);
            });
          },
        },
        '^/tmdb-img/(w[0-9]+|original)/[a-zA-Z0-9_-]+[.][a-zA-Z]+$': {
          target: 'https://image.tmdb.org/t/p',
          changeOrigin: true,
          rewrite: path => path.slice('/tmdb-img'.length),
          configure(proxy) {
            proxy.on('proxyReq', out => out.removeHeader('cookie'));
          },
        },
      },
    },
  };
});
