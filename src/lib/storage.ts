import { get, update } from 'idb-keyval';
import { z } from 'zod';
import { createInitialSnapshot } from '@/lib/presets';
import { MAX_SCORE_STEP, MIN_SCORE_STEP } from '@/lib/scoring';
import { normalizePosterUrl, downloadBlob } from '@/lib/image';
import type { AppStateSnapshot } from '@/types/movie';

export const STORAGE_KEY = 'movie-top10-state-v1';

const dimension = z.enum(['script', 'av', 'narrative', 'acting', 'theme', 'completion']);
const name = z.string().refine(value => !!value.trim(), '不能为空');
const year = z.int().min(1900).max(2100);
const movie = z.strictObject({
  id: name,
  source: z.enum(['demo', 'manual', 'tmdb']).optional(),
  externalId: z.string().optional(),
  title: name,
  originalTitle: z.string(),
  year: z.string(),
  director: z.string(),
  genre: z.string(),
  posterUrl: name.transform(normalizePosterUrl).refine(Boolean, '海报地址无效'),
  review: z.string(),
  scores: z.record(dimension, z.number().min(0, '分值不能低于 0').max(10, '分值不能超过 10')),
});
const slots = z.array(z.strictObject({ slotId: name, movie: movie.nullable() }))
  .length(10, '每张榜单必须有 10 个槽位')
  .refine(items => new Set(items.map(item => item.slotId)).size === items.length, '槽位 ID 重复');
const board = z.strictObject({
  year, best: slots, worst: slots,
  createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
});
const schema = z.strictObject({
  schemaVersion: z.literal(1, '不支持此备份版本，仅支持版本 1'),
  activeYear: year,
  activeMode: z.enum(['best', 'worst']),
  theme: z.enum(['light', 'dark']),
  scoring: z.strictObject({
    scoreStep: z.number().min(MIN_SCORE_STEP, '步进不能小于 0.05').max(MAX_SCORE_STEP, '步进不能超过 5')
      .refine(step => Number(step.toFixed(2)) === step, '步进最多保留两位小数'),
    dimensions: z.array(z.strictObject({
      key: dimension, label: name, description: z.string(), weight: z.number().min(0).max(100),
    })).length(6, '需要六个评分维度')
      .refine(dims => new Set(dims.map(d => d.key)).size === 6, '评分维度不能重复')
      .refine(dims => dims.reduce((sum, d) => sum + d.weight, 0) === 100, '六维权重总和必须为 100%'),
  }),
  boards: z.record(z.string().regex(/^\d{4}$/), board)
    .refine(boards => Object.entries(boards).every(([key, b]) => Number(key) === b.year), '榜单年份与索引不符'),
}).refine(data => !!data.boards[data.activeYear], '找不到当前年度榜单');

function validate(value: unknown): AppStateSnapshot {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    const reason = /[\u4e00-\u9fff]/.test(issue.message) ? issue.message : '字段缺失、类型错误或含未知内容';
    throw new Error(`${issue.path.join('.') || '备份结构'} · ${reason}`);
  }
  return result.data;
}

export function parseSnapshotJson(raw: string): AppStateSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('文件不是有效的 JSON');
  }
  return validate(parsed);
}

export interface Archive {
  revision: number;
  snapshot: AppStateSnapshot;
}

export class ConflictError extends Error {}

export async function loadSnapshot(): Promise<Archive> {
  let stored = await get<Archive>(STORAGE_KEY);
  if (stored === undefined) {
    // 同时启动的标签页只初始化一次。保留旧原文，迁移或写入失败也不覆盖。
    const raw = localStorage.getItem(STORAGE_KEY);
    const snapshot = raw === null ? createInitialSnapshot() : parseSnapshotJson(raw);
    await update<Archive>(STORAGE_KEY, current => {
      stored = current ?? { revision: 1, snapshot };
      return stored;
    });
  }
  if (!stored || !Number.isSafeInteger(stored.revision)) throw new Error('本地档案版本异常');
  return { revision: stored.revision, snapshot: validate(stored.snapshot) };
}

export function saveSnapshot(snapshot: AppStateSnapshot, revision: number) {
  // 比较与写入必须在同一个 IndexedDB readwrite 事务内完成。
  return update<Archive>(STORAGE_KEY, current => {
    if (current?.revision !== revision) throw new ConflictError();
    return { revision: revision + 1, snapshot };
  });
}

export function downloadSnapshotJson(snapshot: AppStateSnapshot) {
  const blob = new Blob([JSON.stringify(validate(snapshot), null, 2)], { type: 'application/json' });
  downloadBlob(blob, `movie-top10-backup-${snapshot.activeYear}.json`);
}
