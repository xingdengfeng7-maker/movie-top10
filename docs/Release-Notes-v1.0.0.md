# v1.0.0 · 年度电影十佳与十烂

2026-12-28 正式发布 · [正式网站](https://movie-top10.vercel.app) · [GitHub Release v1.0.0](https://github.com/xingdengfeng7-maker/movie-top10/releases/tag/v1.0.0) · [使用指南](../README.md)

为每一年分别整理十佳与十烂，写下短评，给电影打分，最后把榜单导出为适合分享的长图。

## v1.0.0 主要功能

- **年度双榜**　按年份保存独立档案，拖动调整名次。每个榜单分别保留最近 30 步撤销与重做记录。
- **六维评分**　直接拖动雷达图顶点、点击轴线或微调分值，自定义评分步进与权重。
- **电影与海报**　支持 TMDB 中英文检索、详情补全与多版官方海报选择，也可手动录入、上传或粘贴海报。
- **排版与分享**　提供浅色纸媒与深色暗房两套主题。净版预览隐藏编辑控件和空名次，支持 2× PNG 导出及打印。

## 本地数据与备份

榜单保存在当前浏览器的 IndexedDB 中。更换设备、浏览器或域名之前，请先导出 JSON 备份，再到新环境导入。已有 v1 格式的 JSON 备份可继续使用。

自行部署时，请仅在服务端配置 `TMDB_API_KEY`。未配置时仍可使用示范片库、手动录入和本地海报。

## 验证与已知限制

- [main CI](https://github.com/xingdengfeng7-maker/movie-top10/actions/runs/52312117194) 通过。本地 14 项 API 测试和 78 项 Playwright 测试通过，覆盖 Chromium、Firefox 和 WebKit。
- 正式站已验证中英文检索、详情补全、第二批海报选择、刷新恢复、JSON 备份和 2× PNG 导出。详见[生产验收记录](Stage4-Production-Acceptance.md)。
- **iPhone Safari 和中低端 Android Chrome 的真机验收待补**，进度见[设备清单](Stage4-Device-Checklist.md)。长图导出受设备内存和画布尺寸限制，遇到问题可尝试打印或另存为 PDF。

## 数据来源

在线电影资料和官方海报由 [The Movie Database (TMDB)](https://www.themoviedb.org/) 提供。

> This product uses the TMDB API but is not endorsed or certified by TMDB.
