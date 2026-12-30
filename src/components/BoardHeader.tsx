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
  editorTools?: React.ReactNode;
  onSortByScore: () => void;
  onExportJson: () => void;
  onAnnualBackup?: () => void;
  onImportJson: (file: File) => void;
  onRestorePrevious?: () => void;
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
  editorTools,
  onSortByScore,
  onExportJson,
  onAnnualBackup,
  onImportJson,
  onRestorePrevious,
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
      className="px-4 sm:px-7 pt-5 sm:pt-6 pb-4 sm:pb-5 border-b"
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

        <div className="sm:text-right flex sm:block items-baseline gap-2">
          <div className="text-xs" style={{ color: 'var(--cv-muted)' }}>
            已录 {filledCount} / 10 部 · 均分
          </div>
          <div
            className="font-serif-display tnum text-2xl font-bold leading-tight sm:mt-0.5"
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
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="px-2.5 py-1 rounded font-medium whitespace-nowrap"
              style={{
                backgroundColor: 'var(--cv-accent-soft)',
                color: 'var(--cv-accent-text)',
              }}
            >
              {isBest ? '最佳 → 第十' : '最烂 → 第十'}
            </span>
            {editorTools}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onSortByScore}
              className="cv-focus cv-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer whitespace-nowrap"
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
              className="cv-focus cv-btn-secondary px-2.5 py-1 rounded cursor-pointer whitespace-nowrap"
            >
              步进与权重
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="cv-focus cv-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer whitespace-nowrap"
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
              className="cv-focus cv-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              备份 JSON
            </button>

            <button type="button" onClick={onAnnualBackup}
              className="cv-focus cv-btn-secondary px-2.5 py-1 rounded cursor-pointer whitespace-nowrap">
              分年备份与合并
            </button>

            <button
              type="button"
              onClick={onRestorePrevious}
              className="cv-focus cv-btn-secondary px-2.5 py-1 rounded cursor-pointer whitespace-nowrap"
            >
              恢复导入前副本
            </button>

            <button
              type="button"
              onClick={onClearBoard}
              className="cv-focus cv-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer whitespace-nowrap"
              style={{ color: 'var(--cv-muted)' }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              清空本榜
            </button>

            <button
              type="button"
              onClick={onSwitchExport}
              className="cv-focus cv-btn-primary inline-flex items-center gap-1 px-3 py-1 rounded cursor-pointer whitespace-nowrap"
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
