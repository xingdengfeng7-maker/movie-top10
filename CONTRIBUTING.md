# 贡献指南

先阅读 [AGENTS.md](AGENTS.md)。使用 Node.js 24 和 npm，在仓库根目录执行以下命令。开发与自动化均可无真实 Key 运行。

```bash
npm ci
npx playwright install chromium firefox webkit
npm audit --omit=dev --audit-level=high
npm run typecheck
npm run lint
npm run build
npm run check:secrets
npm run test:api
npm run test:e2e
```

- 新增代理功能时同步维护公开路径、内部入口、参数验证与失败用例。禁止在测试里使用真实密钥或访问真实上游。
- 变更榜单数据结构时保留旧备份迁移和回归用例。界面变更请附不含个人资料的浅色、暗色或窄屏截图。
- 使用 Conventional Commits。提交前核对暂存差异，运行密钥检查，说明测试环境与尚未验证的部分。不要提交环境文件、测试产物或个人榜单。
- 安全问题按 [SECURITY.md](SECURITY.md) 私下报告。
