import { z } from 'zod';
import { buildFallbackPoster } from './demo-posters';
import { RateLimitError, requestSignal, tmdbFetch } from './tmdbRequests';
import type { MovieSearchResult, PosterOption } from '@/types/search';

const LOCAL_KEY = 'movie-top10-tmdb-key';
export const hasServerKey = __TMDB_CONFIGURED__;

export const allowPersonalKey = import.meta.env.DEV;

let status: { configured: boolean; expires: number } | undefined;

export async function serverAvailable(signal: AbortSignal): Promise<boolean> {
  if (status && status.expires > Date.now()) return status.configured;
  try {
    const response = await tmdbFetch('/tmdb-api/status', {
      cache: 'no-store',
      signal: requestSignal(signal, AbortSignal.timeout(5000)),
    });
    if (!response.ok) throw new Error();
    const { configured } = await response.json();
    if (typeof configured !== 'boolean' || signal.aborted) throw new Error();
    status = { configured, expires: Date.now() + 60_000 };
    return configured;
  } catch (error) {
    if (error instanceof RateLimitError) throw error;
    throw new Error('暂时无法检查 TMDB 服务，请稍后重试。');
  }
}

export function readPersonalKey() {
  if (!allowPersonalKey) return '';
  try {
    return localStorage.getItem(LOCAL_KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePersonalKey(key: string) {
  if (!allowPersonalKey) return;
  if (key.trim()) localStorage.setItem(LOCAL_KEY, key.trim());
  else localStorage.removeItem(LOCAL_KEY);
}

export function hasTmdbKey() {
  return hasServerKey || !!readPersonalKey();
}

class ApiError extends Error {}

// 仅在生产页面的内存中复用已校验的数据，个人 Key 和开发模式不参与缓存。
const recent = new Map<string, { expires: number; data: unknown }>();

async function request<T>(path: string, params: Record<string, string>, schema: z.ZodType<T>, signal: AbortSignal) {
  signal.throwIfAborted();
  const url = '/tmdb-api/' + path + '?' + new URLSearchParams(params);
  const cached = recent.get(url);
  if (cached && cached.expires > Date.now()) return schema.parse(cached.data);
  recent.delete(url);
  const response = await tmdbFetch(url, {
    signal: requestSignal(signal, AbortSignal.timeout(10000)),
    headers: !allowPersonalKey || hasServerKey ? {} : { 'X-TMDB-Key': readPersonalKey() },
  });
  if (response.status === 401 || response.status === 403) throw new ApiError('TMDB 授权失败，请检查服务配置');
  if (response.status === 503) {
    status = undefined;
    throw new ApiError('当前站点未配置 TMDB');
  }
  if (response.status === 504) throw new ApiError('TMDB 请求超时，请稍后重试');
  if (!response.ok) throw new Error();
  const data = schema.parse(await response.json());
  signal.throwIfAborted();
  if (!allowPersonalKey) {
    if (recent.size >= 24) recent.delete(recent.keys().next().value!);
    recent.set(url, { data, expires: Date.now() + 60_000 });
  }
  return data;
}

async function localized<T>(load: (language: string) => Promise<T>, incomplete: (value: T) => boolean, signal: AbortSignal) {
  let zh: T;
  try {
    zh = await load('zh-CN');
  } catch (error) {
    if (signal.aborted || error instanceof ApiError || error instanceof RateLimitError) throw error;
    throw new Error('TMDB 暂时无法连接，请检查网络或同源代理');
  }
  // 只在中文响应缺字段或无结果时补查英文，传输失败不重复请求。
  if (!incomplete(zh)) return { zh };
  try {
    return { zh, en: await load('en-US') };
  } catch (error) {
    if (signal.aborted || error instanceof RateLimitError) throw error;
    return { zh, fallbackFailed: true };
  }
}

const text = z.string().trim().nullish();
const film = z.object({
  id: z.int().positive(), title: text, original_title: text, release_date: text, poster_path: text,
});
const results = z.object({ results: z.array(film) });
const detail = film.extend({
  genres: z.array(z.object({ name: z.string() })).optional(),
  credits: z.object({ crew: z.array(z.object({ job: z.string(), name: z.string() })) }).optional(),
  images: z.object({ posters: z.array(z.object({
    file_path: z.string(), width: z.number(), height: z.number(), iso_639_1: text,
  })) }).optional(),
});

function imagePath(path?: string | null, size = 'w185') {
  return path && /^\/[\w-]{1,128}\.(?:jpe?g|png|webp)$/i.test(path) ? '/tmdb-img/' + size + path : '';
}

export async function searchMovies(query: string, signal: AbortSignal): Promise<MovieSearchResult[]> {
  const { zh, en, fallbackFailed } = await localized(
    language => request('search/movie', { query, language }, results, signal),
    data => !data.results.length || data.results.some(item => !item.title), signal,
  );
  if (!zh.results.length && fallbackFailed) throw new Error('英文检索失败，请稍后重试');
  const list = zh.results.length ? zh.results : en?.results ?? [];
  return list.map(item => {
    const fallback = en?.results.find(other => other.id === item.id);
    const title = item.title || fallback?.title || item.original_title || fallback?.original_title || '未命名电影';
    return {
      source: 'tmdb', externalId: String(item.id), title,
      originalTitle: item.original_title || fallback?.original_title || '',
      year: (item.release_date || fallback?.release_date || '').slice(0, 4),
      director: '', genre: '',
      posterUrl: imagePath(item.poster_path || fallback?.poster_path) || buildFallbackPoster(title),
    };
  });
}

function directors(data?: z.infer<typeof detail>) {
  return data?.credits?.crew.filter(person => person.job === 'Director').map(person => person.name).join(' / ');
}

export async function movieDetails(item: MovieSearchResult, signal: AbortSignal): Promise<MovieSearchResult> {
  const { zh, en } = await localized(
    language => request('movie/' + item.externalId, {
      language, append_to_response: 'credits,images', include_image_language: 'zh,en,null',
    }, detail, signal),
    data => !data.title || !data.release_date || !directors(data) || !data.genres?.length,
    signal,
  );
  const posters = new Map<string, PosterOption>();
  const add = (path?: string | null, language?: string | null) => {
    if (!path || !imagePath(path) || posters.has(path)) return;
    posters.set(path, { id: path, previewUrl: imagePath(path), fullUrl: imagePath(path, 'w780'), language });
  };
  const options = [...zh?.images?.posters ?? [], ...en?.images?.posters ?? []];
  for (const poster of options) {
    if (Math.abs(poster.width / poster.height - 2 / 3) < 0.025) add(poster.file_path, poster.iso_639_1);
  }
  for (const path of [zh?.poster_path, en?.poster_path]) {
    if (!options.some(p => p.file_path === path)) add(path);
  }
  if (!options.length && !posters.size && item.posterUrl.startsWith('/tmdb-img/w185/')) {
    add(item.posterUrl.slice('/tmdb-img/w185'.length));
  }
  const choices = [...posters.values()].sort((a, b) => Number(b.language === 'zh') - Number(a.language === 'zh'));
  const genre = zh?.genres?.length ? zh.genres : en?.genres;
  const originalTitle = zh.original_title || en?.original_title || item.originalTitle.trim();
  const title = zh.title || en?.title || originalTitle || item.title.trim() || '未命名电影';
  return {
    ...item, title, originalTitle,
    year: (zh?.release_date || en?.release_date || item.year).slice(0, 4),
    director: directors(zh) || directors(en) || '',
    genre: genre?.map(g => g.name).join(' / ') ?? '',
    posters: choices, posterUrl: choices[0]?.fullUrl || buildFallbackPoster(title),
  };
}
