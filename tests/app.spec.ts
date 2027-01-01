import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
const score = (page: Page) => page.getByTestId('radar-score-demo-b1-script');
const firstMovie = (page: Page) => page.locator('.movie-card').first();
const saved = (page: Page) => expect(page.getByText('已保存', { exact: true })).toBeVisible();
const errors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const log: string[] = [];
  errors.set(page, log);
  page.on('pageerror', error => log.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') log.push(message.text());
  });
  await page.goto('/');
  await saved(page);
});

async function axis(page: Page, value: number, drag: boolean) {
  const svg = firstMovie(page).locator('svg.radar-svg');
  const { x, y } = await svg.evaluate((svg: SVGSVGElement, input) => {
    const point = new DOMPoint(132, 103 - 4.8 * input).matrixTransform(svg.getScreenCTM()!);
    return { x: point.x, y: point.y };
  }, value);
  if (!drag) return page.mouse.click(x, y);
  await page.getByTestId('radar-handle-demo-b1-script').hover();
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 8 });
  await page.mouse.up();
}

test('雷达图拖动、点击轴线和浮层改分，一次拖动只撤销一步', async ({ page }) => {
  await axis(page, 4, true);
  await expect(score(page)).toHaveText('4.0');
  await page.keyboard.press('Control+z');
  await expect(score(page)).toHaveText('9.0');
  await page.keyboard.press('Control+Shift+z');
  await expect(score(page)).toHaveText('4.0');
  await axis(page, 9, false);
  await expect(score(page)).toHaveText('9.0');
  await score(page).click();
  await page.getByRole('spinbutton').fill('6.2');
  await page.keyboard.press('Enter');
  await expect(score(page)).toHaveText('6.0');
  await expect(firstMovie(page).locator('h3')).toHaveText('黑暗骑士');
});

test('桌面顶点只拖动半分也按步进落点，撤销只需一次', async ({ page }) => {
  const handle = page.getByTestId('radar-handle-demo-b1-script');
  const box = (await handle.boundingBox())!;
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 2);
  await page.mouse.up();
  await expect(score(page)).toHaveText('8.5');
  await button(page, '撤销').click();
  await expect(score(page)).toHaveText('9.0');
  await expect(button(page, '撤销')).toBeDisabled();
});

test('±0.1 吸附与加减联动，数字框跟随主题', async ({ page }) => {
  await button(page, '±0.1').click();
  await button(page, '暗房').click();
  await axis(page, 6.3, true);
  await expect(score(page)).toHaveText(/^6\.[234]$/);
  const value = Number(await score(page).textContent());
  await score(page).click();
  await expect(page.getByRole('spinbutton')).toHaveCSS('background-color', 'rgb(22, 25, 31)');
  await button(page, '−0.1').click();
  await expect(score(page)).toHaveText((value - 0.1).toFixed(1));
  await button(page, '+0.1').click();
  await expect(score(page)).toHaveText(value.toFixed(1));
});

test('六维权重校验与加权总分同步', async ({ page }) => {
  await button(page, '评分设置').click();
  const inputs = page.getByRole('spinbutton');
  await expect(inputs.nth(1)).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await inputs.nth(1).fill('40');
  await expect(button(page, '应用设置')).toBeDisabled();
  await inputs.nth(2).fill('0');
  await button(page, '应用设置').click();
  await expect(firstMovie(page).locator('.radar-svg')).toContainText('剧本(40%)');
  await expect(page.getByTestId('total-score-demo-b1')).toHaveText('9.2');
});

test('排名拖动、上下移与总分排序', async ({ page }) => {
  const first = firstMovie(page);
  const handles = page.getByTitle('按住拖动调整名次');
  await handles.first().hover();
  const target = (await handles.nth(1).boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 15 });
  await expect(page.locator('[role="status"]').filter({ hasText: 'over droppable' })).toContainText('best-slot-02');
  await page.mouse.up();
  await expect(first.locator('h3')).toHaveText('挽救计划');
  await first.hover();
  await first.getByTitle('下移一位').click();
  await expect(first.locator('h3')).toHaveText('黑暗骑士');
  const second = page.locator('.movie-card').nth(1);
  await second.hover();
  await second.getByTitle('上移一位').click();
  await expect(first.locator('h3')).toHaveText('挽救计划');
  await button(page, '按总分降序').click();
  await expect(first.locator('h3')).toHaveText('黑暗骑士');
});

async function imageData(page: Page, color: string) {
  return page.evaluate(color => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 1800;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1200, 1800);
    return canvas.toDataURL();
  }, color);
}

test('手动录入、拒绝坏图、压缩上传、粘贴与清空', async ({ page }) => {
  await button(page, '手动录入').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('中文片名 *').fill('测试影片');
  const input = dialog.locator('input[type=file]');
  const file = { name: 'local.png', mimeType: 'image/png', buffer: Buffer.from('bad') };
  await input.setInputFiles(file);
  await expect(dialog.getByRole('alert')).toContainText('无法解码');
  const src = await imageData(page, 'red');
  await input.setInputFiles({ ...file, buffer: Buffer.from(src.split(',')[1], 'base64') });
  const preview = dialog.getByAltText('海报预览');
  await expect(preview).toHaveAttribute('src', /^data:image\/(webp|jpeg)/);
  await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalHeight)).toBe(1500);
  const uploaded = await preview.getAttribute('src');
  await page.evaluate(async src => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([await (await fetch(src)).blob()], 'paste.png', { type: 'image/png' }));
    // Firefox 不接受 ClipboardEvent 构造器中传入的文件列表。
    const paste = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: transfer });
    document.dispatchEvent(paste);
  }, await imageData(page, 'blue'));
  await expect.poll(async () => (await preview.getAttribute('src')) !== uploaded).toBe(true);
  await button(page, '插入第 3 名').click();
  const movie = page.locator('.movie-card').nth(2);
  await expect(movie.locator('h3')).toHaveText('测试影片');
  await movie.hover();
  await movie.getByTitle('清空此名次').click();
  await expect(page.getByText('第 3 名待填入电影')).toBeVisible();
});

async function backup(page: Page) {
  const download = page.waitForEvent('download');
  await button(page, '备份 JSON').click();
  return readFile(await (await download).path(), 'utf8');
}

async function selectJson(page: Page, raw: string) {
  const input = page.locator('input[accept="application/json"]');
  // WebKit 下载原文后，恢复页可能还在忙。setInputFiles 不会等待 fieldset 解禁。
  await expect(input).toBeEnabled();
  await input.setInputFiles({
    name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(raw),
  });
}

async function restore(page: Page, raw: string) {
  page.once('dialog', dialog => dialog.accept());
  await selectJson(page, raw);
  await expect(page.getByText('已载入备份数据')).toBeVisible();
}

async function seedArchive(page: Page, archive: unknown, split = false) {
  await page.evaluate(({ data, split }) => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('keyval-store');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('keyval', 'readwrite');
      const store = tx.objectStore('keyval');
      const key = 'movie-top10-state-v1';
      if (split && data && typeof data === 'object' && 'snapshot' in data && 'revision' in data) {
        const raw = JSON.stringify(data.snapshot);
        store.put({ revision: data.revision, format: 'json-v1', count: 2 }, key);
        store.put(raw.slice(0, 10), [key, 0]);
        store.put(raw.slice(10), [key, 1]);
      } else {
        store.put(data, key);
      }
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => reject(tx.error);
    };
  }), { data: archive, split });
  await page.reload();
}

test('IndexedDB 刷新可恢复，导入 JSON 清空旧历史', async ({ page }) => {
  const review = page.locator('textarea').first();
  // 第一次编辑使撤销可用。观察同一次 DOM 提交，不能沿用旧档案的“已保存”。
  const undo = button(page, '撤销');
  await undo.evaluate(el => {
    const observer = new MutationObserver(() => {
      const saving = Array.from(document.querySelectorAll('[role="status"]'))
        .some(node => node.textContent === '保存中');
      el.setAttribute('data-saving-on-edit', String(saving));
      observer.disconnect();
    });
    observer.observe(el, { attributes: true, attributeFilter: ['disabled'] });
  });
  await review.fill('本地档案');
  await expect(undo).toHaveAttribute('data-saving-on-edit', 'true');
  await saved(page);
  await page.reload();
  await expect(review).toHaveValue('本地档案');
  const raw = await backup(page);
  await review.fill('临时改动');
  await restore(page, raw);
  await expect(review).toHaveValue('本地档案');
  await expect(button(page, '撤销')).toBeDisabled();
});

test('步进 3 可往返 9、10，拒绝超精度设置', async ({ page }) => {
  await button(page, '评分设置').click();
  const step = page.getByRole('spinbutton').first();
  await step.fill('0.125');
  await expect(button(page, '应用设置')).toBeDisabled();
  await step.fill('3');
  await button(page, '应用设置').click();
  await score(page).click();
  await button(page, '+3.0').click();
  await expect(score(page)).toHaveText('10.0');
  await button(page, '−3.0').click();
  await expect(score(page)).toHaveText('9.0');
  await button(page, '关闭').click();
  await axis(page, 10, true);
  await expect(score(page)).toHaveText('10.0');
  await score(page).click();
  await page.getByRole('spinbutton').fill('0');
  await page.keyboard.press('Enter');
  await expect(score(page)).toHaveText('0.0');
});

test('切换步进不重算旧分，打开、清空或取消精修不新增历史', async ({ page }) => {
  const data = JSON.parse(await backup(page));
  data.scoring.scoreStep = 0.05;
  data.boards[2026].best[0].movie.scores.script = 8.35;
  await restore(page, JSON.stringify(data));
  await button(page, '±0.5').click();
  await score(page).click();
  const input = page.getByRole('spinbutton');
  await expect(input).toHaveValue('8.35');
  await input.press('Tab');
  await expect(score(page)).toHaveText('8.35');
  await input.fill('');
  await input.press('Enter');
  await score(page).click();
  await input.fill('2.2');
  await input.press('Escape');
  await expect(score(page)).toHaveText('8.35');
  await expect(button(page, '撤销')).toBeDisabled();
  await score(page).click();
  await button(page, '+0.5').click();
  await expect(score(page)).toHaveText('8.5');
  await button(page, '关闭').click();
  await button(page, '撤销').click();
  await expect(score(page)).toHaveText('8.35');
});

test('取消导入保留编辑，导入前自动保存的副本可跨刷新恢复', async ({ page }) => {
  const raw = await backup(page);
  const review = page.locator('textarea').first();
  await review.fill('导入前最后一次编辑');
  const messages: string[] = [];
  page.once('dialog', dialog => { messages.push(dialog.message()); return dialog.dismiss(); });
  await selectJson(page, raw);
  await expect.poll(() => messages[0]).toContain('替换全部年度');
  expect(messages[0]).toContain('4 条电影记录');
  await expect(review).toHaveValue('导入前最后一次编辑');
  await expect(button(page, '撤销')).toBeEnabled();
  await restore(page, raw);
  await page.reload();
  await expect(review).not.toHaveValue('导入前最后一次编辑');
  page.once('dialog', dialog => dialog.accept());
  await button(page, '恢复导入前副本').click();
  await expect(review).toHaveValue('导入前最后一次编辑');
  await expect(button(page, '撤销')).toBeDisabled();
  await page.reload();
  await expect(review).toHaveValue('导入前最后一次编辑');
});

test('导入主档写入失败时回滚副本、原档和历史，不误报成功', async ({ page }) => {
  const raw = await backup(page);
  await restore(page, raw.replace('黑暗骑士', '第一次导入'));
  await page.locator('textarea').first().fill('保留我');
  await saved(page);
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (key === 'movie-top10-state-v1') {
        IDBObjectStore.prototype.put = put;
        throw new DOMException('quota', 'QuotaExceededError');
      }
      return put.call(this, value, key);
    };
  });
  page.once('dialog', dialog => dialog.accept());
  await selectJson(page, raw.replace('黑暗骑士', '第二次导入'));
  await expect(page.getByText(/导入失败/)).toBeVisible();
  await expect(page.getByText('已载入备份数据')).toHaveCount(0);
  await expect(button(page, '撤销')).toBeEnabled();
  await page.reload();
  await expect(page.locator('textarea').first()).toHaveValue('保留我');
  await expect(firstMovie(page).locator('h3')).toHaveText('第一次导入');
  page.once('dialog', dialog => dialog.accept());
  await button(page, '恢复导入前副本').click();
  await expect(firstMovie(page).locator('h3')).toHaveText('黑暗骑士');
});

test('损坏主档允许下载原文、恢复自动副本，过期恢复页不可覆盖', async ({ page, context }) => {
  const review = page.locator('textarea').first();
  await review.fill('自动副本中的短评');
  await saved(page);
  const damaged = { revision: 3, snapshot: { broken: '原始内容' } };
  await seedArchive(page, damaged);
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.getByText('无法加载本地档案')).toBeVisible();
  const download = page.waitForEvent('download');
  await button(page, '下载原始数据').click();
  expect(JSON.parse(await readFile(await (await download).path(), 'utf8'))).toEqual(damaged);
  page.once('dialog', dialog => dialog.accept());
  await button(page, '恢复自动副本').click();
  await expect(review).toHaveValue('自动副本中的短评');
  other.once('dialog', dialog => dialog.accept());
  await button(other, '重新初始化').click();
  await expect(other.getByRole('alert')).toContainText('其他页面更新');
  await page.reload();
  await expect(review).toHaveValue('自动副本中的短评');
});

test('分块主档支持旧页冲突检测、备份回退和损坏原文下载', async ({ page, context }) => {
  const raw = await backup(page);
  const broken = { revision: 2, snapshot: { broken: '保留原文' } };
  await seedArchive(page, broken, true);
  const stale = await context.newPage();
  await stale.goto('/');
  await expect(stale.getByText('无法加载本地档案')).toBeVisible();
  const download = page.waitForEvent('download');
  await button(page, '下载原始数据').click();
  const original = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  expect(JSON.parse(original.chunks.join(''))).toEqual(broken.snapshot);
  page.once('dialog', dialog => dialog.accept());
  await selectJson(page, raw);
  await saved(page);
  await expect(firstMovie(page).locator('h3')).toHaveText('黑暗骑士');
  await seedArchive(page, { revision: 4, snapshot: JSON.parse(raw.replace('黑暗骑士', '大档案')) }, true);
  await saved(page);
  stale.once('dialog', dialog => dialog.accept());
  await button(stale, '重新初始化').click();
  await expect(stale.getByRole('alert')).toContainText('其他页面更新');
  await stale.close();
  // 新主档写入失败时，先前请求删除的分块也必须随事务一起回滚。
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (key === 'movie-top10-state-v1') throw new DOMException('quota', 'QuotaExceededError');
      return put.call(this, value, key);
    };
  });
  page.once('dialog', dialog => dialog.accept());
  await selectJson(page, raw);
  await expect(page.getByText(/导入失败/)).toBeVisible();
  await page.reload();
  await expect(firstMovie(page).locator('h3')).toHaveText('大档案');
  await restore(page, raw);
  await expect(firstMovie(page).locator('h3')).toHaveText('黑暗骑士');
  page.once('dialog', dialog => dialog.accept());
  await button(page, '恢复导入前副本').click();
  await expect(firstMovie(page).locator('h3')).toHaveText('大档案');
  await page.reload();
  expect(JSON.parse(await backup(page))).toEqual(JSON.parse(raw.replace('黑暗骑士', '大档案')));
});

test('损坏旧档可从 JSON 恢复且保留 localStorage 原文', async ({ page, browser }) => {
  const raw = await backup(page);
  const other = await browser.newPage();
  try {
    await other.addInitScript(() => localStorage.setItem('movie-top10-state-v1', '{bad'));
    await other.goto(page.url());
    await expect(other.getByText('无法加载本地档案')).toBeVisible();
    await selectJson(other, 'invalid');
    await expect(other.getByRole('alert')).toContainText('有效的 JSON');
    other.once('dialog', dialog => dialog.accept());
    await selectJson(other, raw.replace('黑暗骑士', '修复成功'));
    await expect(firstMovie(other).locator('h3')).toHaveText('修复成功');
    expect(await other.evaluate(() => localStorage.getItem('movie-top10-state-v1'))).toBe('{bad');
    await other.reload();
    await expect(firstMovie(other).locator('h3')).toHaveText('修复成功');
  } finally {
    await other.close();
  }
});

test('连续输入合并写入，失焦后提交最新值且不漏存', async ({ page }) => {
  const review = page.locator('textarea').first();
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (key === 'movie-top10-state-v1') {
        const root = document.documentElement;
        root.dataset.writes = String(Number(root.dataset.writes ?? 0) + 1);
      }
      return put.call(this, value, key);
    };
  });
  await review.fill('');
  await review.pressSequentially('stage62');
  await review.blur();
  await saved(page);
  await expect(page.locator('html')).toHaveAttribute('data-writes', '1');
  await page.reload();
  await expect(review).toHaveValue('stage62');
});

test('读取期间锁住编辑，过期导入不能覆盖其他标签页', async ({ page, context }) => {
  const raw = await backup(page);
  const other = await context.newPage();
  await other.goto('/');
  await saved(other);
  await page.evaluate(() => {
    const text = File.prototype.text;
    File.prototype.text = async function () {
      await new Promise(resolve => window.addEventListener('read-ready', resolve, { once: true }));
      return text.call(this);
    };
  });
  await selectJson(page, raw.replace('黑暗骑士', '过期导入'));
  await expect(page.locator('.app-root')).toHaveAttribute('inert', '');
  await page.keyboard.press('Control+z');
  await other.locator('textarea').first().fill('另一页已更新');
  await saved(other);
  page.once('dialog', dialog => dialog.accept());
  await page.evaluate(() => window.dispatchEvent(new Event('read-ready')));
  await expect(page.getByRole('alert')).toContainText('已暂停保存');
  await expect(firstMovie(page).locator('h3')).toHaveText('黑暗骑士');
  await other.reload();
  await expect(other.locator('textarea').first()).toHaveValue('另一页已更新');
});

test('坏图可取消或替换为占位图，拒绝联网时不请求旧海报', async ({ page }) => {
  const archive = JSON.parse(await backup(page));
  const film = archive.boards[2026].best[0].movie;
  film.posterUrl = 'data:image/png;base64,bad';
  film.review = '保留文字';
  const messages: string[] = [];
  page.once('dialog', dialog => { messages.push(dialog.message()); return dialog.dismiss(); });
  await selectJson(page, JSON.stringify(archive));
  await expect.poll(() => messages[0]).toContain('黑暗骑士');
  await expect(page.locator('textarea').first()).not.toHaveValue('保留文字');
  const requests: string[] = [];
  await page.route('**/tmdb-img/**', route => {
    requests.push(route.request().url());
    return route.abort();
  });
  archive.boards[2026].best[1].movie.posterUrl = 'https://image.tmdb.org/t/p/original/old.jpg';
  page.on('dialog', dialog => {
    messages.push(dialog.message());
    return dialog.message().includes('联网下载') ? dialog.dismiss() : dialog.accept();
  });
  await selectJson(page, JSON.stringify(archive));
  await expect(page.getByText('已载入备份数据')).toBeVisible();
  expect(messages[2]).toContain('2 张海报');
  expect(requests).toEqual([]);
  await page.reload();
  await expect(page.locator('textarea').first()).toHaveValue('保留文字');
  await expect(firstMovie(page).locator('img')).toHaveAttribute('src', /^data:image\/svg\+xml/);
  await checkPng(page, 2);
});

test('超大备份在读取前拒绝，外链经同意后走同源代理并离线保存', async ({ page }) => {
  const archive = JSON.parse(await backup(page));
  await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('input[accept="application/json"]')!;
    const files = new DataTransfer();
    files.items.add(new File(['{}'], 'too-big.json'));
    input.files = files.files;
    Object.defineProperty(input.files![0], 'size', { value: 129 * 1024 * 1024 });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(page.getByText(/超过 128 MB/)).toBeVisible();
  const image = await imageData(page, 'gold');
  const requests: string[] = [];
  await page.route('**/tmdb-img/**', route => {
    requests.push(new URL(route.request().url()).pathname);
    return route.fulfill({ contentType: 'image/png', body: Buffer.from(image.split(',')[1], 'base64') });
  });
  archive.boards[2026].best[0].movie.posterUrl = 'https://image.tmdb.org/t/p/original/old.jpg';
  page.on('dialog', dialog => dialog.accept());
  await selectJson(page, JSON.stringify(archive));
  await expect(page.getByText('已载入备份数据')).toBeVisible();
  await page.reload();
  await expect(firstMovie(page).locator('img')).toHaveAttribute('src', /^data:image\/(webp|jpeg)/);
  expect(requests).toEqual(['/tmdb-img/w780/old.jpg']);
});

test('自动副本存储空间不足仍能保存主档，重新初始化必须确认', async ({ page }) => {
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (key === 'movie-top10-state-v1:checkpoint') {
        document.documentElement.dataset.checkpoint = 'failed';
        throw new DOMException('quota', 'QuotaExceededError');
      }
      return put.call(this, value, key);
    };
  });
  await page.locator('textarea').first().fill('主档独立保存');
  await saved(page);
  await expect(page.locator('html')).toHaveAttribute('data-checkpoint', 'failed');
  await page.reload();
  await expect(page.locator('textarea').first()).toHaveValue('主档独立保存');
  await seedArchive(page, { revision: 'invalid' });
  page.once('dialog', dialog => dialog.dismiss());
  await button(page, '重新初始化').click();
  await expect(page.getByText('无法加载本地档案')).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await button(page, '重新初始化').click();
  await saved(page);
  await page.reload();
  await expect(firstMovie(page).locator('h3')).toHaveText('黑暗骑士');
});

test('无 Key 时不请求 TMDB，仍可插入示范电影', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', req => { if (req.url().includes('/tmdb-')) requests.push(req.url()); });
  await button(page, '检索电影').click();
  await expect(page.getByText(/未配置 TMDB/)).toBeVisible();
  await page.getByRole('searchbox').fill('Dune');
  await page.getByRole('dialog').getByText('沙丘 2').click();
  await expect(page.locator('h3').last()).toHaveText('沙丘 2');
  expect(requests).toEqual([]);
});

async function checkPng(page: Page, count: number, scale = 2) {
  await button(page, '预览导出长图').click();
  const root = page.locator('#export-board-root');
  await expect(root.locator('article')).toHaveCount(count);
  await expect(root.locator('button, input, textarea, .radar-handle')).toHaveCount(0);
  await expect(button(page, '打印 / 存为 PDF')).toBeVisible();
  const download = page.waitForEvent('download', { timeout: 15000 });
  await button(page, `下载 ${scale}× PNG`).click();
  const png = await readFile(await (await download).path());
  const metrics = await root.evaluate(async (node: HTMLElement, { base64, scale }) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + base64;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const bounds = node.getBoundingClientRect();
    const colors = Array.from(node.querySelectorAll('img'), poster => {
      const rect = poster.getBoundingClientRect();
      const pixels = ctx.getImageData(scale * (rect.x - bounds.x) + 4, scale * (rect.y - bounds.y) + 4,
        scale * rect.width - 8, scale * rect.height - 8);
      return new Set(new Uint32Array(pixels.data.buffer)).size;
    });
    return {
      correctSize: img.width === node.offsetWidth * scale && img.height === node.offsetHeight * scale,
      colors: Math.min(...colors),
    };
  }, { base64: png.toString('base64'), scale });
  expect(metrics.correctSize).toBe(true);
  expect(metrics.colors).toBeGreaterThan(200);
  expect(errors.get(page)).toEqual([]);
}

test('净版导出 PNG，尺寸与海报像素正确且无控制台错误', async ({ page }) => {
  await checkPng(page, 2);
});

test('窄屏满榜 1× PNG 保留十张海报和原始尺寸', async ({ page }) => {
  const archive = JSON.parse(await backup(page));
  const slots = archive.boards[2026].best;
  for (let i = 2; i < 10; i++) slots[i].movie = { ...slots[i % 2].movie, id: 'mobile-' + i };
  await restore(page, JSON.stringify(archive));
  await page.setViewportSize({ width: 375, height: 812 });
  await checkPng(page, 10, 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('超大画布提前禁用超限倍率，恢复尺寸后可重新选择', async ({ page }) => {
  await button(page, '预览导出长图').click();
  const root = page.locator('#export-board-root');
  const resize = (height: number) => root.evaluate((el, h) => { el.style.height = h + 'px'; }, height);
  await resize(17000);
  await expect(button(page, '下载 2× PNG')).toBeDisabled();
  await expect(button(page, '下载 1× PNG')).toBeEnabled();
  await resize(33000);
  await expect(button(page, '下载 1× PNG')).toBeDisabled();
  await expect(button(page, '打印 / 存为 PDF')).toBeEnabled();
  await resize(1400);
  await expect(button(page, '下载 2× PNG')).toBeEnabled();
});

test('编码失败和空白画布不触发下载，允许切换倍率重试', async ({ page }) => {
  const files: string[] = [];
  page.on('download', file => files.push(file.suggestedFilename()));
  await button(page, '预览导出长图').click();
  await page.evaluate(() => {
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      if (this.width < 800) return encode.call(this, callback, type, quality);
      HTMLCanvasElement.prototype.toBlob = encode;
      callback(null);
    };
  });
  await button(page, '下载 2× PNG').click();
  await expect(page.getByRole('alert')).toContainText('编码失败');
  await page.evaluate(() => {
    const read = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h) {
      if (this.canvas.width < 800) return read.call(this, x, y, w, h);
      CanvasRenderingContext2D.prototype.getImageData = read;
      return new ImageData(w, h);
    };
  });
  await button(page, '下载 1× PNG').click();
  await expect(page.getByRole('alert')).toContainText('画布空白');
  expect(files).toEqual([]);
  const file = page.waitForEvent('download');
  await button(page, '下载 1× PNG').click();
  expect((await file).suggestedFilename()).toMatch(/-1x\.png$/);
});

test('取消、超时和离开预览都阻止迟到的 PNG 下载', async ({ page }) => {
  const files: string[] = [];
  page.on('download', file => files.push(file.suggestedFilename()));
  await button(page, '预览导出长图').click();
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function () {
      if (this.closest('#export-board-root')) {
        await new Promise(resolve => window.addEventListener('resume-decode', resolve, { once: true }));
      }
      return decode.call(this);
    };
  });
  const start = button(page, '下载 2× PNG');
  await start.click();
  await button(page, '取消生成 2× PNG').click();
  await expect(start).toBeEnabled();
  await page.evaluate(() => {
    const schedule = window.setTimeout.bind(window);
    window.setTimeout = ((fn: TimerHandler, ms?: number, ...args: unknown[]) => {
      if (ms === 45000) {
        window.setTimeout = schedule;
        return schedule(fn, 30, ...args);
      }
      return schedule(fn, ms, ...args);
    }) as typeof window.setTimeout;
  });
  await start.click();
  await expect(page.getByRole('alert')).toContainText('超时');
  await start.click();
  await button(page, '返回编辑').click();
  await page.evaluate(() => window.dispatchEvent(new Event('resume-decode')));
  await expect(page.locator('textarea').first()).toBeVisible();
  expect(files).toEqual([]);
});

test('暗房十烂满榜长图包含所有十张海报', async ({ page }) => {
  const archive = JSON.parse(await backup(page));
  archive.theme = 'dark';
  archive.activeMode = 'worst';
  const slots = archive.boards[2026].worst;
  for (let i = 2; i < 10; i++) {
    slots[i].movie = { ...slots[i % 2].movie, id: 'test-' + i, title: '样片 ' + i };
  }
  await restore(page, JSON.stringify(archive));
  await expect(page.locator('.movie-card')).toHaveCount(10);
  await checkPng(page, 10);
});

test('旧档原文保留，第二次启动优先读 IndexedDB', async ({ browser, page }) => {
  const raw = (await backup(page)).replace('黑暗骑士', '旧版记录');
  const migrated = await browser.newPage();
  try {
    await migrated.addInitScript(data => localStorage.setItem('movie-top10-state-v1', data), raw);
    await migrated.goto(page.url());
    await expect(firstMovie(migrated).locator('h3')).toHaveText('旧版记录');
    await migrated.locator('textarea').first().fill('迁移后新增的短评');
    await saved(migrated);
    expect(await migrated.evaluate(() => localStorage.getItem('movie-top10-state-v1'))).toBe(raw);
    await migrated.reload();
    await expect(migrated.locator('textarea').first()).toHaveValue('迁移后新增的短评');
  } finally {
    await migrated.close();
  }
});

test('过期标签页无法覆盖另一页的写入，可以下载副本', async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto('/');
  await saved(other);
  await page.locator('textarea').first().fill('已保存的内容');
  await saved(page);
  await other.locator('textarea').first().fill('冲突副本');
  await expect(other.getByRole('alert')).toContainText('已暂停保存');
  const copy = other.waitForEvent('download');
  await button(other, '下载本页副本').click();
  expect(await readFile(await (await copy).path(), 'utf8')).toContain('冲突副本');
  await page.reload();
  await expect(page.locator('textarea').first()).toHaveValue('已保存的内容');
});

test('无效版本、步进、权重、分值与槽位均不得覆盖现有榜单', async ({ page }) => {
  const raw = await backup(page);
  for (const [field, replacement, reason] of [
    ['"schemaVersion": 1', '"schemaVersion": 2', '不支持此备份版本'],
    ['"scoreStep": 0.5', '"scoreStep": 0.01', '步进不能小于'],
    ['"scoreStep": 0.5', '"scoreStep": 6', '步进不能超过'],
    ['"weight": 20', '"weight": 10', '六维权重总和'],
    ['"script": 9', '"script": 12', '分值不能超过'],
    ['best-slot-01', 'best-slot-02', '槽位 ID 重复'],
  ]) {
    await selectJson(page, raw.replace(field, replacement).replace('黑暗骑士', '错误备份'));
    await expect(page.getByText(reason, { exact: false })).toBeVisible();
    await expect(firstMovie(page).locator('h3')).toHaveText('黑暗骑士');
  }
});

test('历史按年度和榜单隔离，文本编辑保留原生快捷键', async ({ page }) => {
  const review = page.locator('textarea').first();
  await review.fill('第一条短评');
  await review.press('End');
  await review.press('a');
  await review.press('Control+z');
  await expect(review).toHaveValue('第一条短评');
  await button(page, '年度十烂').click();
  await expect(button(page, '撤销')).toBeDisabled();
  await review.fill('十烂短评');
  await page.getByTitle('新建年份榜单').click();
  await button(page, '创建').click();
  await expect(button(page, '撤销')).toBeDisabled();
  await page.getByLabel('选择年份').selectOption('2026');
  await button(page, '撤销').click();
  await expect(review).not.toHaveValue('十烂短评');
  await page.keyboard.press('Control+y');
  await expect(review).toHaveValue('十烂短评');
  await button(page, '年度十佳').click();
  await expect(review).toHaveValue('第一条短评');
  await button(page, '撤销').click();
  await expect(review).not.toHaveValue('第一条短评');
});

test('个人 Key 不入备份，中文搜索、英文补全、过滤横图及切换海报', async ({ page }) => {
  const key = 'local-test-only';
  const languages: string[] = [];
  const film = { id: 17, title: '测试样片', original_title: 'Test', poster_path: '/a.jpg' };
  const image = await imageData(page, 'gold');
  await page.route('**/tmdb-img/**', route => route.fulfill({
    contentType: 'image/png', body: Buffer.from(image.split(',')[1], 'base64'),
  }));
  await page.route('**/tmdb-api/**', route => {
    const url = new URL(route.request().url());
    const lang = url.searchParams.get('language')!;
    languages.push(lang);
    expect(route.request().headers()['x-tmdb-key']).toBe(key);
    expect(url.search).not.toContain(key);
    if (url.pathname.endsWith('/search/movie')) return route.fulfill({ json: { results: [film] } });
    expect(url.pathname).toBe('/tmdb-api/movie/17');
    expect(url.searchParams.get('append_to_response')).toBe('credits,images');
    return route.fulfill({ json: {
      ...film, release_date: '2023-05-02', genres: [{ name: '剧情' }],
      credits: { crew: lang === 'zh-CN' ? [] : [{ name: 'Test Director', job: 'Director' }] },
      images: { posters: [
        { width: 1000, height: 1500, file_path: '/a.jpg', iso_639_1: 'zh' },
        { width: 800, height: 1200, file_path: '/b.jpg', iso_639_1: 'en' },
        { width: 1200, height: 600, file_path: '/c.jpg' },
      ] },
    } });
  });
  await button(page, '评分设置').click();
  await page.getByLabel(/TMDB 个人/).fill(key);
  await button(page, '应用设置').click();
  await page.reload();
  await button(page, '检索电影').click();
  await page.getByRole('searchbox').fill('Test');
  await page.getByText('测试样片').click();
  await expect(page.getByRole('button', { name: /海报版本/ })).toHaveCount(2);
  await button(page, '海报版本 2').click();
  await expect(button(page, '海报版本 2')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByAltText('选中海报')).toHaveAttribute('src', /^blob:/);
  await button(page, '确认选用').click();
  await expect(page.getByText('2023 / Test Director / 剧情')).toBeVisible();
  await expect(page.getByAltText('测试样片 海报')).toHaveAttribute('src', /^data:image/);
  expect(languages).toEqual(['zh-CN', 'zh-CN', 'en-US']);
  expect(await backup(page)).not.toContain(key);
});

test('TMDB 限流后仍能选择示范电影', async ({ page }) => {
  await page.route('**/tmdb-api/**', route => route.fulfill({ status: 429 }));
  await page.evaluate(() => localStorage.setItem('movie-top10-tmdb-key', 'test-only'));
  await button(page, '检索电影').click();
  await page.getByRole('searchbox').fill('Dune');
  await expect(page.getByText(/请求过于频繁/)).toBeVisible();
  await page.getByText('沙丘 2').click();
  await expect(page.locator('h3').last()).toHaveText('沙丘 2');
});

test('每榜仅保留最近 30 步，撤销后新修改清空重做', async ({ page }) => {
  await button(page, '±0.1').click();
  await score(page).click();
  const minus = button(page, '−0.1');
  for (let i = 0; i < 31; i++) await minus.click();
  await expect(score(page)).toHaveText('5.9');
  await button(page, '关闭').click();
  for (let i = 0; i < 30; i++) await page.keyboard.press('Control+z');
  await expect(score(page)).toHaveText('8.9');
  await expect(button(page, '撤销')).toBeDisabled();
  await expect(button(page, '重做')).toBeEnabled();
  await axis(page, 3, false);
  await expect(button(page, '重做')).toBeDisabled();
});

test('保存失败允许重试，刷新后能恢复原有编辑', async ({ page }) => {
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function () {
      IDBObjectStore.prototype.put = put;
      throw new DOMException('quota', 'QuotaExceededError');
    };
  });
  await page.locator('textarea').first().fill('失败后保留');
  await expect(page.getByRole('alert')).toContainText('保存失败');
  await button(page, '重试保存').click();
  await saved(page);
  await page.reload();
  await expect(page.locator('textarea').first()).toHaveValue('失败后保留');
});

test('旧备份中的 TMDB 海报走同源代理，坏图阻止导出并提示原因', async ({ page }) => {
  await page.route('**/tmdb-img/**', route => route.fulfill({ contentType: 'image/jpeg', body: 'bad' }));
  const archive = JSON.parse(await backup(page));
  archive.boards[2026].best[0].movie.posterUrl = 'https://image.tmdb.org/t/p/w780/broken.jpg';
  await seedArchive(page, { revision: 1, snapshot: archive });
  await expect(firstMovie(page).locator('img')).toHaveAttribute('src', '/tmdb-img/w780/broken.jpg');
  await button(page, '导出预览').click();
  await button(page, '下载 2× PNG').click();
  await expect(page.getByRole('alert')).toContainText('海报加载失败');
  await expect(button(page, '打印 / 存为 PDF')).toBeEnabled();
});

test('跨视口零横向溢出，海报保持 2:3 且手机端微操作可见', async ({ page }) => {
  const archive = JSON.parse(await backup(page));
  archive.boards[2026].best[0].movie.title = '这是一部非常长的年度电影中文测试标题用于检查小屏折行排版';
  archive.boards[2026].best[0].movie.originalTitle = 'An Exceptionally Long Original Film Title For Responsive Wrapping Verification';
  await restore(page, JSON.stringify(archive));

  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [768, 1024],
    [390, 844],
    [375, 812],
  ] as const) {
    await page.setViewportSize({ width, height });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow, `${width}x${height} 不应出现横向溢出`).toBe(false);

    const ratio = await firstMovie(page).locator('.poster-frame').evaluate((el: HTMLElement) => {
      const rect = el.getBoundingClientRect();
      return rect.width / rect.height;
    });
    expect(Math.abs(ratio - 2 / 3)).toBeLessThan(0.05);

    if (width <= 820) {
      await expect.poll(() =>
        firstMovie(page).locator('.card-micro-actions').evaluate(
          el => Number(getComputedStyle(el).opacity),
        ),
      ).toBeGreaterThan(0.9);
    }
  }
});

test('小屏手机弹窗底栏可达、Esc 可关闭且雷达精修浮层不越界', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });

  // 评分设置弹窗
  await button(page, '评分设置').click();
  const settingsDialog = page.getByRole('dialog');
  await expect(settingsDialog).toBeVisible();
  const applyBox = (await button(page, '应用设置').boundingBox())!;
  expect(applyBox.y + applyBox.height).toBeLessThanOrEqual(812);
  await page.keyboard.press('Escape');
  await expect(settingsDialog).toBeHidden();

  // 电影录入弹窗
  await button(page, '手动录入').click();
  const pickerDialog = page.getByRole('dialog');
  await expect(pickerDialog).toBeVisible();
  const submitBox = (await button(page, '插入第 3 名').boundingBox())!;
  expect(submitBox.y + submitBox.height).toBeLessThanOrEqual(812);
  await page.keyboard.press('Escape');
  await expect(pickerDialog).toBeHidden();

  // 雷达边缘维度精修浮层不越界
  const edgeScore = page.getByTestId('radar-score-demo-b1-av');
  await edgeScore.scrollIntoViewIfNeeded();
  await edgeScore.click();
  const spin = page.getByRole('spinbutton');
  await expect(spin).toBeVisible();
  const popBox = (await spin.boundingBox())!;
  expect(popBox.x).toBeGreaterThanOrEqual(0);
  expect(popBox.x + popBox.width).toBeLessThanOrEqual(375);
  expect(popBox.y).toBeGreaterThanOrEqual(0);
  expect(popBox.y + popBox.height).toBeLessThanOrEqual(812);
});

test('非连续槽位保留原始排名，浅色十佳满榜含长短评可导出 2× PNG', async ({ page }) => {
  // 清空第 2 名，把电影填入第 5 名，验证净版导出保留真实槽位排名 01 与 05
  const second = page.locator('.movie-card').nth(1);
  await second.hover();
  await second.getByTitle('清空此名次').click();
  await page.getByText('第 5 名待填入电影').locator('..').locator('..').getByRole('button', { name: '检索电影' }).click();
  await page.getByRole('dialog').getByText('沙丘 2').click();
  await button(page, '预览导出长图').click();
  const root = page.locator('#export-board-root');
  await expect(root.locator('article')).toHaveCount(2);
  await expect(root.locator('article').nth(0)).toContainText('01');
  await expect(root.locator('article').nth(1)).toContainText('05');
  await button(page, '返回编辑').click();

  // 构造浅色十佳满榜（含较长中文短评）并验证 2× PNG 与打印兜底
  const archive = JSON.parse(await backup(page));
  archive.theme = 'light';
  archive.activeMode = 'best';
  const slots = archive.boards[2026].best;
  const seedA = slots[0].movie;
  const seedB = slots[4].movie;
  const longReview =
    '这部作品在工业完成度与个人作者表达之间取得了少见的平衡：前段以极克制的镜头语言建立空间秩序，中段通过多线交叉剪辑不断收紧叙事张力，人物在关键节点的选择始终合乎动机逻辑而非刻意制造煽情反转。摄影构图与环境声场互相支撑，配乐只在情绪真正抵达阈值时介入。唯一可商榷之处在于收尾段略有重复点题，但整体节奏与完成度依然令人信服。';
  for (let i = 0; i < 10; i++) {
    const base = i % 2 === 0 ? seedA : seedB;
    slots[i].movie = {
      ...base,
      id: `full-best-${i + 1}`,
      title: i === 0 ? base.title : `${base.title} · 满榜样片 ${i + 1}`,
      review: longReview,
    };
  }
  await restore(page, JSON.stringify(archive));
  await expect(page.locator('.movie-card')).toHaveCount(10);
  await checkPng(page, 10);

  // 验证打印 / 存为 PDF 兜底按钮可触发 window.print
  await page.evaluate(() => {
    (window as unknown as { __printed?: number }).__printed = 0;
    window.print = () => {
      (window as unknown as { __printed: number }).__printed += 1;
    };
  });
  await button(page, '打印 / 存为 PDF').click();
  expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);
});

test('关于弹窗展示 TMDB 官方 Logo 与完整英文声明，支持 Esc 关闭且双主题与窄屏无溢出', async ({ page }) => {
  const disclaimer = 'This product uses the TMDB API but is not endorsed or certified by TMDB.';

  for (const [width, height] of [[1024, 768], [375, 812]] as const) {
    await page.setViewportSize({ width, height });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow, `${width}x${height} 主工作台不应出现横向溢出`).toBe(false);
  }

  // 窄屏 375x812 下从顶栏「关于」打开
  await button(page, '关于').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const logo = dialog.getByAltText('TMDB');
  await expect(logo).toBeVisible();
  await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(dialog.getByText(disclaimer, { exact: true })).toBeVisible();
  await expect(dialog.locator('a[href="https://www.themoviedb.org"]').first()).toBeVisible();
  const closeBtn = dialog.getByRole('button', { name: '关闭', exact: true });
  const closeBox = (await closeBtn.boundingBox())!;
  expect(closeBox.y + closeBox.height).toBeLessThanOrEqual(812);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBe(false);

  // 支持 Esc 关闭
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // 切换暗房深色后从页脚「数据来源 · TMDB」打开
  await button(page, '暗房').click();
  await button(page, '数据来源 · TMDB').click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(disclaimer, { exact: true })).toBeVisible();
  await expect(dialog.getByAltText('TMDB')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('TMDB 检索与海报选择界面展示来源标识，且净版导出不包含额外控件', async ({ page }) => {
  const image = await imageData(page, '#1f364d');
  await page.route('**/tmdb-img/**', route => route.fulfill({
    contentType: 'image/png', body: Buffer.from(image.split(',')[1], 'base64'),
  }));
  await page.route('**/tmdb-api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/search/movie')) {
      return route.fulfill({ json: { results: [{ id: 99, title: '署名测试片', original_title: 'Attr Test', poster_path: '/attr.jpg' }] } });
    }
    return route.fulfill({ json: {
      id: 99, title: '署名测试片', original_title: 'Attr Test', release_date: '2026-01-01',
      genres: [{ name: '剧情' }],
      credits: { crew: [{ name: '测试导演', job: 'Director' }] },
      images: { posters: [{ width: 1000, height: 1500, file_path: '/attr.jpg', iso_639_1: 'zh' }] },
    } });
  });
  await page.evaluate(() => localStorage.setItem('movie-top10-tmdb-key', 'test-only'));
  await button(page, '检索电影').click();
  await page.getByRole('searchbox').fill('Attr');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/数据由 TMDB 提供（非官方认证）/)).toBeVisible();
  await expect(dialog.getByAltText('TMDB')).toBeVisible();
  await dialog.getByText('署名测试片').click();
  const detailLogo = dialog.getByAltText('TMDB');
  await expect(detailLogo).toBeVisible();
  await expect.poll(() => detailLogo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(dialog.getByText(/数据与海报由 TMDB 提供（非官方认证）/)).toBeVisible();
  await page.keyboard.press('Escape');

  await button(page, '导出预览').click();
  const root = page.locator('#export-board-root');
  await expect(root.locator('button, input, textarea, .radar-handle')).toHaveCount(0);
  await expect(root).not.toContainText('数据来源 · TMDB');
});

test('空名次占位区默认打开检索电影，无结果可带片名一键转手动录入', async ({ page }) => {
  await page.getByRole('button', { name: '为第 3 名填入电影' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: '检索电影', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('searchbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // 先打开手动录入再关闭，确认下次点击空名次文案区仍直接进入检索电影
  await button(page, '手动录入').click();
  await expect(dialog.getByRole('button', { name: '手动录入 / 本地上传海报', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: /第 3 名待填入电影/ }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: '检索电影', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('searchbox').fill('未收录测试冷门片');
  await dialog.getByRole('button', { name: '转手动录入', exact: true }).click();
  await expect(dialog.getByRole('button', { name: '手动录入 / 本地上传海报', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByLabel('中文片名 *')).toHaveValue('未收录测试冷门片');
});

test('空白片名按英译、原名或占位回退，保存、备份、刷新与副本均可用', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('movie-top10-tmdb-key', 'test-only'));
  await page.route('**/tmdb-api/**', route => {
    const url = new URL(route.request().url());
    const english = url.searchParams.get('language') === 'en-US';
    const results = [
      { id: 11, title: english ? '  English  ' : '   ', original_title: '  原片  ' },
      { id: 12, title: ' ', original_title: '  原名回退 ' },
      { id: 13, title: '　', original_title: ' ' },
    ];
    return route.fulfill({ json: url.pathname.endsWith('search/movie') ? { results } : results[0] });
  });
  await button(page, '检索电影').click();
  await page.getByRole('searchbox').fill('翻译');
  const dialog = page.getByRole('dialog');
  for (const name of ['原名回退', '未命名电影']) await expect(dialog.getByText(name, { exact: true }).first()).toBeVisible();
  await dialog.getByText('English', { exact: true }).click();
  await button(page, '确认选用').click();
  await saved(page);
  const data = JSON.parse(await backup(page));
  expect(data.boards[2026].best[2].movie).toMatchObject({ title: 'English', originalTitle: '原片' });
  await page.reload();
  await expect(page.locator('h3').last()).toHaveText('English');
  await seedArchive(page, { revision: 'invalid' });
  page.once('dialog', d => d.accept());
  await button(page, '恢复自动副本').click();
  await saved(page);
  await expect(page.locator('h3').last()).toHaveText('English');
});

test('保存和自动副本拒绝无效快照，保留上一次有效记录', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/lib/storage.ts';
    const storage = await import(path);
    const valid = await storage.loadSnapshot();
    await storage.saveCheckpoint(valid);
    valid.snapshot.boards[2026].best[0].movie.title = ' ';
    const results = await Promise.allSettled([
      Promise.resolve().then(() => storage.saveSnapshot(valid.snapshot, valid.revision, 'edit')),
      storage.saveCheckpoint({ ...valid, revision: valid.revision + 1 }),
    ]);
    const main = await storage.loadSnapshot();
    const copy = await storage.loadCopy('checkpoint');
    return [results.map(r => r.status), main.revision === valid.revision, copy.boards[2026].best[0].movie.title];
  });
  expect(result).toEqual([['rejected', 'rejected'], true, '黑暗骑士']);
});

test('浏览器没有 AbortSignal.any 仍可导出两档 PNG', async ({ page }) => {
  await page.evaluate(() => Object.defineProperty(AbortSignal, 'any', { value: undefined }));
  await checkPng(page, 2, 1);
  await button(page, '返回编辑').click();
  await checkPng(page, 2, 2);
});

test('写入前同步校验失败不锁死保存队列，修正后可以继续保存', async ({ page }) => {
  const field = page.locator('textarea').first();
  await page.evaluate(() => {
    const original = Date.prototype.toISOString;
    Date.prototype.toISOString = () => 'invalid-test-date';
    window.addEventListener('restore-clock', () => { Date.prototype.toISOString = original; }, { once: true });
  });
  await field.fill('模拟无效修改时间');
  await expect(page.getByText('保存失败', { exact: true })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('restore-clock')));
  await field.fill('已修正的短评');
  await saved(page);
  await page.reload();
  await expect(field).toHaveValue('已修正的短评');
});

test('满榜打印保持横排，A4 与 Letter 的每张普通卡片完整落在同一页', async ({ page, browserName }, info) => {
  const archive = JSON.parse(await backup(page));
  const slots = archive.boards[2026].best;
  for (let i = 0; i < 10; i++) slots[i].movie = { ...slots[i % 2].movie, id: 'print-' + i, title: '电影样片 ' + (i + 1) };
  await restore(page, JSON.stringify(archive));
  await button(page, '预览导出长图').click();
  await page.setViewportSize({ width: 720, height: 960 });
  await page.emulateMedia({ media: 'print' });
  const root = page.locator('#export-board-root');
  await expect(root.locator('article')).toHaveCount(10);
  await expect(root.locator('.poster-frame').first()).toHaveCSS('width', '132px');
  await expect(root.locator('.radar-panel').first()).toHaveCSS('width', '232px');
  if (browserName !== 'chromium') return;
  // 透明链接标记每张卡的上下边缘。核对输出 PDF 中的页面引用，无需依赖系统字体的文本提取。
  await root.evaluate(async node => {
    await document.fonts.ready;
    await Promise.all([...node.querySelectorAll('img')].map(img => img.decode()));
    node.querySelectorAll('article').forEach((card, i) => {
      card.style.position = 'relative';
      for (const side of ['top', 'bottom']) {
        const mark = document.createElement('a');
        mark.href = 'https://print.invalid/' + i + '/' + side;
        mark.style.cssText = 'position:absolute;left:0;width:2px;height:2px;' + side + ':0';
        card.append(mark);
      }
    });
  });
  for (const format of ['A4', 'Letter', 'A3'] as const) {
    const pdf = await page.pdf({ format, path: info.outputPath(format + '.pdf'), printBackground: true });
    const objects = [...pdf.toString('latin1').matchAll(/(\d+) 0 obj\s*([\s\S]*?)endobj/g)];
    const pages = objects.filter(([, , body]) => /\/Type \/Page\b/.test(body));
    expect(pages.length).toBeLessThanOrEqual(format === 'A3' ? 4 : 6);
    expect(pages.length).toBeGreaterThanOrEqual(format === 'A3' ? 2 : 4);
    for (let i = 0; i < 10; i++) {
      const refs = objects.filter(([, , body]) => body.includes('https://print.invalid/' + i + '/')).map(m => m[1]);
      expect(refs).toHaveLength(2);
      expect(pages.some(([, , body]) => refs.every(ref => new RegExp('\\b' + ref + ' 0 R').test(body)))).toBe(true);
    }
  }
  await page.emulateMedia({ media: 'screen' });
  await button(page, '返回编辑').click();
  await page.locator('textarea').first().fill('跨页短评测试。'.repeat(400) + '长评末尾');
  await button(page, '预览导出长图').click();
  await page.emulateMedia({ media: 'print' });
  await expect(root.locator('.long-review')).toContainText('长评末尾');
  await page.pdf({ format: 'A4', path: info.outputPath('long.pdf'), printBackground: true });
});

test('分年备份与合并保留其他年度及设置，冲突可取消、可恢复导入前副本', async ({ page }) => {
  const data = JSON.parse(await backup(page));
  data.boards[2025] = { ...structuredClone(data.boards[2026]), year: 2025 };
  data.boards[2025].best[0].movie.title = '其他年度';
  await restore(page, JSON.stringify(data));
  await button(page, '分年备份与合并').click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /^备份 2026 年/ }).click();
  const raw = await readFile(await (await download).path(), 'utf8');
  expect(Object.keys(JSON.parse(raw).boards)).toEqual(['2026']);
  await button(page, '关闭').click();
  await button(page, '±0.1').click();
  await page.locator('textarea').first().fill('保留本地');
  await saved(page);
  const messages: string[] = [];
  for (const accept of [false, true]) {
    await button(page, '分年备份与合并').click();
    page.once('dialog', d => { messages.push(d.message()); return accept ? d.accept() : d.dismiss(); });
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles({
      name: 'year.json', mimeType: 'application/json', buffer: Buffer.from(raw.replace('黑暗骑士', '合并结果')),
    });
    await expect.poll(() => messages.at(-1)).toContain('覆盖以下年度的十佳和十烂：2026');
    await expect(firstMovie(page).locator('h3')).toHaveText(accept ? '合并结果' : '黑暗骑士');
  }
  await expect(button(page, '撤销')).toBeDisabled();
  const after = JSON.parse(await backup(page));
  expect(after.scoring.scoreStep).toBe(0.1);
  expect(after.boards[2025]).toEqual(data.boards[2025]);
  page.once('dialog', d => d.accept());
  await button(page, '恢复导入前副本').click();
  await expect(page.locator('textarea').first()).toHaveValue('保留本地');
});

test('缩小容量阈值验证自动分卷、乱序重组和缺卷、混卷、重复年份拒绝', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/lib/backup.ts';
    const storage = '/src/lib/storage.ts';
    const { planBackup, readBackupFiles } = await import(path);
    const { snapshot } = await (await import(storage)).loadSnapshot();
    const board = snapshot.boards[2026];
    for (const slot of [...board.best, ...board.worst]) {
      if (slot.movie) slot.movie.review = '中文'.repeat(5000);
    }
    snapshot.boards[2025] = { ...structuredClone(board), year: 2025 };
    const plan = planBackup(snapshot, 100000);
    const files: File[] = plan.years.map((part: { data: unknown; name: string }) =>
      new File([JSON.stringify(part.data)], part.name + '.json'));
    const mixed = JSON.parse(await files[0].text());
    mixed.set = 'other';
    const changed = JSON.parse(await files[0].text());
    changed.snapshot.scoring.scoreStep = 1;
    const inconsistent = JSON.parse(await files[0].text());
    inconsistent.snapshot.boards[2025].worst[9].slotId = 'inconsistent';
    const annual = new File([JSON.stringify(snapshot)], 'all.json');
    const failures = await Promise.allSettled([
      readBackupFiles(files.slice(1)), readBackupFiles([new File([JSON.stringify(mixed)], 'other.json'), ...files.slice(1)]),
      readBackupFiles([new File([JSON.stringify(changed)], 'scoring.json'), ...files.slice(1)]),
      readBackupFiles([new File([JSON.stringify(inconsistent)], 'slots.json'), ...files.slice(1)]),
      readBackupFiles([annual, annual]), readBackupFiles([...files, files[0]]),
    ]);
    const restored = await readBackupFiles([...files].reverse());
    return {
      count: files.length, bounded: files.every(f => f.size <= 100000), split: !plan.full,
      complete: JSON.stringify(restored) === JSON.stringify(snapshot), rejected: failures.every(r => r.status === 'rejected'),
    };
  });
  expect(result.count).toBeGreaterThanOrEqual(4);
  expect(result).toMatchObject({ bounded: true, split: true, complete: true, rejected: true });
});
