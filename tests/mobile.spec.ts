import { test, expect, type Page } from '@playwright/test';

test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
const first = (page: Page) => page.locator('.movie-card').first();
const script = (page: Page) => page.getByTestId('radar-score-demo-b1-script');
const saved = (page: Page) => expect(page.getByText('已保存', { exact: true })).toBeVisible();

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await saved(page);
});

test('三种弹窗约束焦点、锁住背景，Esc 关闭并归还焦点', async ({ page }) => {
  for (const name of ['关于', '评分设置', '检索电影']) {
    const opener = button(page, name);
    await opener.focus();
    await opener.press('Enter');
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await expect(page.locator('html')).toHaveCSS('overflow', 'hidden');
    const close = modal.getByRole('button', { name: '关闭弹窗' });
    if (name === '检索电影') await expect(modal.getByRole('searchbox')).toBeFocused();
    else await expect(close).toBeFocused();
    await close.focus();
    await page.keyboard.press('Shift+Tab');
    await expect(modal.locator('button:enabled').last()).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden');
  }
});

test('横屏与低高度下表单输入、确认按钮和精修浮层均可达', async ({ page }) => {
  await button(page, '手动录入').tap();
  await page.getByLabel('中文片名 *').fill('旋转屏幕');
  await page.setViewportSize({ width: 740, height: 320 });
  const submit = button(page, '插入第 3 名');
  await expect(submit).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel('中文片名 *')).toBeInViewport({ ratio: 1 });
  await submit.tap();
  await expect(page.locator('[data-poster-rank="3"]')).toBeFocused();
  await page.setViewportSize({ width: 375, height: 812 });
  const edge = page.getByTestId('radar-score-demo-b1-av');
  await edge.focus();
  await edge.press('Enter');
  await expect(page.getByLabel('视听评分', { exact: true })).toBeFocused();
  const panel = page.locator('.score-popover');
  for (const [width, height] of [[320, 440], [740, 320], [375, 812]]) {
    await page.setViewportSize({ width, height });
    await expect(panel).toBeInViewport({ ratio: 1 });
  }
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(edge).toBeFocused();
});

test('换片先确认，可返回、保留或重置，整次更换只撤销一步', async ({ page }) => {
  const review = first(page).locator('textarea');
  await review.fill('只属于原电影的评价');
  const poster = first(page).getByTitle('点击更换电影或海报');
  await poster.tap();
  const choose = page.getByText('沙丘 2', { exact: true });
  await choose.tap();
  const confirm = page.getByRole('dialog', { name: '更换第 1 名电影', exact: true });
  await expect(confirm).toBeVisible();
  await expect(confirm).toContainText('黑暗骑士');
  await expect(confirm).toContainText('沙丘 2');
  await page.keyboard.press('Escape');
  await expect(confirm).toBeHidden();
  await expect(choose).toBeVisible();
  await choose.tap();
  await button(page, '保留评分与短评').tap();
  await expect(first(page).locator('h3')).toHaveText('沙丘 2');
  await expect(review).toHaveValue('只属于原电影的评价');
  await expect(first(page).locator('.radar-score-btn').first()).toHaveText('9.0');
  await button(page, '撤销').tap();
  await expect(first(page).locator('h3')).toHaveText('黑暗骑士');
  await poster.tap();
  await choose.tap();
  await button(page, '更换并重置').tap();
  await expect(review).toHaveValue('');
  await expect(first(page).locator('.radar-score-btn')).toHaveText(Array(6).fill('8.0'));
  await button(page, '撤销').tap();
  await expect(script(page)).toHaveText('9.0');
  await expect(review).toHaveValue('只属于原电影的评价');
  await button(page, '重做').tap();
  await saved(page);
  await page.reload();
  await expect(first(page).locator('h3')).toHaveText('沙丘 2');
  await expect(review).toHaveValue('');
});

test('同片手动换图保留评分，十烂榜手动换片可返回草稿并重置到 3 分', async ({ page }) => {
  await button(page, '年度十烂').tap();
  const card = first(page);
  const review = card.locator('textarea');
  await review.fill('原片短评');
  const scores = await card.locator('.radar-score-btn').allTextContents();
  const poster = card.getByTitle('点击更换电影或海报');
  const manual = button(page, '手动录入 / 本地上传海报');
  await poster.tap();
  await manual.tap();
  const image = await page.evaluate(() => document.createElement('canvas').toDataURL());
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({
    name: 'poster.png', mimeType: 'image/png', buffer: Buffer.from(image.split(',')[1], 'base64'),
  });
  await button(page, '保存修改').tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(review).toHaveValue('原片短评');
  await expect(card.locator('.radar-score-btn')).toHaveText(scores);
  await expect(poster.locator('img')).toHaveAttribute('src', /^data:image\/(webp|jpeg)/);
  await poster.tap();
  await manual.tap();
  await page.getByLabel('中文片名 *').fill('另一部影片');
  await button(page, '保存修改').tap();
  await button(page, '返回').tap();
  await expect(page.getByLabel('中文片名 *')).toHaveValue('另一部影片');
  await button(page, '保存修改').tap();
  await button(page, '更换并重置').tap();
  await expect(card.locator('.radar-score-btn')).toHaveText(Array(6).fill('3.0'));
  await expect(review).toHaveValue('');
  await expect(poster.locator('img')).toHaveAttribute('src', /^data:image\/svg\+xml/);
});

test('320 像素窄屏的四个操作按钮与片名、海报互不遮挡', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const card = first(page);
  const actions = card.locator('.card-micro-actions');
  const buttons = actions.getByRole('button');
  await expect(buttons).toHaveCount(4);
  const poster = (await card.locator('.poster-wrap').boundingBox())!;
  const heading = (await card.locator('h3').boundingBox())!;
  for (const item of await buttons.all()) {
    const box = (await item.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(40);
    expect(box.height).toBeGreaterThanOrEqual(40);
    expect(box.x + box.width).toBeLessThan(poster.x);
    expect(box.y + box.height).toBeLessThan(heading.y);
  }
  await actions.getByRole('button', { name: '下移一位' }).tap();
  await expect(first(page).locator('h3')).toHaveText('挽救计划');
});

test('雷达拖动只跟随首个指针，其他指针移动或抬起不抢占，取消后可继续操作', async ({ page }) => {
  const card = first(page);
  const svg = card.locator('svg.radar-svg');
  const handle = page.getByTestId('radar-handle-demo-b1-script');
  await expect(svg).toHaveCSS('touch-action', /pan-y/);
  await expect(handle).toHaveCSS('touch-action', 'none');
  await svg.evaluate(el => el.scrollIntoView({ block: 'center' }));
  const point = async (value: number) => svg.evaluate((el: SVGSVGElement, score) => {
    const { x, y } = new DOMPoint(132, 103 - 4.8 * score).matrixTransform(el.getScreenCTM()!);
    return { x, y };
  }, value);
  await handle.hover();
  await page.mouse.down();
  await expect(svg).toHaveClass(/radar-dragging/);
  const second = page.getByTestId('radar-handle-demo-b1-av');
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
    await second.dispatchEvent(type, {
      pointerType: 'touch', pointerId: 81, isPrimary: false, clientX: 0, clientY: 0, bubbles: true,
    });
  }
  await expect(script(page)).toHaveText('9.0');
  await expect(svg).toHaveClass(/radar-dragging/);
  const target = await point(5);
  await page.mouse.move(target.x, target.y, { steps: 5 });
  await page.mouse.up();
  await expect(script(page)).toHaveText('5.0');
  await expect(svg).not.toHaveClass(/radar-dragging/);
  await button(page, '撤销').click();
  await expect(script(page)).toHaveText('9.0');
  await handle.hover();
  await page.mouse.down();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(svg).not.toHaveClass(/radar-dragging/);
  await page.mouse.up();
  await script(page).tap();
  await expect(page.getByLabel('剧本评分', { exact: true })).toBeFocused();
  await expect(first(page).locator('h3')).toHaveText('黑暗骑士');
});

test('零分顶点重合时按拖动方向选中维度，触屏点轴仍可改分', async ({ page }) => {
  const card = first(page);
  const svg = card.locator('svg.radar-svg');
  const av = page.getByTestId('radar-score-demo-b1-av');
  for (const label of [script(page), av]) {
    await label.tap();
    const input = page.getByRole('spinbutton');
    await input.fill('0');
    await input.press('Enter');
  }
  await svg.evaluate(el => el.scrollIntoView({ block: 'center' }));
  const [center, up, down] = await svg.evaluate((el: SVGSVGElement) =>
    [103, 103 - 4.8 * 8, 103 - 4.8 * 4].map(y => {
      const p = new DOMPoint(132, y).matrixTransform(el.getScreenCTM()!);
      return { x: p.x, y: p.y };
    }));
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(up.x, up.y, { steps: 5 });
  await page.mouse.up();
  await expect(script(page)).toHaveText('8.0');
  await expect(av).toHaveText('0.0');
  await page.touchscreen.tap(down.x, down.y);
  await expect(script(page)).toHaveText('4.0');
});

test('雷达留白可滚动，顶点触控可越界拖动，双指取消不遗留拖动状态', async ({ page, browserName }) => {
  const svg = first(page).locator('svg.radar-svg');
  const handle = page.getByTestId('radar-handle-demo-b1-script');
  await svg.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await expect(handle).toHaveCSS('touch-action', 'none');
  await expect(svg).toHaveCSS('touch-action', /pan-y/);
  const before = await page.evaluate(() => window.scrollY);
  const rect = (await svg.boundingBox())!;
  const x = rect.x + 15;
  const y = rect.y + 90;
  if (browserName === 'chromium') {
    // Chromium 提供多点触摸注入，其他引擎在此只验证页面滚动和触摸点击。
    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
      touchPoints: { x: number; y: number; id: number }[]) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints });
    const h = (await handle.boundingBox())!;
    const primary = { id: 1, x: h.x + h.width / 2, y: h.y + h.height / 2 };
    const outside = { ...primary, y: rect.y - 10 };
    const second = { id: 2, x: x + 30, y: y + 35 };
    await touch('touchStart', [primary]);
    await touch('touchMove', [outside]);
    await expect(script(page)).toHaveText('10.0');
    await expect(svg).toHaveClass(/radar-dragging/);
    await touch('touchStart', [outside, second]);
    await touch('touchMove', [outside, { ...second, y: y + 90 }]);
    await expect(script(page)).toHaveText('10.0');
    await expect(svg).toHaveClass(/radar-dragging/);
    await touch('touchCancel', []);
    await expect(svg).not.toHaveClass(/radar-dragging/);
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    await touch('touchStart', [{ x, y, id: 3 }]);
    await touch('touchMove', [{ x, y: y - 65, id: 3 }]);
    // 模拟手指停住后抬起。连续注入 move/end 会触发快速甩动，下一次点按只能停止惯性滚动。
    await page.waitForTimeout(150);
    await touch('touchEnd', []);
    await session.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 65);
  }
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
  await script(page).tap();
  await expect(page.getByRole('spinbutton')).toBeVisible();
});

test('六轴低分、近顶点和满分点击只改变目标维度，轻点中心不改分', async ({ page }) => {
  const svg = first(page).locator('svg.radar-svg');
  await svg.evaluate(el => el.scrollIntoView({ block: 'center' }));
  const scores = svg.locator('.radar-score-btn');
  const expected = await scores.allTextContents();
  expect(expected).toHaveLength(6);
  for (const value of [8, 7, 10, 1, 0, 4]) {
    for (let i = 0; i < 6; i++) {
      const { x, y } = await svg.evaluate((el: SVGSVGElement, [axis, score]) => {
        const angle = axis * Math.PI / 3 - Math.PI / 2;
        const point = new DOMPoint(132 + 4.8 * score * Math.cos(angle), 103 + 4.8 * score * Math.sin(angle))
          .matrixTransform(el.getScreenCTM()!);
        return { x: Math.round(point.x), y: Math.round(point.y) };
      }, [i, value]);
      if ((value + i) % 2) await page.mouse.click(x, y);
      else await page.touchscreen.tap(x, y);
      if (value) expected[i] = value.toFixed(1);
      await expect(scores).toHaveText(expected);
    }
  }
});

test('极低软键盘可视区可滚到片名、取消和插入按钮', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 390 });
  await button(page, '手动录入').tap();
  const input = page.getByLabel('中文片名 *');
  await input.fill('低高度测试');
  const submit = button(page, '插入第 3 名');
  for (const height of [220, 200, 180, 160]) {
    await input.focus();
    await page.evaluate(h => {
      const vv = window.visualViewport!;
      Object.defineProperty(vv, 'height', { configurable: true, value: h });
      Object.defineProperty(vv, 'offsetTop', { configurable: true, value: 24 });
      vv.dispatchEvent(new Event('resize'));
    }, height);
    for (const control of [input, submit, button(page, '取消')]) {
      await control.scrollIntoViewIfNeeded();
      const rect = (await control.boundingBox())!;
      expect(rect.y).toBeGreaterThanOrEqual(24);
      expect(rect.y + rect.height).toBeLessThanOrEqual(height + 24);
      await control.tap({ trial: true });
    }
  }
  await submit.tap();
  await expect(page.locator('h3').last()).toHaveText('低高度测试');
});
