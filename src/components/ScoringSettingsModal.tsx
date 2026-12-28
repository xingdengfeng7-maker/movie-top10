import { useEffect, useState } from 'react';
import { allowPersonalKey, hasServerKey, readPersonalKey, savePersonalKey } from '@/lib/tmdb';
import { X } from 'lucide-react';
import { cloneDefaultDimensions } from '@/lib/presets';
import {
  DEFAULT_SCORE_STEP,
  getWeightSum,
  validateScoreStep,
} from '@/lib/scoring';
import type {
  DimensionConfig,
  ListMode,
  ScoringSettings,
  ThemeMode,
} from '@/types/movie';

interface ScoringSettingsModalProps {
  open: boolean;
  settings: ScoringSettings;
  theme: ThemeMode;
  mode: ListMode;
  onClose: () => void;
  onApply: (next: ScoringSettings) => void;
}

const MODAL_STEP_PRESETS = [
  { value: 0.1, label: '±0.1（精细）' },
  { value: 0.2, label: '±0.2' },
  { value: 0.25, label: '±0.25' },
  { value: 0.5, label: '±0.5（默认）' },
  { value: 1, label: '±1.0（整数）' },
];

export function ScoringSettingsModal({
  open,
  settings,
  theme,
  mode,
  onClose,
  onApply,
}: ScoringSettingsModalProps) {
  const [key, setKey] = useState('');
  const [keyError, setKeyError] = useState('');
  const [stepText, setStepText] = useState(String(settings.scoreStep));
  const [draftDims, setDraftDims] = useState<DimensionConfig[]>(
    settings.dimensions,
  );

  useEffect(() => {
    if (!open) {
      setKey('');
      return;
    }
    setKeyError('');
    setKey(readPersonalKey());
    setStepText(String(settings.scoreStep));
    setDraftDims(settings.dimensions.map((d) => ({ ...d })));
  }, [open, settings]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const keyStatusLabel = hasServerKey
    ? '代理已配置'
    : key.trim()
      ? '已填本地 Key'
      : '未配置';
  const keyStatusColor = hasServerKey || key.trim() ? 'var(--cv-ok)' : 'var(--cv-muted)';

  const validStep = validateScoreStep(stepText);
  const sum = getWeightSum(draftDims);
  const canApply = validStep !== null && sum === 100;
  const themeClass = `${theme === 'light' ? 'theme-light' : 'theme-dark'} ${
    mode === 'best' ? 'mode-best' : 'mode-worst'
  }`;

  const handleWeightChange = (index: number, raw: string) => {
    const val = Math.max(0, Math.min(100, Math.round(Number(raw) || 0)));
    setDraftDims((prev) =>
      prev.map((d, i) => (i === index ? { ...d, weight: val } : d)),
    );
  };

  const handleReset = () => {
    setStepText(String(DEFAULT_SCORE_STEP));
    setDraftDims(cloneDefaultDimensions());
  };

  const handleApply = () => {
    if (!canApply || validStep === null) return;
    try {
      if (key !== readPersonalKey()) savePersonalKey(key);
    } catch {
      setKeyError('无法保存个人 Key，请检查浏览器权限');
      return;
    }
    onApply({
      scoreStep: validStep,
      dimensions: draftDims.map((d) => ({ ...d })),
    });
    onClose();
  };

  return (
    <div
      className={`fixed inset-0 z-50 modal-backdrop flex items-center justify-center p-4 ${themeClass}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="scoring-settings-title"
        className="w-full max-w-lg rounded-lg max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl"
        style={{
          backgroundColor: 'var(--cv-surface)',
          border: '1px solid var(--cv-border)',
          color: 'var(--cv-text)',
        }}
      >
        <div
          className="shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 flex items-start justify-between gap-3 border-b"
          style={{
            borderColor: 'var(--cv-border)',
            backgroundColor: 'var(--cv-surface-2)',
          }}
        >
          <div>
            <h2
              id="scoring-settings-title"
              className="font-serif-display text-lg font-bold tracking-tight"
            >
              评分设置
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--cv-muted)' }}>
              自定义评分步进与六维权重，应用后实时同步。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="cv-focus p-1 rounded cursor-pointer hover:opacity-70"
            style={{ color: 'var(--cv-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-5">
          {allowPersonalKey && <section className="space-y-2 pb-4 border-b text-xs" style={{ borderColor: 'var(--cv-border)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-semibold" htmlFor="tmdb-key">
                TMDB 个人 API Key（v3）
              </label>
              <span
                className="px-2 py-0.5 rounded text-[11px]"
                style={{
                  backgroundColor: 'var(--cv-surface-2)',
                  border: '1px solid var(--cv-border)',
                  color: keyStatusColor,
                }}
              >
                {keyStatusLabel}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="tmdb-key"
                type="password"
                autoComplete="off"
                value={key}
                placeholder="留空关闭个人 Key"
                onChange={event => setKey(event.target.value)}
                className="cv-input flex-1 min-w-0 rounded px-3 py-2 text-xs"
                style={{
                  backgroundColor: 'var(--cv-surface-2)',
                  border: '1px solid var(--cv-border-strong)',
                  color: 'var(--cv-text)',
                }}
              />
              {key && (
                <button
                  type="button"
                  onClick={() => setKey('')}
                  className="cv-focus cv-btn-secondary shrink-0 px-2.5 py-2 rounded cursor-pointer"
                  style={{ color: 'var(--cv-muted)' }}
                >
                  清空
                </button>
              )}
            </div>
            <p
              className="rounded px-3 py-2 leading-relaxed"
              style={{
                backgroundColor: 'var(--cv-surface-2)',
                border: '1px dashed var(--cv-border-strong)',
                color: 'var(--cv-muted)',
              }}
            >
              {hasServerKey && '当前优先使用代理配置的 Key。'}
              个人 Key 以明文保存在本浏览器的 localStorage，同源脚本可读取。检索时经本站代理发送至 TMDB，不进入榜单备份。请勿在公共设备上填写。
            </p>
            {keyError && (
              <p role="alert" style={{ color: 'var(--cv-err)' }}>
                {keyError}
              </p>
            )}
          </section>}
          {/* 评分增减步进 */}
          <section
            className="pb-4 border-b"
            style={{ borderColor: 'var(--cv-border)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div>
                <h3 className="text-sm font-semibold">评分增减步进</h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--cv-muted)' }}>
                  控制雷达图拖动吸附、点击轴线与精修浮层 ± 按钮的最小刻度。
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs" style={{ color: 'var(--cv-muted)' }}>
                  ±
                </span>
                <input
                  type="number"
                  min={0.05}
                  max={5}
                  step={0.05}
                  value={stepText}
                  onChange={(e) => setStepText(e.target.value)}
                  className="cv-num-input w-16 rounded px-2 py-1 text-right tnum text-sm font-semibold"
                />
                <span className="text-xs" style={{ color: 'var(--cv-muted)' }}>
                  分
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 text-xs">
              {MODAL_STEP_PRESETS.map((preset) => {
                const active =
                  validStep !== null &&
                  Math.abs(validStep - preset.value) < 1e-6;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setStepText(String(preset.value))}
                    className="cv-focus tnum px-2.5 py-1 rounded cursor-pointer transition-colors"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--cv-accent)',
                            color: 'var(--cv-btn-fg)',
                            border: '1px solid var(--cv-accent)',
                          }
                        : {
                            backgroundColor: 'var(--cv-surface-2)',
                            color: 'var(--cv-text)',
                            border: '1px solid var(--cv-border)',
                          }
                    }
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {validStep === null && (
              <p className="text-xs mt-1.5" style={{ color: 'var(--cv-err)' }}>
                请输入 0.05 到 5 之间的有效步进（如 0.1、0.25、0.5 或 1）。
              </p>
            )}
          </section>

          {/* 六维权重分配 */}
          <section>
            <div className="mb-3">
              <h3 className="text-sm font-semibold">六维权重分配</h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--cv-muted)' }}>
                默认采用方案一（边界精修版），总和须等于 100%。
              </p>
            </div>
            <div className="space-y-3">
              {draftDims.map((dim, idx) => (
                <div
                  key={dim.key}
                  className="flex items-start justify-between gap-4 pb-3"
                  style={{
                    borderBottom:
                      idx < draftDims.length - 1
                        ? '1px solid var(--cv-border-subtle)'
                        : 'none',
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{dim.label}</div>
                    <p
                      className="text-xs leading-relaxed mt-0.5"
                      style={{ color: 'var(--cv-muted)' }}
                    >
                      {dim.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={dim.weight}
                      onChange={(e) => handleWeightChange(idx, e.target.value)}
                      className="cv-num-input w-16 rounded px-2 py-1 text-right tnum text-sm font-semibold"
                    />
                    <span
                      className="text-xs"
                      style={{ color: 'var(--cv-muted)' }}
                    >
                      %
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div
          className="shrink-0 px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 border-t"
          style={{
            borderColor: 'var(--cv-border)',
            backgroundColor: 'var(--cv-surface-2)',
          }}
        >
          <div className="text-xs flex items-center gap-2">
            <span style={{ color: 'var(--cv-muted)' }}>当前总权重：</span>
            <strong
              className="tnum text-sm"
              style={{ color: sum === 100 ? 'var(--cv-ok)' : 'var(--cv-err)' }}
            >
              {sum}%
            </strong>
            <span
              style={{ color: sum === 100 ? 'var(--cv-ok)' : 'var(--cv-err)' }}
            >
              {sum === 100
                ? '✓ 已平衡'
                : sum < 100
                  ? `还差 ${100 - sum}%`
                  : `超出 ${sum - 100}%`}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={handleReset}
              className="cv-focus cv-btn-secondary px-3 py-1.5 rounded cursor-pointer"
              style={{
                backgroundColor: 'var(--cv-surface)',
                borderColor: 'var(--cv-border-strong)',
              }}
            >
              恢复默认
            </button>
            <button
              type="button"
              disabled={!canApply}
              onClick={handleApply}
              className="cv-focus cv-btn-primary px-3.5 py-1.5 rounded cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              应用设置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
