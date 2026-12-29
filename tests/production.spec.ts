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
  await page.route('**/tmdb-img/**', route => route.fulfill({
    contentType: 'image/png', body: Buffer.from(data.split(',')[1], 'base64'),
  }));
  await button(page, '检索电影').click();
  await page.getByPlaceholder('输入中文或英文片名检索 TMDB').fill('生产样片');
  await page.getByText('生产样片').click();
  const choices = page.getByRole('button', { name: /海报版本/ });
  const more = button(page, '加载更多海报');
  await expect(choices).toHaveCount(10);
  await more.click();
  await expect(choices).toHaveCount(20);
  await more.click();
  await expect(choices).toHaveCount(21);
  await expect(more).toHaveCount(0);
  await choices.last().click();
  await expect(page.getByAltText('选中海报')).toHaveAttribute('src', '/tmdb-img/w780/20.jpg');
  await button(page, '确认选用').click();
  await expect(page.getByAltText('生产样片 海报')).toHaveAttribute('src', /^data:image/);
  expect(paths).toEqual(['/tmdb-api/status', '/tmdb-api/search/movie', '/tmdb-api/movie/42']);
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
