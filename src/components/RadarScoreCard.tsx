import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  adjacentScore,
  formatScore,
  formatStep,
  formatWeightedTotal,
  snapScore,
} from '@/lib/scoring';
import type {
  DimensionConfig,
  DimensionKey,
  DimensionScores,
  ListMode,
  ThemeMode,
} from '@/types/movie';

interface RadarScoreCardProps {
  movieId: string;
  scores: DimensionScores;
  dimensions: DimensionConfig[];
  scoreStep: number;
  theme: ThemeMode;
  mode: ListMode;
  readOnly?: boolean;
  onScoreChange?: (key: DimensionKey, value: number, group?: object) => void;
}

const RADAR = {
  w: 264,
  h: 204,
  cx: 132,
  cy: 103,
  r: 48,
};

const ANGLES = Array.from(
  { length: 6 },
  (_, i) => (Math.PI * 2 * i) / 6 - Math.PI / 2,
);

function pt(radius: number, angle: number): [number, number] {
  return [
    RADAR.cx + radius * Math.cos(angle),
    RADAR.cy + radius * Math.sin(angle),
  ];
}

function getLabelSpec(index: number): {
  x: number;
  y: number;
  anchor: 'middle' | 'start' | 'end';
  scoreY: number;
} {
  const [vx, vy] = pt(RADAR.r, ANGLES[index]);
  if (index === 0) {
    return { x: RADAR.cx, y: 15, anchor: 'middle', scoreY: 31 };
  }
  if (index === 3) {
    return { x: RADAR.cx, y: 173, anchor: 'middle', scoreY: 189 };
  }
  if (index === 1 || index === 2) {
    return { x: vx + 10, y: vy - 7, anchor: 'start', scoreY: vy + 9 };
  }
  return { x: vx - 10, y: vy - 7, anchor: 'end', scoreY: vy + 9 };
}

interface PopoverState {
  dim: DimensionConfig;
  left: number;
  top: number;
}

interface TooltipState {
  dim: DimensionConfig;
  left: number;
  top: number;
}

export function RadarScoreCard({
  movieId,
  scores,
  dimensions,
  scoreStep,
  theme,
  mode,
  readOnly = false,
  onScoreChange,
}: RadarScoreCardProps) {
  const dragGroup = useRef({});
  const svgRef = useRef<SVGSVGElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const popInputRef = useRef<HTMLInputElement | null>(null);
  const draftChanged = useRef(false);

  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [popover, setPopover] = useState<PopoverState | null>(null);
  const [draftInput, setDraftInput] = useState('');
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const themeClass = `${theme === 'light' ? 'theme-light' : 'theme-dark'} ${
    mode === 'best' ? 'mode-best' : 'mode-worst'
  }`;

  const clientToSvgPoint = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: RADAR.cx, y: RADAR.cy };
    const ptObj = svg.createSVGPoint();
    ptObj.x = clientX;
    ptObj.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: RADAR.cx, y: RADAR.cy };
    return ptObj.matrixTransform(ctm.inverse());
  }, []);

  const svgPointToScore = useCallback(
    (svgPt: { x: number; y: number }, dimIdx: number) => {
      const angle = ANGLES[dimIdx];
      const dx = svgPt.x - RADAR.cx;
      const dy = svgPt.y - RADAR.cy;
      const proj = dx * Math.cos(angle) + dy * Math.sin(angle);
      return snapScore((proj / RADAR.r) * 10, scoreStep);
    },
    [scoreStep],
  );

  // 拖拽顶点全局监听，确保拖出 SVG 边界依然跟手
  useEffect(() => {
    if (draggingIdx === null || readOnly || !onScoreChange) return;

    const handleMove = (e: PointerEvent) => {
      const dim = dimensions[draggingIdx];
      if (!dim) return;
      const next = svgPointToScore(
        clientToSvgPoint(e.clientX, e.clientY),
        draggingIdx,
      );
      if (scores[dim.key] !== next) {
        onScoreChange(dim.key, next, dragGroup.current);
      }
    };

    const handleUp = () => setDraggingIdx(null);

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp, true);
    window.addEventListener('pointercancel', handleUp, true);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp, true);
      window.removeEventListener('pointercancel', handleUp, true);
    };
  }, [
    draggingIdx,
    readOnly,
    onScoreChange,
    dimensions,
    scores,
    clientToSvgPoint,
    svgPointToScore,
  ]);

  // 点击浮层外部关闭
  useEffect(() => {
    if (!popover) return;
    const onDown = (e: PointerEvent) => {
      if (popoverRef.current && popoverRef.current.contains(e.target as Node)) {
        return;
      }
      popInputRef.current?.blur();
      setPopover(null);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [popover]);

  useEffect(() => {
    if (popover && popInputRef.current) {
      popInputRef.current.focus();
      popInputRef.current.select();
    }
  }, [popover]);

  // 键盘在加减按钮上触发榜单撤销时，同步未聚焦的精修框。
  useEffect(() => {
    if (popover && document.activeElement !== popInputRef.current) {
      setDraftInput(formatScore(scores[popover.dim.key], scoreStep));
    }
  }, [popover, scores, scoreStep]);

  // 滚动或窗口尺寸变化时自动收起释义浮标
  useEffect(() => {
    if (!tooltip) return;
    const hide = () => setTooltip(null);
    window.addEventListener('scroll', hide, { passive: true });
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide);
      window.removeEventListener('resize', hide);
    };
  }, [tooltip]);

  const openPopover = (
    dim: DimensionConfig,
    anchorRect: DOMRect,
  ) => {
    setTooltip(null);
    const pw = 204;
    const ph = 86;
    let left = anchorRect.left + anchorRect.width / 2 - pw / 2;
    let top = anchorRect.bottom + 8;
    left = Math.max(8, Math.min(window.innerWidth - pw - 8, left));
    if (top + ph > window.innerHeight - 8) {
      top = Math.max(8, anchorRect.top - ph - 8);
    }
    draftChanged.current = false;
    setDraftInput(formatScore(scores[dim.key], scoreStep));
    setPopover({ dim, left, top });
  };

  const commitScore = (direction?: -1 | 1) => {
    if (!popover || !onScoreChange || (!direction && !draftChanged.current)) return;
    const current = scores[popover.dim.key];
    const value = draftChanged.current && draftInput !== '' && Number.isFinite(Number(draftInput))
      ? snapScore(Number(draftInput), scoreStep) : current;
    const next = direction ? adjacentScore(value, scoreStep, direction) : value;
    draftChanged.current = false;
    if (next !== current) onScoreChange(popover.dim.key, next);
    setDraftInput(formatScore(next, scoreStep));
  };

  const positionTooltip = (
    dim: DimensionConfig,
    x: number,
    y: number,
    pointerType?: string,
  ) => {
    if (readOnly || draggingIdx !== null || popover || pointerType === 'touch') {
      return;
    }
    const tw = 250;
    const th = 72;
    let left = x + 14;
    let top = y - th - 12;
    if (left + tw > window.innerWidth - 12) left = x - tw - 14;
    left = Math.max(12, left);
    if (top < 12) top = y + 18;
    setTooltip({ dim, left, top });
  };

  const rings = [0.25, 0.5, 0.75, 1];
  const polyPts = dimensions
    .map((d, i) => {
      const ratio = Math.max(0, Math.min(10, Number(scores[d.key]) || 0)) / 10;
      const [x, y] = pt(RADAR.r * ratio, ANGLES[i]);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const totalText = formatWeightedTotal(scores, dimensions, scoreStep);
  const stepText = formatStep(scoreStep);

  return (
    <div
      className="radar-panel min-w-0 flex flex-col rounded-md overflow-hidden"
      style={{
        backgroundColor: 'var(--cv-surface-2)',
        border: '1px solid var(--cv-border-subtle)',
      }}
    >
      {/* 融合得分抬头 */}
      <div
        className="px-3.5 py-2 flex items-baseline justify-between gap-2 border-b"
        style={{ borderColor: 'var(--cv-border-subtle)' }}
      >
        <span className="text-xs" style={{ color: 'var(--cv-muted)' }}>
          加权总分
        </span>
        <div className="flex items-baseline gap-1">
          <span
            data-testid={`total-score-${movieId}`}
            className="font-serif-display tnum text-2xl font-bold leading-none"
            style={{ color: 'var(--cv-accent-text)' }}
          >
            {totalText}
          </span>
          <span className="text-xs tnum" style={{ color: 'var(--cv-faint)' }}>
            / 10
          </span>
        </div>
      </div>

      {/* 紧凑 264px 直操六维雷达图（无滑块、无常驻底部提示条） */}
      <div className="px-0.5 py-1.5 flex-1 flex items-center justify-center">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${RADAR.w} ${RADAR.h}`}
          className={`radar-svg w-full max-w-[264px] h-auto mx-auto block ${
            draggingIdx !== null ? 'radar-dragging' : ''
          }`}
          aria-label="六维评分雷达图"
        >
          {/* 同心六边形网格 */}
          {rings.map((factor) => {
            const pts = ANGLES.map((a) => {
              const [x, y] = pt(RADAR.r * factor, a);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            }).join(' ');
            return (
              <polygon
                key={factor}
                points={pts}
                fill="none"
                stroke="var(--cv-border-strong)"
                strokeWidth={factor === 1 ? 1.1 : 0.7}
                strokeDasharray={factor === 1 ? undefined : '2 2'}
              />
            );
          })}

          {/* 轴线 */}
          {ANGLES.map((angle, i) => {
            const [x, y] = pt(RADAR.r, angle);
            return (
              <line
                key={dimensions[i]?.key ?? i}
                x1={RADAR.cx}
                y1={RADAR.cy}
                x2={x.toFixed(1)}
                y2={y.toFixed(1)}
                stroke="var(--cv-border-strong)"
                strokeWidth={0.7}
              />
            );
          })}

          {/* 轴线点击直达热区 */}
          {!readOnly &&
            onScoreChange &&
            dimensions.map((dim, i) => {
              const [x, y] = pt(RADAR.r, ANGLES[i]);
              return (
                <line
                  key={`hit-${dim.key}`}
                  x1={RADAR.cx}
                  y1={RADAR.cy}
                  x2={x.toFixed(1)}
                  y2={y.toFixed(1)}
                  stroke="transparent"
                  strokeWidth={15}
                  strokeLinecap="round"
                  className="radar-axis-hit"
                  onClick={(e) => {
                    const next = svgPointToScore(
                      clientToSvgPoint(e.clientX, e.clientY),
                      i,
                    );
                    onScoreChange(dim.key, next);
                  }}
                />
              );
            })}

          {/* 得分多边形 */}
          <polygon
            points={polyPts}
            fill="var(--cv-accent-soft)"
            stroke="var(--cv-accent)"
            strokeWidth={1.8}
            strokeLinejoin="round"
            style={{ pointerEvents: 'none' }}
          />

          {/* 顶点与拖拽热区 */}
          {dimensions.map((dim, i) => {
            const ratio =
              Math.max(0, Math.min(10, Number(scores[dim.key]) || 0)) / 10;
            const [x, y] = pt(RADAR.r * ratio, ANGLES[i]);
            return (
              <g key={`dot-${dim.key}`}>
                <circle
                  cx={x.toFixed(1)}
                  cy={y.toFixed(1)}
                  r={readOnly ? 2.8 : 4.1}
                  fill="var(--cv-accent)"
                  stroke="var(--cv-surface)"
                  strokeWidth={1.4}
                />
                {!readOnly && (
                  <circle
                    cx={x.toFixed(1)}
                    cy={y.toFixed(1)}
                    r={13}
                    fill="transparent"
                    className="radar-handle"
                    data-testid={`radar-handle-${movieId}-${dim.key}`}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setPopover(null);
                      setTooltip(null);
                      dragGroup.current = {};
                      setDraggingIdx(i);
                    }}
                  />
                )}
              </g>
            );
          })}

          {/* 维度标签（权重紧贴维度名）与可点击分值 */}
          {dimensions.map((dim, i) => {
            const spec = getLabelSpec(i);
            const valText = formatScore(scores[dim.key], scoreStep);
            const rectX =
              spec.anchor === 'middle'
                ? spec.x - 18
                : spec.anchor === 'start'
                  ? spec.x - 2
                  : spec.x - 34;

            return (
              <g
                key={`lbl-${dim.key}`}
                onPointerEnter={(e) =>
                  positionTooltip(dim, e.clientX, e.clientY, e.pointerType)
                }
                onPointerMove={(e) =>
                  positionTooltip(dim, e.clientX, e.clientY, e.pointerType)
                }
                onPointerLeave={() => setTooltip(null)}
              >
                <text
                  x={spec.x.toFixed(1)}
                  y={spec.y.toFixed(1)}
                  textAnchor={spec.anchor}
                  dominantBaseline="central"
                  fill="var(--cv-text)"
                  fontSize="12"
                  fontWeight="500"
                  style={{ cursor: 'help' }}
                >
                  {dim.label}
                  <tspan fill="var(--cv-muted)" fontWeight="400">
                    ({dim.weight}%)
                  </tspan>
                </text>

                {!readOnly ? (
                  <g
                    className="radar-score-btn"
                    data-testid={`radar-score-${movieId}-${dim.key}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      const rect = (
                        e.currentTarget as SVGGElement
                      ).getBoundingClientRect();
                      openPopover(dim, rect);
                    }}
                  >
                    <rect
                      x={rectX.toFixed(1)}
                      y={(spec.scoreY - 10).toFixed(1)}
                      width={36}
                      height={20}
                      fill="transparent"
                    />
                    <text
                      x={spec.x.toFixed(1)}
                      y={spec.scoreY.toFixed(1)}
                      textAnchor={spec.anchor}
                      dominantBaseline="central"
                      fill="var(--cv-accent-text)"
                      fontSize="12.5"
                      fontWeight="700"
                      className="tnum"
                    >
                      {valText}
                    </text>
                  </g>
                ) : (
                  <text
                    x={spec.x.toFixed(1)}
                    y={spec.scoreY.toFixed(1)}
                    textAnchor={spec.anchor}
                    dominantBaseline="central"
                    fill="var(--cv-accent-text)"
                    fontSize="12.5"
                    fontWeight="700"
                    className="tnum"
                  >
                    {valText}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* 跟随式维度释义浮标 Tooltip */}
      {tooltip &&
        createPortal(
          <div
            className={`fixed z-40 pointer-events-none max-w-[250px] rounded-md px-3 py-2 text-xs leading-relaxed shadow-lg ${themeClass}`}
            style={{
              left: tooltip.left,
              top: tooltip.top,
              backgroundColor: 'var(--cv-surface)',
              border: '1px solid var(--cv-border-strong)',
              color: 'var(--cv-text)',
            }}
          >
            <div
              className="font-semibold mb-0.5"
              style={{ color: 'var(--cv-accent-text)' }}
            >
              {tooltip.dim.label}（权重 {tooltip.dim.weight}%）
            </div>
            <div style={{ color: 'var(--cv-muted)' }}>
              {tooltip.dim.description}
            </div>
          </div>,
          document.body,
        )}

      {/* 轻量分值精修浮层（完全跟随主题与当前步进） */}
      {popover &&
        createPortal(
          <div
            ref={popoverRef}
            className={`fixed z-50 rounded-md p-2.5 shadow-xl text-xs ${themeClass}`}
            style={{
              left: popover.left,
              top: popover.top,
              backgroundColor: 'var(--cv-surface)',
              border: '1px solid var(--cv-border-strong)',
              color: 'var(--cv-text)',
            }}
          >
            <div className="flex items-center justify-between gap-3 mb-2">
              <span className="font-medium" style={{ color: 'var(--cv-text)' }}>
                {popover.dim.label} ({popover.dim.weight}%)
              </span>
              <button
                type="button"
                aria-label="关闭"
                onClick={() => setPopover(null)}
                className="cv-focus cursor-pointer rounded px-1 text-sm leading-none hover:opacity-70"
                style={{ color: 'var(--cv-muted)' }}
              >
                ×
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={e => { commitScore(-1); e.currentTarget.focus(); }}
                className="cv-focus cv-btn-secondary tnum h-8 px-2.5 rounded cursor-pointer font-medium"
              >
                −{stepText}
              </button>
              <input
                ref={popInputRef}
                type="number"
                min={0}
                max={10}
                step={scoreStep}
                value={draftInput}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  draftChanged.current = true;
                  setDraftInput(e.target.value);
                }}
                onBlur={() => commitScore()}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    e.preventDefault();
                    commitScore(e.key === 'ArrowUp' ? 1 : -1);
                  } else if (e.key === 'Enter' || e.key === 'Escape') {
                    e.preventDefault();
                    if (e.key === 'Enter') commitScore();
                    draftChanged.current = false;
                    setPopover(null);
                  }
                }}
                className="cv-num-input w-16 h-8 rounded text-center tnum text-sm font-semibold"
              />
              <button
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={e => { commitScore(1); e.currentTarget.focus(); }}
                className="cv-focus cv-btn-secondary tnum h-8 px-2.5 rounded cursor-pointer font-medium"
              >
                +{stepText}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
