import { isIP } from 'node:net';

export function json(data: unknown, status = 200, ttl = 0) {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': ttl ? `public, max-age=0, s-maxage=${ttl}` : 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export function failure(status: number, code: string, retryAfter?: number) {
  const response = json({ code }, status);
  if (retryAfter) response.headers.set('Retry-After', String(retryAfter));
  if (status === 405) response.headers.set('Allow', 'GET');
  return response;
}

// 单实例固定窗口。仅信任 Vercel 覆写的客户端 IP，跨实例总量由上线时的 WAF 控制。
export function limiter(limit: number, clock = Date.now) {
  const counts = new Map<string, number>();
  let windowId = -1;
  return (request: Request) => {
    const now = clock();
    const id = Math.floor(now / 60000);
    if (windowId !== id) {
      counts.clear();
      windowId = id;
    }
    const raw = request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim() ?? '';
    const ip = process.env.VERCEL === '1' && isIP(raw) ? raw : 'local';
    const n = counts.get(ip) ?? 0;
    if (n >= limit || (!n && counts.size >= 4096)) {
      return failure(429, 'RATE_LIMITED', 60 - Math.floor(now / 1000) % 60);
    }
    counts.set(ip, n + 1);
  };
}

export function guard(request: Request, personal: boolean) {
  if (request.method !== 'GET') return failure(405, 'METHOD_NOT_ALLOWED');
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return failure(403, 'CROSS_SITE');
  if (!personal && request.headers.has('x-tmdb-key')) return failure(400, 'PERSONAL_KEY_DISABLED');
}

// 兼容平台保留原路径并附带重写参数的情况。冲突或重复参数交给 only 拒绝。
export function bindPath(params: URLSearchParams, name: string, value: string) {
  if (params.get(name) !== value) params.append(name, value);
}

export function only(params: URLSearchParams, allowed: string[]) {
  for (const key of params.keys()) {
    if (!allowed.includes(key) || params.getAll(key).length !== 1) return false;
  }
  return true;
}
