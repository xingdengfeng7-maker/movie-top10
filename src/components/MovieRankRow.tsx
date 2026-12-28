import { useRef } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, ArrowUp, ArrowDown, X } from 'lucide-react';
import { RadarScoreCard } from '@/components/RadarScoreCard';
import type {
  DimensionConfig,
  DimensionKey,
  ListMode,
  RankSlot,
  ThemeMode,
} from '@/types/movie';

interface MovieRankRowProps {
  slot: RankSlot;
  rank: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  dimensions: DimensionConfig[];
  scoreStep: number;
  theme: ThemeMode;
  mode: ListMode;
  onMove: (direction: 'up' | 'down') => void;
  onClear: () => void;
  onPickPoster: () => void;
  onReviewChange: (review: string, group: object) => void;
  onScoreChange: (key: DimensionKey, value: number, group?: object) => void;
}

export function MovieRankRow({
  slot,
  rank,
  canMoveUp,
  canMoveDown,
  dimensions,
  scoreStep,
  theme,
  mode,
  onMove,
  onClear,
  onPickPoster,
  onReviewChange,
  onScoreChange,
}: MovieRankRowProps) {
  const reviewGroup = useRef({});
  const movie = slot.movie!;
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: slot.slotId });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : undefined,
    opacity: isDragging ? 0.92 : 1,
    backgroundColor: 'var(--cv-surface)',
    border: isDragging
      ? '1px solid var(--cv-accent)'
      : '1px solid var(--cv-border)',
    boxShadow: isDragging ? 'var(--cv-shadow)' : undefined,
  };

  const rankLabel = String(rank).padStart(2, '0');
  const metaParts = [movie.year, movie.director, movie.genre].filter(Boolean);

  return (
    <article
      ref={setNodeRef}
      style={style}
      className="movie-card rounded-md p-4 sm:p-5"
    >
      <div className="layout-a-grid">
        {/* 左列：可拖拽大号衬线排名 + 2:3 海报 */}
        <div className="layout-a-left flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <button
              type="button"
              {...attributes}
              {...listeners}
              title="按住拖动调整名次"
              className="font-serif-display tnum text-4xl sm:text-[42px] font-bold leading-none tracking-tight touch-none cursor-grab active:cursor-grabbing select-none"
              style={{ color: 'var(--cv-accent)' }}
            >
              {rankLabel}
            </button>
            <span
              className="text-xs tracking-wider"
              style={{ color: 'var(--cv-faint)' }}
            >
              {mode === 'best' ? 'BEST' : 'WORST'}
            </span>
          </div>

          <button
            type="button"
            onClick={onPickPoster}
            title="点击更换电影或海报"
            className="poster-wrap relative poster-frame cursor-pointer text-left"
          >
            <img
              src={movie.posterUrl}
              alt={`${movie.title} 海报`}
              crossOrigin="anonymous"
              className="w-full h-full object-cover block"
            />
            <span
              className="poster-hover-tip absolute inset-x-0 bottom-0 py-1.5 text-center text-xs font-medium"
              style={{
                background: 'rgba(16, 16, 16, 0.72)',
                color: '#F5F4F0',
              }}
            >
              更换海报
            </span>
          </button>
        </div>

        {/* 右列：极简抬头 + 拉宽点评主栏 & 264px 紧凑雷达卡 */}
        <div className="min-w-0 flex flex-col gap-3.5">
          <div
            className="flex items-start justify-between gap-3 pb-2.5 border-b"
            style={{ borderColor: 'var(--cv-border)' }}
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <h3
                  className="text-xl font-bold tracking-tight"
                  style={{ color: 'var(--cv-text)' }}
                >
                  {movie.title}
                </h3>
                {movie.originalTitle && movie.originalTitle !== movie.title && (
                  <span
                    className="text-sm font-serif-display"
                    style={{ color: 'var(--cv-muted)' }}
                  >
                    {movie.originalTitle}
                  </span>
                )}
              </div>
              {metaParts.length > 0 && (
                <p className="text-xs" style={{ color: 'var(--cv-muted)' }}>
                  {metaParts.join(' / ')}
                </p>
              )}
            </div>

            {/* 平时完全隐藏，仅悬停/聚焦整卡时浮现的微操作图标 */}
            <div className="card-micro-actions flex items-center gap-1 shrink-0 text-xs">
              <button
                type="button"
                {...attributes}
                {...listeners}
                title="拖动排序"
                aria-label="拖动排序"
                className="w-6 h-6 rounded flex items-center justify-center touch-none cursor-grab active:cursor-grabbing hover:opacity-80"
                style={{
                  backgroundColor: 'var(--cv-surface-2)',
                  border: '1px solid var(--cv-border)',
                  color: 'var(--cv-muted)',
                }}
              >
                <GripVertical className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canMoveUp}
                onClick={() => onMove('up')}
                title="上移一位"
                aria-label="上移一位"
                className="w-6 h-6 rounded flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-80"
                style={{
                  backgroundColor: 'var(--cv-surface-2)',
                  border: '1px solid var(--cv-border)',
                  color: 'var(--cv-muted)',
                }}
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canMoveDown}
                onClick={() => onMove('down')}
                title="下移一位"
                aria-label="下移一位"
                className="w-6 h-6 rounded flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-80"
                style={{
                  backgroundColor: 'var(--cv-surface-2)',
                  border: '1px solid var(--cv-border)',
                  color: 'var(--cv-muted)',
                }}
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onClear}
                title="清空此名次"
                aria-label="清空此名次"
                className="w-6 h-6 rounded flex items-center justify-center cursor-pointer hover:opacity-80"
                style={{
                  backgroundColor: 'var(--cv-surface-2)',
                  border: '1px solid var(--cv-border)',
                  color: 'var(--cv-muted)',
                }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="dual-col-body">
            {/* 左：拉宽后的唯一简洁文本框 */}
            <div className="relative min-w-0 flex flex-col">
              <textarea
                value={movie.review}
                onFocus={() => { reviewGroup.current = {}; }}
                onChange={(e) => onReviewChange(e.target.value, reviewGroup.current)}
                placeholder="写下你的简短评价：剧本逻辑、视听调度、表演层次或核心短板..."
                className="cv-textarea w-full h-full min-h-[240px] rounded-md px-4 py-3.5 pb-8 text-[14.5px] leading-[1.82] resize-none"
                style={{
                  backgroundColor: 'var(--cv-surface-2)',
                  border: '1px solid var(--cv-border-subtle)',
                  color: 'var(--cv-text)',
                }}
              />
              <span
                className="tnum text-xs pointer-events-none select-none absolute right-3.5 bottom-2.5"
                style={{ color: 'var(--cv-faint)' }}
              >
                {movie.review.length} 字
              </span>
            </div>

            {/* 右：融合总分 + 264px 直操六维雷达图 */}
            <RadarScoreCard
              movieId={movie.id}
              scores={movie.scores}
              dimensions={dimensions}
              scoreStep={scoreStep}
              theme={theme}
              mode={mode}
              onScoreChange={onScoreChange}
            />
          </div>
        </div>
      </div>
    </article>
  );
}
