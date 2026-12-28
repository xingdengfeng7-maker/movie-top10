# 更新记录

## v1.0.0 · 2026-12-28

首个正式版本已发布。[正式网站](https://movie-top10.vercel.app) · [GitHub Release v1.0.0](https://github.com/xingdengfeng7-maker/movie-top10/releases/tag/v1.0.0) · [发布说明](docs/Release-Notes-v1.0.0.md)

### 上线与验收 · Stage 5

- 在 Vercel 部署年度电影双榜，验证无 Key 预览和正式站的中英文检索、详情补全、第二批海报选择、刷新恢复、JSON 备份与 2× PNG 导出。
- 启用 GitHub 密钥扫描、推送保护和 `main` 分支保护。正式站的电影与海报代理共用 WAF 限流规则，覆盖公开路径和两个函数入口。
- [发布提交](https://github.com/xingdengfeng7-maker/movie-top10/commit/4e7a17b8ed9b46e4d1739acf51bf288e9547d8bd)的 [CI](https://github.com/xingdengfeng7-maker/movie-top10/actions/runs/52312117194) 通过。本地 14 项 API 测试和 78 项 Playwright 测试均通过。详见[生产验收记录](docs/Stage4-Production-Acceptance.md)。
- iPhone Safari 和中低端 Android Chrome 的真机验收待补，进度见[设备清单](docs/Stage4-Device-Checklist.md)。

### TMDB 署名与界面 · Stage 4.5

- 原样引入 TMDB 官方批准的 `blue_short` SVG 静态资源，封装深蓝品牌底板组件确保浅色纸媒与深色暗房双主题对比度合规。
- 新增「关于与数据来源」弹窗（支持顶栏「关于」与页脚「数据来源 · TMDB」入口、`Esc` 关闭与三段式固定底栏），完整保留官方英文免责声明并附中文说明。
- 在 TMDB 在线检索状态条与多版海报选择界面增加来源提示，优化「加载更多海报」进度展示与状态加载图标。
- 完成 6 视口（含 `1024×768`）与开发/生产双态截图复核，更新 `README.md`、`AGENTS.md` 与验收文档，并补充 3 项合规及生产包 E2E 用例。

### 服务端与生产构建 · Stage 4.1–4.4

- 增加 Vercel 同源电影和海报函数，本地服务与生产预览共用校验。
- 生产凭据迁至服务端，取消生产版个人 Key 输入，未启用检索时仍能本地编辑。
- 限制上游域名、参数、图片尺寸、响应体积和单实例请求频率，海报按每批 10 版加载。
- 修复编辑短评后短暂沿用上一次“已保存”提示的问题。
- 增加无密钥 CI、接口测试、生产包浏览器测试与上线回滚清单。

### 榜单编辑与导出 · Stage 1–3

完成多年度双榜、六维雷达评分、TMDB 电影录入、本地存储与备份、净版长图导出以及纸媒双主题与跨视口回归。
