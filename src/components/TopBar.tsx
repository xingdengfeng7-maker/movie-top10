import React, { useState } from 'react';
import { SlidersHorizontal, Plus, Moon, Sun } from 'lucide-react';
import { formatStep } from '@/lib/scoring';
import type { ListMode, ThemeMode, ViewMode } from '@/types/movie';

interface TopBarProps {
  years: number[];
  activeYear: number;
  activeMode: ListMode;
  viewMode: ViewMode;
  theme: ThemeMode;
  scoreStep: number;
  onYearChange: (year: number) => void;
  onCreateYear: (year: number) => void;
  onModeChange: (mode: ListMode) => void;
  onViewModeChange: (view: ViewMode) => void;
  onThemeChange: (theme: ThemeMode) => void;
  onStepPreset: (step: number) => void;
  onOpenSettings: () => void;
}

const STEP_PRESETS = [0.1, 0.5, 1];

export function TopBar({
  years,
  activeYear,
  activeMode,
  viewMode,
  theme,
  scoreStep,
  onYearChange,
  onCreateYear,
  onModeChange,
  onViewModeChange,
  onThemeChange,
  onStepPreset,
  onOpenSettings,
}: TopBarProps) {
  const [addingYear, setAddingYear] = useState(false);
  const [yearInput, setYearInput] = useState(String(activeYear - 1));

  const matchedPreset = STEP_PRESETS.some((p) => Math.abs(scoreStep - p) < 1e-6);

  const handleConfirmYear = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(yearInput);
    if (Number.isInteger(num) && num >= 1900 && num <= 2100) {
      onCreateYear(num);
      setAddingYear(false);
    }
  };

  return (
    <header
      className="no-print sticky top-0 z-30 border-b"
      style={{
        backgroundColor: 'var(--cv-surface)',
        borderColor: 'var(--cv-border)',
      }}
    >
      <div className="max-w-[1040px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
          {/* 标识 */}
          <div
            className="flex items-center gap-2 pr-3 border-r"
            style={{ borderColor: 'var(--cv-border)' }}
          >
            <span
              className="inline-flex items-center justify-center w-6 h-6 rounded font-serif-display font-bold text-xs"
              style={{
                border: '1px solid var(--cv-border-strong)',
                color: 'var(--cv-accent-text)',
                backgroundColor: 'var(--cv-surface-2)',
              }}
            >
              10
            </span>
            <span
              className="text-sm font-semibold tracking-tight whitespace-nowrap"
              style={{ color: 'var(--cv-text)' }}
            >
              年度影志
            </span>
          </div>

          {/* 年份选择与新建 */}
          <div className="flex items-center gap-1.5">
            <select
              aria-label="选择年份"
              value={activeYear}
              onChange={(e) => onYearChange(Number(e.target.value))}
              className="cv-input rounded px-2 py-1 text-xs tnum font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--cv-surface-2)',
                border: '1px solid var(--cv-border)',
                color: 'var(--cv-text)',
              }}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y} 年
                </option>
              ))}
            </select>

            {addingYear ? (
              <form onSubmit={handleConfirmYear} className="flex items-center gap-1">
                <input
                  type="number"
                  min={1900}
                  max={2100}
                  value={yearInput}
                  onChange={(e) => setYearInput(e.target.value)}
                  className="cv-num-input w-16 rounded px-1.5 py-1 text-xs tnum text-center"
                  aria-label="输入新年份"
                  autoFocus
                />
                <button
                  type="submit"
                  className="px-2 py-1 rounded text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--cv-accent)',
                    color: 'var(--cv-btn-fg)',
                  }}
                >
                  创建
                </button>
                <button
                  type="button"
                  onClick={() => setAddingYear(false)}
                  className="px-1.5 py-1 rounded text-xs cursor-pointer"
                  style={{ color: 'var(--cv-muted)' }}
                >
                  取消
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const minYear = Math.min(...years);
                  setYearInput(String(minYear - 1));
                  setAddingYear(true);
                }}
                title="新建年份榜单"
                className="inline-flex items-center justify-center w-6 h-6 rounded cursor-pointer hover:opacity-80"
                style={{
                  backgroundColor: 'var(--cv-surface-2)',
                  border: '1px solid var(--cv-border)',
                  color: 'var(--cv-muted)',
                }}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* 年度十佳 / 年度十烂 */}
          <div
            className="inline-flex rounded p-0.5"
            style={{
              backgroundColor: 'var(--cv-surface-2)',
              border: '1px solid var(--cv-border)',
            }}
          >
            {(
              [
                { value: 'best', label: '年度十佳' },
                { value: 'worst', label: '年度十烂' },
              ] as const
            ).map((opt) => {
              const active = activeMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onModeChange(opt.value)}
                  className="px-2.5 py-1 rounded whitespace-nowrap cursor-pointer transition-colors"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--cv-accent)',
                          color: 'var(--cv-btn-fg)',
                          fontWeight: 500,
                        }
                      : { color: 'var(--cv-muted)' }
                  }
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* 编辑 / 导出预览 */}
          <div
            className="inline-flex rounded p-0.5"
            style={{
              backgroundColor: 'var(--cv-surface-2)',
              border: '1px solid var(--cv-border)',
            }}
          >
            {(
              [
                { value: 'edit', label: '编辑工作台' },
                { value: 'export', label: '导出预览' },
              ] as const
            ).map((opt) => {
              const active = viewMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onViewModeChange(opt.value)}
                  className="px-2.5 py-1 rounded whitespace-nowrap cursor-pointer transition-colors"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--cv-surface)',
                          color: 'var(--cv-text)',
                          fontWeight: 600,
                          boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                        }
                      : { color: 'var(--cv-muted)' }
                  }
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 右侧控制区：步进快捷切换 + 评分设置 + 主题 */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <span style={{ color: 'var(--cv-muted)' }} className="whitespace-nowrap">
              步进
            </span>
            <div
              className="inline-flex rounded p-0.5"
              style={{
                backgroundColor: 'var(--cv-surface-2)',
                border: '1px solid var(--cv-border)',
              }}
            >
              {STEP_PRESETS.map((step) => {
                const active = Math.abs(scoreStep - step) < 1e-6;
                return (
                  <button
                    key={step}
                    type="button"
                    onClick={() => onStepPreset(step)}
                    className="tnum px-2 py-1 rounded whitespace-nowrap cursor-pointer transition-colors"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--cv-surface)',
                            color: 'var(--cv-accent-text)',
                            fontWeight: 600,
                            boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                          }
                        : { color: 'var(--cv-muted)' }
                    }
                  >
                    ±{formatStep(step)}
                  </button>
                );
              })}
            </div>
            {!matchedPreset && (
              <span
                className="tnum px-1.5 py-0.5 rounded whitespace-nowrap"
                style={{
                  border: '1px solid var(--cv-border)',
                  backgroundColor: 'var(--cv-surface-2)',
                  color: 'var(--cv-accent-text)',
                }}
              >
                ±{formatStep(scoreStep)}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded whitespace-nowrap cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: 'var(--cv-surface-2)',
              border: '1px solid var(--cv-border)',
              color: 'var(--cv-text)',
            }}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            评分设置
          </button>

          <button
            type="button"
            onClick={() => onThemeChange(theme === 'light' ? 'dark' : 'light')}
            title={theme === 'light' ? '切换至影院暗房（深色）' : '切换至纸媒刊物（浅色）'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded whitespace-nowrap cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: 'var(--cv-surface-2)',
              border: '1px solid var(--cv-border)',
              color: 'var(--cv-text)',
            }}
          >
            {theme === 'light' ? (
              <>
                <Moon className="w-3.5 h-3.5" />
                <span>暗房</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5" />
                <span>纸媒</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
