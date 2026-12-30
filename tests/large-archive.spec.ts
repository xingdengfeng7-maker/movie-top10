import { randomUUID } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { expect, test, type BrowserContext } from '@playwright/test';

const MiB = 1024 * 1024;

async function isolatedPage(context: BrowserContext, origin: string) {
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  await context.addInitScript(database => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name, version) {
      if (name !== 'keyval-store') throw new Error('只允许使用临时测试库');
      return open.call(this, database, version);
    };
  }, 'movie-top10-test-' + randomUUID());
  const page = await context.newPage();
  await page.goto(origin);
  await expect(page.getByText('已保存', { exact: true })).toBeVisible();
  return page;
}

// 真实阈值测试会产生大文件和较高的瞬时内存占用，按需以单 worker 运行。
if (process.env.MOVIE_LARGE_ARCHIVE === '1') {
  test('单年超过 128 MiB 后分卷下载，生产包反序合并并刷新核对双榜', async ({ browser }) => {
    test.setTimeout(150_000);
    const contexts: BrowserContext[] = [];
    try {
      for (let i = 0; i < 2; i++) {
        contexts.push(await browser.newContext({ storageState: { cookies: [], origins: [] } }));
      }
      const source = await isolatedPage(contexts[0], 'http://127.0.0.1:5195');
      const target = await isolatedPage(contexts[1], 'http://127.0.0.1:5196');
      const plan = await source.evaluate(async () => {
        const presets = '/src/lib/presets.ts', backup = '/src/lib/backup.ts';
        const { createInitialSnapshot, createEmptyYearBoard } = await import(presets);
        const { planBackup, downloadBackup } = await import(backup);
        const snapshot = createInitialSnapshot();
        const template = snapshot.boards[2026].best[0].movie;
        const board = createEmptyYearBoard(2098);
        const padding = ('<!--' + 'X'.repeat(1017) + '-->').repeat(13 * 1024);
        const posterUrl = 'data:image/svg+xml;base64,' + btoa(
          '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300">' +
          padding + '<rect width="200" height="300" fill="gold"/></svg>');
        for (const mode of ['best', 'worst']) {
          for (const slot of board[mode].slice(0, 4)) {
            slot.movie = { ...template, id: slot.slotId, title: slot.slotId, posterUrl };
          }
        }
        const result = planBackup({ ...snapshot, activeYear: 2098, boards: { 2098: board } });
        if (result.full || result.years.length !== 2) throw new Error('分卷结果异常');
        Object.assign(window, { downloadTestVolume: (i: number) => downloadBackup(result.years[i]) });
        return { size: result.size, length: posterUrl.length };
      });
      expect(plan.size).toBeGreaterThan(128 * MiB);
      const paths: string[] = [];
      const sizes: number[] = [];
      for (const index of [1, 0]) {
        const [file] = await Promise.all([
          source.waitForEvent('download'),
          source.evaluate(i => Reflect.get(window, 'downloadTestVolume')(i), index),
        ]);
        const path = await file.path();
        const { size } = await stat(path);
        expect(size).toBeLessThanOrEqual(128 * MiB);
        sizes.push(size);
        paths.push(path);
      }
      const year = target.getByLabel('选择年份').locator('option[value="2098"]');
      await expect(year).toHaveCount(0);
      target.on('dialog', d => /即将合并.*2098.*8 条电影记录.*没有重复年度/s.test(d.message())
        ? d.accept() : d.dismiss());
      await target.getByRole('button', { name: '分年备份与合并' }).click();
      await target.getByRole('dialog').locator('input[type=file]').setInputFiles(paths);
      await expect(year).toHaveCount(1, { timeout: 70_000 });
      await target.reload();
      await expect(year).toHaveCount(1, { timeout: 30_000 });
      const restored = await target.evaluate(() => new Promise((resolve, reject) => {
        const request = indexedDB.open('keyval-store');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const store = db.transaction('keyval').objectStore('keyval');
          const key = 'movie-top10-state-v1';
          const read = store.get(key);
          const chunks = store.getAll(IDBKeyRange.bound([key, 0], [key, Infinity]));
          read.onerror = () => reject(read.error);
          chunks.onerror = () => reject(chunks.error);
          chunks.onsuccess = () => {
            const { revision, count } = read.result;
            if (chunks.result.length !== count) return reject(new Error('分块数量异常'));
            const { boards } = JSON.parse(chunks.result.join(''));
            const board = boards[2098];
            resolve({
              revision, original: boards[2026].best[0].movie.id,
              lengths: [...board.best, ...board.worst].map(slot =>
                slot.movie ? slot.movie.title === slot.slotId && slot.movie.posterUrl.length : 0),
            });
          };
          db.close();
        };
      }));
      const side = [...Array(4).fill(plan.length), ...Array(6).fill(0)];
      expect(restored).toEqual({ revision: 2, original: 'demo-b1', lengths: [...side, ...side] });
      console.log('单年字节数', plan.size, '分卷字节数', sizes);
    } finally {
      await Promise.all(contexts.map(context => context.close()));
    }
  });
}
