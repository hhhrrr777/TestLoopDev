# 实施验证记录（verification.md）

> 本文记录本轮修复后真实执行的命令、结果与限制。所有结论来自当前容器内实际执行；未运行的检查会明确标注为“未覆盖”。

## 1. 环境

| 项 | 值 |
|---|---|
| 执行日期 | 2026-12-04（UTC，对应 Asia/Shanghai 2026-12-05 凌晨） |
| 操作系统 | Debian GNU/Linux 12（bookworm），linux-arm64 |
| Node.js | v22.23.5 |
| npm | 10.9.9 |
| 浏览器 | Playwright Chromium 159.0.8154.6 Headless Shell |
| 视口 | 1920×1080（devicePixelRatio=1）；兼容验证 1600×900、1366×768、1024×768 |
| 应用 | 生产构建 `npm run build` + `npm run preview`（http://localhost:4173） |
| 数据 | 内置 Mock 数据，默认 `range=day` |

> 运行库说明：容器默认动态库路径缺少 `libnspr4.so`，E2E 需设置
> `LD_LIBRARY_PATH=/tmp/chromedeps/root/usr/lib/aarch64-linux-gnu:/tmp/chromedeps/root/lib/aarch64-linux-gnu`。
> 这是验证容器的运行库问题，不是应用依赖；应用不加载任何外部字体/CDN。

## 2. 静态检查、单元测试与构建

| 命令 | 结果 | 证据 |
|---|---|---|
| `npm run lint` | exit 0，0 error / 0 warning | `docs/evidence/lint.log` |
| `npm run typecheck` | exit 0，TypeScript 严格模式 0 error | `docs/evidence/typecheck.log` |
| `npm test` | 6 个测试文件、66 个测试全部通过 | `docs/evidence/unit-tests.log` |
| `npm run build` | 成功，`tsc -b` + `vite build` 均通过 | `docs/evidence/build.log` |
| `npx playwright test` | **21 passed（约 1.2m），exit 0** | `docs/evidence/e2e-run.log` |

构建产物（gzip）：

| 资源 | 原始大小 | gzip |
|---|---:|---:|
| `index-*.js`（主包） | 246.73 kB | 82.01 kB |
| `echarts-*.js` | 551.94 kB | 186.07 kB |
| `index-*.css` | 30.84 kB | 6.26 kB |
| 总览同步页 + ECharts 初始 JS 约 | — | **约 268 kB** |

低于设计目标 600 kB gzip；生产/安全/能源页为约 2–3.2 kB gzip 的异步 chunk。

### 2.1 本轮新增/补强的单元测试

- `src/metrics/status.test.ts`：新增重大危险源心跳边界（4/5/6/18 分钟）、缺点位、零点位；KPI 中文状态文案不泄漏 `normal/warning/danger`。
- `src/data/selectors.test.ts`：新增批次 `progress = completedQty / planQty`（班/日/月全量）、计划量为 0 时完成率保持 `null`、平均装置负荷按时长加权且排除离线装置、产量为 0 时能源单耗为 `null`。
- `src/data/mock/MockDashboardAdapter.test.ts`：新增能源 5 个标签（综合 + 4 介质）× 3 个 range 的一致性断言——KPI 环比/同比可由趋势末点复算（误差 ≤0.1），趋势最后一点等于 KPI 当前值，明细表与 KPI 比较值完全一致，环比/同比序列均存在。
- `src/data/chartOptions.test.ts`：断言能源/收率 Y 轴显式包含目标值；生产“产量与计划”和计划明细图都有“目标 100%”线；递归扫描所有显式 `fontSize` 均 ≥12px。

## 3. 浏览器验收（Playwright）

```bash
LD_LIBRARY_PATH=/tmp/chromedeps/root/usr/lib/aarch64-linux-gnu:/tmp/chromedeps/root/lib/aarch64-linux-gnu \
EVIDENCE_DIR=docs/evidence npx playwright test
```

> `EVIDENCE_DIR` 只用于发布证据时写入 `docs/evidence/`；默认运行写入被 `.gitignore` 忽略的
> `test-results/evidence/`，避免“跑测试就改写受版本控制的证据”。

| # | 覆盖项 | 结果 | 断言类型 |
|---|---|---|---|
| 1 | 四页导航、深链/刷新、1920×1080 无页面级滚动、内容数量 | 通过 | DOM |
| 2 | 四页班/日/月切换与快速连续切换，最终 range 一致 | 通过 | DOM |
| 3 | 手动刷新更新时间/指标；`?mock=refresh-error` 保留旧数据/旧时间 | 通过 | DOM |
| 4 | 总览 KPI 下钻、告警抽屉、Esc 关闭、焦点返回 | 通过 | DOM + 焦点 |
| 5 | 生产车间/装置筛选、URL 刷新还原、返回全厂 | 通过 | DOM/URL |
| 6 | 安全页等级筛选，KPI 保持全量、列表显示筛选计数 | 通过 | DOM |
| 7 | `?mock=error` / `?mock=empty` 不白屏、不出现 NaN/Infinity | 通过 | DOM |
| 8 | 1600×900 无页面级滚动与重叠 | 通过 | DOM 尺寸 |
| 9 | 键盘切换 range、键盘触发 KPI 下钻 | 通过 | 键盘/焦点 |
| 10 | LCP 3 次测量中位数 < 3s | 通过，中位数 **292 ms** | PerformanceObserver |
| 11 | 四页控制台无 warning/error、无 4xx/5xx 资源，并写日志 | 通过 | 运行时采集 |
| 12 | 1920×1080 与 1600×900 四页截图 | 已保存 | 截图 |
| 13 | 8 个总览 KPI 全部下钻到正确页面/区块，浏览器返回 | 通过 | DOM/URL |
| 14 | 非法 URL 参数回退、`unit` 自动补全车间、历史前进/后退 | 通过 | URL/历史 |
| 15 | Skip Link 不改变 HashRouter 路由，焦点进入主内容 | 通过 | 键盘/焦点 |
| 16 | KPI/告警可访问名称使用中文，不含内部英文枚举 | 通过 | aria-label |
| 17 | 告警抽屉 Esc / 关闭按钮 / 遮罩三种关闭均把焦点返回触发行 | 通过 | 鼠标/键盘/焦点 |
| 18 | 能源/收率画布内目标线可见（黄色像素检查，1920） | 通过 | Canvas 像素 |
| 19 | 1920 正文/辅助文字字号基线：辅助 ≥12px，表格正文 ≥14px | 通过 | computed style |
| 20 | 1600 生产页“产量与计划”图高 ≥140px，坐标轴不挤压 | 通过 | DOM 尺寸 + 截图人工复核 |
| 21 | Network 仅本地静态资源，无外部 CDN/字体/生产系统请求 | 通过 | 请求采集 |

**总结果：21 passed（约 1.2m），exit 0。** 完整输出见 `docs/evidence/e2e-run.log`。

### 3.1 控制台与 Network

- 每个测试 `afterEach` 收集 `console.error`、`pageerror`、HTTP ≥400 响应并断言为空。
- 独立用例遍历四页收集 `console.warning` / `console.error` / 资源 4xx/5xx：**0 warning / 0 error / 0 4xx**，写入 `docs/evidence/console-check.log`。
- 独立用例遍历四页并断言所有请求均以 `http://localhost:4173` 或 `data:` 开头：**无外部请求**。

### 3.2 性能（LCP）

生产构建 + 本地 `vite preview`，冷上下文、1920×1080、Chromium Headless：

| 次数 | LCP |
|---|---:|
| 1 | 284 ms |
| 2 | 300 ms |
| 3 | 292 ms |
| **中位数** | **292 ms** |

阈值 3000 ms，通过。原始记录：`docs/evidence/lcp.json`。

> 该测量在本地静态预览、无网络限速的容器内完成，不等同于真实办公 PC 现场测量；距离 3s 目标有充足余量。

### 3.3 布局测量

通过 Playwright `documentElement` / `body` 的 `scrollWidth/scrollHeight` 实测：

| 视口 | 页面横向滚动 | 页面纵向滚动 | 结论 |
|---|---|---|---|
| 1920×1080 | 无 | 无 | 通过（四页） |
| 1600×900 | 无 | 无 | 通过（四页） |
| 1366×768 | 无 | 无 | 尽力兼容通过（补充手工脚本实测四页） |
| 1024×768 | 无 | 有（`overflow:auto`） | 显示“建议 1920×1080 全屏展示”提示，不崩溃 |

1920 与 1600 截图见 `docs/evidence/*-1920.png`、`*-1600.png`。

> **截图时钟说明**：截图用例使用 Playwright clock 固定到 `2026-12-04 22:20:00 +08:00`，避免恰好在 00:00
> 边界捕获到“当日累计接近 0、趋势只有 1 个点”的非代表性画面；功能/E2E 断言仍使用真实时钟。
> 截图中显示的更新时间即该固定演示时间，不代表发布时刻。

### 3.4 深色主题、字号与目标线

- 页面、面板、表格、图表、抽屉、空/错态均使用同一套深色令牌；`index.html` 内联深色背景，首屏无白屏闪烁。
- 对比度沿用上一轮实测（颜色令牌未改动；主文字/面板 15.17:1、辅助文字/面板 8.05:1，状态色均高于 4.5:1）；状态同时使用颜色、文字与图标。
- 字号：E2E 在 1920×1080 下读取 computed style，辅助文字最小 12px，数据表正文 ≥14px；图表 `legend`/`axisLabel`/目标标签显式字号 12px，单元测试递归校验。
- 目标线：能源综合能耗、收率、生产“产量与计划”、计划明细图均有目标线/目标标签；Y 轴用显式 min/max 包含目标值；E2E 对能源与收率画布做黄色像素检查，结果为可见。

### 3.5 阈值配置可修改验证（AC-12）

沿用上一轮的真实配置修改实测：临时把 `thresholds.emissions.COD` 的限值改为 `52`、预警线改为 `48`，重新构建后安全页 COD 卡片显示“限值 52.00 / 达标”，确认限值与状态随配置改变；随后已恢复 `50/45` 并重新构建。本轮代码中作业票状态也改为调用 `evaluatePermit()`，不再硬编码 120 分钟。

## 4. 评审问题修复对照

| 编号 | 修复 | 验证 |
|---|---|---|
| R-01（P0） | 删除能源 `comparisonBias`；KPI/趋势/明细共用当前、上期、同期单耗；趋势末点强制等于 KPI 基准；新增同比序列 | 3 range × 5 标签单测，误差 ≤0.1；e2e 摘要与明细一致 |
| R-02（P1） | 能源/收率 Y 轴显式包含目标值并取整；目标标签 12px；生产趋势与计划图增加“目标 100%”线；能源增加同比线 | 图表 option 单测 + Canvas 黄色像素 E2E |
| R-03（P1） | 批次先算最终 `planQty`，再用同一分母计算完成量与进度；已完成批次完成量=计划量 | 班/日/月全批次公式单测 |
| R-04（P2） | 共享中文状态/等级映射；KPI/告警 `aria-label` 不再出现英文枚举 | E2E 可访问名称断言 |
| R-05（P2） | Skip Link 改为 button + `main.focus()`，`main` 加 `tabIndex=-1` | E2E 路由不变/焦点进入 main |
| R-06（P2） | 遮罩 mousedown `preventDefault()`；卸载后异步恢复触发告警行焦点 | 三种关闭方式焦点 E2E |
| R-07（P2） | 图表轴/图例/标签统一 ≥12px；CSS 辅助文字最小 12px；1920 表格正文 14px | computed style E2E + option 字号单测 |
| R-08（P2） | 1600 断点提高“产量与计划”图最小高度；右轴刻度间隔 40；表格内部滚动 | 1600 图高 ≥140 E2E + 截图复核 |
| R-09（P3） | 装置增加 `runtimeHours/isOnline`；平均负荷按时长加权并排除离线装置 | 加权/离线单测 |
| R-10（P3） | 重大危险源按心跳 >5 分钟、点位缺失/全离线派生状态 | 4/5/6 分钟边界单测 |
| R-11（P3） | 新增能源一致性、批次公式、加权负荷、心跳、目标线、字号、焦点、可访问名称等断言；证据默认写 `test-results/` | 单测 66 + E2E 21 |
| R-12（P3） | 作业票状态统一调用 `evaluatePermit()` | 阈值单测 + 代码复核 |
| R-13（P3） | 计划完成率/能源单耗/综合能耗分母为 0 时返回 `null`，渲染“—”或无数据态 | 零点位/零计划单测 |
| R-14（P3） | 实时报警 KPI warning 文案改为“关注” | 状态文案单测 |

## 5. 验收标准对照（AC-01～AC-24）

| AC | 结论 | 依据 |
|---|---|---|
| AC-01 启动与免登录 | 通过 | 根路径重定向总览；无登录页；E2E 第 1 项；常驻模拟标识 |
| AC-02 四页导航 | 通过 | E2E 第 1 项；HashRouter 深链刷新 |
| AC-03 总览内容 | 通过 | E2E 第 1 项：4 面板、8 KPI、14 条告警；截图 |
| AC-04 生产内容 | 通过 | E2E 第 1/5 项：5 KPI、6 装置、4 计划行、10 批次 |
| AC-05 安全环保内容 | 通过 | E2E 第 1/6 项：6 KPI、5 危险源、4 排放、8 作业票 |
| AC-06 能源内容 | 通过 | E2E 第 1 项：5 KPI、4 介质、构成、车间对比、明细 |
| AC-07 时间范围联动 | 通过 | E2E 第 2 项；时间窗口单测 |
| AC-08 手动刷新 | 通过 | E2E 第 3 项；刷新失败保留旧数据/旧时间 |
| AC-09 指标下钻 | 通过 | E2E 第 13 项：8 个 KPI 全部验证 |
| AC-10 车间/装置视角 | 通过 | E2E 第 5/14 项；URL 还原、返回全厂 |
| AC-11 告警排序/详情 | 通过 | 排序单测；E2E 第 4/17 项：Esc/按钮/遮罩三种关闭焦点均返回 |
| AC-12 阈值与超标 | 通过 | 3.5 节配置修改实测；阈值边界单测 |
| AC-13 口径与跨页一致 | 通过 | 能源 3 range × 5 标签一致性单测；批次公式单测；KPI=列表计数断言 |
| AC-14 1920×1080 布局 | 通过 | 3.3 节实测 + 截图 + 目标线像素检查 |
| AC-15 1600×900 降级 | 通过 | 3.3 节实测；生产图表高度 ≥140 断言；截图人工复核 |
| AC-16 深色主题与可读性 | 通过 | 3.4 节对比度/字号/截图 |
| AC-17 控制台与资源 | 通过 | 3.1 节；21 个 E2E 用例 0 错误 / 0 404 / 0 warning |
| AC-18 首屏性能 | 通过 | 3.2 节 LCP 中位数 292 ms |
| AC-19 键盘与可访问性 | 通过 | E2E 第 9/15/16/17 项；原生 dialog 焦点管理；range 方向键 |
| AC-20 空/错/加载状态 | 通过 | E2E 第 7 项；`error/empty/refresh-error` |
| AC-21 适配层隔离 | 通过 | 页面仅 import `usePageQuery`/类型；ESLint `no-restricted-imports` |
| AC-22 构建与运行说明 | 通过 | README；lint/typecheck/test/build 真实执行 |
| AC-23 URL 状态 | 通过 | E2E 第 14 项；非法值回退、历史恢复 |
| AC-24 数据标识与合规 | 通过 | 常驻模拟标识；E2E 第 21 项无外部请求；无真实企业/人员/凭据 |

## 6. 证据文件

| 文件 | 内容 |
|---|---|
| `docs/evidence/lint.log` | ESLint 执行记录（exit 0） |
| `docs/evidence/typecheck.log` | TypeScript 严格模式检查记录（exit 0） |
| `docs/evidence/unit-tests.log` | 6 个文件、66 个 Vitest 测试结果 |
| `docs/evidence/build.log` | 生产构建与 chunk 大小 |
| `docs/evidence/e2e-run.log` | 21 个 Playwright 测试结果 |
| `docs/evidence/console-check.log` | 四页控制台 warning/error 与 4xx 资源收集结果 |
| `docs/evidence/lcp.json` | LCP 3 次测量与环境 |
| `docs/evidence/overview-1920.png` 等 4 张 | 1920×1080 四页截图（固定演示时钟） |
| `docs/evidence/overview-1600.png` 等 4 张 | 1600×900 四页截图（固定演示时钟） |

## 7. 未覆盖与限制

1. 未在真实 Chrome/Edge 桌面浏览器、真实 4 核/8GB 办公机上人工验收；性能数据来自本地 Headless Chromium，已记录环境。
2. 未验证 Firefox/Safari；首版验收浏览器为 Chrome/Edge。
3. 未接入真实 DCS/SCADA、LIMS、ERP、EHS；数据适配层为 Mock 实现，真实字段映射需在企业侧确认。
4. 未实现移动端、多基地/集团汇总、登录/SSO/权限、自动轮播、告警写操作、报表导出；均为首版非目标。
5. 阈值与折标煤系数为示例配置，需企业按现行标准确认后替换；页面已显示配置版本。
6. 中文字体与 Chromium 系统运行库为验证环境补充，不属于应用依赖；应用不加载外部字体。
7. 截图固定到 22:20 演示时钟（见 3.3 节），功能断言使用真实时钟；真实办公机在 00:00 边界仍会显示当日累计接近 0，这是口径的预期结果。
8. 1366×768 为手工脚本测量，未纳入 21 个 E2E 用例；1024 宽显示全屏建议并允许页面滚动。
9. Canvas 目标线检查是黄色像素存在性断言，不是逐像素几何回归；Y 轴边界由图表 option 单测覆盖。
10. 未做自动化截图像素 diff 基线。
