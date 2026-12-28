import { fileURLToPath } from 'node:url';
import { Agent } from 'node:https';
import type { IncomingMessage } from 'node:http';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const key = mode === 'e2e' ? '' : loadEnv(mode, process.cwd()).VITE_TMDB_API_KEY?.trim();
  const agent = new Agent({
    keepAlive: true,
    proxyEnv: {
      HTTPS_PROXY: process.env.https_proxy || process.env.HTTPS_PROXY,
      NO_PROXY: process.env.no_proxy || process.env.NO_PROXY,
    },
  });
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
          agent,
          changeOrigin: true,
          rewrite: path => path.slice('/tmdb-api'.length),
          bypass(req) {
            if (req.method !== 'GET' || !(key || req.headers['x-tmdb-key'])) return false;
          },
          configure(proxy) {
            // 使用 HTTPS 代理时，proxyReq 事件可能晚于请求头发送。
            // 在构造上游请求前注入密钥，连接成功或出错时均还原用于日志的地址。
            const paths = new WeakMap<IncomingMessage, string>();
            const restorePath = (req: IncomingMessage) => {
              const path = paths.get(req);
              if (path) req.url = path;
            };
            proxy.on('start', req => {
              const apiKey = key || String(req.headers['x-tmdb-key']);
              delete req.headers.cookie;
              delete req.headers['x-tmdb-key'];
              delete req.headers.authorization;
              const url = new URL(req.url!, 'https://api.themoviedb.org');
              url.searchParams.delete('api_key');
              paths.set(req, url.pathname + url.search);
              url.searchParams.set('api_key', apiKey);
              req.url = url.pathname + url.search;
            });
            proxy.on('proxyReq', (_, req) => restorePath(req));
            proxy.on('error', (_, req) => restorePath(req));
          },
        },
        '^/tmdb-img/(w[0-9]+|original)/[a-zA-Z0-9_-]+[.][a-zA-Z]+$': {
          target: 'https://image.tmdb.org/t/p',
          agent,
          changeOrigin: true,
          rewrite: path => path.slice('/tmdb-img'.length),
          bypass(req) {
            delete req.headers.cookie;
            delete req.headers['x-tmdb-key'];
            delete req.headers.authorization;
          },
        },
      },
    },
  };
});
