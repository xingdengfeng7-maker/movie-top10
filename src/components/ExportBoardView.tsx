import { useLayoutEffect, useRef, useState } from 'react';
import { exportPng, pngSize, type PngScale } from '@/lib/export';
import { Printer, ArrowLeft, Download, Loader2 } from 'lucide-react';
import { BoardHeader } from '@/components/BoardHeader';
import { RadarScoreCard } from '@/components/RadarScoreCard';
import { calcBoardAverage, getDisplayDecimals } from '@/lib/scoring';
import type {
  DimensionConfig,
  ListMode,
  RankSlot,
  ThemeMode,
} from '@/types/movie';

interface ExportBoardViewProps {
  year: number;
  mode: ListMode;
  theme: ThemeMode;
  slots: RankSlot[];
  dimensions: DimensionConfig[];
  scoreStep: number;
  onBackToEdit: () => void;
}

export function ExportBoardView({
  year,
  mode,
  theme,
  slots,
  dimensions,
  scoreStep,
  onBackToEdit,
}: ExportBoardViewProps) {
  const board = useRef<HTMLDivElement>(null);
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState<PngScale | null>(null);
  const [error, setError] = useState('');
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const root = board.current!;
    const measure = () => setSize({ width: root.offsetWidth, height: root.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => {
      observer.disconnect();
      active.current?.abort();
    };
  }, [slots, dimensions]);

  const standard = pngSize(size.width, size.height, 1);
  const high = pngSize(size.width, size.height, 2);
  const hint = !standard.allowed ? '长图尺寸超限，请缩短短评或打印为 PDF。'
    : !high.allowed ? '2× 尺寸超限，可下载 1× PNG 或打印为 PDF。'
    : high.large ? '长图较大，内存有限时建议下载 1× PNG。'
    : '已隐藏空名次和编辑控件。';
  async function download(scale: PngScale) {
    if (!board.current || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(scale);
    setError('');
    try {
      const filename = `${year}-年度电影${mode === 'best' ? '十佳' : '十烂'}${scale === 1 ? '-1x' : ''}.png`;
      await exportPng(board.current, filename, scale, controller.signal);
    } catch (reason) {
      if (controller.signal.aborted) return;
      const message = reason instanceof Error && /[\u4e00-\u9fff]/.test(reason.message)
        ? reason.message : '导出失败';
      setError(message + (scale === 2 ? '。也可尝试 1× PNG 或打印为 PDF。' : '。也可打印为 PDF。'));
    } finally {
      active.current = null;
      setBusy(null);
    }
  }
  const filledEntries = slots
    .map((slot, idx) => ({ slot, rank: idx + 1 }))
    .filter((entry) => entry.slot.movie !== null);

  const avg = calcBoardAverage(slots, dimensions);
  const dec = getDisplayDecimals(scoreStep);
  const avgText = avg === null ? '--' : avg.toFixed(dec);

  return (
    <div className="space-y-3">
      {/* 导出操作提示条（不进入打印/导图容器） */}
      <div
        className="no-print flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 rounded-md text-xs"
        style={{
          backgroundColor: 'var(--cv-surface)',
          border: error ? '1px solid var(--cv-err)' : '1px solid var(--cv-border)',
          color: 'var(--cv-muted)',
        }}
      >
        <div className="min-w-0 space-y-1 break-words">
          {error && <p role="alert" style={{ color: 'var(--cv-err)' }}>{error}</p>}
          {filledEntries.length > 0 && (
            <>
              <p>{hint}</p>
              <p className="tnum flex flex-wrap gap-x-4 gap-y-1">
                <span className="whitespace-nowrap">1× {standard.label}</span>
                <span className="whitespace-nowrap">2× {high.label}</span>
              </p>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBackToEdit}
            className="cv-focus cv-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 rounded cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            返回编辑
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="cv-focus cv-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 rounded cursor-pointer whitespace-nowrap"
            style={{ borderColor: 'var(--cv-border-strong)' }}
          >
            <Printer className="w-3.5 h-3.5" />
            打印 / 存为 PDF
          </button>
          {busy ? (
            <button type="button" onClick={() => active.current?.abort()}
              className="cv-focus cv-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 rounded cursor-pointer">
              <Loader2 size={14} className="animate-spin" />
              取消生成 {busy}× PNG
            </button>
          ) : (
            ([1, 2] as const).map(scale => (
              <button
                key={scale}
                type="button"
                disabled={!filledEntries.length || !(scale === 2 ? high : standard).allowed}
                onClick={() => download(scale)}
                className={`cv-focus ${scale === 2 ? 'cv-btn-primary' : 'cv-btn-secondary'} inline-flex items-center gap-1.5 px-3 py-1.5 rounded cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed`}
              >
                <Download size={14} />
                下载 {scale}× PNG
              </button>
            ))
          )}
        </div>
      </div>

      <div
        ref={board}
        id="export-board-root"
        className="rounded-lg overflow-hidden"
        style={{
          backgroundColor: 'var(--cv-bg)',
          border: '1px solid var(--cv-border)',
          boxShadow: 'var(--cv-shadow)',
        }}
      >
        <BoardHeader
          year={year}
          mode={mode}
          viewMode="export"
          dimensions={dimensions}
          scoreStep={scoreStep}
          filledCount={filledEntries.length}
          averageScore={avg}
          onSortByScore={() => {}}
          onExportJson={() => {}}
          onImportJson={() => {}}
          onClearBoard={() => {}}
          onOpenSettings={() => {}}
          onSwitchExport={() => {}}
        />

        <div className="p-4 sm:p-5 space-y-4">
          {filledEntries.length === 0 ? (
            <div
              className="py-12 text-center text-sm rounded-md"
              style={{
                backgroundColor: 'var(--cv-surface)',
                border: '1px dashed var(--cv-border-strong)',
                color: 'var(--cv-muted)',
              }}
            >
              当前榜单尚未收录电影，返回编辑工作台添加后即可生成净版长图。
            </div>
          ) : (
            filledEntries.map(({ slot, rank }) => {
              const movie = slot.movie!;
              const longReview = movie.review.length > 500 || movie.review.split('\n').length > 28;
              const rankLabel = String(rank).padStart(2, '0');
              const metaParts = [movie.year, movie.director, movie.genre].filter(
                Boolean,
              );

              return (
                <article
                  key={slot.slotId}
                  className={`rounded-md p-4 sm:p-5 ${longReview ? 'long-review' : ''}`}
                  style={{
                    backgroundColor: 'var(--cv-surface)',
                    border: '1px solid var(--cv-border)',
                  }}
                >
                  <div className="layout-a-grid">
                    <div className="layout-a-left flex flex-col gap-2">
                      <div className="flex items-baseline justify-between">
                        <span
                          className="font-serif-display tnum text-4xl sm:text-[42px] font-bold leading-none tracking-tight"
                          style={{ color: 'var(--cv-accent)' }}
                        >
                          {rankLabel}
                        </span>
                        <span
                          className="text-xs tracking-wider"
                          style={{ color: 'var(--cv-faint)' }}
                        >
                          {mode === 'best' ? 'BEST' : 'WORST'}
                        </span>
                      </div>
                      <div className="poster-frame">
                        <img
                          src={movie.posterUrl}
                          alt={`${movie.title} 海报`}
                          crossOrigin="anonymous"
                          className="w-full h-full object-cover block"
                        />
                      </div>
                    </div>

                    <div className="min-w-0 flex flex-col gap-3.5">
                      <div
                        className="pb-2.5 border-b"
                        style={{ borderColor: 'var(--cv-border)' }}
                      >
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                          <h3
                            className="text-xl font-bold tracking-tight"
                            style={{ color: 'var(--cv-text)' }}
                          >
                            {movie.title}
                          </h3>
                          {movie.originalTitle &&
                            movie.originalTitle !== movie.title && (
                              <span
                                className="text-sm font-serif-display"
                                style={{ color: 'var(--cv-muted)' }}
                              >
                                {movie.originalTitle}
                              </span>
                            )}
                        </div>
                        {metaParts.length > 0 && (
                          <p
                            className="text-xs mt-0.5"
                            style={{ color: 'var(--cv-muted)' }}
                          >
                            {metaParts.join(' / ')}
                          </p>
                        )}
                      </div>

                      <div className="dual-col-body">
                        <div className="flex flex-col justify-center px-1 py-2">
                          <p
                            className="text-[15px] leading-[1.9] whitespace-pre-wrap"
                            style={{
                              color: movie.review
                                ? 'var(--cv-text)'
                                : 'var(--cv-faint)',
                              maxWidth: '44em',
                            }}
                          >
                            {movie.review || '（暂未填写短评）'}
                          </p>
                        </div>

                        <RadarScoreCard
                          movieId={`export-${movie.id}`}
                          scores={movie.scores}
                          dimensions={dimensions}
                          scoreStep={scoreStep}
                          theme={theme}
                          mode={mode}
                          readOnly
                        />
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        <footer
          className="px-5 sm:px-7 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs border-t"
          style={{
            backgroundColor: 'var(--cv-surface)',
            borderColor: 'var(--cv-border)',
            color: 'var(--cv-muted)',
          }}
        >
          <span>
            已收录：
            <strong className="tnum" style={{ color: 'var(--cv-text)' }}>
              {filledEntries.length} / 10
            </strong>{' '}
            部 · 榜单均分：
            <strong className="tnum" style={{ color: 'var(--cv-accent-text)' }}>
              {avgText}
            </strong>{' '}
            / 10
          </span>
          <span className="font-serif-display">
            Personal Film Archive · {year} Edition
          </span>
        </footer>
      </div>
    </div>
  );
}
