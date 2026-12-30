import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Connect } from 'vite';
import react from '@vitejs/plugin-react';
import { movieHandler } from './server/tmdb.js';
import { imageHandler } from './server/image-proxy.js';
import { transport } from './server/upstream.js';

// 开发和 dist 预览与 Functions 共用校验和上游请求；个人 Key 仅限开发。
function middleware(key: string, personal: boolean): Connect.NextHandleFunction {
  const load = transport(true);
  const movies = movieHandler(load, () => key, personal);
  const images = imageHandler(load);
  return async (req, res, next) => {
    const path = req.url ?? '';
    if (!/^\/(tmdb-api|tmdb-img|api\/tmdb(?:-image)?)(?:\/|\?|$)/.test(path)) return next();
    const abort = new AbortController();
    res.once('close', () => abort.abort());
    try {
      const headers = new Headers();
      for (const name of ['sec-fetch-site', 'x-tmdb-key']) {
        const value = req.headers[name];
        if (typeof value === 'string') headers.set(name, value);
      }
      const request = new Request('http://localhost' + path, {
        method: req.method, headers, signal: abort.signal,
      });
      const handle = /^\/(tmdb-img|api\/tmdb-image)/.test(path) ? images : movies;
      const result = await handle(request);
      const body = Buffer.from(await result.arrayBuffer());
      res.writeHead(result.status, Object.fromEntries(result.headers));
      res.end(body);
    } catch {
      res.writeHead(400, { 'Cache-Control': 'no-store' }).end();
    }
  };
}

export default defineConfig(({ mode, command, isPreview }) => {
  const dev = command === 'serve' && !isPreview;
  const env = command === 'serve' && mode !== 'e2e'
    ? loadEnv(mode, process.cwd(), ['TMDB_API_KEY', 'VITE_TMDB_API_KEY']) : {};
  const key = env.TMDB_API_KEY?.trim() || (dev && env.VITE_TMDB_API_KEY?.trim()) || '';
  return {
    plugins: [react(), {
      name: 'local-tmdb',
      configureServer(server) {
        server.middlewares.use(middleware(key, true));
      },
      configurePreviewServer(server) {
        server.middlewares.use(middleware(key, false));
      },
    }],
    // 快照校验同时用于启动、保存和导入，独立打包可在更新工作台时复用缓存。
    build: { rollupOptions: { output: { manualChunks: { validation: ['zod'] } } } },
    envPrefix: 'VITE_PUBLIC_',
    define: { __TMDB_CONFIGURED__: dev && Boolean(key) },
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { port: 5173 },
  };
});
