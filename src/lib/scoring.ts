import type { DimensionConfig, DimensionScores, RankSlot } from '@/types/movie';

export const DEFAULT_SCORE_STEP = 0.5;
export const MIN_SCORE_STEP = 0.05;
export const MAX_SCORE_STEP = 5;

export function getStepDecimals(step: number): number {
  const safe = Number(step);
  if (!Number.isFinite(safe) || safe <= 0) return 1;
  const text = String(safe);
  const dot = text.indexOf('.');
  return dot === -1 ? 0 : text.length - dot - 1;
}

export function getDisplayDecimals(step: number): number {
  return Math.max(1, Math.min(2, getStepDecimals(step)));
}

export function formatStep(step: number): string {
  const dec = getDisplayDecimals(step);
  return Number(step).toFixed(dec);
}

export function formatScore(value: number, step: number): string {
  // 切换为粗步进后仍显示原来的两位小数。
  const dec = Math.max(getDisplayDecimals(step), Math.min(2, getStepDecimals(value)));
  return Number(value).toFixed(dec);
}

/**
 * 校验自定义评分步进（0.05 ~ 5）。
 */
export function validateScoreStep(raw: number | string): number | null {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < MIN_SCORE_STEP || num > MAX_SCORE_STEP) {
    return null;
  }
  return Number(num.toFixed(2)) === num ? num : null;
}

/**
 * 严格吸附至 [0, 10] 区间与指定步进，彻底消除 IEEE 754 浮点尾巴。
 */
export function snapScore(raw: number, step: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 0;
  const unit = Math.round((validateScoreStep(step) ?? DEFAULT_SCORE_STEP) * 100);
  const value = Math.max(0, Math.min(10, num)) * 100;
  const lower = Math.floor(value / unit) * unit;
  const upper = Math.min(1000, lower + unit);
  return (value + 1e-10 >= (lower + upper) / 2 ? upper : lower) / 100;
}

// 10 永远是终点。即使最后一格不足一个步进，也能原路返回。
export function adjacentScore(value: number, step: number, direction: -1 | 1): number {
  const unit = Math.round((validateScoreStep(step) ?? DEFAULT_SCORE_STEP) * 100);
  const index = value * 100 / unit;
  const next = direction > 0 ? Math.floor(index + 1e-10) + 1 : Math.ceil(index - 1e-10) - 1;
  return Math.max(0, Math.min(1000, next * unit)) / 100;
}

export function getWeightSum(dimensions: DimensionConfig[]): number {
  return dimensions.reduce((acc, item) => acc + (Number(item.weight) || 0), 0);
}

export function calcWeightedTotal(
  scores: DimensionScores,
  dimensions: DimensionConfig[],
): number {
  const sumWeight = getWeightSum(dimensions) || 100;
  let total = 0;
  for (const dim of dimensions) {
    total += (Number(scores[dim.key]) || 0) * (dim.weight / sumWeight);
  }
  return total;
}

export function formatWeightedTotal(
  scores: DimensionScores,
  dimensions: DimensionConfig[],
  step: number,
): string {
  return calcWeightedTotal(scores, dimensions).toFixed(getDisplayDecimals(step));
}

export function calcBoardAverage(
  slots: RankSlot[],
  dimensions: DimensionConfig[],
): number | null {
  const filled = slots.filter((slot) => slot.movie !== null);
  if (filled.length === 0) return null;
  const sum = filled.reduce(
    (acc, slot) => acc + calcWeightedTotal(slot.movie!.scores, dimensions),
    0,
  );
  return sum / filled.length;
}
