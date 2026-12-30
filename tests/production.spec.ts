import { expect, test, type Page } from '@playwright/test';

test.use({ baseURL: 'http://127.0.0.1:5196' });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('movie-top10-tmdb-key', 'ignored-fixture'));
  await page.goto('/');
  await expect(page.getByText('已保存', { exact: true })).toBeVisible();
});

test('生产包忽略旧个人 Key，未配置站点仅请求状态并保留示范片库', async ({ page }) => {
  const paths: string[] = [];
  page.on('request', req => {
    if (req.url().includes('/tmdb-')) paths.push(new URL(req.url()).pathname);
  });
  await button(page, '评分设置').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#tmdb-key')).toHaveCount(0);
  await button(page, '应用设置').click();
  await button(page, '检索电影').click();
  await expect(page.getByText(/本站暂未启用 TMDB/)).toBeVisible();
  await page.getByRole('searchbox').fill('沙丘');
  await page.getByText('沙丘 2').click();
  await expect(page.locator('h3').last()).toHaveText('沙丘 2');
  expect(paths).toEqual(['/tmdb-api/status']);
});

test('十烂榜连续点击不同名次的海报框始终先检索，未命中可带片名转手动', async ({ page }) => {
  await page.route('**/tmdb-api/status', route => route.fulfill({ json: { configured: true } }));
  await page.route('**/tmdb-api/search/movie**', route => route.fulfill({ json: { results: [] } }));
  await button(page, '年度十烂').click();
  const dialog = page.getByRole('dialog');
  const search = dialog.getByRole('searchbox');
  for (const rank of [3, 4, 8]) {
    await button(page, `为第 ${rank} 名填入电影`).click();
    await expect(dialog.getByRole('heading')).toHaveText(`为第 ${rank} 名添加电影`);
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('');
    if (rank === 8) break;
    await dialog.getByRole('button', { name: '手动录入 / 本地上传海报' }).click();
    await dialog.getByLabel('中文片名 *').fill('上一次的草稿');
    await button(page, '关闭弹窗').click();
  }
  await search.fill('未收录的电影');
  await expect(dialog.getByText(/TMDB 未找到匹配影片/)).toBeVisible();
  await dialog.getByRole('button', { name: '转手动录入' }).click();
  await expect(dialog.getByLabel('中文片名 *')).toHaveValue('未收录的电影');
  await button(page, '插入第 8 名').click();
  await expect(page.locator('.movie-card h3').last()).toHaveText('未收录的电影');
});

test('生产包只发同源无密钥请求，海报分批加载后可选用末版', async ({ page }) => {
  const film = { id: 42, title: '生产样片', release_date: '2025-01-01' };
  const paths: string[] = [];
  await page.route('**/tmdb-api/**', route => {
    const req = route.request();
    expect(req.headers()['x-tmdb-key']).toBeUndefined();
    expect(req.url()).not.toMatch(/ignored-fixture|api_key/i);
    const path = new URL(req.url()).pathname;
    paths.push(path);
    if (path.endsWith('status')) return route.fulfill({ json: { configured: true } });
    if (path.endsWith('search/movie')) return route.fulfill({ json: { results: [film] } });
    return route.fulfill({ json: {
      ...film, credits: { crew: [{ job: 'Director', name: '导演' }] }, genres: [{ name: '剧情' }],
      images: { posters: Array.from({ length: 21 }, (_, i) => ({
        file_path: '/' + i + '.jpg', width: 600, height: 900,
      })) },
    } });
  });
  const data = await page.evaluate(() => document.createElement('canvas').toDataURL());
  const full: string[] = [];
  await page.route('**/tmdb-img/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes('/w780/')) full.push(path);
    return route.fulfill({ contentType: 'image/png', body: Buffer.from(data.split(',')[1], 'base64') });
  });
  await button(page, '检索电影').click();
  await page.getByPlaceholder('输入中文或英文片名检索 TMDB').fill('生产样片');
  await page.getByText('生产样片').click();
  const choices = page.getByRole('button', { name: /海报版本/ });
  const more = button(page, '加载更多海报');
  for (const count of [1, 6, 11, 16]) {
    await expect(choices).toHaveCount(count);
    await more.click();
  }
  await expect(choices).toHaveCount(21);
  await expect(more).toHaveCount(0);
  await choices.last().click();
  await expect(choices.last()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByAltText('选中海报')).toHaveAttribute('src', /^blob:/);
  expect(full).toEqual([]);
  await button(page, '确认选用').click();
  await expect(page.getByAltText('生产样片 海报')).toHaveAttribute('src', /^data:image/);
  expect(full).toEqual(['/tmdb-img/w780/20.jpg']);
  expect(paths).toEqual(['/tmdb-api/status', '/tmdb-api/search/movie', '/tmdb-api/movie/42']);
});

test('生产包复用状态、检索、详情与同图缩略图，更多影片按需加载', async ({ page }) => {
  const paths: string[] = [];
  const films = Array.from({ length: 13 }, (_, i) => ({
    id: 40 + i, title: '复用样片' + i, poster_path: '/same.jpg', release_date: '2020-01-01',
  }));
  const image = await page.evaluate(() => document.createElement('canvas').toDataURL());
  await page.route('**/tmdb-*/**', route => {
    const path = new URL(route.request().url()).pathname;
    paths.push(path);
    if (path.endsWith('/status')) return route.fulfill({ json: { configured: true } });
    if (path.endsWith('/search/movie')) return route.fulfill({ json: { results: films } });
    if (path.startsWith('/tmdb-img/')) return route.fulfill({
      contentType: 'image/png', body: Buffer.from(image.split(',')[1], 'base64'),
    });
    return route.fulfill({ json: {
      ...films[0], genres: [{ name: '剧情' }], credits: { crew: [{ name: '导演', job: 'Director' }] },
      images: { posters: [{ file_path: '/same.jpg', width: 600, height: 900 }] },
    } });
  });
  for (let i = 0; i < 2; i++) {
    await button(page, '检索电影').click();
    await page.getByRole('searchbox').fill('复用样片');
    const matches = page.getByRole('dialog').getByText(/^复用样片\d+$/);
    for (const count of [4, 8, 12]) {
      await expect(matches).toHaveCount(count);
      await button(page, '加载更多影片').click();
    }
    await expect(matches).toHaveCount(13);
    await expect(page.getByRole('dialog').locator('img[src^="blob:"]').first()).toBeVisible();
    await matches.first().click();
    await expect(page.getByAltText('选中海报')).toHaveAttribute('src', /^blob:/);
    await button(page, '关闭弹窗').click();
  }
  expect(paths).toEqual(['/tmdb-api/status', '/tmdb-api/search/movie', '/tmdb-img/w185/same.jpg', '/tmdb-api/movie/40']);
});

test('网络错误不补发英文请求，失败不缓存，429 冷却到期后恢复检索', async ({ page }) => {
  let requests = 0;
  await page.route('**/tmdb-api/status', route => route.fulfill({ json: { configured: true } }));
  await page.route('**/tmdb-api/search/movie**', route => {
    requests++;
    if (requests === 1) return route.fulfill({ status: 502 });
    if (requests === 2) return route.fulfill({ status: 429, headers: { 'Retry-After': '17' } });
    return route.fulfill({ json: { results: [{ id: 1, title: '限流恢复样片' }] } });
  });
  await button(page, '检索电影').click();
  const input = page.getByRole('searchbox');
  await input.fill('网络测试');
  await expect(page.getByText(/暂时无法连接/)).toBeVisible();
  expect(requests).toBe(1);
  await button(page, '重试检索').click();
  await expect(page.getByText(/17 秒后再试/)).toBeVisible();
  await input.fill('Dune');
  await expect(page.getByText('沙丘 2', { exact: true })).toBeVisible();
  await expect(page.getByText(/请求过于频繁/)).toBeVisible();
  expect(requests).toBe(2);
  await page.evaluate(() => {
    const now = Date.now();
    Date.now = () => now + 18000;
  });
  await input.fill('网络测试');
  await expect(page.getByText('限流恢复样片', { exact: true })).toBeVisible();
  expect(requests).toBe(3);
});

test('状态接口可原地重试，输入法组词不检索，英文补查失败可保留片名重试', async ({ page }) => {
  let checks = 0;
  const languages: string[] = [];
  await page.route('**/tmdb-api/status', route => ++checks === 1
    ? route.fulfill({ status: 502 })
    : route.fulfill({ json: { configured: true } }));
  await page.route('**/tmdb-api/search/movie**', route => {
    const language = new URL(route.request().url()).searchParams.get('language')!;
    languages.push(language);
    if (language === 'zh-CN') return route.fulfill({ json: { results: [] } });
    if (languages.length === 2) return route.fulfill({ status: 502 });
    return route.fulfill({ json: { results: [{ id: 12, title: '英文补查样片' }] } });
  });
  await button(page, '检索电影').click();
  const input = page.getByRole('searchbox');
  await button(page, '重试检索').click();
  await expect(input).toHaveAttribute('placeholder', /检索 TMDB/);
  await input.dispatchEvent('compositionstart');
  // Firefox 的 fill 自带完整组词事件，单独模拟尚未确认的输入。
  await input.evaluate(el => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, 'yangpian');
    el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, data: 'yangpian' }));
  });
  await expect(input).toHaveValue('yangpian');
  await page.waitForTimeout(500);
  expect(languages).toEqual([]);
  await input.evaluate(el => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, '样片');
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '样片' }));
  });
  await expect(page.getByText(/英文检索失败/)).toBeVisible();
  await button(page, '重试检索').click();
  await expect(page.getByText('英文补查样片', { exact: true })).toBeVisible();
  await expect(input).toHaveValue('样片');
  expect(languages).toEqual(['zh-CN', 'en-US', 'en-US']);
  expect(checks).toBe(2);
});

test('海报限流与电影接口共享冷却，仍能切换到手动补充', async ({ page }) => {
  const paths: string[] = [];
  const film = { id: 82, title: '海报限流样片', release_date: '2020-01-01' };
  await page.route('**/tmdb-*/**', route => {
    const path = new URL(route.request().url()).pathname;
    paths.push(path);
    if (path.endsWith('/status')) return route.fulfill({ json: { configured: true } });
    if (path.endsWith('/search/movie')) return route.fulfill({ json: { results: [film] } });
    if (path.startsWith('/tmdb-img/')) return route.fulfill({ status: 429, headers: { 'Retry-After': '25' } });
    return route.fulfill({ json: {
      ...film, genres: [{ name: '剧情' }], credits: { crew: [{ name: '导演', job: 'Director' }] },
      images: { posters: [{ file_path: '/busy.jpg', width: 600, height: 900 }] },
    } });
  });
  await button(page, '检索电影').click();
  await page.getByRole('searchbox').fill('测试');
  await page.getByText(film.title).click();
  await expect(page.getByRole('alert')).toContainText('请求过于频繁');
  await button(page, '确认选用').click();
  await expect(page.getByRole('alert')).toContainText('请求过于频繁');
  await button(page, '返回检索').click();
  await page.getByRole('searchbox').fill('另一部电影');
  await expect(page.getByText(/请求过于频繁/)).toBeVisible();
  await button(page, '转手动录入').click();
  await expect(page.getByLabel('中文片名 *')).toHaveValue('另一部电影');
  expect(paths).toEqual(['/tmdb-api/status', '/tmdb-api/search/movie', '/tmdb-api/movie/82', '/tmdb-img/w185/busy.jpg']);
});

test('生产包关于弹窗展示 TMDB 合规声明，评分设置隐藏个人 Key，净版导出正常', async ({ page }) => {
  await button(page, '关于').click();
  const about = page.getByRole('dialog');
  await expect(about).toBeVisible();
  const logo = about.getByAltText('TMDB');
  await expect(logo).toBeVisible();
  await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(about.getByText('This product uses the TMDB API but is not endorsed or certified by TMDB.', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(about).toBeHidden();

  await button(page, '评分设置').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#tmdb-key')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  await button(page, '导出预览').click();
  const root = page.locator('#export-board-root');
  await expect(root.locator('button, input, textarea, .radar-handle')).toHaveCount(0);
  await expect(button(page, '下载 2× PNG')).toBeEnabled();
});

test('快速录入十部不同电影，默认海报路径不超过 81 次请求、缩略图并发不超过两张', async ({ page }) => {
  test.setTimeout(60000);
  const image = await page.evaluate(() => document.createElement('canvas').toDataURL());
  let count = 0, active = 0, peak = 0, full = 0;
  const film = (id: number) => ({ id, title: '连续录入' + id, release_date: '2026-01-01', poster_path: '/result-' + id + '.jpg' });
  await page.route('**/tmdb-*/**', async route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (++count > 90) return route.fulfill({ status: 429 });
    if (path.endsWith('/status')) return route.fulfill({ json: { configured: true } });
    if (path.endsWith('/search/movie')) {
      const base = Number(url.searchParams.get('query')) * 10;
      return route.fulfill({ json: { results: Array.from({ length: 6 }, (_, i) => film(base + i)) } });
    }
    if (path.startsWith('/tmdb-img/')) {
      if (path.includes('/w185/')) {
        peak = Math.max(peak, ++active);
        await new Promise(resolve => setTimeout(resolve, 25));
        active--;
      } else full++;
      return route.fulfill({ contentType: 'image/png', body: Buffer.from(image.split(',')[1], 'base64') });
    }
    const id = Number(path.split('/').at(-1));
    return route.fulfill({ json: {
      ...film(id), poster_path: '/' + id + '-0.jpg', genres: [{ name: '剧情' }], credits: { crew: [{ name: '导演', job: 'Director' }] },
      images: { posters: Array.from({ length: id % 20 === 0 ? 10 : 2 }, (_, i) => ({
        file_path: '/' + id + '-' + i + '.jpg', width: 600, height: 900,
      })) },
    } });
  });
  page.once('dialog', d => d.accept());
  await button(page, '清空本榜').click();
  for (let i = 1; i <= 10; i++) {
    await button(page, '检索电影').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('searchbox').fill(String(i));
    await expect(dialog.locator('img[src^="blob:"]')).toHaveCount(4);
    await dialog.getByText(film(i * 10).title, { exact: true }).click();
    await expect(dialog.getByRole('button', { name: /海报版本/ })).toHaveCount(1);
    await expect(page.getByAltText('选中海报')).toHaveAttribute('src', /^blob:/);
    await button(page, '确认选用').click();
    await expect(page.locator('h3').last()).toHaveText(film(i * 10).title);
  }
  expect(full).toBe(10);
  expect(peak).toBeLessThanOrEqual(2);
  expect(count).toBe(81);
});

test('搜索缩略图 429 即时提示，不需打开详情', async ({ page }) => {
  await page.route('**/tmdb-api/status', r => r.fulfill({ json: { configured: true } }));
  await page.route('**/tmdb-api/search/movie**', r => r.fulfill({ json: {
    results: [{ id: 80, title: '缩略图限流', poster_path: '/busy.jpg' }],
  } }));
  await page.route('**/tmdb-img/**', r => r.fulfill({ status: 429, headers: { 'Retry-After': '20' } }));
  await button(page, '检索电影').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('限流');
  await expect(dialog.getByRole('status')).toContainText('请求过于频繁');
  await expect(dialog.getByText('缩略图限流')).toBeVisible();
  await dialog.getByRole('button', { name: /手动录入/ }).click();
  await expect(page.getByLabel('中文片名 *')).toBeVisible();
});

test('选第二版后手动补导演，保存时只取所选高清海报并保留片库标识', async ({ page }) => {
  await page.evaluate(() => { Object.defineProperty(AbortSignal, 'any', { value: undefined }); });
  const full: string[] = [];
  const image = await page.evaluate(() => document.createElement('canvas').toDataURL());
  const film = { id: 90, title: '补充资料', release_date: '2026-01-01' };
  await page.route('**/tmdb-*/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/status')) return route.fulfill({ json: { configured: true } });
    if (path.endsWith('/search/movie')) return route.fulfill({ json: { results: [film] } });
    if (path.startsWith('/tmdb-img/')) {
      if (path.includes('/w780/')) full.push(path);
      return route.fulfill({ contentType: 'image/png', body: Buffer.from(image.split(',')[1], 'base64') });
    }
    return route.fulfill({ json: {
      ...film, genres: [{ name: '剧情' }], credits: { crew: [{ name: '导演', job: 'Director' }] },
      images: { posters: ['a', 'b'].map(id => ({ file_path: '/' + id + '.jpg', width: 600, height: 900 })) },
    } });
  });
  await button(page, '检索电影').click();
  await page.getByRole('searchbox').fill('补充');
  await page.getByText('补充资料').click();
  await button(page, '海报版本 2').click();
  await button(page, '手动录入 / 本地上传海报').click();
  await expect(page.getByLabel('中文片名 *')).toHaveValue('补充资料');
  await expect(page.getByLabel(/海报链接/)).toHaveValue('/tmdb-img/w780/b.jpg');
  await button(page, '移除海报').click();
  await expect(page.getByLabel(/海报链接/)).toHaveValue('');
  await page.getByRole('dialog').getByRole('button', { name: '检索电影', exact: true }).click();
  await page.getByRole('searchbox').fill('补充');
  await page.getByText('补充资料').click();
  await expect(button(page, '海报版本 2')).toBeVisible();
  await page.evaluate(async src => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([await (await fetch(src)).blob()], 'poster.png', { type: 'image/png' }));
    const paste = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: transfer });
    document.dispatchEvent(paste);
  }, image);
  await expect(page.getByLabel('中文片名 *')).toHaveValue('补充资料');
  await expect(page.getByAltText('海报预览')).toHaveAttribute('src', /^data:image/);
  await expect(button(page, '插入第 3 名')).toBeEnabled();
  await page.getByRole('dialog').getByRole('button', { name: '检索电影', exact: true }).click();
  await page.getByRole('searchbox').fill('补充');
  await page.getByText('补充资料').click();
  await button(page, '海报版本 2').click();
  await button(page, '手动补充 / 上传海报').click();
  await expect(page.getByAltText('海报预览')).toHaveAttribute('src', /^blob:/);
  await page.getByPlaceholder('导演姓名').fill('新导演');
  expect(full).toEqual([]);
  await button(page, '插入第 3 名').click();
  await expect(page.getByText('2026 / 新导演 / 剧情')).toBeVisible();
  expect(full).toEqual(['/tmdb-img/w780/b.jpg']);
  await expect(page.getByText('已保存', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByAltText('补充资料 海报')).toHaveAttribute('src', /^data:image\/(webp|jpeg)/);
  const download = page.waitForEvent('download');
  await button(page, '备份 JSON').click();
  const { readFile } = await import('node:fs/promises');
  const data = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  expect(data.boards[2026].best[2].movie).toMatchObject({ source: 'tmdb', externalId: '90' });
});
