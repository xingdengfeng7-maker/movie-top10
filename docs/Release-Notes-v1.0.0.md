# v1.0.0 发布说明草稿

尚未发布，版本号待确认。Stage 4.5 已完成本地 TMDB 品牌合规、视觉精修与截图同步；发布前仍需完成线上部署验收、真机复核与发布授权。

支持年度十佳与十烂、按年独立档案、六维评分、TMDB 检索及官方海报选择、手动上传与净版 PNG 导出。

## 数据来源

> This product uses the TMDB API but is not endorsed or certified by TMDB.

电影在线检索与官方 `2:3` 海报数据由 [The Movie Database (TMDB)](https://www.themoviedb.org) 提供（非官方认证产品）。

## 升级提醒

- 旧版 JSON 备份可继续导入。榜单存储按浏览器来源隔离，换域名前先导出备份。
- 自托管请使用服务端变量 `TMDB_API_KEY`。生产页面不再接收个人 Key。
- 大图导出受设备内存影响，可使用打印或存为 PDF。实际平台和设备测试见[验收记录](Stage4-Production-Acceptance.md)。
