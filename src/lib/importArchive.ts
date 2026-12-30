import { buildFallbackPoster } from './demo-posters';
import { checkEmbeddedPoster, fetchPoster } from './image';
import { readBackupFiles } from './backup';
import { loadCopy, MAX_BACKUP_BYTES } from './storage';
import type { AppStateSnapshot, MovieEntry } from '@/types/movie';

export type ImportSource = { files: File[]; merge?: boolean } | 'previous' | 'checkpoint';

function summary(snapshot: AppStateSnapshot) {
  const years = Object.keys(snapshot.boards);
  const count = Object.values(snapshot.boards).reduce((n, b) =>
    n + [...b.best, ...b.worst].filter(slot => slot.movie).length, 0);
  return `${years.length} 个年度（${years.slice(0, 6).join('、')}${years.length > 6 ? '…' : ''}），共 ${count} 条电影记录`;
}

// 只改动从文件或副本独立解析出的对象。重复海报只解码一次，逐张处理以限制峰值内存。
async function checkPosters(snapshot: AppStateSnapshot, remaining: number) {
  const posters = new Map<string, MovieEntry[]>();
  for (const board of Object.values(snapshot.boards)) {
    for (const { movie } of [...board.best, ...board.worst]) {
      if (!movie) continue;
      const entries = posters.get(movie.posterUrl) ?? [];
      entries.push(movie);
      posters.set(movie.posterUrl, entries);
    }
  }
  const embedded = (src: string) => /^data:/i.test(src);
  const links = [...posters.keys()].filter(src => !embedded(src));
  const online = links.length && window.confirm(
    `备份含 ${links.length} 个海报链接，可能访问第三方网站。允许联网下载并转为本地图片吗？\n取消将跳过联网，稍后可选择使用占位图或放弃导入。`,
  );
  const failed: MovieEntry[] = [];
  const timeout = AbortSignal.timeout(30_000);
  for (const [src, entries] of posters) {
    if (embedded(src)) {
      try {
        await checkEmbeddedPoster(src);
        continue;
      } catch {
        // 损坏图片统一在覆盖确认前列出。
      }
    } else if (online && !timeout.aborted && remaining > 0) {
      try {
        const local = await fetchPoster(src, timeout);
        remaining -= (local.length - src.length) * entries.length;
        if (remaining >= 0) {
          for (const movie of entries) movie.posterUrl = local;
          continue;
        }
      } catch {
        // 外链过期或离线时允许只恢复文字和评分。
      }
    }
    failed.push(...entries);
  }
  if (!failed.length) return true;
  const examples = failed.slice(0, 5).map(m => m.title.slice(0, 30)).join('、');
  if (!window.confirm(`${failed.length} 张海报无法读取或已跳过（${examples}）。使用片名占位图保留评分和短评吗？取消将终止导入。`)) return false;
  for (const movie of failed) movie.posterUrl = buildFallbackPoster(movie.title);
  return true;
}

export async function prepareImport(source: ImportSource, current?: AppStateSnapshot) {
  const next = typeof source === 'string' ? await loadCopy(source) : await readBackupFiles(source.files);
  const remaining = MAX_BACKUP_BYTES - (typeof source === 'string' ? 0 : source.files.reduce((sum, f) => sum + f.size, 0));
  if (!await checkPosters(next, remaining)) return null;
  if (current && typeof source !== 'string' && source.merge) {
    const conflicts = Object.keys(next.boards).filter(year => current.boards[Number(year)]);
    const warning = conflicts.length ? '将覆盖以下年度的十佳和十烂：' + conflicts.join('、') + '。' : '没有重复年度。';
    if (!window.confirm(`即将合并：${summary(next)}。\n${warning}\n保留其他年度和当前设置，清空撤销历史，更新导入前副本。确认合并吗？`)) return null;
    return { ...current, boards: { ...current.boards, ...next.boards } };
  }
  const warning = current
    ? `当前档案：${summary(current)}。\n将替换全部年度、双榜及设置，清空撤销历史。会保留一份导入前副本，替换上次的副本。`
    : '将替换当前无法加载的档案，并保留原始数据。';
  return window.confirm(`即将载入：${summary(next)}。\n${warning}\n确认继续吗？`) ? next : null;
}
