/**
 * 本地目录与 TMDB 共用检索结果，远程详情额外提供海报候选。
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

export type ManualDraft = Pick<MovieSearchResult, 'title' | 'originalTitle' | 'year' | 'director' | 'genre'>
  & Partial<Pick<MovieSearchResult, 'source' | 'externalId' | 'posterUrl'>>;

export interface MovieSearchResponse {
  results: MovieSearchResult[];
  page: number;
  totalPages: number;
  degradedReason?: 'NO_API_KEY' | 'NETWORK_ERROR' | 'RATE_LIMITED';
}
