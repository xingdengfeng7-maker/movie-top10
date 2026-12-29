import { createStore, get, update } from 'idb-keyval';
import { z } from 'zod';
import { createInitialSnapshot } from '@/lib/presets';
import { MAX_SCORE_STEP, MIN_SCORE_STEP } from '@/lib/scoring';
import { normalizePosterUrl, downloadBlob } from '@/lib/image';
import type { AppStateSnapshot } from '@/types/movie';

export const STORAGE_KEY = 'movie-top10-state-v1';
export const MAX_BACKUP_BYTES = 128 * 1024 * 1024;
const store = createStore('keyval-store', 'keyval');
const previousKey = STORAGE_KEY + ':before-import';
const checkpointKey = STORAGE_KEY + ':checkpoint';
const damagedKey = STORAGE_KEY + ':damaged';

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

export class ConflictError extends Error {
  constructor() { super('档案已在其他页面更新，请先下载本页副本并刷新'); }
}

function readArchive(stored: Archive | undefined): Archive {
  if (!stored || !Number.isSafeInteger(stored.revision) || stored.revision < 1) {
    throw new Error('本地档案版本异常');
  }
  return { revision: stored.revision, snapshot: validate(stored.snapshot) };
}

export async function loadSnapshot(): Promise<Archive> {
  let stored = await get<Archive>(STORAGE_KEY, store);
  if (stored === undefined) {
    // 同时启动的标签页只初始化一次。保留旧原文，迁移或写入失败也不覆盖。
    const raw = localStorage.getItem(STORAGE_KEY);
    const snapshot = raw === null ? createInitialSnapshot() : parseSnapshotJson(raw);
    await update<Archive>(STORAGE_KEY, current => {
      stored = current === undefined ? { revision: 1, snapshot } : current;
      return stored;
    }, store);
  }
  return readArchive(stored);
}

// 检查版本、保留副本和替换主档不可分割。同步 put 抛错也必须回滚前面的写入。
function commit(prepare: (current: Archive | undefined, db: IDBObjectStore) => Archive) {
  return store('readwrite', db => new Promise<Archive>((resolve, reject) => {
    const request = db.get(STORAGE_KEY);
    db.transaction.onabort = () => reject(db.transaction.error);
    request.onsuccess = () => {
      try {
        const next = prepare(request.result, db);
        db.put(next, STORAGE_KEY);
        db.transaction.oncomplete = () => resolve(next);
      } catch (error) {
        reject(error);
        db.transaction.abort();
      }
    };
  }));
}

export function saveSnapshot(snapshot: AppStateSnapshot, revision: number, mode: 'edit' | 'import') {
  return commit((current, db) => {
    if (current?.revision !== revision || !Number.isSafeInteger(revision + 1)) throw new ConflictError();
    const next = { revision: revision + 1, snapshot };
    if (mode === 'import') db.put(current, previousKey);
    return next;
  });
}

// 自动副本是可选的，不能因空间不足阻止主档保存，也不能让旧页面覆盖较新的副本。
export function saveCheckpoint(archive: Archive) {
  return update<Archive>(checkpointKey, previous =>
    previous && previous.revision > archive.revision ? previous : archive, store);
}

export async function loadCopy(kind: 'previous' | 'checkpoint') {
  const data = await get<Archive>(kind === 'previous' ? previousKey : checkpointKey, store);
  if (data === undefined) throw new Error('没有可用的本地副本');
  return readArchive(data).snapshot;
}

export async function downloadOriginal() {
  const current = await get<unknown>(STORAGE_KEY, store);
  const raw = current === undefined ? localStorage.getItem(STORAGE_KEY) : JSON.stringify(current);
  if (raw == null) throw new Error('未找到可下载的原始档案');
  downloadBlob(new Blob([raw], { type: 'application/json' }), 'movie-top10-original.json');
}

export function recoverSnapshot(snapshot: AppStateSnapshot) {
  return commit((current, db) => {
    // 恢复页面可能已过期，绝不能覆盖另一个标签页修好的档案。
    if (current !== undefined) {
      try {
        readArchive(current);
      } catch {
        db.put(current, damagedKey);
        const revision = Number.isSafeInteger(current?.revision) && current.revision > 0 &&
          current.revision < Number.MAX_SAFE_INTEGER ? current.revision + 1 : Date.now();
        return { revision, snapshot };
      }
      throw new ConflictError();
    }
    // 仅旧版 localStorage 有记录时始终保留原文。
    return { revision: Date.now(), snapshot };
  });
}

export function downloadSnapshotJson(snapshot: AppStateSnapshot) {
  const blob = new Blob([JSON.stringify(validate(snapshot), null, 2)], { type: 'application/json' });
  downloadBlob(blob, `movie-top10-backup-${snapshot.activeYear}.json`);
  return blob.size;
}
