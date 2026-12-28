import { bindPath, failure, guard, limiter, only } from './policy.js';
import { upstream, type Transport } from './upstream.js';

function matchesType(bytes: Uint8Array, type: string) {
  const head = Buffer.from(bytes.subarray(0, 12));
  if (type === 'image/jpeg') return head.subarray(0, 3).toString('hex') === 'ffd8ff';
  if (type === 'image/png') return head.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
  return head.toString('ascii', 0, 4) === 'RIFF' && head.toString('ascii', 8, 12) === 'WEBP';
}

export function imageHandler(load: Transport) {
  const limit = limiter(240);
  return async (request: Request) => {
    const denied = guard(request, false) ?? limit(request);
    if (denied) return denied;
    const { pathname, searchParams: params } = new URL(request.url);
    if (pathname !== '/api/tmdb-image') {
      const match = /^\/tmdb-img\/([^/]+)\/([^/]+)$/.exec(pathname);
      if (!match) return failure(404, 'NOT_FOUND');
      bindPath(params, 'size', match[1]);
      bindPath(params, 'file', match[2]);
    }
    const size = params.get('size') ?? '';
    const file = params.get('file') ?? '';
    if (!only(params, ['size', 'file']) || !['w185', 'w780'].includes(size)
      || !/^[a-zA-Z0-9_-]{1,128}\.(?:jpe?g|png|webp)$/i.test(file)) {
      return failure(400, 'INVALID_POSTER');
    }
    const url = new URL(`https://image.tmdb.org/t/p/${size}/${file}`);
    return upstream(load, url, request.signal, true, (bytes, type) => {
      if (!matchesType(bytes, type)) return failure(415, 'INVALID_IMAGE');
      return new Response(bytes, { headers: {
        'Content-Type': type,
        'Cache-Control': 'public, max-age=86400, s-maxage=604800',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cross-Origin-Resource-Policy': 'same-origin',
      } });
    });
  };
}
