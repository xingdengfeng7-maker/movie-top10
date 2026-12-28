import { z } from 'zod';
import { bindPath, failure, guard, json, limiter, only } from './policy.js';
import { upstream, type Transport } from './upstream.js';

const text = z.string().nullish();
const film = z.object({
  id: z.int().positive(), title: text, original_title: text, release_date: text,
  poster_path: text, adult: z.boolean().optional(),
});
const search = z.object({ results: z.array(film) });
const details = film.extend({
  genres: z.array(z.object({ name: z.string() })).optional(),
  credits: z.object({ crew: z.array(z.object({ job: z.string(), name: z.string() })) }).optional(),
  images: z.object({ posters: z.array(z.object({
    file_path: z.string(), width: z.number().positive(), height: z.number().positive(), iso_639_1: text,
  })) }).optional(),
});

export function movieHandler(load: Transport, getKey: () => string | undefined, personal = false) {
  const limit = limiter(60);
  const statusLimit = limiter(120);
  return async (request: Request) => {
    const denied = guard(request, personal);
    if (denied) return denied;
    const { pathname, searchParams: params } = new URL(request.url);
    // 本地开发使用公开路径，Function 接受内部重写后的参数。
    const match = /^\/tmdb-api\/movie\/(\d+)$/.exec(pathname);
    if (pathname !== '/api/tmdb') {
      if (pathname === '/tmdb-api/status') bindPath(params, 'route', 'status');
      else if (pathname === '/tmdb-api/search/movie') bindPath(params, 'route', 'search');
      else if (match) {
        bindPath(params, 'route', 'movie');
        bindPath(params, 'id', match[1]);
      } else return failure(404, 'NOT_FOUND');
    }
    const route = params.get('route');
    const configured = getKey()?.trim();
    if (route === 'status') {
      if (!only(params, ['route'])) return failure(400, 'INVALID_QUERY');
      return statusLimit(request) ?? json({ configured: !!configured });
    }
    const blocked = limit(request);
    if (blocked) return blocked;
    const language = params.get('language') ?? 'zh-CN';
    if (!['zh-CN', 'en-US'].includes(language)) return failure(400, 'INVALID_LANGUAGE');
    const id = params.get('id') ?? '';
    const query = params.get('query')?.trim() ?? '';
    const searchMode = route === 'search';
    if (searchMode) {
      if (!only(params, ['route', 'query', 'language']) || !query || query.length > 100 || /\p{Cc}/u.test(query)) {
        return failure(400, 'INVALID_QUERY');
      }
    } else if (route !== 'movie' || !only(params, ['route', 'id', 'language', 'append_to_response', 'include_image_language'])
      || !/^[1-9]\d{0,9}$/.test(id)
      || (params.has('append_to_response') && params.get('append_to_response') !== 'credits,images')
      || (params.has('include_image_language') && params.get('include_image_language') !== 'zh,en,null')) {
      return failure(400, 'INVALID_MOVIE');
    }
    const key = configured || (personal && request.headers.get('x-tmdb-key')?.trim());
    if (!key) return failure(503, 'TMDB_NOT_CONFIGURED');
    if (key.length > 128) return failure(400, 'INVALID_KEY');
    const url = new URL(searchMode ? 'https://api.themoviedb.org/3/search/movie'
      : 'https://api.themoviedb.org/3/movie/' + id);
    url.searchParams.set('language', language);
    url.searchParams.set('api_key', key);
    if (searchMode) {
      url.searchParams.set('query', query);
      url.searchParams.set('include_adult', 'false');
    } else {
      url.searchParams.set('append_to_response', 'credits,images');
      url.searchParams.set('include_image_language', 'zh,en,null');
    }

    return upstream(load, url, request.signal, false, bytes => {
      const raw: unknown = JSON.parse(new TextDecoder().decode(bytes));
      if (searchMode) {
        const results = search.parse(raw).results.filter(item => !item.adult).slice(0, 20);
        return json({ results }, 200, personal ? 0 : 900);
      }
      const movie = details.parse(raw);
      if (movie.id !== Number(id) || movie.adult) return failure(404, 'NOT_FOUND');
      if (movie.credits) movie.credits.crew = movie.credits.crew.filter(person => person.job === 'Director');
      return json(movie, 200, personal ? 0 : 21600);
    });
  };
}
