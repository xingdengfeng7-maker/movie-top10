# Stage 4–5 生产验收与回滚

## 当前结论

Stage 4.1–4.5 已完成本地实现和发布前合规验收。Stage 5 已完成 GitHub 建仓、首轮 CI 和分支保护。Vercel 验收进度见下表。v1.0.0 标签和 Release 暂缓，待单独授权。

## Stage 5 上线记录

| 环节 | 结果与证据（2026-12-28，北京时间） |
| --- | --- |
| 推送前复核 | 6 个提交、180 个可达 Git 对象均未命中本地现用 Key。复看 13 份历史 PNG，未见凭据或私人档案。仅跟踪空白环境示例，未跟踪本地环境文件、测试录像或平台配置目录。 |
| GitHub | [公开仓库](https://github.com/xingdengfeng7-maker/movie-top10) 的默认分支为 main，首推 [405fae0](https://github.com/xingdengfeng7-maker/movie-top10/commit/405fae067de4fe9e48662c50d0f7dfedf48d3d57)。[首次 push 的 verify](https://github.com/xingdengfeng7-maker/movie-top10/actions/runs/52305460111) 全部步骤通过，使用 Node.js 24、模拟数据和构建占位值，无真实 TMDB 凭据。 |
| 仓库保护 | 回读确认 Secret Scanning 和推送保护已开启，检查时未关闭警报 0 条。main 要求 PR、分支保持最新且 GitHub Actions 的 verify 通过，审批人数 0，管理员同样适用，禁止强推和删除。 |
| 本地补充复核 | 无 Key 生产包在本机 Chromium 中通过示范检索、关于弹窗、内嵌 SVG 结构和英文声明核查，刷新前后 JSON 一致。三条目导出 2016 × 2700，新增示范海报按 64 × 96 取样，RGB 平均绝对差 1.86（阈值 15）。 |
| Vercel Preview | 待验证。 |
| Vercel Production | 待验证。 |
| 回退目标 | 尚无已验收的线上部署。首次上线异常时先暂停公开访问，按文末步骤处理。 |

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
- [ ] 复核 Git 历史、暂存文件、截图和构建产物。确认没有真实 Key、环境文件、个人档案与测试录像。启用可用的 GitHub 密钥扫描和分支保护。检查首轮 CI 及 PR 的 verify 结果，禁止将真实凭据传给工作流。
- [ ] Vercel 选仓库根目录、Vite、Node.js 24.x、npm ci、npm run build 和 dist。先验证无 Key 的 Preview。检查两个函数均已打包，四条公开 URL 不返回静态 HTML。禁止向不可信分支注入生产变量。
- [ ] 公开前按套餐核对 [WAF 限流](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)。优先对 /tmdb-api/* 和 /api/tmdb 合并按 IP 限流，起始可用每分钟 90 次，按正常使用量调整。另覆盖 /tmdb-img/* 和 /api/tmdb-image，监控流量、429、上游额度、函数调用与费用。若平台规则不足，评估共享限流存储或暂缓启用在线检索。
- [ ] 仅在 Production 的服务端敏感变量填写 TMDB_API_KEY。变更后重新部署可信代码，确认 /tmdb-api/status 仅返回 configured 标志。检查前端资源、请求、控制台、JSON 备份和平台日志，禁止保存含凭据的取证材料。
- [ ] 实际域名上重复中英文搜索、详情补全、第二批海报选择、刷新恢复及 2× PNG 像素验证。核对同源图片响应、缓存命中及隔离，确认失败不缓存。用少量受控请求确认非法参数和方法被拒绝，限流压测只用本地替身。
- [ ] 记录域名、提交、CI、部署 ID、检查时间、异常和回退目标。未经单独授权不打标签或创建 Release。

## 回滚

若出现异常调用，先在平台限制两个公开前缀和对应原始函数入口。凭据疑似泄露时立即撤销或轮换，按 [SECURITY.md](../SECURITY.md) 处理。若仅检索异常，可移除生产变量并重新部署，复核无 Key 兜底，必要时清理边缘缓存和过期部署访问权限。代码回退选择已验证的安全部署，首次上线无历史版本时暂停公开访问。保留 IndexedDB 与用户备份，复测手动填片、JSON 恢复和净版导出后再恢复服务。
