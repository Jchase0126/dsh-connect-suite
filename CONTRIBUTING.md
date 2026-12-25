# 贡献与迭代指南

这个仓库是 `Jchase0126/dsh-connect-suite`：把 AutoClaw 与 ZCode Start Plan 两个 DSH 插件合成一个包。你可以只改根目录的整合层，也可以把上游更新同步进来；两条路线的工作方式不同，先读 [UPSTREAM.md](UPSTREAM.md)。

## 环境

- Node.js `^22.19.0 || >=24.0.0`（与 `package.json` 的 `engines` 一致）。
- Git、npm；上传与发布用 GitHub CLI `gh`（先 `gh auth login`，需要 `repo` 权限；发 Release 资产还需要 workflow 或相应权限）。
- 根整合层**没有运行时 npm 依赖**，不需要先 `npm install`。不要提交根 `node_modules/`（已被忽略）；目前根目录也没有锁文件。
- Windows 上 AutoClaw 的本机桌面凭据/积分读取才会有完整行为；Linux/macOS 能跑离线测试，但这不是 AutoClaw 上游声明的完整平台。

```bash
git clone https://github.com/Jchase0126/dsh-connect-suite.git
cd dsh-connect-suite
npm run verify
```

`npm run test:upstream:zcode` 对隔离环境有额外要求：它通过 ZCode 上游的 `tests/support/resolve-profile-deps.mjs`，从 `%USERPROFILE%\.dsh\profiles\desktop\node_modules`（或对应 home 的 `.dsh/...`）解析 `@deepseek-ai/*` 宿主依赖。本机应已安装 DSH 桌面 profile；不要把该目录、你的个人 profile 或真实凭据提交进仓库。

## 一次改动的推荐流程

1. 从 `main` 切分支：`git switch -c fix/<topic>` 或 `feat/<topic>`。
2. 小步改代码；同步更新测试与文档（字段改 `docs/CONFIGURATION.md`，行为/结构改 `docs/ARCHITECTURE.md`，用户排障改 `docs/TROUBLESHOOTING.md`）。
3. 运行相关测试，再跑完整检查：

   ```bash
   npm run verify                 # 语法/生成物漂移检查 + 18 项离线回归
   npm run test:upstream:zcode    # 可选：本机有 DSH 桌面 profile 时复验 ZCode 上游
   npm run build:client           # 只有改了 client 生成器/客户端源码时才需要；verify 已含漂移检查
   ```

4. `git diff --check` 与 `git status` 确认没有混入个人配置、日志或 `dist/`、`*.tgz`。
5. 提交（建议一个小主题一个提交），推送分支，按需开 Pull Request。
6. 合并到 `main` 并在 `CHANGELOG.md` 写清行为变化；需要发布时按下文打 tag / GitHub Release。

### 单独运行测试

```bash
node --test --test-isolation=none tests/config.test.mjs
node --test --test-isolation=none tests/volatile.test.mjs
node --test --test-isolation=none tests/integration.test.mjs
node --test --test-isolation=none tests/client.test.mjs
node --test --test-isolation=none tests/*.test.mjs --test-name-pattern="ZCode"
```

`--test-isolation=none` 不能省略：集成测试共享 `tests/helpers.mjs` 的假宿主/全局状态，测试间依赖该进程模型。只改测试名过滤时仍建议全量回归一次。

## 改哪一层？

| 你想做的事 | 应该改的地方 | 不要做什么 |
| --- | --- | --- |
| AutoClaw 账号、积分、失败切换、路由/模型适配 | `vendor/autoclaw/` 的业务模块；尽量保持上游结构 | 不要重新把原版平铺 `Config` 导出挂到根包，也不要改 `settingsPath` 回 `[]` |
| ZCode 账号池、领取、网关、验证码、路由 | `vendor/zcode-startplan/` 对应模块 | 业务源码尽量保持与上游一致，便于下次同步 |
| 新增/调整 AutoClaw 配置字段 | 上游 `src/settings.js` 的 `DEFAULT_SETTINGS`/`validateSettings` 为时再在 `src/config.js` 补 `autoclawSchema` 的 `dict` 投影/描述 | 不要出现“schema 能保存、实际校验丢弃”或反过来的字段；必须用上游数值，别凭 README 过时示例写 |
| 新增/调整 ZCode 配置字段 | `vendor/zcode-startplan/index.js` 的 `resolveConfig`/`validateConfig` 与根 `src/config.js` 的 `ZCODE_DESCRIPTIONS` | 不要在根里复制一份不同的 ZCode 校验逻辑；根默认值来自 `resolveConfig({})` |
| Host 生命周期、volatile、失败隔离、路由注册顺序 | 根 `index.js`、`src/volatile.js` | 不要让一个上游的同步异常阻止另一个启动；不要让清理错误覆盖原始启动错误 |
| 浏览器端界面/文案/组件 | 两份 `vendor/*/client.js` 的工厂源码（上游格式），生成器在 `scripts/build-client.mjs` | 不要手改生成的根 `client.js`；改完源必须重新 `npm run build:client` |
| 合并行里的本地化名称/描述 | 根 `locale/en.json`、`locale/zh.json`、`cordis.patch.yml` | 原始上游 locale 留作参考，不是合并页面文案的最终来源 |

### 改配置字段的核对清单

1. 默认值只从上游获取：AutoClaw 用 `DEFAULT_SETTINGS`，ZCode 用 `resolveConfig({})`；如果上游校验会归一化/拒绝值，根校验必须与它保持一致。
2. 在 `tests/config.test.mjs` 增加默认值、有效边界、无效输入、未知顶层字段的断言。
3. `volatile` 只包裹 `autoclaw`；ZCode 是普通子树，其任何改动都应触发服务重建（`tests/volatile.test.mjs` 覆盖）。
4. 如果字段涉及敏感信息（令牌、cookie、账号手机号、验证码），不得出现在测试快照、日志、README 示例或 schema 默认值里；用假占位符，并确认 AutoClaw 的空白/脱敏边界。
5. 更新 `docs/CONFIGURATION.md` 的字段表，再跑 `npm run verify`。

### 改客户端生成器

- `scripts/build-client.mjs` 在构建时读取两份上游 `client.js`，抽取两个 `create*Client` 工厂，重写包身份常量（`@deepseek-ai/dsh-*` 引用与 `connect-suite` bundle key），并生成根 `client.js`。`--check` 只比较、不写入。
- 若上游工厂签名/导出形态改变，先改生成器的定位边界/改写规则，再重新生成；不要用文本替换覆盖 UI 组件名、样式类名或第三方包名（上游曾专门修复“样式表里不存在的类名”，别名替换会造成错改）。
- `tests/client.test.mjs` 会检查生成物与源一致、两个工厂都能被假宿主驱动、各自注册与 dispose 互不影响。修改后跑 `npm run build:client && npm run verify`。

### 改 Host 集成

- 根 `index.js` 的 `name` 是 `connect-suite`，`inject` 为 `['llm', 'tools', 'timer']`，并继续把两个上游的导出能力（供应商、工具、路由、服务）注册在同一个 fiber 下。
- 任一半的启动失败应先记录并保留另一半运行；返回的 disposer 需要支持函数、带 `dispose()` 的对象与 Promise，清理按逆序执行且异常被分别捕获。`tests/integration.test.mjs` 覆盖这些路径。
- 修改共享的注入名、服务名、工具名或路由前缀前，先核对两份上游客户端/服务端是否冲突；冲突会让设置保存失败或工具调用指向错误对象。

## 同步上游

详细步骤、当前准确 commit、裁剪了哪些文件、AutoClaw 的三处适配见 [UPSTREAM.md](UPSTREAM.md)。简要原则：

- 在仓库外的临时目录 fetch 上游，不要覆盖 vendor 里的历史盲改；对照 diff 把运行文件与文档/测试同步过来。
- AutoClaw 完成后手动合入 `index.js` 的 3 处适配（移除 `Config` 导出、`settingsPath: ['autoclaw']`、`configEditor.persist` 保留 `zcode` 并只写 `autoclaw`）与 `settings.js` 的 schemastery 裁剪。
- ZCode 业务文件尽量保持上游原样；不要夹带上游 `.git/`、`.github/`、个人 profile 或 `node_modules/`。
- 更新根 `bundled` 版本日志、`UPSTREAM.md`、`THIRD_PARTY_NOTICES.md`、根 README 中的上游版本和本文件中的测试数字（如果变了），并更新 `CHANGELOG.md`。
- 若同步有行为变化，先跑离线回归与 ZCode 上游；再到真实 DSH profile 里验收安装、设置和供应商调用。上游 README 可能滞后于 `validateConfig`，冲突时以上游代码与测试为准。

## 本地在 DSH 中试装

1. **先禁用/卸载原版两个插件**，避免供应商 id、工具与路由冲突。
2. 任选一种方式：`dsh plugin --profile <你的profile> add github:Jchase0126/dsh-connect-suite`；或 `npm pack` 后 `dsh plugin --profile <你的profile> add ./dsh-connect-suite-<version>.tgz`；或 `dsh plugin --profile <你的profile> add .`（开发目录通常链接，源码修改后重启 DSH 才会重新加载）。
3. 重启并刷新页面，打开插件列表/配置，先确认只出现一个 `connect-suite` 行且下有 `autoclaw`、`zcode` 两组字段。
4. 如需导出配置检查：`dsh ... --dump-config`（以你的 DSH 版本参数为准），确认 `config` 中只有两个子树；若配置写到别处，参考 [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)。
5. 保存一次 AutoClaw 设置，确认没有重启整行（热更新）；保存一次 ZCode 设置，确认服务重建且 AutoClaw 子树仍在；再用两套供应商各做一次最小请求。真实请求可能消耗账号额度，由你自己决定。

## 发布新版本

版本号同时改两处：根 `package.json` 的 `version` 与 `dsh.version`（目前均为 `1.0.0`），并建议同版更新 `bundled` 仅当同步了上游时。然后：

```bash
# 1. 更新 CHANGELOG.md（新增版本小节，写清兼容性/破坏性变化）并提交
git add -A
git diff --cached --stat
git commit -m "release: v1.1.0"
git push origin main

# 2. 冒烟后打带注释标签并推送
git tag -a v1.1.0 -m "dsh-connect-suite v1.1.0"
git push origin v1.1.0

# 3. 生成并检查发布包（prepack 会运行 build:client 与 check）
mkdir -p dist
npm pack --pack-destination dist
tar -tzf dist/dsh-connect-suite-1.1.0.tgz | head -40

# 4. 创建 GitHub Release 并上传 tgz（notes 可把 CHANGELOG 对应小节作为正文）
gh release create v1.1.0 dist/dsh-connect-suite-1.1.0.tgz \
  --title "dsh-connect-suite v1.1.0" \
  --notes-file docs/release-notes-v1.1.0.md
```

注意：

- `npm pack` 会触发 `prepack`：重新生成 `client.js` 并做语法/漂移检查。如果生成物有差异，先提交生成后的 `client.js`，不要在 tag 后留下未提交变动。
- `files` 白名单决定发布内容：新增的文档/运行文件要加入白名单；`tests` 可随包发布便于用户排障，但不得包含 `node_modules`、`dist`、日志、真实数据或上游 `.git`。
- GitHub Release 的 tgz 只是便利下载，不是 npm registry 发布。本包当前以 GitHub 安装为主；若日后发 npm，维护者需另行确认包名未被占用、双许可与发布渠道。
- 你可以在 GitHub 仓库设置里为 `main` 开启保护或要求 PR，本指南默认你是唯一维护者。
- 想自动化发 Release，可参考上游 ZCode 的 `.github/workflows` 模式写一个只在 tag 上触发的流程；不要照搬带真实 token 的本地脚本。

## 提交与风格约定

- 建议 Conventional Commits 或简短主题行（如 `fix(config): ...`、`docs: ...`）；一个提交只解决一件事。
- 代码注释解释“为什么/约束”，文档事实必须能在源码或测试中找到；不要承诺未验证的 DSH 行为。
- 测试用 Node 内置 `node:test` 与 `node:assert/strict`，不引入额外测试框架。
- 所有假数据必须是明显的占位 fixture；若日志里出现本机路径/用户名，提交前删除。
- 修改 vendor 时在 `UPSTREAM.md` 的差异表里登记；只在根整合层新增逻辑就更新架构/配置/变更日志。
- 遇到不确定的宿主行为：优先查本机 DSH 类型/源码和真实 `--dump-config`/`dsh plugin` 输出，把验证写进 [docs/VERIFICATION.md](docs/VERIFICATION.md)，不要把猜测写成事实。

## 安全与隐私

- 不提交 DSH profile、`~/.dsh`、`~/.zcode`、AutoClaw 的令牌缓存或桌面数据目录、cookie、账号手机号、验证码、真实 API 响应。
- 日志和 issue 用脱敏占位符描述；若误提交了凭据，立刻在对应服务吊销/轮换，而不是只删提交。
- 本地网关/验证码端口默认只用于本机；改绑定地址/上报内容前请从安全角度审查并写清风险。
- 新增第三方代码或依赖时保留原许可并在 `THIRD_PARTY_NOTICES.md` 记录；根项目整体以 GPL-3.0-or-later 分发。
