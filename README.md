# 化工生产运营驾驶舱（模拟数据演示版）

面向化工企业厂级管理层（厂长、生产/安全/能源负责人）的生产运营驾驶舱 Web 大屏。首版为**单屏免登录演示**：内置模拟数据、手动刷新、按班/日/月切换统计范围；不接入真实生产系统，不包含用户与权限体系。

## 1. 首版范围

| 页面 | 路由 | 内容 |
|---|---|---|
| 总览 | `/overview` | 8 个关键 KPI、产量与计划趋势、安全报警趋势、能源综合能耗趋势、实时告警列表 |
| 生产运行 | `/production` | 5 个 KPI、6 套装置负荷、产量/计划完成率、收率趋势、10 个批次进度、车间/装置筛选 |
| 安全环保 | `/safety` | 6 个 KPI、实时报警与等级筛选、隐患整改、作业票在办、5 个重大危险源、COD/氨氮/SO₂/NOx 在线监测与超标统计 |
| 能源管理 | `/energy` | 5 个单耗 KPI、综合能耗/介质单耗趋势、能源构成、车间对比（总量/单耗）、4 类介质能源明细 |

- React 18 + TypeScript（严格模式）+ Vite 5 + ECharts 5。
- 设计基准 **1920×1080**，深色工业风；1600×900 兼容，1366×768 尽力兼容。
- 纯静态前端，无后端、无数据库、无登录、无外部 CDN/字体/统计埋点。
- 所有数据通过统一 `DashboardAdapter` 接口获取，首版实现为 `MockDashboardAdapter`。

## 2. 环境要求

- Node.js **18+**（开发验证使用 Node v22.23.5）
- npm **9+**（开发验证使用 npm 10.9.9）
- 推荐浏览器：Chrome / Edge 最近两个大版本；Firefox 尽力兼容；Safari 不作为首版验收浏览器
- 桌面分辨率 1920×1080；浏览器缩放 100%

## 3. 安装、开发、构建、预览

```bash
cd TestLoopDev
npm install          # 或 npm ci
npm run dev          # 开发模式，默认 http://localhost:5173
npm run build        # TypeScript 检查 + 生产构建，输出 dist/
npm run preview      # 预览生产构建，默认 http://localhost:4173
```

- 端口被占用时：
  - 开发：`npm run dev -- --port 5174`
  - 预览：`npm run preview -- --port 4174`
  - 也可修改 `vite.config.ts` 中 `server.port` / `preview.port`。
- 预览前需先执行 `npm run build`。
- 生产构建为 `dist/` 静态文件，可部署到任意静态服务器。

## 4. 路由与 URL 参数

使用 **HashRouter**，任意静态服务器刷新子路由不会 404。根路径 `/` 自动跳转 `/overview`。

```text
http://localhost:4173/#/overview?range=day
http://localhost:4173/#/production?range=day&workshop=refining&unit=cdp
```

| 参数 | 取值 | 默认 | 说明 |
|---|---|---|---|
| `range` | `shift` / `day` / `month` | `day` | 班 / 日 / 月统计范围，全局保留 |
| `workshop` | `refining` / `chemical` / `power` | 全部 | 生产页车间筛选 |
| `unit` | `cdp` / `fcc` / `ethylene` / `pe` / `pp` / `power-station` | 全部 | 生产页装置筛选，自动补全所属车间 |
| `focus` | `production-plan` / `production-unit-load` / `production-yield` / `safety-alarms` / `safety-hazards` / `energy-intensity` | 无 | KPI 下钻目标区块，高亮 2 秒后自动移除 |
| `mock` | `error` / `empty` / `refresh-error` | 无 | 仅模拟适配器生效的故障注入，见第 5 节 |

- `range`、`workshop`、`unit` 非法时回退默认值并 `replace` 修正，不产生额外历史、不白屏。
- 导航保留 `range`；切换页面时丢弃生产筛选与下钻高亮。
- 浏览器前进/后退可恢复页面、range 和车间/装置筛选。

## 5. 模拟数据、刷新与故障注入

- 模拟数据覆盖：3 个车间、6 套装置、4 个最终产品计划、10 个批次、14 条活动告警（紧急/重要/一般/提示齐全）、8 类作业票、5 个重大危险源（含 1 个部分离线）、4 类排放、4 类能源介质。
- 同一刷新周期、同一 range 下四个页面共享同一份规范化快照，KPI 跨页一致；同一周期命中缓存，刷新后生成新周期（更新时间至少推进 1 秒）。
- 点击顶部“刷新”只刷新当前页；刷新中保留旧数据并禁用按钮；刷新失败保留旧数据和旧时间，并显示非阻塞提示。
- 故障注入仅在 `MockDashboardAdapter` 构造时读取一次 URL：

| URL 示例 | 行为 |
|---|---|
| `#/overview?range=day&mock=error` | 首次加载失败，显示页面错误卡片与“重新加载” |
| `#/overview?range=day&mock=empty` | 返回空数据，KPI 显示“—”，面板显示“暂无数据” |
| `#/overview?range=day&mock=refresh-error` | 首次加载正常，后续手动刷新失败并保留旧数据 |

> 切换 `mock` 参数后需**整页刷新**（浏览器地址栏回车/刷新），因为适配器按设计只在启动时读取一次故障模式。

- 所有页面常驻“模拟数据 · 非真实生产数据”标识；模拟数据不含真实企业名称、人员、承包商或凭据。

## 6. 时间与指标口径摘要

所有时间按 **Asia/Shanghai（UTC+8）** 计算，不依赖浏览器本地时区。

| 范围 | 本期 | 趋势粒度 | 环比 | 同比 |
|---|---|---|---|---|
| 班 | 当前班次开始至当前时刻 | 15 分钟 | 上一班次、相同已过时长 | 去年同日同班次、相同已过时长 |
| 日 | 当日 00:00 至当前时刻 | 1 小时 | 昨日、相同已过时长 | 去年同日、相同已过时长 |
| 月 | 当月 1 日至当前时刻（MTD） | 1 天 | 上月 1 日至同日/最后一日 | 去年同月 1 日至同日/最后一日 |

- 班次：夜班 00:00–08:00、白班 08:00–16:00、中班 16:00–24:00。
- 数量类指标同比/环比使用百分比 `%`；比率类指标使用百分点 `pp`。
- 对照期缺失或为 0 时显示“—”，不显示 `NaN` / `Infinity` / 100% 冒充。
- 阈值、目标值和折标煤系数集中配置，页面不硬编码第二套：
  - `src/config/thresholds.ts`（版本 `v2026.06-示例`）
  - `src/config/energyFactors.ts`（版本 `factor-v2026.06-示例`）
- 修改配置后需重新构建或重新加载；页面显示的阈值版本/系数版本会自动跟随。
- 指标公式、状态判定、时间窗口、同比环比均为纯函数，位于 `src/metrics/`，有单元测试覆盖边界。

## 7. 数据适配层与真实数据接入

页面只依赖 `src/data/types.ts` 中的 `DashboardAdapter` 接口，通过 `usePageQuery` / `AppProvider` 消费数据；页面与组件禁止直接 import `src/data/mock/**`（ESLint `no-restricted-imports` 静态约束）。

```text
src/data/
├── types.ts                  # DashboardAdapter、QueryContext、领域 payload 类型
├── index.ts                  # createDashboardAdapter() 工厂（当前返回 Mock）
├── errors.ts                 # 取消/超时/不可用/未找到错误契约
├── selectors.ts              # 由规范化快照派生总览/生产/安全/能源 payload
└── mock/
    ├── MockDashboardAdapter.ts
    ├── snapshot.ts           # 规范化快照、周期种子、指标派生
    ├── facts.ts              # 示例装置/产品/批次/告警/作业票/危险源事实
    └── ...
```

替换为真实数据源的最小步骤：

1. 新建 `RealDashboardAdapter`，实现 `src/data/types.ts` 的 `DashboardAdapter` 五个方法（`getOverview` / `getProduction` / `getSafety` / `getEnergy` / `getAlarmDetail`）。
2. 将 `src/data/index.ts` 的 `createDashboardAdapter()` 返回改为真实适配器；页面、图表、交互和路由不需要改动。
3. 按领域映射真实字段：
   - 生产：DCS/SCADA（负荷、加工量）、ERP/MES（计划、产量、批次）
   - 安全：EHS（报警、隐患、作业票、重大危险源）
   - 环保：CEMS/LIMS（COD、氨氮、SO₂、NOx）
   - 能源：能源管理系统/计量表/DCS（水、电、汽、气）
4. 真实适配器需保证同一 `generatedAt` 快照、支持 `AbortSignal`、返回统一的 `meta` 与错误契约。
5. 真实接入后，URL 中的 `?mock=` 故障注入不再可达（当前工厂只 Mock 实现使用它）。

## 8. 验证命令

```bash
npm run lint         # ESLint，0 error
npm run typecheck    # TypeScript 严格模式检查
npm test             # Vitest 单元测试
npm run build        # 生产构建
npm run test:e2e     # Playwright 浏览器验收（需先安装浏览器）
```

Playwright 首次使用：

```bash
npx playwright install chromium
npm run test:e2e
```

当前仓库的真实执行记录、截图、LCP 与控制台/Network 结论见：

- `docs/verification.md`
- `docs/evidence/`（构建/单测/E2E 日志、LCP、1920×1080 与 1600×900 截图）

> E2E 默认把 LCP/截图写入被忽略的 `test-results/evidence/`；只有发布证据时才使用
> `EVIDENCE_DIR=docs/evidence npx playwright test`，避免每次跑测试都改写受版本控制的文件。
> 布局截图固定到 22:20 演示时钟，功能断言仍使用真实时钟，详见 `docs/verification.md` 第 3.3 节。

## 9. 分辨率、浏览器与已知限制

- 主验收：1920×1080，Chrome/Edge 最新稳定版；1920 与 1600 下页面无页面级滚动，面板/表格内部滚动。
- 1366×768 实测无页面级滚动（尽力兼容）；低于 1280 宽度显示“建议 1920×1080 全屏展示”提示，允许页面滚动但不崩溃。
- 不做移动端/平板适配，不提供触摸专用交互。
- 首版不做：真实 DCS/SCADA/LIMS/ERP/EHS 接入、登录/SSO/权限、多基地/集团汇总、告警确认/派单/作业票审批、自动轮播、自动刷新、报表导出、浅色主题、国际化、3D/GIS/视频。
- 阈值与折标煤系数为示例配置，不构成企业结算或安全环保考核依据；上线前需按企业现行标准确认。
- 图表使用 Canvas 渲染；不要求导出图片或打印排版。

## 10. 部署

```bash
npm run build
# 将 dist/ 目录部署到任意静态服务器
```

- `vite.config.ts` 使用相对 `base: './'`，支持部署到子路径。
- HashRouter 不需要服务器 SPA fallback；子路由刷新不会 404。
- 无环境变量、无 Node 运行时依赖，纯静态部署即可。
- 首屏资源已在本地打包，不请求外部字体、CDN、统计或真实生产系统。
