export type ListMode = 'best' | 'worst';
export type ThemeMode = 'light' | 'dark';
export type ViewMode = 'edit' | 'export';

export type DimensionKey =
  | 'script'
  | 'av'
  | 'narrative'
  | 'acting'
  | 'theme'
  | 'completion';

export interface DimensionConfig {
  key: DimensionKey;
  label: string;
  weight: number;
  description: string;
}

export type DimensionScores = Record<DimensionKey, number>;

export interface MovieEntry {
  id: string;
  /** 可选外部片库来源标记（Stage 2 接入 TMDB） */
  source?: 'demo' | 'manual' | 'tmdb';
  externalId?: string;
  title: string;
  originalTitle: string;
  year: string;
  director: string;
  genre: string;
  /** 2:3 竖版海报地址（Base64 SVG / DataURL / 同源代理 URL） */
  posterUrl: string;
  review: string;
  scores: DimensionScores;
}

export type MovieDetails = Omit<MovieEntry, 'id' | 'review' | 'scores'>;
export type MovieChange = 'same' | 'reset' | 'keep';

export interface RankSlot {
  slotId: string;
  movie: MovieEntry | null;
}

export interface YearBoard {
  year: number;
  best: RankSlot[];
  worst: RankSlot[];
  createdAt: string;
  updatedAt: string;
}

export interface ScoringSettings {
  scoreStep: number;
  dimensions: DimensionConfig[];
}

export interface AppStateSnapshot {
  schemaVersion: 1;
  activeYear: number;
  activeMode: ListMode;
  theme: ThemeMode;
  scoring: ScoringSettings;
  boards: Record<number, YearBoard>;
}
