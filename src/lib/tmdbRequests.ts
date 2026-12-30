// 正式站的检索、详情、状态和海报共享同一限流额度。只记录截止时间，不保存错误响应。
let resumeAt = 0;

export class RateLimitError extends Error {
  constructor() {
    super(`TMDB 请求过于频繁，请约 ${Math.max(1, Math.ceil((resumeAt - Date.now()) / 1000))} 秒后再试`);
  }
}

export async function tmdbFetch(path: string, init: RequestInit) {
  if (!path.startsWith('/tmdb-api/') && !path.startsWith('/tmdb-img/')) throw new Error('无效的站内路径');
  if (Date.now() < resumeAt) throw new RateLimitError();
  const response = await fetch(path, { ...init, credentials: 'omit', redirect: 'error' });
  if (response.status === 429) {
    const raw = response.headers.get('retry-after');
    const seconds = raw && /^\d+$/.test(raw) ? Number(raw) : NaN;
    const until = Number.isFinite(seconds) ? Date.now() + seconds * 1000 : Date.parse(raw ?? '');
    const now = Date.now();
    const delay = until > now ? Math.min(until - now, 3600_000) : 60_000;
    resumeAt = Math.max(resumeAt, now + delay);
    throw new RateLimitError();
  }
  return response;
}
