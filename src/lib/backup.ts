import { z } from 'zod';
import type { AppStateSnapshot, YearBoard } from '@/types/movie';
import { MAX_BACKUP_BYTES, validate } from './storage';
import { createId } from './presets';
import { downloadBlob } from './image';

// 普通文件仍是 v1。仅单年也超限时增加外层分卷信息，避免旧客户端把缺少名次的分卷当作完整档案。
const envelope = z.strictObject({
  format: z.literal('movie-top10-part-v1'),
  set: z.string().min(1),
  start: z.int().min(0).max(19),
  end: z.int().min(1).max(20),
  snapshot: z.unknown(),
});

type Part = z.infer<typeof envelope> & { snapshot: AppStateSnapshot };
export type BackupFile = { name: string; size: number; data: AppStateSnapshot | Part };

// 分别计算每部电影的 UTF-8 字节数，避免一次序列化所有年度或复制全部海报。
function measure(data: BackupFile['data'], sizes: WeakMap<object, number>) {
  let extra = 0;
  const skeleton = JSON.stringify(data, (key, value) => {
    if (key !== 'movie' || !value) return value;
    const size = sizes.get(value) ?? new Blob([JSON.stringify(value)]).size;
    sizes.set(value, size);
    extra += size - 4; // 占位的 null
    return null;
  });
  return extra + new Blob([skeleton]).size;
}

function portion(board: YearBoard, start: number, end: number) {
  const slots = [...board.best, ...board.worst].map((slot, i) =>
    i >= start && i < end ? slot : { ...slot, movie: null });
  return { ...board, best: slots.slice(0, 10), worst: slots.slice(10) };
}

export function planBackup(input: AppStateSnapshot, limit = MAX_BACKUP_BYTES) {
  const snapshot = validate(input);
  const sizes = new WeakMap<object, number>();
  const size = measure(snapshot, sizes);
  const full = size <= limit ? { name: 'movie-top10-backup-' + snapshot.activeYear, size, data: snapshot } : null;
  const years: BackupFile[] = [];
  for (const board of Object.values(snapshot.boards)) {
    const year = board.year;
    const name = 'movie-top10-year-' + year;
    const annual = { ...snapshot, activeYear: year, boards: { [year]: board } };
    const bytes = measure(annual, sizes);
    if (bytes <= limit) {
      years.push({ name, size: bytes, data: annual });
      continue;
    }
    const set = createId('backup-' + Date.now());
    const split = (start: number, end: number) => {
      const data: Part = {
        format: 'movie-top10-part-v1', set, start, end,
        snapshot: { ...annual, boards: { [year]: portion(board, start, end) } },
      };
      const size = measure(data, sizes);
      if (size <= limit) {
        years.push({ name: name + '-' + (start + 1) + '-' + end, size, data });
        return;
      }
      if (end - start === 1) throw new Error(year + ' 年单条记录过大，请先缩小海报或短评');
      const mid = Math.floor((start + end) / 2);
      split(start, mid);
      split(mid, end);
    };
    split(0, 20);
  }
  return { full, years, size };
}

export function downloadBackup(file: BackupFile) {
  // 小档保留可读缩进，接近上限时使用已计量的紧凑 JSON。
  const blob = new Blob([JSON.stringify(file.data, null, file.size < 8 * 1024 * 1024 ? 2 : 0)], { type: 'application/json' });
  if (blob.size > MAX_BACKUP_BYTES) throw new Error('单卷超过 128 MB');
  downloadBlob(blob, file.name + '.json');
}

export async function readBackupFiles(files: File[]) {
  if (!files.length || files.some(file => file.size > MAX_BACKUP_BYTES)) {
    throw new Error('单卷超过 128 MB，请从原档案按年度备份后再导入');
  }
  const boards: Record<number, YearBoard> = {};
  const groups = new Map<number, Part[]>();
  let first: AppStateSnapshot | undefined;
  for (const file of files) {
    let raw: unknown;
    try { raw = JSON.parse(await file.text()); }
    catch { throw new Error('文件不是有效的 JSON'); }
    const meta = envelope.safeParse(raw);
    const snapshot = validate(meta.success ? meta.data.snapshot : raw);
    first ??= snapshot;
    const year = snapshot.activeYear;
    if (meta.success) {
      if (Object.keys(snapshot.boards).length !== 1) throw new Error('分卷只能包含一个年度');
      const parts = groups.get(year) ?? [];
      parts.push({ ...meta.data, snapshot });
      groups.set(year, parts);
    } else {
      for (const board of Object.values(snapshot.boards)) {
        if (boards[board.year]) throw new Error(board.year + ' 年重复，请只选择一份');
        boards[board.year] = board;
      }
    }
  }
  for (const [year, parts] of groups) {
    parts.sort((a, b) => a.start - b.start);
    const reference = parts[0].snapshot;
    const template = reference.boards[year];
    const slotIds = [...template.best, ...template.worst].map(slot => slot.slotId);
    const slots = [];
    for (const { set, start, end, snapshot } of parts) {
      const board = snapshot.boards[year];
      const entries = [...board.best, ...board.worst];
      if (boards[year] || set !== parts[0].set || start !== slots.length || end <= start ||
        snapshot.activeMode !== reference.activeMode || snapshot.theme !== reference.theme ||
        JSON.stringify(snapshot.scoring) !== JSON.stringify(reference.scoring) ||
        board.updatedAt !== template.updatedAt || board.createdAt !== template.createdAt ||
        entries.some((slot, i) => slot.slotId !== slotIds[i] || ((i < start || i >= end) && slot.movie))) {
        throw new Error(year + ' 年分卷重复、缺失或内容不一致，请选择同一份备份的全部分卷');
      }
      slots.push(...entries.slice(start, end));
    }
    if (slots.length !== 20) throw new Error(year + ' 年缺少分卷，请同时选择该年全部分卷');
    boards[year] = { ...template, best: slots.slice(0, 10), worst: slots.slice(10) };
  }
  return validate({ ...first, boards });
}
