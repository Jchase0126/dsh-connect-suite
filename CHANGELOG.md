# 更新日志

本文件记录 `dsh-connect-suite` 整合包的变化。上游各自的变更历史保留在 [vendor/autoclaw/CHANGELOG.md](vendor/autoclaw/CHANGELOG.md) 与 [vendor/zcode-startplan/CHANGELOG.md](vendor/zcode-startplan/CHANGELOG.md)。

## [Unreleased]

### 修复

- **AutoClaw 管理工具输出**：`autoclaw_manage` 现在返回无损 JSON，不再因运行时快照中的 `undefined` 字段被 DSH 拒绝（`returned invalid output: value is not lossless JSON`）。新增 `tests/autoclaw-tool-output.test.mjs` 回归测试。
- **真实桌面 DSH 验证**：在 Windows 桌面 DSH 0.3.0-rc.5 的 `desktop` profile 中以本地 `link:` 安装，确认旧两个插件已移除、`autoclaw_manage status` 与 `zcode_start_plan_status` 均正常返回。

### 验证

- `npm run verify`：19/19 通过。

## [1.0.0] — 2026-12-25

首个整合版本：把 `dsh-connect-autoclaw` 0.2.0 与 `dsh-zcode-startplan` 1.0.13 合成一个 DSH 插件包。

### 新增

- **单一 Host 入口**：`dsh-connect-suite` 只注册一个 Cordis fiber `connect-suite`，在一次 `apply` 中激活两套上游；继续提供两个独立的模型供应商（`autoclaw`、`zcode-start-plan`）、各自的工具、路由、账号池与上游能力。
- **单一客户端 bundle**：`scripts/build-client.mjs` 确定性提取并合并两个上游浏览器工厂，生成根 `client.js`；改写两半的包身份为 `dsh-connect-suite`，合并后的工厂无顶层副作用，逐半挂载/释放与错误隔离。
- **嵌套配置契约**：`src/config.js` 手写无依赖 schema，根节点仅含 `autoclaw` 与 `zcode` 子树；默认值直接来自上游，非法配置明确拒绝，旧平铺字段带迁移提示。
- **按上游语义区分更新方式**：AutoClaw 子树为 `volatile` 热更新（稳定引用 + 冻结快照 + DSH 差异识别），保存 AutoClaw 设置不重启 ZCode；ZCode 子树保持普通配置，变更时由 DSH 重建整个整合 fiber。
- **AutoClaw 适配**：设置 UI 指向合并行的 `autoclaw` 子树；持久化只更新该子树，不覆盖同级 `zcode`；移除对 `@deepseek-ai/schemastery` 的运行时导入，改由根 schema 投影原校验规则（字段与范围保持）。
- **失败隔离**：某半同步启动失败只记录错误，另一半继续；支持函数/对象/Promise disposer，逆序释放并分别捕获清理错误。
- **离线回归**：根测试 18 项覆盖合并 schema、volatile 热路径模拟、Host 激活/持久化/清理/失败隔离、生成客户端漂移与两侧客户端页面/释放行为。
- **项目文档与发布准备**：中文 README、配置参考、架构、排障、验证记录、贡献与发布流程、上游差异清单、第三方声明、GPL-3.0-or-later 根许可证、`.gitignore`、`npm pack` 白名单。

### 兼容性与验证

- 目标宿主：DSH `^0.3.0-rc.5`；Node `^22.19.0 || >=24.0.0`；AutoClaw 本机凭据读取为 Windows。
- `npm run verify`：18/18 通过；`npm run test:upstream:zcode`：346/346 通过。
- 在 DSH 0.3.0-rc.5 提取副本中验证配置投影与 `dsh plugin add`/`--dump-config` 加载登记。
- 未在交互式桌面 DSH 中完成真实 UI、登录或上游推理验收；详见 [docs/VERIFICATION.md](docs/VERIFICATION.md)。

### 已知限制

- 原版两个插件不能与本整合包在同一 profile 同时启用（供应商 id、工具、路由与部分界面座位会冲突）。
- 旧版平铺配置不自动迁移；请在合并后的面板重新保存或手动放入嵌套子树。
- vendor 内 AutoClaw 原始测试套件未纳入根 npm 脚本；原因见 [UPSTREAM.md](UPSTREAM.md)。
- 两套上游的许可与归属见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
