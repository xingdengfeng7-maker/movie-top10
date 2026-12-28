import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import api from '../api/tmdb.js';
import images from '../api/tmdb-image.js';
import { limiter } from '../server/policy.js';
import { imageHandler } from '../server/image-proxy.js';
import { movieHandler } from '../server/tmdb.js';
import type { Transport } from '../server/upstream.js';

const request = (path: string, init?: RequestInit) => new Request('https://site.test' + path, init);
const configured = () => 'server-fixture';
const search = '/tmdb-api/search/movie?query=Test';
const detail = '/tmdb-api/movie/42';
const poster = '/tmdb-img/w780/example.jpg';
const result = () => Response.json({ results: [{ id: 42, title: '样片' }] });
const jpeg = () => new Response(new Uint8Array([255, 216, 255, 219]), {
  headers: { 'Content-Type': 'image/jpeg', 'Set-Cookie': 'private' },
});
const offline: Transport = async () => { throw new Error('unexpected upstream'); };

async function denied(response: Response, status: number) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  assert.match(await response.text(), /^\{"code":"[A-Z_]+"\}$/);
}

test('生产入口只读服务端配置，缺失时状态可用，禁止个人 Key 和旧变量', async () => {
  const saved = process.env;
  try {
    process.env = { VITE_TMDB_API_KEY: 'legacy-fixture' };
    const status = () => api.fetch(request('/api/tmdb?route=status'));
    assert.deepEqual(await (await status()).json(), { configured: false });
    await denied(await api.fetch(request(search)), 503);
    process.env.TMDB_API_KEY = configured();
    const response = await status();
    assert.deepEqual(await response.json(), { configured: true });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    for (const path of [search, '/api/tmdb?route=status']) {
      await denied(await api.fetch(request(path, { headers: { 'x-tmdb-key': 'personal' } })), 400);
    }
    await denied(await images.fetch(request(poster, { headers: { 'x-tmdb-key': 'personal' } })), 400);
  } finally {
    process.env = saved;
  }
});

test('vercel.json 的四条重写与公开路径、内部路径一致', async () => {
  const config = JSON.parse(readFileSync('vercel.json', 'utf8').replace(/^\uFEFF/, ''));
  const movies = movieHandler(async url => url.pathname.includes('search') ? result() : Response.json({ id: 42 }), configured);
  const image = imageHandler(async () => jpeg());
  const paths = ['/tmdb-api/status', search, detail, poster];
  assert.equal(config.rewrites.length, paths.length);
  for (const { source, destination } of config.rewrites) {
    const pattern = new RegExp('^' + source.replace(/:\w+/g, '([^/]+)') + '$');
    const path = paths.find(value => pattern.test(value.split('?')[0]))!;
    const url = new URL(request(path).url);
    const values = pattern.exec(url.pathname)!.slice(1);
    const dest = new URL(destination, url);
    for (const name of source.match(/:\w+/g) ?? []) {
      const field = name.slice(1);
      assert.equal(dest.searchParams.get(field), name);
      dest.searchParams.set(field, values.shift()!);
    }
    for (const [key, value] of url.searchParams) dest.searchParams.append(key, value);
    assert.equal(dest.pathname, path === poster ? '/api/tmdb-image' : '/api/tmdb');
    const handle = path === poster ? image : movies;
    const expected = await handle(request(path));
    assert.equal(expected.status, 200);
    const body = await expected.arrayBuffer();
    for (const name of [dest.pathname, url.pathname]) {
      const actual = await handle(request(name + dest.search));
      assert.equal(actual.status, 200);
      assert.deepEqual(await actual.arrayBuffer(), body);
    }
  }
});

test('两类代理均拒绝写入和跨站请求', async () => {
  for (const handle of [movieHandler(offline, configured), imageHandler(offline)]) {
    for (const method of ['POST', 'OPTIONS', 'HEAD']) {
      const response = await handle(request(search, { method }));
      await denied(response, 405);
      assert.equal(response.headers.get('allow'), 'GET');
    }
    for (const site of ['cross-site', 'same-site']) {
      await denied(await handle(request(search, { headers: { 'sec-fetch-site': site } })), 403);
    }
  }
});

test('搜索只转发固定参数，排除成人结果与多余字段', async () => {
  let sent: URL | undefined;
  const movies = movieHandler(async url => {
    sent = url;
    return Response.json({ results: [{ id: 42, title: '样片', extra: 'omit' }, { id: 1, adult: true }] });
  }, configured);
  const response = await movies(request('/tmdb-api/search/movie?query=中文%26x%3D1&language=en-US'));
  assert.deepEqual(await response.json(), { results: [{ id: 42, title: '样片' }] });
  assert.equal(response.headers.get('cache-control'), 'public, max-age=0, s-maxage=900');
  assert.equal(sent!.origin + sent!.pathname, 'https://api.themoviedb.org/3/search/movie');
  assert.deepEqual(Object.fromEntries(sent!.searchParams), {
    language: 'en-US', query: '中文&x=1', include_adult: 'false', api_key: configured(),
  });
});

test('详情固定附带演职员和海报，只保留导演等必要数据', async () => {
  let sent: URL | undefined;
  const movies = movieHandler(async url => {
    sent = url;
    return Response.json({
      id: 42, credits: { crew: [{ job: 'Editor', name: 'A' }, { job: 'Director', name: 'B' }] },
      images: { posters: [], backdrops: [] }, budget: 1,
    });
  }, configured);
  const response = await movies(request(detail));
  assert.deepEqual(await response.json(), {
    id: 42, credits: { crew: [{ job: 'Director', name: 'B' }] }, images: { posters: [] },
  });
  assert.match(response.headers.get('cache-control')!, /s-maxage=21600/);
  assert.equal(sent!.pathname, '/3/movie/42');
  assert.equal(sent!.searchParams.get('language'), 'zh-CN');
  assert.equal(sent!.searchParams.get('append_to_response'), 'credits,images');
  assert.equal(sent!.searchParams.get('include_image_language'), 'zh,en,null');
  await denied(await movies(request('/tmdb-api/movie/41')), 404);
});

test('仅开发允许个人 Key，服务端优先，响应不共享缓存', async () => {
  for (const key of ['', configured()]) {
    let used: string | null = null;
    const movies = movieHandler(async url => {
      used = url.searchParams.get('api_key');
      return result();
    }, () => key, true);
    const response = await movies(request(search, { headers: { 'x-tmdb-key': 'personal' } }));
    assert.equal(response.status, 200);
    assert.equal(used, key || 'personal');
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
});

test('拒绝空查询、超长查询、覆盖参数、异常 ID 或额外路由', async () => {
  const movies = movieHandler(offline, configured);
  for (const path of [
    search + '&api_key=bad', search + '&query=a', search + '&route=movie', search + '&language=de',
    search + '&page=2', search + '%00a', search + 'a'.repeat(100), '/tmdb-api/search/movie?query=%20',
    detail + '?id=1', detail + '?append_to_response=videos', detail + '?include_image_language=all',
    '/api/tmdb?route=movie&id=0', '/api/tmdb?route=movie&id=12345678901', '/api/tmdb?route=other',
    '/tmdb-api/status?debug=1',
  ]) await denied(await movies(request(path)), 400);
  for (const path of ['/tmdb-api/tv/1', detail + '%2Fcredits']) await denied(await movies(request(path)), 404);
});

test('上游重定向、超时、错误正文和异常消息不回显', async () => {
  for (const [status, expected] of [[301, 502], [403, 401], [401, 401], [500, 502], [429, 429]]) {
    const movies = movieHandler(async () => new Response('private', {
      status, headers: { 'Retry-After': '12', Location: 'https://example.org' },
    }), configured);
    const response = await movies(request(search));
    assert.equal(response.headers.get('location'), null);
    if (status === 429) assert.equal(response.headers.get('retry-after'), '12');
    await denied(response, expected);
  }
  await denied(await movieHandler(offline, configured)(request(search)), 502);
  const timeout = movieHandler(async url => { throw new DOMException(url.href, 'TimeoutError'); }, configured);
  await denied(await timeout(request(search)), 504);
});

test('拒绝异常 JSON 和格式错误的成功响应', async () => {
  for (const data of ['{', '{}', '{"results":[{"id":"wrong"}]}']) {
    const movies = movieHandler(async () => new Response(data, { headers: { 'Content-Type': 'application/json' } }), configured);
    await denied(await movies(request(search)), 502);
  }
});

test('海报尺寸、主机和文件名受限，同源返回且不转发 Cookie', async () => {
  let sent = '';
  const handle = imageHandler(async url => { sent = url.href; return jpeg(); });
  for (const size of ['w185', 'w780']) {
    const response = await handle(request('/tmdb-img/' + size + '/sample.jpg'));
    assert.equal(sent, 'https://image.tmdb.org/t/p/' + size + '/sample.jpg');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('set-cookie'), null);
    assert.equal(response.headers.get('cross-origin-resource-policy'), 'same-origin');
    assert.match(response.headers.get('cache-control')!, /s-maxage=604800/);
  }
  for (const path of [poster + '?url=https://example.org', poster + '?file=a.jpg',
    '/tmdb-img/w780/%2fexample.jpg', '/tmdb-img/original/x.jpg', '/tmdb-img/w780/x.svg',
    '/api/tmdb-image?size=w185&file=../bad.jpg', '/api/tmdb-image?size=w185&file=bad.jpg&file=b.jpg',
  ]) await denied(await handle(request(path)), 400);
});

test('海报内容类型、魔数、编码与长度双重限制', async () => {
  const load = (body: Uint8Array, headers: Record<string, string>) =>
    imageHandler(async () => new Response(Buffer.from(body), { headers }))(request(poster));
  const type = { 'Content-Type': 'image/jpeg' };
  const bad = new Uint8Array([1]);
  await denied(await load(bad, type), 415);
  await denied(await load(bad, { 'Content-Type': 'text/html' }), 415);
  await denied(await load(bad, { ...type, 'Content-Encoding': 'gzip' }), 415);
  await denied(await load(bad, { ...type, 'Content-Length': '9999999' }), 413);
  await denied(await load(new Uint8Array(4 * 1024 * 1024 + 1), type), 413);
});

test('限流返回 429 和重试时间，跨分钟恢复，忽略普通转发头', async () => {
  let time = 5000;
  const limit = limiter(1, () => time);
  assert.equal(limit(request(search)), undefined);
  const response = limit(request(search, { headers: { 'x-forwarded-for': '192.0.2.1' } }))!;
  await denied(response, 429);
  assert.equal(response.headers.get('retry-after'), '55');
  time = 60000;
  assert.equal(limit(request(search)), undefined);
});

test('在 Vercel 实例上按可信 IP 限流，状态、业务、图片互相隔离', async () => {
  const saved = process.env;
  const previous = Date.now;
  try {
    process.env = { VERCEL: '1' };
    Date.now = () => 1000;
    const movies = movieHandler(async () => result(), configured);
    const images = imageHandler(async () => jpeg());
    const make = (path: string, ip = '192.0.2.1') => request(path, { headers: { 'x-vercel-forwarded-for': ip } });
    for (const [handle, path, count] of [
      [movies, search, 60], [images, poster, 240], [movies, '/tmdb-api/status', 120],
    ] as const) {
      for (let i = 0; i < count; i++) assert.equal((await handle(make(path))).status, 200);
      await denied(await handle(make(path)), 429);
      assert.equal((await handle(make(path, '192.0.2.2'))).status, 200);
    }
  } finally {
    Date.now = previous;
    process.env = saved;
  }
});

test('没有可信平台标记时伪造 IP 不能增加配额，断开会取消上游', async () => {
  const saved = process.env;
  try {
    process.env = {};
    const limit = limiter(1, () => 1000);
    assert.equal(limit(request(search)), undefined);
    await denied(limit(request(search, { headers: { 'x-vercel-forwarded-for': '192.0.2.1' } }))!, 429);
    const controller = new AbortController();
    let cancelled = false;
    const movies = movieHandler(async (_url, signal) => {
      controller.abort();
      cancelled = signal.aborted;
      throw new Error('disconnect');
    }, configured);
    await denied(await movies(request(search, { signal: controller.signal })), 502);
    assert.ok(cancelled);
  } finally {
    process.env = saved;
  }
});
