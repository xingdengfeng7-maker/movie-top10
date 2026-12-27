import { useRef } from 'react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Download, Upload, Trash2, Eye } from 'lucide-react';
import { getDisplayDecimals } from '@/lib/scoring';
import type { DimensionConfig, ListMode, ViewMode } from '@/types/movie';

interface BoardHeaderProps {
  year: number;
  mode: ListMode;
  viewMode: ViewMode;
  dimensions: DimensionConfig[];
  scoreStep: number;
  filledCount: number;
  averageScore: number | null;
  onSortByScore: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onClearBoard: () => void;
  onOpenSettings: () => void;
  onSwitchExport: () => void;
}

export function BoardHeader({
  year,
  mode,
  viewMode,
  dimensions,
  scoreStep,
  filledCount,
  averageScore,
  onSortByScore,
  onExportJson,
  onImportJson,
  onClearBoard,
  onOpenSettings,
  onSwitchExport,
}: BoardHeaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isBest = mode === 'best';
  const isExport = viewMode === 'export';
  const dec = getDisplayDecimals(scoreStep);
  const avgText = averageScore === null ? '--' : averageScore.toFixed(dec);
  const weightLine = dimensions.map((d) => `${d.label} ${d.weight}%`).join(' · ');

  return (
    <div
      className="px-5 sm:px-7 pt-6 pb-5 border-b"
      style={{
        backgroundColor: 'var(--cv-surface)',
        borderColor: 'var(--cv-border)',
      }}
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p
            className="font-serif-display text-xs tracking-wider"
            style={{ color: 'var(--cv-accent-text)' }}
          >
            {isBest
              ? 'Annual Film Selection · Best 10'
              : 'Annual Anti-Recommendation · Worst 10'}
          </p>
          <h1
            className="font-serif-display text-2xl sm:text-3xl font-bold tracking-tight"
            style={{ color: 'var(--cv-text)' }}
          >
            {year} 年度电影{isBest ? '十佳' : '十烂'}
          </h1>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--cv-muted)' }}>
            {weightLine}
          </p>
        </div>

        <div className="text-right">
          <div className="text-xs" style={{ color: 'var(--cv-muted)' }}>
            已录 {filledCount} / 10 部 · 均分
          </div>
          <div
            className="font-serif-display tnum text-2xl font-bold leading-tight mt-0.5"
            style={{ color: 'var(--cv-accent-text)' }}
          >
            {avgText}
          </div>
        </div>
      </div>

      {!isExport && (
        <div
          className="no-print flex flex-wrap items-center justify-between gap-2 pt-3.5 mt-4 border-t text-xs"
          style={{ borderColor: 'var(--cv-border)' }}
        >
          <div className="flex items-center gap-2">
            <span
              className="px-2.5 py-1 rounded font-medium"
              style={{
                backgroundColor: 'var(--cv-accent-soft)',
                color: 'var(--cv-accent-text)',
              }}
            >
              {isBest ? '最佳 → 第十' : '最烂 → 第十'}
            </span>
            <span style={{ color: 'var(--cv-faint)' }}>
              拖动左侧序号可调整名次 · 悬停卡片右上角显现快捷微操作
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSortByScore}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: 'var(--cv-surface-2)',
                border: '1px solid var(--cv-border)',
                color: 'var(--cv-text)',
              }}
            >
              {isBest ? (
                <ArrowDownWideNarrow className="w-3.5 h-3.5" />
              ) : (
                <ArrowUpNarrowWide className="w-3.5 h-3.5" />
              )}
              {isBest ? '按总分降序' : '按总分升序'}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="px-2.5 py-1 rounded cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: 'var(--cv-surface-2)',
                border: '1px solid var(--cv-border)',
                color: 'var(--cv-text)',
              }}
            >
              步进与权重
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: 'var(--cv-surface-2)',
                border: '1px solid var(--cv-border)',
                color: 'var(--cv-text)',
              }}
            >
              <Upload className="w-3.5 h-3.5" />
              导入
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportJson(file);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: 'var(--cv-surface-2)',
                border: '1px solid var(--cv-border)',
                color: 'var(--cv-text)',
              }}
            >
              <Download className="w-3.5 h-3.5" />
              备份 JSON
            </button>

            <button
              type="button"
              onClick={onClearBoard}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: 'var(--cv-surface-2)',
                border: '1px solid var(--cv-border)',
                color: 'var(--cv-muted)',
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              清空本榜
            </button>

            <button
              type="button"
              onClick={onSwitchExport}
              className="inline-flex items-center gap-1 px-3 py-1 rounded font-medium cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: 'var(--cv-accent)',
                color: 'var(--cv-btn-fg)',
              }}
            >
              <Eye className="w-3.5 h-3.5" />
              预览导出长图
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
