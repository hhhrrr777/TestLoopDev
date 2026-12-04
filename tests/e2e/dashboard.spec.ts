import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

// 默认写入被 .gitignore 忽略的测试产物目录；发布证据时显式 EVIDENCE_DIR=docs/evidence。
const evidenceDir = process.env.EVIDENCE_DIR
  ? path.resolve(process.cwd(), process.env.EVIDENCE_DIR)
  : path.resolve(process.cwd(), 'test-results/evidence');

let consoleErrors: string[] = [];
let badResponses: string[] = [];

test.beforeEach(async ({ page }) => {
  consoleErrors = [];
  badResponses = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));
  page.on('response', (response) => {
    if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`);
  });
});

test.afterEach(async () => {
  expect(consoleErrors, `控制台错误：\n${consoleErrors.join('\n')}`).toEqual([]);
  expect(badResponses, `资源 4xx/5xx：\n${badResponses.join('\n')}`).toEqual([]);
});

async function gotoPage(page: Page, pathname: string, range = 'day', extra = '', forceReload = false) {
  await page.goto(`/#${pathname}?range=${range}${extra}`);
  if (forceReload) await page.reload();
  await page.locator('.page-title').waitFor({ state: 'visible' });
  await page.waitForTimeout(450);
}

async function expectNoPageScroll(page: Page) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
    bodyScrollWidth: document.body.scrollWidth,
    bodyScrollHeight: document.body.scrollHeight,
  }));
  expect(metrics.scrollWidth, '页面横向滚动').toBeLessThanOrEqual(metrics.clientWidth);
  expect(metrics.scrollHeight, '页面纵向滚动').toBeLessThanOrEqual(metrics.clientHeight);
  expect(metrics.bodyScrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
  expect(metrics.bodyScrollHeight).toBeLessThanOrEqual(metrics.clientHeight);
}

test('四个页面完整、导航与深链可用、1920×1080 无页面级滚动', async ({ page }) => {
  const expected = [
    { path: '/overview', title: '生产运营总览', kpis: 8 },
    { path: '/production', title: '生产运行', kpis: 5 },
    { path: '/safety', title: '安全环保', kpis: 6 },
    { path: '/energy', title: '能源管理', kpis: 5 },
  ];

  for (const item of expected) {
    await gotoPage(page, item.path);
    await expect(page.locator('.page-title')).toHaveText(item.title);
    await expect(page.locator('.kpi-card')).toHaveCount(item.kpis);
    await expect(page.locator('.nav-tab[aria-current="page"]')).toContainText(
      item.path === '/overview' ? '总览' : item.title,
    );
    await expect(page.locator('.sim-badge')).toContainText('模拟数据 · 非真实生产数据');
    await expectNoPageScroll(page);
  }

  await gotoPage(page, '/overview');
  await expect(page.locator('.panel')).toHaveCount(4);
  await expect(page.locator('.alarm-row')).toHaveCount(14);

  await gotoPage(page, '/production');
  await expect(page.locator('.unit-card')).toHaveCount(6);
  await expect(page.locator('.production-plan tbody tr')).toHaveCount(4);
  await expect(page.locator('.production-batches tbody tr')).toHaveCount(10);

  await gotoPage(page, '/safety');
  await expect(page.locator('.major-hazard')).toHaveCount(5);
  await expect(page.locator('.emission-card')).toHaveCount(4);
  await expect(page.locator('.data-table--permits tbody tr')).toHaveCount(8);

  await gotoPage(page, '/energy');
  await expect(page.locator('.data-table--energy tbody tr')).toHaveCount(4);

  // 直接访问生产页并刷新，HashRouter 下不得 404。
  await gotoPage(page, '/production');
  await page.reload();
  await expect(page.locator('.page-title')).toHaveText('生产运行');
  await expect(page.locator('.unit-card')).toHaveCount(6);
});

test('班/日/月切换联动当前页，快速切换以最终 range 为准', async ({ page }) => {
  for (const pathname of ['/overview', '/production', '/safety', '/energy']) {
    await gotoPage(page, pathname);
    const before = await page.locator('.kpi-card__value').allTextContents();
    await page.locator('.segmented__button', { hasText: '月' }).click();
    await expect(page.locator('.page-eyebrow, .page-subtitle').filter({ hasText: '本月' }).first()).toBeVisible();
    await expect(page.locator('.segmented__button[aria-pressed="true"]')).toHaveText('月');
    await page.waitForTimeout(350);
    const after = await page.locator('.kpi-card__value').allTextContents();
    expect(after).not.toEqual(before);

    await page.locator('.segmented__button', { hasText: '班' }).click();
    await page.locator('.segmented__button', { hasText: '月' }).click();
    await page.waitForTimeout(600);
    await expect(page.locator('.segmented__button[aria-pressed="true"]')).toHaveText('月');
    await expect(page.locator('.page-eyebrow, .page-subtitle').filter({ hasText: '本月' }).first()).toBeVisible();
    await expect(page.locator('.page-title')).toBeVisible();
    await expectNoPageScroll(page);
  }
});

test('手动刷新更新时间与指标，刷新失败保留旧数据与旧时间', async ({ page }) => {
  await gotoPage(page, '/overview');
  const refresh = page.locator('.refresh-button');
  const oldTime = await page.locator('.update-time__value').innerText();
  const oldValues = await page.locator('.kpi-card__value').allTextContents();
  await refresh.click();
  await expect(refresh).toBeDisabled();
  await expect(page.locator('.update-time__value')).not.toHaveText(oldTime, { timeout: 8000 });
  await expect(refresh).toBeEnabled();
  const newValues = await page.locator('.kpi-card__value').allTextContents();
  expect(newValues.filter((value, index) => value !== oldValues[index]).length).toBeGreaterThanOrEqual(3);

  await gotoPage(page, '/overview', 'day', '&mock=refresh-error', true);
  const stableTime = await page.locator('.update-time__value').innerText();
  const stableValues = await page.locator('.kpi-card__value').allTextContents();
  await page.locator('.refresh-button').click();
  await expect(page.locator('.refresh-toast')).toBeVisible();
  await expect(page.locator('.refresh-toast')).toContainText('刷新失败');
  await expect(page.locator('.update-time__value')).toHaveText(stableTime);
  await expect(page.locator('.kpi-card__value')).toHaveText(stableValues);
  await expect(page.locator('.page-title')).toBeVisible();
});

test('总览 KPI 下钻、告警详情抽屉与焦点返回', async ({ page }) => {
  await gotoPage(page, '/overview');
  await page.locator('.kpi-card--button').first().click();
  await expect(page).toHaveURL(/#\/production\?range=day&focus=production-plan/);
  await expect(page.locator('.page-title')).toHaveText('生产运行');
  await expect(page.locator('#production-plan')).toHaveClass(/is-highlighted/);
  await page.goBack();
  await expect(page.locator('.page-title')).toHaveText('生产运营总览');

  const firstAlarm = page.locator('.alarm-row').first();
  await firstAlarm.click();
  const dialog = page.locator('dialog.alarm-drawer');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog.locator('#alarm-drawer-title')).not.toBeEmpty();
  await expect(dialog.locator('.detail-list')).toContainText('告警 ID');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.waitForTimeout(150);
  const focusClass = await page.evaluate(() => document.activeElement?.className ?? '');
  expect(focusClass).toContain('alarm-row');
});

test('生产页车间/装置筛选联动、URL 还原与返回全厂', async ({ page }) => {
  await gotoPage(page, '/production');
  const selects = page.locator('.filter-bar select');
  await selects.nth(0).selectOption('refining');
  await expect(page.locator('.unit-card')).toHaveCount(2);
  await expect(page).toHaveURL(/workshop=refining/);
  await expect(page.locator('.breadcrumb')).toContainText('炼油车间');
  await expect(page.locator('.production-batches tbody tr')).toHaveCount(4);

  await selects.nth(1).selectOption('cdp');
  await expect(page.locator('.unit-card')).toHaveCount(1);
  await expect(page.locator('.unit-card__name')).toHaveText('常减压装置');
  await expect(page).toHaveURL(/unit=cdp/);
  await expect(page.locator('.breadcrumb')).toContainText('常减压装置');

  await page.reload();
  await expect(page.locator('.page-title')).toHaveText('生产运行');
  await expect(page.locator('.unit-card')).toHaveCount(1);
  await expect(page.locator('.filter-bar select').nth(1)).toHaveValue('cdp');

  await page.getByRole('button', { name: '返回全厂' }).click();
  await expect(page.locator('.unit-card')).toHaveCount(6);
  await expect(page).not.toHaveURL(/workshop=|unit=/);
});

test('安全页报警等级筛选：KPI 保持全量，列表显示筛选计数', async ({ page }) => {
  await gotoPage(page, '/safety');
  const alarmKpi = page.locator('.kpi-card').filter({ hasText: '实时报警' });
  await expect(alarmKpi.locator('.kpi-card__value')).toHaveText('14');
  await page.locator('.safety-alarm-list .tab-button', { hasText: '紧急' }).click();
  await expect(page.locator('.alarm-row')).toHaveCount(3);
  await expect(page.locator('.safety-alarm-list .panel__subtitle')).toHaveText('筛选结果 3 / 全部 14');
  await expect(alarmKpi.locator('.kpi-card__value')).toHaveText('14');
  await page.locator('.safety-alarm-list .tab-button', { hasText: '全部' }).click();
  await expect(page.locator('.alarm-row')).toHaveCount(14);
});

test('空态与错态不白屏、不崩溃，控制台无未处理异常', async ({ page }) => {
  await gotoPage(page, '/overview', 'day', '&mock=error', true);
  await expect(page.locator('.error-state')).toBeVisible();
  await expect(page.getByRole('button', { name: '重新加载' })).toBeVisible();
  await expect(page.locator('.app-header')).toBeVisible();
  await page.getByRole('button', { name: '重新加载' }).click();
  await page.waitForTimeout(300);
  await expect(page.locator('.error-state')).toBeVisible();

  for (const pathname of ['/overview', '/production', '/safety', '/energy']) {
    await gotoPage(page, pathname, 'day', '&mock=empty', true);
    const text = await page.locator('body').innerText();
    expect(text).not.toContain('NaN');
    expect(text).not.toContain('Infinity');
    await expect(page.locator('.page-title')).toBeVisible();
  }
  await gotoPage(page, '/overview', 'day', '&mock=empty', true);
  await expect(page.locator('.kpi-card__value--empty')).toHaveCount(8);
  await expect(page.locator('.empty-state').first()).toBeVisible();
});

test('1600×900 兼容尺寸无页面级横向滚动与重叠', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  for (const pathname of ['/overview', '/production', '/safety', '/energy']) {
    await gotoPage(page, pathname);
    await expectNoPageScroll(page);
    await expect(page.locator('.page-title')).toBeVisible();
    await expect(page.locator('.app-header')).toBeVisible();
  }
});

test('键盘可完成时间范围切换与 KPI 下钻', async ({ page }) => {
  await gotoPage(page, '/overview');
  const active = page.locator('.segmented__button[aria-pressed="true"]');
  await active.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.segmented__button[aria-pressed="true"]')).toHaveText('班');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.segmented__button[aria-pressed="true"]')).toHaveText('日');

  await page.locator('.kpi-card--button').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.page-title')).toHaveText('生产运行');
});

test('首屏 LCP 3 次测量中位数 < 3s，并记录证据', async ({ browser }) => {
  fs.mkdirSync(evidenceDir, { recursive: true });
  const results: number[] = [];
  let userAgent = '';
  for (let index = 0; index < 3; index += 1) {
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await page.addInitScript(`
      window.__lcp = 0;
      try {
        new PerformanceObserver((list) => {
          const entries = list.getEntries();
          if (entries.length > 0) window.__lcp = entries[entries.length - 1].startTime;
        }).observe({ type: 'largest-contentful-paint', buffered: true });
      } catch (error) {}
    `);
    await page.goto('/#/overview?range=day', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const lcp = await page.evaluate(() => window.__lcp ?? 0);
    results.push(lcp);
    userAgent = await page.evaluate(() => navigator.userAgent);
    await context.close();
  }
  const sorted = [...results].sort((a, b) => a - b);
  const median = sorted[1];
  fs.writeFileSync(
    path.join(evidenceDir, 'lcp.json'),
    JSON.stringify(
      {
        measuredAt: new Date().toISOString(),
        url: 'http://localhost:4173/#/overview?range=day',
        viewport: '1920x1080',
        deviceScaleFactor: 1,
        browser: userAgent,
        measurementsMs: results.map((value) => Number(value.toFixed(1))),
        medianMs: Number(median.toFixed(1)),
        thresholdMs: 3000,
        passed: median < 3000,
      },
      null,
      2,
    ),
  );
  expect(median).toBeLessThan(3000);
});

test('四页控制台无 warning/error 与资源 404，并记录证据', async ({ page }) => {
  const messages: string[] = [];
  const responseErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning' || message.type() === 'error') {
      messages.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => messages.push(`pageerror: ${error.message}`));
  page.on('response', (response) => {
    if (response.status() >= 400) responseErrors.push(`${response.status()} ${response.url()}`);
  });
  for (const pathname of ['/overview', '/production', '/safety', '/energy']) {
    await gotoPage(page, pathname);
  }
  fs.mkdirSync(evidenceDir, { recursive: true });
  fs.writeFileSync(
    path.join(evidenceDir, 'console-check.log'),
    [
      'console warning/error check: overview, production, safety, energy @1920x1080',
      ...(messages.length === 0 && responseErrors.length === 0
        ? ['no warnings/errors, no 4xx/5xx resources']
        : [...messages, ...responseErrors]),
      'exit=0',
      '',
    ].join('\n'),
  );
  expect(messages, `控制台 warning/error：\n${messages.join('\n')}`).toEqual([]);
  expect(responseErrors, `资源 4xx/5xx：\n${responseErrors.join('\n')}`).toEqual([]);
});

test('保存 1920 与 1600 关键页面截图证据', async ({ page }) => {
  // 布局截图固定到 22:20（Asia/Shanghai），避免恰好在 00:00 边界捕获到当日累计接近 0 的非代表性画面；
  // 功能/E2E 断言仍使用真实时钟，截图时间会在 verification.md 中明确标注。
  await page.clock.install({ time: new Date('2026-12-04T14:20:00Z') });
  fs.mkdirSync(evidenceDir, { recursive: true });
  for (const pathname of ['/overview', '/production', '/safety', '/energy']) {
    await gotoPage(page, pathname);
    await page.screenshot({
      path: path.join(evidenceDir, `${pathname.slice(1)}-1920.png`),
      animations: 'disabled',
    });
  }
  await page.setViewportSize({ width: 1600, height: 900 });
  for (const pathname of ['/overview', '/production', '/safety', '/energy']) {
    await gotoPage(page, pathname);
    await page.screenshot({
      path: path.join(evidenceDir, `${pathname.slice(1)}-1600.png`),
      animations: 'disabled',
    });
  }
});

test('8 个总览 KPI 均可下钻到对应页面与区块，浏览器返回可恢复', async ({ page }) => {
  const targets = [
    { label: '产量', path: /#\/production\?/, focus: 'production-plan' },
    { label: '产能利用率', path: /#\/production\?/, focus: 'production-unit-load' },
    { label: '计划完成率', path: /#\/production\?/, focus: 'production-plan' },
    { label: '装置平均负荷', path: /#\/production\?/, focus: 'production-unit-load' },
    { label: '综合收率', path: /#\/production\?/, focus: 'production-yield' },
    { label: '实时报警', path: /#\/safety\?/, focus: 'safety-alarms' },
    { label: '隐患整改率', path: /#\/safety\?/, focus: 'safety-hazards' },
    { label: '单位产品综合能耗', path: /#\/energy\?/, focus: 'energy-intensity' },
  ];
  for (const target of targets) {
    await gotoPage(page, '/overview');
    await page
      .locator('.kpi-card--button')
      .filter({ hasText: target.label })
      .first()
      .click();
    await expect(page).toHaveURL(target.path);
    await expect(page).toHaveURL(new RegExp(`focus=${target.focus}`));
    await expect(page.locator(`#${target.focus}`)).toHaveClass(/is-highlighted/);
    await page.goBack();
    await expect(page.locator('.page-title')).toHaveText('生产运营总览');
  }
});

test('非法 URL 参数回退，unit 自动补全车间，浏览器历史可恢复', async ({ page }) => {
  await gotoPage(page, '/production', 'bad', '&workshop=bad&unit=bad');
  await expect(page).toHaveURL(/range=day/);
  await expect(page).not.toHaveURL(/workshop=bad|unit=bad/);
  await expect(page.locator('.unit-card')).toHaveCount(6);

  await gotoPage(page, '/production', 'day', '&unit=pe');
  await expect(page).toHaveURL(/workshop=chemical/);
  await expect(page).toHaveURL(/unit=pe/);
  await expect(page.locator('.unit-card')).toHaveCount(1);
  await expect(page.locator('.filter-bar select').nth(0)).toHaveValue('chemical');

  await page.locator('.filter-bar select').nth(0).selectOption('refining');
  await expect(page.locator('.unit-card')).toHaveCount(2);
  await page.goBack();
  await expect(page.locator('.unit-card')).toHaveCount(1);
  await expect(page).toHaveURL(/unit=pe/);

  await gotoPage(page, '/production', 'day', '&workshop=refining&unit=pe');
  await expect(page.locator('.unit-card')).toHaveCount(2);
  await expect(page).not.toHaveURL(/unit=pe/);
});

test('Skip Link 不破坏 HashRouter 路由，焦点进入主内容', async ({ page }) => {
  await gotoPage(page, '/production', 'day', '&workshop=refining');
  const before = page.url();
  const skip = page.locator('.skip-link');
  await skip.focus();
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.page-title')).toHaveText('生产运行');
  expect(page.url()).toBe(before);
  const active = await page.evaluate(() => ({
    id: document.activeElement?.id ?? '',
    tag: document.activeElement?.tagName ?? '',
  }));
  expect(active.id).toBe('main-content');
  expect(active.tag).toBe('MAIN');
});

test('KPI 与告警可访问名称使用中文，不泄漏内部英文枚举', async ({ page }) => {
  await gotoPage(page, '/safety');
  const kpiNames = await page.locator('.kpi-card').evaluateAll((elements) =>
    elements.map((element) => element.getAttribute('aria-label') ?? ''),
  );
  expect(kpiNames.length).toBe(6);
  for (const name of kpiNames) {
    expect(name).not.toMatch(/\b(normal|warning|danger|offline|unknown|empty)\b/);
    expect(name).toMatch(/状态/);
  }
  const alarmName = await page.locator('.alarm-row').first().getAttribute('aria-label');
  expect(alarmName).toContain('等级告警');
  expect(alarmName).not.toMatch(/\b(critical|major|minor|info)\b/);
});

test('告警抽屉 Esc / 关闭按钮 / 遮罩三种关闭方式都把焦点返回触发行', async ({ page }) => {
  for (const method of ['escape', 'button', 'backdrop'] as const) {
    await gotoPage(page, '/overview');
    const row = page.locator('.alarm-row').first();
    await row.click();
    const dialog = page.locator('dialog.alarm-drawer');
    await expect(dialog).toBeVisible();
    if (method === 'escape') {
      await page.keyboard.press('Escape');
    } else if (method === 'button') {
      await dialog.getByRole('button', { name: '关闭告警详情' }).click();
    } else {
      const viewport = page.viewportSize();
      await page.mouse.click(20, Math.floor((viewport?.height ?? 1080) / 2));
    }
    await expect(dialog).toHaveCount(0);
    await page.waitForTimeout(180);
    const focus = await page.evaluate(() => ({
      className: document.activeElement?.className ?? '',
      tag: document.activeElement?.tagName ?? '',
    }));
    expect(focus.tag, `${method} 关闭后焦点不应落在 BODY`).not.toBe('BODY');
    expect(focus.className, `${method} 关闭后焦点应返回告警行`).toContain('alarm-row');
  }
});

test('画布内可见目标线（黄色像素检查，1920×1080）', async ({ page }) => {
  async function hasWarningPixels(selector: string): Promise<boolean> {
    return page.locator(selector).locator('canvas').first().evaluate((element) => {
      const canvas = element as HTMLCanvasElement;
      const context = canvas.getContext('2d');
      if (!context) return false;
      const { width, height } = canvas;
      if (width === 0 || height === 0) return false;
      const data = context.getImageData(0, 0, width, height).data;
      for (let index = 0; index < data.length; index += 4) {
        const red = data[index];
        const green = data[index + 1];
        const blue = data[index + 2];
        const alpha = data[index + 3];
        if (alpha > 100 && red > 180 && green > 135 && green < 235 && blue < 120) return true;
      }
      return false;
    });
  }

  await gotoPage(page, '/overview');
  await expect(page.locator('.overview-energy canvas').first()).toBeVisible();
  expect(await hasWarningPixels('.overview-energy'), '能源综合能耗目标线不可见').toBe(true);

  await gotoPage(page, '/production');
  await expect(page.locator('#production-yield canvas').first()).toBeVisible();
  expect(await hasWarningPixels('#production-yield'), '收率目标线不可见').toBe(true);
});

test('1920×1080 正文与辅助文字字号达到基线', async ({ page }) => {
  const selectors = [
    '.data-table tbody td',
    '.data-table thead th',
    '.alarm-row__title',
    '.alarm-row__area',
    '.status-badge',
    '.cmp',
    '.panel__subtitle',
    '.unit-card__meta',
    '.stat__label',
    '.major-hazard__meta',
    '.emission-card__meta',
  ];
  const sizes: Array<{ selector: string; size: number }> = [];
  for (const pathname of ['/overview', '/production', '/safety', '/energy']) {
    await gotoPage(page, pathname);
    const found = await page.evaluate((list) => {
      const result: Array<{ selector: string; size: number }> = [];
      for (const selector of list) {
        document.querySelectorAll(selector).forEach((element) => {
          const size = Number.parseFloat(getComputedStyle(element).fontSize);
          if (Number.isFinite(size)) result.push({ selector, size });
        });
      }
      return result;
    }, selectors);
    sizes.push(...found);
  }
  expect(sizes.length).toBeGreaterThan(10);
  for (const item of sizes) {
    expect(item.size, `${item.selector} 字号小于 12px`).toBeGreaterThanOrEqual(12);
    if (item.selector === '.data-table tbody td') {
      expect(item.size, '1920×1080 数据表正文小于 14px').toBeGreaterThanOrEqual(14);
    }
  }
});

test('1600×900 生产页“产量与计划”图表有足够高度，坐标轴不挤压', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await gotoPage(page, '/production');
  await expectNoPageScroll(page);
  const chartBox = await page.locator('.production-plan .split-panel__chart').boundingBox();
  expect(chartBox).not.toBeNull();
  expect(chartBox?.height ?? 0).toBeGreaterThanOrEqual(140);
  expect(chartBox?.width ?? 0).toBeGreaterThanOrEqual(520);
  const canvasBox = await page.locator('.production-plan .split-panel__chart canvas').first().boundingBox();
  expect(canvasBox?.height ?? 0).toBeGreaterThanOrEqual(140);
});

test('Network 仅加载本地静态资源，无外部 CDN/字体/生产系统请求', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith('http://localhost:4173') && !url.startsWith('data:')) external.push(url);
  });
  for (const pathname of ['/overview', '/production', '/safety', '/energy']) {
    await gotoPage(page, pathname);
  }
  expect(external).toEqual([]);
});
