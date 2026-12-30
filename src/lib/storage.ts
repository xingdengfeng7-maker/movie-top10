import { createStore } from 'idb-keyval';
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

export function validate(value: unknown): AppStateSnapshot {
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

// Chromium 限制单条记录大小，部分 WebKit 环境不能写入 Blob。大档以字符串分块，
// 使用 [主键, 序号] 作为块键，主记录保留版本和块数。小档仍沿用原始对象结构。
type SplitArchive = { revision: number; format: 'json-v1'; count: number; chunks: string[] };
type StoredArchive = Archive | SplitArchive;
const chunkRange = (key: string) => IDBKeyRange.bound([key, 0], [key, Infinity]);
const chunkLength = 16 * 1024 * 1024;

function isSplit(data: StoredArchive): data is SplitArchive {
  return !!data && typeof data === 'object' && 'format' in data && data.format === 'json-v1';
}

function splitLarge(archive: Archive): StoredArchive {
  let characters = 0;
  for (const board of Object.values(archive.snapshot.boards)) {
    for (const { movie } of [...board.best, ...board.worst]) {
      if (!movie) continue;
      for (const value of Object.values(movie)) {
        if (typeof value === 'string') characters += value.length;
      }
    }
  }
  if (characters < 3 * chunkLength) return archive;
  const raw = JSON.stringify(archive.snapshot);
  const chunks = [];
  for (let i = 0; i < raw.length; i += chunkLength) chunks.push(raw.slice(i, i + chunkLength));
  return { revision: archive.revision, format: 'json-v1', count: chunks.length, chunks };
}

function put(db: IDBObjectStore, key: string, data: StoredArchive) {
  db.delete(chunkRange(key));
  if (isSplit(data)) {
    const { chunks, ...header } = data;
    chunks.forEach((part, index) => db.put(part, [key, index]));
    db.put(header, key);
  } else {
    db.put(data, key);
  }
}

function readArchive(stored: StoredArchive | undefined): Archive {
  if (!stored || !Number.isSafeInteger(stored.revision) || stored.revision < 1) {
    throw new Error('本地档案版本异常');
  }
  if (isSplit(stored)) {
    if (stored.chunks.length !== stored.count || stored.chunks.some(c => typeof c !== 'string')) {
      throw new Error('本地档案分块不完整');
    }
    return { revision: stored.revision, snapshot: parseSnapshotJson(stored.chunks.join('')) };
  }
  return { revision: stored.revision, snapshot: validate(stored.snapshot) };
}

// 读主记录与分块、核对版本、保留副本、替换数据均在同一事务内。常规编辑只需读取版本。
function access<T>(key: string, mode: IDBTransactionMode,
  apply: (current: StoredArchive | undefined, db: IDBObjectStore) => T, versionOnly = false) {
  return store(mode, db => new Promise<T>((resolve, reject) => {
    const request = db.get(key);
    db.transaction.onabort = () => reject(db.transaction.error);
    const finish = (current: StoredArchive | undefined) => {
      try {
        const result = apply(current, db);
        db.transaction.oncomplete = () => resolve(result);
      } catch (error) {
        reject(error);
        db.transaction.abort();
      }
    };
    request.onsuccess = () => {
      const value = request.result;
      if (versionOnly || !isSplit(value)) return finish(value);
      const chunks: string[] = [];
      const scan = db.openCursor(chunkRange(key));
      scan.onsuccess = () => {
        const cursor = scan.result;
        if (!cursor) return finish({ ...value, chunks });
        chunks.push(cursor.value);
        cursor.continue();
      };
    };
  }));
}

export async function loadSnapshot(): Promise<Archive> {
  const stored = await access(STORAGE_KEY, 'readonly', current => current);
  if (stored !== undefined) return readArchive(stored);
  // 同时启动的标签页只初始化一次。保留旧原文，迁移或写入失败也不覆盖。
  const raw = localStorage.getItem(STORAGE_KEY);
  const snapshot = raw === null ? validate(createInitialSnapshot()) : parseSnapshotJson(raw);
  return access(STORAGE_KEY, 'readwrite', (current, db) => {
    if (current !== undefined) return readArchive(current);
    const initial = { revision: 1, snapshot };
    put(db, STORAGE_KEY, initial);
    return initial;
  });
}

// 校验失败也必须异步返回，让保存队列先记录本次任务，再由 finally 释放。
export async function saveSnapshot(snapshot: AppStateSnapshot, revision: number, mode: 'edit' | 'import') {
  const next = splitLarge({ revision: revision + 1, snapshot: validate(snapshot) });
  return access(STORAGE_KEY, 'readwrite', (current, db) => {
    if (current?.revision !== revision || !Number.isSafeInteger(next.revision)) throw new ConflictError();
    if (mode === 'import') {
      readArchive(current);
      put(db, previousKey, current);
    }
    put(db, STORAGE_KEY, next);
    return { revision: next.revision, snapshot };
  }, mode === 'edit');
}

// 自动副本是可选的，不能因空间不足阻止主档保存，也不能让旧页面覆盖较新的副本。
export async function saveCheckpoint(archive: Archive) {
  const checked = splitLarge(readArchive(archive));
  return access(checkpointKey, 'readwrite', (previous, db) => {
    if (!previous || previous.revision <= archive.revision) put(db, checkpointKey, checked);
  }, true);
}

export async function loadCopy(kind: 'previous' | 'checkpoint') {
  const key = kind === 'previous' ? previousKey : checkpointKey;
  const data = await access(key, 'readonly', current => current);
  if (data === undefined) throw new Error('没有可用的本地副本');
  return readArchive(data).snapshot;
}

export async function downloadOriginal() {
  const current = await access(STORAGE_KEY, 'readonly', value => value);
  const raw = current === undefined ? localStorage.getItem(STORAGE_KEY) : JSON.stringify(current);
  if (raw == null) throw new Error('未找到可下载的原始档案');
  downloadBlob(new Blob([raw], { type: 'application/json' }), 'movie-top10-original.json');
}

export function recoverSnapshot(input: AppStateSnapshot) {
  const snapshot = validate(input);
  return access(STORAGE_KEY, 'readwrite', (current, db) => {
    // 恢复页面可能已过期，绝不能覆盖另一个标签页修好的档案。
    let revision = Date.now();
    if (current !== undefined) {
      let healthy = true;
      try { readArchive(current); } catch { healthy = false; }
      if (healthy) throw new ConflictError();
      put(db, damagedKey, current);
      if (Number.isSafeInteger(current?.revision) && current.revision > 0 &&
          current.revision < Number.MAX_SAFE_INTEGER) revision = current.revision + 1;
    }
    const next = { revision, snapshot };
    put(db, STORAGE_KEY, splitLarge(next));
    return next;
  });
}
