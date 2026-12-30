# Stage 4–5 生产验收与回滚

## 版本索引

当前正式版为 [v1.0.1](Release-Notes-v1.0.1.md)。新版与历史部署的编号、回滚前的数据兼容性要求和桌面验收结果见该版本说明。下文保留 v1.0.0 首次上线时的配置和验收记录。

## v1.0.0 上线结论

2026-12-28，[年度电影十佳与十烂](https://movie-top10.vercel.app)已在 Vercel 上线。Stage 5 的 GitHub CI、无 Key Preview 和正式域名回归通过。[v1.0.0 正式版](https://github.com/xingdengfeng7-maker/movie-top10/releases/tag/v1.0.0)已发布，标签指向 `4e7a17b`。本文记录 v1.0.0 上线时的结果。实体设备仍按[设备清单](Stage4-Device-Checklist.md)单独验收。

## Stage 5 上线记录

| 环节 | 结果与证据（2026-12-28，北京时间） |
| --- | --- |
| 推送前复核 | 6 个提交、180 个可达 Git 对象均未命中本地现用 Key。复看 13 份历史 PNG，未见凭据或私人档案。仅跟踪空白环境示例，未跟踪本地环境文件、测试录像或平台配置目录。 |
| GitHub | [公开仓库](https://github.com/xingdengfeng7-maker/movie-top10) 的默认分支为 main，首推 [405fae0](https://github.com/xingdengfeng7-maker/movie-top10/commit/405fae067de4fe9e48662c50d0f7dfedf48d3d57)。[首次 push 的 verify](https://github.com/xingdengfeng7-maker/movie-top10/actions/runs/52305460111) 全部步骤通过，使用 Node.js 24、模拟数据和构建占位值，无真实 TMDB 凭据。 |
| 仓库保护 | 回读确认 Secret Scanning 和推送保护已开启，检查时未关闭警报 0 条。main 要求 PR、分支保持最新且 GitHub Actions 的 verify 通过，审批人数 0，管理员同样适用，禁止强推和删除。 |
| 本地补充复核 | 无 Key 生产包在本机 Chromium 中通过示范检索、关于弹窗、内嵌 SVG 结构和英文声明核查，刷新前后 JSON 一致。三条目导出 2016 × 2700，新增示范海报按 64 × 96 取样，RGB 平均绝对差 1.86（阈值 15）。 |
| PR 检查 | [验收文档 PR #1](https://github.com/xingdengfeng7-maker/movie-top10/pull/1) 的[首轮 verify](https://github.com/xingdengfeng7-maker/movie-top10/actions/runs/52308267598) 全绿。后续文档更新的检查见该 PR。 |
| 构建与来源 | 从 405fae0 导出 Git 快照，按 Git 换行规则比对 73 个跟踪文件，未带入本地环境文件。CLI 链接 movie-top10 后从同一快照分别部署 Preview 和 Production。根目录、Vite、Node.js 24.x、npm ci、npm run build、dist。未配置 Git 自动部署，后续推送不会自动更新线上版本。 |
| 首次部署限制 | 依据 [Vercel CLI 首次部署规则](https://vercel.com/docs/cli/deploy#prod)，新项目首次 Preview 被拒。经单独确认，以 `--prod --skip-domain` 上传空白静态页 `dpl_68QmwXkuDBvZApTfg6rTVgvfr1Y9`，无函数、无 Key、未分配正式域名。应用首次部署为下列 Preview。 |
| 无 Key Preview · 21:57 | [受保护的预览站](https://movie-top10-i80cotwpk-movie-d45b.vercel.app) · [部署详情](https://vercel.com/movie-d45b/movie-top10/47F6DFBuXgUR8NxpAAr9GDVfAjAg) · `dpl_47F6DFBuXgUR8NxpAAr9GDVfAjAg`。两个函数均已打包。状态只返回 `{"configured":false}`，有效检索和详情返回 503。示范检索、刷新恢复、署名及 2× PNG 通过。测试后撤销临时自动化访问授权，保留部署保护。 |
| WAF · 上线前 | [Hobby 限额](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting#limits)允许 1 条限流规则。发布并回读确认项目规则 `TMDB API and posters` 已启用。按 IP 共享 60 秒固定窗口 90 次，超出执行 rate_limit。三个前缀按 OR 匹配，分别为 `/tmdb-api/`、`/tmdb-img/`、`/api/tmdb`。最后一个同时覆盖 `/api/tmdb` 和 `/api/tmdb-image`。海报和检索共享额度，后续需观察 429 和上游用量。未开通付费功能，未在线压测。 |
| Production · 22:01 | [正式站点](https://movie-top10.vercel.app) · [部署详情](https://vercel.com/movie-d45b/movie-top10/6GqajjFpUb8ykZoX8Phu2NjEezRn) · `dpl_6GqajjFpUb8ykZoX8Phu2NjEezRn`。仅在 WAF 生效后写入 TMDB_API_KEY，回读类型 sensitive、唯一目标 production。两个 Node Functions 均在 iad1，状态只返回 `{"configured":true}`。 |
| 回退目标 | 当前线上基线为 405fae0 对应的上述 Production 部署。后续版本回归时可回退至该部署。首次上线没有更早的可用业务版本。当前版本异常时先限制接口或暂停公开访问，移除生产变量后用 405fae0 重新构建并按无 Key Preview 的结果验收。空白部署仅用于初始化。 |

### 正式域名回归（22:02–22:04）

- Chromium 独立会话中，Inception 与盗梦空间分别命中 13 条、3 条结果。两次均命中中文数据，未触发英文补全。影片 27205 的详情显示 2010 年、克里斯托弗·诺兰、动作 / 科幻 / 犯罪。按前端比例筛选并去重后有 88 张候选海报。加载第二批，选择第 16 版（780 × 1170），保存后刷新，前后 JSON 备份逐字节一致。
- 测试页能打开关于弹窗。TMDB 标志解码成功，内嵌 SVG 的元素、属性和样式与本地 blue_short 一致。英文声明逐字匹配 “This product uses the TMDB API but is not endorsed or certified by TMDB.”。2× PNG 为 2016 × 2700，新增海报区域按 64 × 96 取样得到 4629 种颜色，RGB 平均绝对差 5.64，低于阈值 15。控制台错误和海报响应错误均为 0。
- Preview 10 次、Production 8 次受控接口检查均返回 JSON。公开和直接函数状态为 200，非法语言、无效 ID、非法海报尺寸及多余参数为 400，POST 状态接口为 405。状态和所有失败响应均为 no-store，未返回静态 HTML。正式站复查两组检索、详情和 JPEG 海报均为缓存 HIT，两组查询结果不同。
- 页面资源、浏览器请求与响应头、控制台和 JSON 备份未检出当前密钥。Vercel 本次生产部署检查覆盖 70 行构建输出、60 条请求记录和 43 条函数调用记录，均未命中当前值或常见密钥查询字面量。运行时日志查询返回 0 条。结论限于检查时可见的记录，未留存原始平台日志。

## Stage 4 本地基线

| 环节 | 本地证据 |
| --- | --- |
| 4.1 配置迁移 | 本地旧变量已改名，迁移前后值一致。迁移时可达的 101 个 Git 对象未命中当前 Key。未在公开客户端使用生产 Key。 |
| 4.2 同源服务与防滥用 | 14 项 Node 接口测试通过，另在 Node 24 复测。验证重写映射、输入与响应边界、错误脱敏、限流及请求中止。 |
| 4.3 发布准备 | CI、Issue 与 PR 模板、安全说明和未发布说明已就绪。无部署步骤。 |
| 4.4 回归 | Windows 本地 npm ci、生产依赖审计、类型检查、lint、build、密钥检查通过。Playwright 三引擎各 23 项，共 69 项通过。 |
| 4.5 品牌合规与视觉验收 | 原样引入 TMDB 官方 `blue_short` SVG（`#0D253F` 品牌底板保障浅/深双主题对比度），新增「关于 / 数据来源」弹窗并保留完整英文免责声明；检索与海报选择界面增加来源提示与分批进度；完成 6 视口（含 `1024×768`）零溢出及开发/生产双态截图审查；新增 3 项 E2E 用例（三引擎累计 78 项通过）。 |

复验发现 WebKit 在短评变更后立即刷新可能读取旧值。已按当前快照是否写入成功显示保存状态，增加首次编辑渲染检查，WebKit 保存与刷新用例连续 12 次通过。

本地 Chromium 使用生产构建和 Vite 预览中间件访问真实 TMDB。搜索 Inception 和盗梦空间分别返回 13 和 3 条结果。电影 27205 补全为 2010 年、克里斯托弗·诺兰、动作 / 科幻 / 犯罪。详情返回 96 张候选海报，首批展示 10 版，切换到第 16 版英文海报（780 × 1170）。刷新和 JSON 备份内容一致。导出 2016 × 2700 的 2× PNG，海报区域缩放取样后 RGB 平均绝对差为 6.51（阈值 15）。未观察到图片请求失败、控制台报错或客户端凭据泄露。两次搜索均通过 zh-CN 命中，英文补全走模拟回归。实际结果数量与排序可能随片库更新。

## 接口边界

[内部重写](https://vercel.com/docs/rewrites)把同源路径映射到两个 [Node Functions](https://vercel.com/docs/functions/runtimes/node-js)。公开路径和直接 Function 入口共用同一组处理器。仅接受 GET，拒绝跨站浏览器请求和额外参数。上游固定为 api.themoviedb.org 或 image.tmdb.org，重新构造请求，不透传 Cookie、认证头、重定向或上游错误正文。

| 路径 | 单实例每 IP 每分钟 | 成功缓存策略 |
| --- | --- | --- |
| /tmdb-api/status | 120 | no-store，仅说明是否配置 |
| /tmdb-api/search/movie | 与详情共用 60 | 共享缓存 15 分钟 |
| /tmdb-api/movie/:id | 与搜索共用 60 | 共享缓存 6 小时 |
| /tmdb-img/:size/:file | 240 | 浏览器 1 天，共享缓存 7 天 |

- 搜索词去空格后最多 100 个 UTF-16 单元，语言限 zh-CN 和 en-US，关闭成人结果，详情只附带演职员与海报。JSON 最长 10 秒、2 MiB。海报仅 w185 / w780，限制文件名、MIME 和文件头，最长 15 秒、4 MiB。
- 失败与开发版电影响应禁止缓存。429 返回 Retry-After。缓存时长是代码策略，需结合 [Vercel 缓存文档](https://vercel.com/docs/caching/cache-control-headers) 在平台复核。
- 实例只在 Vercel 环境使用 [x-vercel-forwarded-for](https://vercel.com/docs/headers/request-headers) 中的合法 IP，其他情况共用本地计数。固定窗口最多记录 4096 个来源，超出后拒绝新来源。重启、扩容、多区域和边缘缓存会改变实际计数，浏览器来源元数据也可被非浏览器客户端省略。该限制无法保证全局配额。

## 上线检查

本轮授权范围为公开建仓、推送、仓库保护、通过 PR 合并验收记录和必要修复、无 Key Preview，以及免费 WAF 覆盖全部代理入口后的 Production 部署。实体设备结果另记。

- [x] 完成 Stage 4.5 本地 TMDB 品牌合规核查：使用官方批准的 `blue_short` SVG 原样本地托管，应用内入口（顶栏「关于」、页脚「数据来源 · TMDB」、检索与海报选择提示）及完整英文声明已就绪；实体设备仍待按[设备清单](Stage4-Device-Checklist.md)验收。
- [x] 核查 Git 历史、暂存差异、截图和构建产物，验证首轮 CI、PR 检查和仓库保护。
- [x] 确认无 Key Preview 的两个函数、四条重写和示范降级。
- [x] 发布项目级 WAF 规则，确认四类入口均已覆盖。
- [x] 仅向 Production 配置敏感变量，部署可信快照并检查客户端和可用日志。
- [x] 完成正式域名搜索、海报、恢复、PNG、署名、缓存和错误响应复验。
- [x] 记录域名、提交、CI、部署 ID、检查时间、异常和回退目标。

## 回滚

若出现异常调用，先在平台限制两个公开前缀和对应原始函数入口。凭据疑似泄露时立即撤销或轮换，按 [SECURITY.md](../SECURITY.md) 处理。若仅检索异常，可移除生产变量并重新部署，复核无 Key 兜底，必要时清理边缘缓存和过期部署访问权限。代码回退选择已验证的安全部署，首次上线无历史版本时暂停公开访问。保留 IndexedDB 与用户备份，复测手动填片、JSON 恢复和净版导出后再恢复服务。
