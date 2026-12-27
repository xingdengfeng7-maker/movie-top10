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

每次工具交接前必须跑通 `npm run typecheck`、`npm run lint`、`npm run build` 并完成一次干净的本地 `git commit`（除非用户明确指示，禁止自动 `git push`）。

| 阶段 | 主力工具 | 交付范围 | 状态 |
| --- | --- | --- | --- |
| Stage 1 | Antigravity | Vite + React + TS + Tailwind 骨架、MIT 许可、`.env.example`、`AGENTS.md`、v2.1 纸媒刊物主工作台（双榜/多年度、方案 A 横条、直操六维雷达图、自定义步进与权重、悬停微操作、`@dnd-kit` 拖拽换位、本地示范检索/手动上传海报、导出预览视图、本地 `localStorage` 持久化） | 已完成 |
| Stage 2 | Codex | TMDB API 在线检索（Vite proxy `/tmdb-api` + `/tmdb-img`、本地 Key 兼容、多版海报选择器、无 Key 降级）、本地上传 & `Ctrl+V` 贴图压缩、`idb-keyval`（IndexedDB）持久化与 `localStorage` 平滑迁移、Zod JSON 导入导出校验、按榜隔离 Undo/Redo、`html-to-image` 2x 净版 PNG 导图硬化、Playwright E2E 回归测试 | 待接手 |
| Stage 3 | Antigravity | 统一 TMDB 检索/选海报/导出弹窗纸媒质感、桌面/窄屏/深浅色实机视觉验收、`README.md` 与文档截图补齐 | 待排期 |

---

## 3. 技术栈与目录规范

- **框架**：Vite 6 + React 19 + TypeScript（`strict: true`）
- **样式**：Tailwind CSS v3 + CSS Variables（`.theme-light` / `.theme-dark` 显式声明 `color-scheme`）+ `lucide-react`
- **拖拽**：`@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities`
- **Stage 2 拟引入**：`idb-keyval`、`zod`、`html-to-image`、`@playwright/test`

```text
src/
├── types/
│   ├── movie.ts                  # 年度榜单、槽位、电影条目、六维配置与快照 Schema
│   └── search.ts                 # 预留 TMDB 搜索结果与多版海报选择类型契约
├── lib/
│   ├── scoring.ts                # 步进校验、无浮点尾数吸附、加权总分与均分计算
│   ├── demo-posters.ts           # 纯本地 UTF-8 安全 Base64 SVG 示范海报生成器
│   ├── presets.ts                # 默认方案一六维权重、初始 1–10 槽位与演示片库
│   └── storage.ts                # Stage 1 localStorage 持久化与 JSON 导入导出（Stage 2 升级为 IndexedDB + Zod）
├── components/
│   ├── TopBar.tsx                # 紧凑顶栏（年份、十佳/十烂、编辑/导出、浅/深、步进快捷切换、评分设置）
│   ├── BoardHeader.tsx           # 纸媒刊头与编辑辅助条（按分数辅助排序、JSON 备份、清空榜、预览导出）
│   ├── RadarScoreCard.tsx        # 融合总分 + 紧凑 264px 直操六维雷达图 + 主题匹配精修浮层 + 悬停释义浮标
│   ├── MovieRankRow.tsx          # 方案 A 杂志横条卡片（拖拽句柄隔离、悬停海报换图、单简洁文本框）
│   ├── EmptyRankSlot.tsx         # 固定 1–10 空名次检索引导条（支持作为拖拽目标）
│   ├── ScoringSettingsModal.tsx  # 评分步进与六维权重自定义弹窗（实时校验总和 = 100%）
│   ├── MoviePickerModal.tsx      # 双标签电影录入弹窗（检索片目 / 手动录入与本地上传海报）
│   └── ExportBoardView.tsx       # 独立净版导出预览容器（#export-board-root，Stage 2 接入 2x PNG）
├── App.tsx                       # 主工作台（@dnd-kit 排序、多年度切换、状态持久化、Toast）
├── index.css                     # 纸媒/暗房语义变量、color-scheme、隐藏 number 原生箭头
└── main.tsx                      # 应用入口
```

---

## 4. 不可违背的工程红线

1. **禁止恢复下方滑块区与多余常驻标签**：保留 v2.1 极简风格——不得在雷达图下方恢复 6 条滑块；不得在电影标题区恢复常驻的 `换海报 / ↑↓ / 移除` 按钮；不得把“加权总分”移出雷达档案卡；不得拆分“一句话锐评”双输入框；不得在雷达图下方塞回常驻提示灰条。
2. **直操雷达图与自定义步进联动**：`svg.getScreenCTM().inverse()` 负责屏幕→SVG 坐标精准映射；拖拽顶点、点击轴线与精修浮层 `− / +` 必须全部严格遵循当前 `scoreStep` 并消除浮点误差；精修浮层与权重设置中的所有数字输入框必须跟随当前主题变量（浅色白底黑字、深色炭底浅字），禁止出现深色宿主原生黑底或丑陋上下箭头。
3. **拖拽隔离原则**：`@dnd-kit` 的拖拽 `attributes` / `listeners` 只能绑在左侧排名数字或悬停显现的拖动手柄上，严禁绑在整个卡片外层容器，防止在短评文本框选字或拖动雷达图顶点时误触发整卡拖拽。
4. **密钥零泄露**：禁止在源码、`README.md` 或 Git 历史中硬编码真实 `TMDB_API_KEY`。开发期优先读取 `.env.local` 的 `VITE_TMDB_API_KEY` 配合 Vite `server.proxy`（`/tmdb-api`、`/tmdb-img`）；如支持网页设置填写个人 Key，必须仅保存在用户本地浏览器并明确提示风险。未配置 Key 时必须优雅降级为本地上传/手动录入。
5. **持久化与导出防跨域（Stage 2）**：升级为 IndexedDB（`idb-keyval`）时需平滑迁移 Stage 1 的 `movie-top10-state-v1` `localStorage` 数据；`html-to-image` 导出 2x PNG 时，所有外链 TMDB 海报必须走同源 `/tmdb-img` 代理或 DataURL 载入并等待解码完成，杜绝 Canvas CORS 污染白图。
6. **Schema 向前兼容**：修改 `AppStateSnapshot` / `YearBoard` 时必须维护 `schemaVersion` 并编写迁移逻辑，确保往年 JSON 备份可安全导入。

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
```

Commit 消息遵循 Conventional Commits（如 `feat:`、`fix:`、`refactor:`、`test:`、`docs:`、`chore:`）。
