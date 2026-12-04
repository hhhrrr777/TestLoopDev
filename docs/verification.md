# 实施验证记录（verification.md）

> 本文记录实施节点真实执行的命令、结果与限制。所有结果来自当前容器内实际执行，不伪造通过项。

## 1. 环境

| 项 | 值 |
|---|---|
| 执行日期 | 2026-12-04（UTC） |
| 操作系统 | Debian GNU/Linux 12（bookworm），linux-arm64 |
| Node.js | v22.23.5 |
| npm | 10.9.9 |
| 浏览器 | Playwright Chromium 159.0.8154.6 Headless Shell（Chrome for Testing） |
| 视口 | 1920×1080（devicePixelRatio=1）；兼容验证 1600×900、1366×768 |
| 应用 | 生产构建 `npm run build` + `npm run preview`（http://localhost:4173） |
| 数据 | 内置 Mock 数据，默认 `range=day` |

> 环境补充：基础镜像未预装中文字体与 Chromium 运行库；为获得真实截图，验证时在容器内安装了文泉驿正黑（仅字体渲染用，不进入应用包）并本地解压 Chromium 运行库。应用本身不加载任何外部字体或 CDN。

## 2. 静态检查、单元测试与构建

| 命令 | 结果 | 证据 |
|---|---|---|
| `npm run lint` | exit 0，0 error / 0 warning | `docs/evidence/lint.log` |
| `npm run typecheck` | exit 0，TypeScript 严格模式 0 error | `docs/evidence/typecheck.log` |
| `npm test` | 5 个测试文件、53 个测试全部通过 | `docs/evidence/unit-tests.log` |
| `npm run build` | 成功，`tsc -b` + `vite build` 均通过 | `docs/evidence/build.log` |

构建产物（gzip）：

| 资源 | 原始大小 | gzip |
|---|---:|---:|
| `index-*.js`（主包） | 244.14 kB | 81.35 kB |
| `echarts-*.js` | 551.94 kB | 186.07 kB |
| `index-*.css` | 30.54 kB | 6.24 kB |
| 总览同步页 + ECharts 初始 JS 约 | — | **约 267 kB** |

低于设计目标 600 kB gzip；非首屏生产/安全/能源页为约 2–3.3 kB gzip 的异步 chunk。

单元测试覆盖：

- `src/metrics/time.test.ts`：班次边界、班/日/月窗口、月初/3 月 31 日/闰年、同已过时长、UTC+8 格式化。
- `src/metrics/status.test.ts`：负荷/计划/隐患/产能/收率/排放/能耗/作业票/报警数的闭开区间边界。
- `src/metrics/comparison.test.ts`：数量类 `%`、比率类 `pp`、对照 0/缺失、持平、语义色。
- `src/data/mock/MockDashboardAdapter.test.ts`：数据覆盖、跨页一致、同周期缓存、刷新变化、`error/empty/refresh-error` 故障注入、AbortSignal、告警详情。
- `src/data/selectors.test.ts`：全厂/车间/装置范围过滤、KPI 集合、告警排序、详情缺失、非法筛选回退。

## 3. 浏览器验收（Playwright）

```bash
npx playwright test
```

| # | 覆盖项 | 结果 |
|---|---|---|
| 1 | 四页导航、深链/刷新、1920×1080 无页面级滚动、内容数量 | 通过 |
| 2 | 四页班/日/月切换与快速连续切换，最终 range 一致 | 通过 |
| 3 | 手动刷新更新时间/指标；`?mock=refresh-error` 保留旧数据/旧时间 | 通过 |
| 4 | 总览 KPI 下钻、告警抽屉、Esc 关闭、焦点返回 | 通过 |
| 5 | 生产车间/装置筛选、URL 刷新还原、返回全厂 | 通过 |
| 6 | 安全页等级筛选，KPI 保持全量、列表显示筛选计数 | 通过 |
| 7 | `?mock=error` / `?mock=empty` 不白屏、不崩溃、无 NaN/Infinity | 通过 |
| 8 | 1600×900 无页面级横向滚动与重叠 | 通过 |
| 9 | 键盘切换 range、键盘触发 KPI 下钻 | 通过 |
| 10 | LCP 3 次测量中位数 < 3s | 通过，中位数 **320 ms** |
| 11 | 1920×1080 与 1600×900 关键页面截图 | 已保存 |
| 12 | 8 个总览 KPI 全部下钻到正确页面/区块，浏览器返回 | 通过 |
| 13 | 非法 URL 参数回退、`unit` 自动补全车间、历史前进/后退 | 通过 |
| 14 | Network 仅本地静态资源，无外部 CDN/字体/生产系统请求 | 通过 |

**总结果：14 passed（58.2s），exit 0。** 完整输出见 `docs/evidence/e2e-run.log`。

### 3.1 控制台与 Network

- 每个测试收集 `console.error`、`pageerror`、HTTP ≥400 响应；全部测试结束后断言为空。
- 14 个用例覆盖四页、三 range、刷新、失败刷新、下钻、筛选、抽屉、空态/错态、URL 非法值、1600 兼容尺寸，结果：**0 个未捕获错误、0 个未处理 Promise rejection、0 个资源 404**。
- 另手动遍历四页收集 `console.warning` / `console.error`：**0 warning / 0 error**。
- 独立用例遍历四页并断言所有请求均以 `http://localhost:4173` 或 `data:` 开头：**无外部请求**。

### 3.2 性能（LCP）

生产构建 + 本地 `vite preview`，冷上下文、1920×1080、Chromium Headless：

| 次数 | LCP |
|---|---:|
| 1 | 312 ms |
| 2 | 388 ms |
| 3 | 320 ms |
| **中位数** | **320 ms** |

阈值 3000 ms，通过。原始记录：`docs/evidence/lcp.json`。

> 说明：该测量在本地静态预览、无网络限速的容器内完成，不等同于真实办公 PC 的现场测量；但距离 3s 目标有充足余量。

### 3.3 布局测量

通过 Playwright `documentElement` 与 `body` 的 `scrollWidth/scrollHeight` 实测：

| 视口 | 页面横向滚动 | 页面纵向滚动 | 结论 |
|---|---|---|---|
| 1920×1080 | 无 | 无 | 通过 |
| 1600×900 | 无 | 无 | 通过 |
| 1366×768 | 无 | 无 | 尽力兼容通过（手工补充测量） |
| 1024×768 | 无 | 有（`overflow:auto`） | 显示“建议 1920×1080 全屏展示”提示，不崩溃 |

1920 与 1600 截图见 `docs/evidence/*-1920.png`、`*-1600.png`。

### 3.4 深色主题与对比度

页面、面板、表格、图表、抽屉、空/错态均使用同一套深色令牌；`index.html` 内联深色背景，首屏不出现白屏闪烁。实测 WCAG 对比度：

| 前景 / 背景 | 对比度 |
|---|---:|
| 主文字 `#E8F1FF` / 面板 `#101B2D` | 15.17:1 |
| 辅助文字 `#9FB3CC` / 面板 `#101B2D` | 8.05:1 |
| 危险 `#F87171` / 面板 | 6.24:1 |
| 预警 `#FBBF24` / 面板 | 10.34:1 |
| 成功 `#34D399` / 面板 | 8.98:1 |
| 强调 `#22D3EE` / 面板 | 9.55:1 |

正文/辅助文字均高于 4.5:1，大字/状态色高于 3:1。状态同时使用颜色、文字与图标，不只靠颜色。

### 3.5 阈值配置可修改验证（AC-12）

临时把 `src/config/thresholds.ts` 的 COD 限值改为 `52`、预警线改为 `48`，重新 `npm run build` 后打开安全环保页（日范围）：

```text
COD 卡片实测：COD | ✓ 达标 | 47.32 mg/L | 限值 52.00 | 超标 0 次
```

确认限值与状态随配置改变，无需修改组件。随后已恢复原值（limit 50 / warning 45）并重新构建；最终仓库配置为示例默认值。

## 4. 验收标准对照（AC-01～AC-24）

| AC | 结论 | 依据 |
|---|---|---|
| AC-01 启动与免登录 | 通过 | 根路径重定向总览；无登录页；E2E 第 1 项；常驻模拟标识 |
| AC-02 四页导航 | 通过 | E2E 第 1 项；HashRouter 深链刷新 |
| AC-03 总览内容 | 通过 | E2E 第 1 项：4 面板、8 KPI、14 条告警行；截图 |
| AC-04 生产内容 | 通过 | E2E 第 1/5 项：5 KPI、6 装置、4 计划行、10 批次 |
| AC-05 安全环保内容 | 通过 | E2E 第 1/6 项：6 KPI、5 危险源、4 排放、8 作业票 |
| AC-06 能源内容 | 通过 | E2E 第 1 项：5 KPI、4 介质、构成、车间对比、明细 |
| AC-07 时间范围联动 | 通过 | E2E 第 2 项；单测时间窗口 |
| AC-08 手动刷新 | 通过 | E2E 第 3 项；刷新失败保留旧数据/旧时间 |
| AC-09 指标下钻 | 通过 | E2E 第 12 项：8 个 KPI 全部验证 |
| AC-10 车间/装置视角 | 通过 | E2E 第 5/13 项；URL 还原、返回全厂 |
| AC-11 告警排序/详情 | 通过 | E2E 第 4/6 项；单测排序；抽屉 Esc/焦点返回 |
| AC-12 阈值与超标 | 通过 | 3.5 节配置修改实测；阈值边界单测 |
| AC-13 口径与跨页一致 | 通过 | 适配器跨页一致性单测；KPI=列表计数断言 |
| AC-14 1920×1080 布局 | 通过 | 3.3 节实测 + 截图 |
| AC-15 1600×900 降级 | 通过 | 3.3 节实测 + 截图 |
| AC-16 深色主题与可读性 | 通过 | 3.4 节对比度；截图无白色面板 |
| AC-17 控制台与资源 | 通过 | 3.1 节；14 个 E2E 用例中 0 错误/0 404 |
| AC-18 首屏性能 | 通过 | 3.2 节 LCP 中位数 320 ms |
| AC-19 键盘与可访问性 | 通过 | E2E 第 9 项；原生 dialog 焦点管理；range 方向键 |
| AC-20 空/错/加载状态 | 通过 | E2E 第 7 项；`error/empty/refresh-error` |
| AC-21 适配层隔离 | 通过 | 页面仅 import `usePageQuery`/类型；ESLint `no-restricted-imports` 禁止页面/组件引用 `data/mock` |
| AC-22 构建与运行说明 | 通过 | README；lint/typecheck/test/build 全部真实执行 |
| AC-23 URL 状态 | 通过 | E2E 第 13 项；非法值回退、历史恢复 |
| AC-24 数据标识与合规 | 通过 | 常驻模拟标识；E2E 第 14 项无外部请求；无真实企业/人员/凭据 |

## 5. 证据文件

| 文件 | 内容 |
|---|---|
| `docs/evidence/lint.log` | ESLint 执行记录 |
| `docs/evidence/typecheck.log` | TypeScript 严格模式检查记录 |
| `docs/evidence/unit-tests.log` | 53 个 Vitest 测试结果 |
| `docs/evidence/build.log` | 生产构建与 chunk 大小 |
| `docs/evidence/e2e-run.log` | 14 个 Playwright 测试结果 |
| `docs/evidence/console-check.log` | 四页控制台 warning/error 收集结果 |
| `docs/evidence/lcp.json` | LCP 3 次测量与环境 |
| `docs/evidence/overview-1920.png` 等 4 张 | 1920×1080 四页截图 |
| `docs/evidence/overview-1600.png` 等 4 张 | 1600×900 四页截图 |

## 6. 未覆盖与限制

1. 未在真实 Chrome/Edge 桌面浏览器、真实 4 核/8GB 办公机上人工验收；性能数据来自本地 Headless Chromium，已记录环境。
2. 未验证 Firefox/Safari；首版验收浏览器为 Chrome/Edge。
3. 未接入真实 DCS/SCADA、LIMS、ERP、EHS；数据适配层为 Mock 实现，真实字段映射需在企业侧确认。
4. 未实现移动端、多基地/集团汇总、登录/SSO/权限、自动轮播、告警写操作、报表导出；均为首版非目标。
5. 阈值与折标煤系数为示例配置，需企业按现行标准确认后替换；页面已显示配置版本。
6. 中文字体与 Chromium 系统运行库为验证环境补充，不属于应用依赖；应用不加载外部字体。
7. 未做自动化视觉像素比对；布局通过 scroll 尺寸断言 + 截图人工检查。
