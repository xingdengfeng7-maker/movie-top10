import { createInitialSnapshot } from '@/lib/presets';
import { getWeightSum, validateScoreStep } from '@/lib/scoring';
import type { AppStateSnapshot } from '@/types/movie';

/**
 * Stage 1 轻量 localStorage 持久化。
 * TODO(Stage 2 - Codex): 升级为 IndexedDB（idb-keyval），并自动从 STORAGE_KEY 平滑迁移；
 * 同时使用 Zod 严格校验 JSON 导入导出备份。
 */
export const STORAGE_KEY = 'movie-top10-state-v1';

export function loadSnapshot(): AppStateSnapshot {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSnapshot();
    const parsed = JSON.parse(raw) as Partial<AppStateSnapshot>;
    if (
      parsed.schemaVersion !== 1 ||
      !parsed.boards ||
      typeof parsed.boards !== 'object' ||
      !parsed.scoring ||
      !Array.isArray(parsed.scoring.dimensions)
    ) {
      return createInitialSnapshot();
    }
    const validStep = validateScoreStep(parsed.scoring.scoreStep);
    if (validStep === null || getWeightSum(parsed.scoring.dimensions) !== 100) {
      return createInitialSnapshot();
    }
    const activeYear =
      typeof parsed.activeYear === 'number' && parsed.boards[parsed.activeYear]
        ? parsed.activeYear
        : Number(Object.keys(parsed.boards)[0]);
    if (!activeYear || !parsed.boards[activeYear]) {
      return createInitialSnapshot();
    }
    return {
      schemaVersion: 1,
      activeYear,
      activeMode: parsed.activeMode === 'worst' ? 'worst' : 'best',
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      scoring: {
        scoreStep: validStep,
        dimensions: parsed.scoring.dimensions,
      },
      boards: parsed.boards,
    };
  } catch {
    return createInitialSnapshot();
  }
}

export function saveSnapshot(snapshot: AppStateSnapshot): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function downloadSnapshotJson(snapshot: AppStateSnapshot): void {
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `movie-top10-backup-${snapshot.activeYear}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseSnapshotJson(rawText: string): AppStateSnapshot | null {
  try {
    const parsed = JSON.parse(rawText) as Partial<AppStateSnapshot>;
    if (
      parsed.schemaVersion !== 1 ||
      !parsed.boards ||
      typeof parsed.boards !== 'object' ||
      !parsed.scoring ||
      !Array.isArray(parsed.scoring.dimensions) ||
      parsed.scoring.dimensions.length !== 6
    ) {
      return null;
    }
    const validStep = validateScoreStep(parsed.scoring.scoreStep);
    if (validStep === null || getWeightSum(parsed.scoring.dimensions) !== 100) {
      return null;
    }
    const years = Object.keys(parsed.boards).map(Number).filter(Number.isFinite);
    if (years.length === 0) return null;
    const activeYear =
      typeof parsed.activeYear === 'number' && parsed.boards[parsed.activeYear]
        ? parsed.activeYear
        : years[0];
    return {
      schemaVersion: 1,
      activeYear,
      activeMode: parsed.activeMode === 'worst' ? 'worst' : 'best',
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      scoring: {
        scoreStep: validStep,
        dimensions: parsed.scoring.dimensions,
      },
      boards: parsed.boards,
    };
  } catch {
    return null;
  }
}
