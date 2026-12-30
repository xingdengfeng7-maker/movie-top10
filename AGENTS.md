# AGENTS.md — 双工具协作契约（Antigravity × Codex）

本文件是 `movie-top10`（年度电影十佳与十烂 · Annual Film Archive）的唯一工程契约。无论是 **Antigravity** 还是 **Codex** 接手本项目，开工前都必须先完整阅读本文件并严格遵守以下约定。

---

## 1. 项目目标

打造一个**克制、耐看、可多年复用且支持高清导出分享**的年度电影十佳与十烂个人刊物工作台：

- **固定 1→10 排名流**：支持 **年度十佳（Best 10）** 与 **年度十烂（Worst 10）** 双榜切换，并支持按年份创建与切换多个年度档案。
- **方案 A · 纸媒杂志横条排版**：左侧 `160px`（`2:3` 竖版海报 + 大号衬线排名 `01`–`10`），右侧极简片名抬头 + 主体双栏（吃满剩余宽幅的唯一极简单文本框 + 定宽 `264px` 紧凑雷达评分档案卡）。
- **无滑块直操六维雷达图**：加权总分与六维雷达图合二为一；默认采用方案一（边界精修版：`剧本 20% / 视听 20% / 叙事 15% / 表演 15% / 主题 15% / 完成度 15%`）；支持**拖动顶点、点击轴线直达、点击分值精修浮层**三种交互，并支持自定义评分步进（如 `±0.1` / `±0.5` / `±1.0`）与自定义六维权重（总和必须等于 `100%`）。
- **双轨电影录入**：Stage 1 提供本地示范目录检索与真实手动录入/上传海报；Stage 2 由 Codex 接入 **TMDB API** 在线中英文检索、多版官方 `2:3` 海报选择与无 Key 优雅降级。
- **净版导出长图**：编辑工作台与导出长图预览分离，导出态自动隐藏空名次、操作微图标与输入框边框。

---

## 2. 阶段接力分工（Antigravity × Codex）

**v1.0.0 已于 2026-12-28 正式发布。** [正式网站](https://movie-top10.vercel.app) · [GitHub Release v1.0.0](https://github.com/xingdengfeng7-maker/movie-top10/releases/tag/v1.0.0) · [发布说明](docs/Release-Notes-v1.0.0.md)

发布标签 `v1.0.0` 指向 `4e7a17b`。正式站部署自 `405fae0`，两次提交之间仅更新了[生产验收记录](docs/Stage4-Production-Acceptance.md)。本次使用 Vercel CLI 部署，未开启 Git 自动部署。iPhone Safari 和中低端 Android Chrome 的真机验收待补，结果记录在[设备清单](docs/Stage4-Device-Checklist.md)。

每次工具交接前必须跑通 `npm run typecheck`、`npm run lint`、`npm run build`、`npm run check:secrets`、`npm run test:api`、`npm run test:e2e` 并完成一次干净的本地 `git commit`（除非用户明确指示，禁止自动 `git push`）。

| 阶段 | 主力工具 | 交付范围 | 状态 |
| --- | --- | --- | --- |
| Stage 1 | Antigravity | Vite + React + TS + Tailwind 骨架、MIT 许可、`.env.example`、`AGENTS.md`、v2.1 纸媒刊物主工作台（双榜/多年度、方案 A 横条、直操六维雷达图、自定义步进与权重、悬停微操作、`@dnd-kit` 拖拽换位、本地示范检索/手动上传海报、导出预览视图、本地 `localStorage` 持久化） | 已完成 |
| Stage 2 | Codex | TMDB API 在线检索（Vite proxy `/tmdb-api` + `/tmdb-img`、本地 Key 兼容、多版海报选择器、无 Key 降级）、本地上传 & `Ctrl+V` 贴图压缩、`idb-keyval`（IndexedDB）持久化与 `localStorage` 平滑迁移、Zod JSON 导入导出校验、按榜隔离 Undo/Redo、`html-to-image` 2x 净版 PNG 导图硬化、Playwright E2E 回归测试 | 已完成 |
| Stage 3 | Antigravity | 统一 TMDB 检索/选海报/录入/设置/导出弹窗纸媒质感与焦点态、手机/触摸端微操作与海报提示可达性优化、三段式固定弹窗防遮挡与 `Esc` 关闭、雷达浮标防触屏挡路、跨视口与满榜 2× PNG 实测验收、`docs/screenshots/` 7 张实拍截图、完整中文 `README.md` 与 3 项新增视觉/交互 E2E 用例 | 已完成 |
| Stage 4.1–4.4 | Codex | Vercel 同源 Functions、服务端密钥迁移、代理防滥用、GitHub Actions 和生产包回归、上线与回滚清单 | 已完成 |
| Stage 4.5 | Antigravity | TMDB 官方 `blue_short` SVG 原样本地托管、关于与数据来源弹窗（完整英文声明）、搜索/海报选择来源标识、6 视口及双主题对比度验收、截图与文档同步、新增合规与生产包 E2E 用例 | 已完成 |
| Stage 5 | Codex | GitHub 公开建仓、CI 与分支保护、无 Key Preview、WAF 限流、Production 部署与正式域名回归、注释标签及 GitHub Release | v1.0.0 已正式发布，真机验收待补 |
| Stage 6 | Codex | 档案恢复与稳定性、检索优先、移动端交互、长图可靠性和网络请求优化 | [v1.0.1 本地版本](docs/Release-Notes-v1.0.1.md)，Stage 6.7.1–6.7.3 仅做本地复审、版本整理及回归，尚未发布，真机后补 |

---

## 3. 技术栈与目录规范

- **框架**：Vite 6 + React 19 + TypeScript（`strict: true`）
- **样式**：Tailwind CSS v3 + CSS Variables（`.theme-light` / `.theme-dark` 显式声明 `color-scheme`）+ `lucide-react`
- **拖拽**：`@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities`
- **持久化、校验、导图与回归**：`idb-keyval`、`zod`、`html-to-image`、`@playwright/test`

```text
docs/
├── Stage4-Production-Acceptance.md # 本地与正式域名验收结果、部署 ID 与回滚步骤
├── Stage4-Device-Checklist.md      # 设备验收清单
├── Release-Notes-v1.0.0.md        # v1.0.0 正式发布说明
├── Release-Notes-v1.0.1.md        # v1.0.1 版本说明、本地验收及发布前清单
└── screenshots/
    ├── workbench-light-best.png      # 浅色纸媒十佳工作台（1440×900）
    ├── workbench-dark-worst.png      # 深色暗房十烂工作台（1440×900）
    ├── radar-score-popover.png       # 雷达图分值精修浮层（1280×800，±0.1）
    ├── tmdb-search-poster-picker.png # TMDB 模拟检索与多版海报选择器
    ├── scoring-settings-modal.png    # 评分设置弹窗（个人 Key / 步进 / 权重）
    ├── about-attribution-modal.png   # 关于与数据来源弹窗（TMDB 官方 Logo 与英文声明）
    ├── mobile-workbench.png          # 手机端工作台（390×844）
    ├── annual-backup.png             # 分年备份与合并
    ├── mobile-export-v1.0.1.png      # 窄屏导出预览（375×812）
    └── export-preview-light.png      # 净版导出长图预览（1440×900）
src/
├── assets/
│   └── tmdb-logo-short.svg       # 原样保存的 TMDB 官方批准 blue_short SVG 标志
├── types/
│   ├── movie.ts                  # 年度榜单、槽位、电影条目、六维配置与快照 Schema
│   └── search.ts                 # 本地目录与 TMDB 搜索结果与多版海报选择类型契约
├── lib/
│   ├── scoring.ts                # 步进校验、无浮点尾数吸附、加权总分与均分计算
│   ├── demo-posters.ts           # 纯本地 UTF-8 安全 Base64 SVG 示范海报生成器
│   ├── presets.ts                # 默认方案一六维权重、初始 1–10 槽位与演示片库
│   ├── storage.ts                # Zod v1 快照、旧档迁移、IndexedDB 事务写入、大档分块存储
│   ├── useArchive.ts             # 保存队列与状态、按年度和榜单隔离的撤销与重做
│   ├── tmdb.ts                   # 本地 Key、双语搜索、详情补全与官方海报筛选
│   ├── image.ts                  # 海报地址校验、限长边压缩与文件下载
│   ├── backup.ts                 # 年度备份、容量预检、分卷与重组
│   ├── importArchive.ts          # 导入前检查、年度合并与海报处理
│   ├── viewport.ts               # 可视区域与软键盘变化
│   ├── tmdbRequests.ts           # 同源请求与 429 冷却
│   └── export.ts                 # 1× / 2× 导出、尺寸与空白检测、取消及超时
├── components/
│   ├── TopBar.tsx                # 紧凑顶栏（年份、十佳/十烂、编辑/导出、浅/深、步进快捷切换、评分设置）
│   ├── BoardHeader.tsx           # 纸媒刊头与编辑辅助条（按分数辅助排序、JSON 备份、清空榜、预览导出）
│   ├── RadarScoreCard.tsx        # 融合总分 + 紧凑 264px 直操六维雷达图 + 主题匹配精修浮层 + 悬停释义浮标
│   ├── MovieRankRow.tsx          # 方案 A 杂志横条卡片（拖拽句柄隔离、悬停海报换图、单简洁文本框）
│   ├── EmptyRankSlot.tsx         # 固定 1–10 空名次检索引导条（支持作为拖拽目标）
│   ├── ScoringSettingsModal.tsx  # 评分步进与六维权重自定义弹窗（实时校验总和 = 100%）
│   ├── MoviePickerModal.tsx      # 检索与手动录入弹窗，支持本地上传与粘贴海报
│   ├── MovieSearch.tsx           # 防抖检索、示范目录降级、预览、分批海报选择与 TMDB 来源标识
│   ├── PosterThumbnail.tsx       # 可见时加载，复用同一张缩略图
│   ├── Modal.tsx                 # 弹窗焦点管理与可视区域适配
│   ├── BackupModal.tsx           # 分年下载和合并恢复
│   ├── ArchiveRecovery.tsx       # 本地档案恢复入口
│   ├── AboutModal.tsx            # 关于与数据来源弹窗（TMDB 官方署名与隐私提醒）
│   ├── TmdbLogo.tsx              # TMDB 官方 SVG 标志封装（统一品牌深蓝底板保证对比度）
│   └── ExportBoardView.tsx       # 独立净版导出预览容器（#export-board-root、两档 PNG 与打印）
├── App.tsx                       # 主工作台（@dnd-kit 排序、多年度切换、状态持久化、Toast）
├── index.css                     # 纸媒/暗房语义变量、color-scheme、隐藏 number 原生箭头
├── vite-env.d.ts                 # Vite 类型与代理配置标记
└── main.tsx                      # 应用入口

vite.config.ts                    # 开发与本地生产预览复用服务端处理器
api/tmdb.ts, api/tmdb-image.ts    # Vercel Node Functions
server/tmdb.ts, image-proxy.ts    # 电影和海报白名单、响应裁剪与缓存
server/policy.ts, upstream.ts     # 限流、错误脱敏、固定上游传输和大小限制
vercel.json, .vercelignore        # 四条内部重写、安全头和排除规则
scripts/check-secrets.mjs         # Git 工作区、暂存差异与 dist 检查
.github/workflows/ci.yml          # 无密钥 CI，无部署权限
tests/api.spec.ts                 # Node 接口回归，tsconfig.api.json 编译
tests/production.spec.ts          # 生产包无 Key 降级与分批选海报回归
tests/mobile.spec.ts              # 移动端手势、焦点、换片和窄屏回归
playwright.config.ts              # 独立 e2e 模式、Chromium / Firefox / WebKit
tests/app.spec.ts                 # 交互、数据迁移、冲突、检索、跨视口、弹窗可达性和 PNG 像素回归
tests/large-archive.spec.ts       # 独立三引擎大档案回归，按 README 手动启用
README.md                         # 完整中文使用文档、TMDB 配置说明与截图预览
```

---

## 4. 不可违背的工程红线

1. **禁止恢复下方滑块区与多余常驻标签**：保留 v2.1 极简风格——不得在雷达图下方恢复 6 条滑块；不得在电影标题区恢复常驻的 `换海报 / ↑↓ / 移除` 按钮；不得把“加权总分”移出雷达档案卡；不得拆分“一句话锐评”双输入框；不得在雷达图下方塞回常驻提示灰条。
2. **直操雷达图与自定义步进联动**：`svg.getScreenCTM().inverse()` 负责屏幕→SVG 坐标精准映射；拖拽顶点、点击轴线与精修浮层 `− / +` 必须全部严格遵循当前 `scoreStep` 并消除浮点误差；精修浮层与权重设置中的所有数字输入框必须跟随当前主题变量（浅色白底黑字、深色炭底浅字），禁止出现深色宿主原生黑底或丑陋上下箭头。
3. **拖拽隔离原则**：`@dnd-kit` 的拖拽 `attributes` / `listeners` 只能绑在左侧排名数字或悬停显现的拖动手柄上，严禁绑在整个卡片外层容器，防止在短评文本框选字或拖动雷达图顶点时误触发整卡拖拽。
4. **密钥零泄露**：只在本地被忽略的 `.env.local` 或 Vercel Production 服务端配置 `TMDB_API_KEY`。旧变量 `VITE_TMDB_API_KEY` 仅供 Vite 开发迁移兜底，禁止添加公开前缀或把凭据注入浏览器、文档、Git、日志、测试报告及截图。仅开发界面允许个人 v3 Key，明确提示明文 localStorage 风险，只经同源请求头发送，不进入榜单或备份。生产与预览忽略旧浏览器 Key，拒绝个人 Key 请求头。无 Key 保留示范、手动录入和上传。
5. **持久化与导出防跨域（Stage 2）**：升级为 IndexedDB（`idb-keyval`）时需平滑迁移 Stage 1 的 `movie-top10-state-v1` `localStorage` 数据；`html-to-image` 导出 2x PNG 时，所有外链 TMDB 海报必须走同源 `/tmdb-img` 代理或 DataURL 载入并等待解码完成，杜绝 Canvas CORS 污染白图。
6. **Schema 向前兼容**：修改 `AppStateSnapshot` / `YearBoard` 时必须维护 `schemaVersion` 并编写迁移逻辑，确保往年 JSON 备份可安全导入。
7. **旧档与并发**：保留 `movie-top10-state-v1` 旧原文，IndexedDB 中的 `revision` 仅用于事务冲突检测，不写入 v1 JSON。加载完成前禁止自动保存。版本冲突后暂停写入并允许下载本页副本。备份恢复须先完整校验，成功后清空旧历史。
8. **历史与输入**：每年度每榜独立保留最近 30 步，一次拖动合并为一步，输入控件内保留浏览器原生撤销。编辑控件与保存状态均不得进入净版。
9. **代理与测试**：生产使用同源 `/tmdb-api` 和 `/tmdb-img`。公开路径和内部 Function 路径必须共用 GET 白名单与防滥用策略，禁止任意 URL、上游重定向或透传请求头。配置状态只返回布尔值，错误统一脱敏且禁止缓存。实例限流无法保证跨实例配额，公开前核验 WAF、用量与回滚方案。
10. **上线边界**：CI 和 E2E 隔离真实凭据，以模拟响应验证检索。真实联网、本地生产包、Vercel 和实体设备结果分开记录。未经用户明确授权禁止创建远程仓库、推送、链接或部署 Vercel、创建标签或发布 Release。后续上线前复核 TMDB 署名。保留已发布的 `v1.0.0` 标签及其指向。

---

## 5. 默认视觉令牌（Design Tokens）

- **纸媒刊物（默认 `.theme-light`，`color-scheme: light`）**：
  - 背景 `#F5F4F0` · 卡片面 `#FFFFFF` · 评分/编辑次级面 `#F7F5F0` · 边框 `#DFDCD3` / `#E5E1D8` / `#C9C4B7`
  - 主文字 `#161616` · 次文字 `#66635C` · 极淡文字 `#989389`
  - 十佳强调色：`#9A742B`（深烫金，文字 `#7D5C1E`）
  - 十烂强调色：`#B02E29`（印刷朱红，文字 `#92231F`）
- **影院暗房（可选 `.theme-dark`，`color-scheme: dark`）**：
  - 背景 `#0E1013` · 卡片面 `#16191F` · 次级面 `#1B1F27` · 边框 `#262B34` / `#2B313C` / `#3F4756`
  - 主文字 `#EAE6DF` · 次文字 `#9AA0A8` · 极淡文字 `#6D747E`
  - 十佳强调色：`#C9A25B`（香槟金，文字 `#DFC083`）
  - 十烂强调色：`#C2413B`（氧化朱红，文字 `#E27A74`）
- **排版比例**：画布 `max-w-[1040px]`，单条卡片桌面端左列 `160px`（`2:3` 海报），主体双栏 `minmax(0, 1fr) 264px`（点评框吃满剩余宽幅，雷达档案卡定宽 `264px`）；数字全部开启 `tabular-nums`。

---

## 6. 提交与校验规范

提交前在仓库根目录运行并确保全部退出码为 0：

```bash
npm run typecheck
npm run lint
npm run build
npm run check:secrets
npm run test:api
npm run test:e2e
```

首次运行测试前执行 `npx playwright install chromium firefox webkit` 安装缺少的浏览器。开发与生产包测试分别使用 `127.0.0.1:5195` 和 `127.0.0.1:5196`，不复用日常开发服务。

Commit 消息遵循 Conventional Commits（如 `feat:`、`fix:`、`refactor:`、`test:`、`docs:`、`chore:`）。
