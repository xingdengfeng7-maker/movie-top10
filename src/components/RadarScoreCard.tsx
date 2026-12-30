import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { visibleArea, watchViewport } from '@/lib/viewport';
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
  anchor: SVGGElement;
}

interface Drag {
  pointerId: number;
  index: number;
  coincident: number[];
  start: { x: number; y: number };
  moved: boolean;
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
  const drag = useRef<Drag | null>(null);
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

  // 轴线和透明顶点热区都按点到六条射线的投影判定，避免由 SVG 绘制顺序抢占。
  const tapAxis = (point: { x: number; y: number }) => {
    const dx = point.x - RADAR.cx;
    const dy = point.y - RADAR.cy;
    if (Math.hypot(dx, dy) < 2) return; // 中心没有方向，零分仍可拖入或精修。
    const projections = ANGLES.map(angle => dx * Math.cos(angle) + dy * Math.sin(angle));
    const index = projections.indexOf(Math.max(...projections));
    onScoreChange?.(dimensions[index].key, svgPointToScore(point, index));
  };

  // 只接受发起拖动的主指针，捕获后越出 SVG 也可继续拖动。
  const startDrag = (e: React.PointerEvent<SVGCircleElement>, index: number) => {
    if (drag.current || !e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    popInputRef.current?.blur();
    setPopover(null);
    setTooltip(null);
    const point = clientToSvgPoint(e.clientX, e.clientY);
    // 低分时多个透明热区会重叠，先选距触点最近的可见顶点。
    let distance = Infinity;
    const zeros: number[] = [];
    dimensions.forEach((dim, i) => {
      const value = scores[dim.key];
      if (value === 0) zeros.push(i);
      const [x, y] = pt(RADAR.r * value / 10, ANGLES[i]);
      const d = Math.hypot(x - point.x, y - point.y);
      if (d < distance) {
        distance = d;
        index = i;
      }
    });
    drag.current = { pointerId: e.pointerId, index, start: point, moved: false, coincident: zeros.includes(index) ? zeros : [] };
    setDraggingIdx(index);
  };

  const moveDrag = (e: React.PointerEvent<SVGCircleElement>) => {
    const active = drag.current;
    if (!active || active.pointerId !== e.pointerId || !onScoreChange) return;
    const point = clientToSvgPoint(e.clientX, e.clientY);
    // 半分仅占 2.4 个 SVG 单位。鼠标保留细微拖动，触屏仍过滤手指抖动。
    const threshold = e.pointerType === 'touch' ? 3 : 0.5;
    if (!active.moved && Math.hypot(point.x - active.start.x, point.y - active.start.y) < threshold) return;
    active.moved = true;
    if (active.coincident.length > 1) {
      // 多个 0 分顶点重合时，沿第一次向外拖动的方向锁定维度。
      const dx = point.x - RADAR.cx;
      const dy = point.y - RADAR.cy;
      if (Math.hypot(dx, dy) < 3) return;
      const projection = (i: number) => dx * Math.cos(ANGLES[i]) + dy * Math.sin(ANGLES[i]);
      active.index = active.coincident.reduce((a, b) => projection(a) > projection(b) ? a : b);
      active.coincident = [];
      setDraggingIdx(active.index);
    }
    const dim = dimensions[active.index];
    const next = svgPointToScore(point, active.index);
    onScoreChange(dim.key, next, active);
  };

  const finishDrag = useCallback((pointerId?: number) => {
    if (!drag.current || (pointerId !== undefined && pointerId !== drag.current.pointerId)) return;
    drag.current = null;
    setDraggingIdx(null);
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || readOnly) return;
    // 部分浏览器只按整幅 SVG 判定 touch-action，拖动圆点时仍会滚页并取消指针。
    const guardDrag = (event: TouchEvent) => {
      const handle = event.target instanceof Element && event.target.closest('.radar-handle');
      if (event.cancelable && (handle || drag.current)) event.preventDefault();
    };
    svg.addEventListener('touchstart', guardDrag, { passive: false });
    return () => svg.removeEventListener('touchstart', guardDrag);
  }, [readOnly]);

  useEffect(() => {
    if (draggingIdx === null) return;
    const cancel = () => finishDrag();
    window.addEventListener('blur', cancel);
    document.addEventListener('visibilitychange', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      document.removeEventListener('visibilitychange', cancel);
    };
  }, [draggingIdx, finishDrag]);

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
    const onFocus = (event: FocusEvent) => {
      if (event.target instanceof Node && !popoverRef.current?.contains(event.target)) setPopover(null);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('focusin', onFocus);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('focusin', onFocus);
    };
  }, [popover]);

  useLayoutEffect(() => {
    const panel = popoverRef.current;
    if (!popover || !panel) return;
    const position = () => {
      const area = visibleArea();
      panel.style.maxWidth = Math.max(0, area.width - 16) + 'px';
      panel.style.maxHeight = Math.max(0, area.height - 16) + 'px';
      const anchor = popover.anchor.getBoundingClientRect();
      const x = anchor.left + (anchor.width - panel.offsetWidth) / 2;
      const maxY = area.top + area.height - panel.offsetHeight - 8;
      const y = anchor.bottom + 8 <= maxY ? anchor.bottom + 8 : anchor.top - panel.offsetHeight - 8;
      panel.style.left = Math.max(area.left + 8, Math.min(x, area.left + area.width - panel.offsetWidth - 8)) + 'px';
      panel.style.top = Math.max(area.top + 8, Math.min(y, maxY)) + 'px';
    };
    position();
    popInputRef.current?.focus({ preventScroll: true });
    popInputRef.current?.select();
    const stop = watchViewport(position);
    window.addEventListener('scroll', position, { passive: true });
    return () => {
      stop();
      window.removeEventListener('scroll', position);
    };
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

  const openPopover = (dim: DimensionConfig, anchor: SVGGElement) => {
    if (drag.current) return;
    setTooltip(null);
    draftChanged.current = false;
    setDraftInput(formatScore(scores[dim.key], scoreStep));
    setPopover({ dim, anchor });
  };

  const closePopover = () => {
    draftChanged.current = false;
    setPopover(null);
    popover?.anchor.focus({ preventScroll: true });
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
                    if (drag.current) return;
                    tapAxis(clientToSvgPoint(e.clientX, e.clientY));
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
                    onPointerDown={e => startDrag(e, i)}
                    onPointerMove={moveDrag}
                    onPointerUp={e => {
                      const active = drag.current;
                      if (!active || active.pointerId !== e.pointerId) return;
                      if (!active.moved) tapAxis(active.start);
                      finishDrag(e.pointerId);
                    }}
                    onPointerCancel={e => finishDrag(e.pointerId)}
                    onLostPointerCapture={e => finishDrag(e.pointerId)}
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
                    role="button"
                    tabIndex={0}
                    aria-label={`精修${dim.label}评分，当前 ${valText} 分`}
                    aria-expanded={popover?.dim.key === dim.key}
                    onClick={e => openPopover(dim, e.currentTarget)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openPopover(dim, e.currentTarget);
                      }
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
            role="group"
            aria-label={popover.dim.label + '评分精修'}
            onKeyDown={e => {
              if (e.key === 'Escape') {
                e.preventDefault();
                closePopover();
              }
            }}
            className={`score-popover fixed z-50 rounded-md p-2.5 shadow-xl text-xs overflow-auto ${themeClass}`}
            style={{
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
                onClick={closePopover}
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
                aria-label={popover.dim.label + '评分'}
                inputMode="decimal"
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
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    commitScore();
                    closePopover();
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
