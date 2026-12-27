/**
 * 预留给 Stage 2（Codex）接入 TMDB 在线检索与多版海报选择器的类型契约。
 */
export interface PosterOption {
  id: string;
  previewUrl: string;
  fullUrl: string;
  language?: string | null;
  width?: number;
  height?: number;
}

export interface MovieSearchResult {
  source: 'demo' | 'tmdb';
  externalId: string;
  title: string;
  originalTitle: string;
  year: string;
  director: string;
  genre: string;
  posterUrl: string;
  posters?: PosterOption[];
  overview?: string;
}

export interface MovieSearchResponse {
  results: MovieSearchResult[];
  page: number;
  totalPages: number;
  degradedReason?: 'NO_API_KEY' | 'NETWORK_ERROR' | 'RATE_LIMITED';
}
