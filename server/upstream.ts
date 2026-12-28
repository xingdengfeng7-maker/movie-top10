import { Readable } from 'node:stream';
import { Agent, get } from 'node:https';
import { failure } from './policy.js';

export type Transport = (url: URL, signal: AbortSignal) => Promise<Response>;

// 从零构造上游请求，不传入客户端 headers，不跟随 3xx。只在本地启用系统代理。
export function transport(local = false): Transport {
  const agent = new Agent({
    keepAlive: true,
    maxSockets: 12,
    ...(local && { proxyEnv: {
      HTTPS_PROXY: process.env.https_proxy || process.env.HTTPS_PROXY,
      NO_PROXY: process.env.no_proxy || process.env.NO_PROXY,
    } }),
  });
  return (url, signal) => new Promise((resolve, reject) => {
    const req = get(url, { agent, signal, headers: { 'Accept-Encoding': 'identity' } }, res => {
      const headers = new Headers();
      for (const name of ['content-type', 'content-length', 'content-encoding', 'retry-after']) {
        const value = res.headers[name];
        if (typeof value === 'string') headers.set(name, value);
      }
      const status = res.statusCode ?? 502;
      if (status !== 200) {
        res.destroy();
        resolve(new Response(null, { status, headers }));
        return;
      }
      resolve(new Response(Readable.toWeb(res) as ReadableStream<Uint8Array<ArrayBuffer>>, { headers }));
    });
    req.on('error', reject);
  });
}

export async function upstream(
  load: Transport, url: URL, signal: AbortSignal, image: boolean,
  accept: (bytes: Uint8Array<ArrayBuffer>, type: string) => Response,
) {
  const max = (image ? 4 : 2) * 1024 * 1024;
  const deadline = AbortSignal.timeout(image ? 15000 : 10000);
  const controller = new AbortController();
  const combined = AbortSignal.any([signal, deadline, controller.signal]);
  try {
    const result = await load(url, combined);
    if (result.status === 429) {
      const wait = Number(result.headers.get('retry-after'));
      return failure(429, 'RATE_LIMITED', Number.isSafeInteger(wait) && wait > 0 ? Math.min(wait, 3600) : 60);
    }
    if (result.status === 401 || result.status === 403) return failure(401, 'TMDB_AUTH');
    if (result.status !== 200 || !result.body) return failure(502, 'UPSTREAM_ERROR');
    const type = result.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? '';
    if ((result.headers.get('content-encoding') ?? 'identity') !== 'identity'
      || !(image ? ['image/jpeg', 'image/png', 'image/webp'].includes(type) : type === 'application/json')) {
      return failure(415, 'INVALID_TYPE');
    }
    if (Number(result.headers.get('content-length')) > max) return failure(413, 'TOO_LARGE');
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of result.body) {
      size += chunk.byteLength;
      if (size > max) return failure(413, 'TOO_LARGE');
      chunks.push(chunk);
    }
    if (!size) return failure(502, 'EMPTY_RESPONSE');
    return accept(Buffer.concat(chunks, size), type);
  } catch (error) {
    // 上游异常可能包含带认证参数的 URL。只返回固定错误码。
    const timeout = deadline.aborted || (error instanceof Error && error.name === 'TimeoutError');
    return timeout ? failure(504, 'TIMEOUT') : failure(502, 'UPSTREAM_ERROR');
  } finally {
    controller.abort();
  }
}
