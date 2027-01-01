# 上游版本、改动与同步

本仓库把两个上游插件的源码快照放入 `vendor/`，整合层位于根目录与 `src/`。本文件记录快照来源和与上游的差异，后续同步上游时请先读这里。

## 当前快照

1.6.4 本地差异：ZCode Start Plan 的 plan-client、manage-routes 和客户端共同传递验证冷却时间，相关路由与展示测试需在同步时保留。

| 项目 | AutoClaw | ZCode Start Plan |
| --- | --- | --- |
| 包名 | `dsh-connect-autoclaw` | `dsh-zcode-startplan` |
| 版本 | `0.2.0` | `1.0.13` |
| 上游仓库 | <https://github.com/Haruka06317/dsh-connect-autoclaw> | <https://github.com/Venshell/dsh-zcode-startplan> |
| 快照提交 | `33420194c76471f7dae7d9e3a058bae8e46cd73c` | `2001f74f76ec9959a5a781297668d1c778d88aed` |
| 提交日期 | 2026-12-05 | 2026-12-24 |
| 提交说明 | `fix(client): stop shipping class names the stylesheet does not define` | `ci: publish 后自动建 GitHub Release（notes 取 CHANGELOG 小节）` |
| 许可证 | MIT | GPL-3.0-or-later |
| 本地路径 | `vendor/autoclaw/` | `vendor/zcode-startplan/` |
| 根 Host 导出登记 | `bundled.autoclaw` = 0.2.0 | `bundled.zcode` = 1.0.13 |

根 `package.json` 的 `dsh.version` 是**整合包自身**版本（当前 `1.6.3`），不要把它和上游版本混在一起。`index.js` 的 `bundled` 常量是运行日志里的上游版本来源，升级上游时要同步更新并跑测试。

快照原始位置来自本次合并工作区中的上游 git 工作树；版本号与仓库元数据取自它们的 `package.json`。根仓库不包含上游的 `.git` 历史。

## 与上游的差异

### AutoClaw：整合所需的最小修改

与上游提交相比，`vendor/autoclaw/` 只改了以下 3 个文件（其余文件按原内容复制；本仓库为 LF 提交）：

1. **`vendor/autoclaw/index.js`**
   - 移除 `export { Config } from './src/settings.js'`。整合包不再对外暴露或使用 AutoClaw 原始的平铺 `Config`；合并后的配置契约由根 `src/config.js` 提供。
   - DSH 模型目录注册里的 `settingsPath: []` 改为 `settingsPath: ['autoclaw']`，让设置 UI 落在合并插件行的 AutoClaw 子树下。
   - `configEditor.edit(entry, ...)` 的持久化回调从“合并到根对象”改为：只更新 `root.autoclaw = {...previous, ...next}`，并保留同一行里的 `zcode` 及其它字段。
2. **`vendor/autoclaw/src/settings.js`**
   - 删除对 `@deepseek-ai/schemastery` 的 import 与原始 `Config` schemastery 定义（其字段、范围与描述已投影到 `src/config.js`），使源码链接安装时无需解析该依赖。这里保留整合说明注释，其余 `DEFAULT_SETTINGS`、`normalizeSettings`、`validateSettings` 等业务逻辑未改。
3. **`vendor/autoclaw/src/dsh-peer.js`**
   - 解析请求归属所用的 `@deepseek-ai/dsh-llm` 时优先使用运行中宿主的 `DSH_INSTALL_DIR`，再回退到包自身解析。避免源码链接安装被旧的 ambient `node_modules` 抢先命中，导致运行 0.4 却上报 0.3 的归属版本；独立使用和测试的降级路径不变。

**未放入 vendor 的文件**：上游 VCS/仓库辅助文件（`.git/`、`.gitattributes`、`.gitignore`、`AGENTS.md`、`DESIGN.md`、`PRODUCT.md`、`package.json`、`package-lock.json`）。上游文档、locale、脚本、测试、图标、README、CHANGELOG 等均保留在 `vendor/autoclaw/` 供参考。上游 `README.md` 描述的是原版平铺安装与配置，合并后的行为以根 `README.md` 与 `docs/` 为准。

### ZCode：基于上游快照的本地适配

`vendor/zcode-startplan/` 源自上表快照，但为整合与兼容性修复已修改部分 Host、客户端、测试与文档（实时额度/主动重置/Start Plan 实际用量与到期、官方赠额余额隔离、DSH 图片请求契约兼容、0.4 的 `std:timer` 迁移与推理归属等）。因此不能把 vendor 当作未经修改的原样副本；同步上游前请用 `git diff`/`git log -- vendor/zcode-startplan` 核对并保留本地修复。

**未放入 vendor 的内容**：`.git/`、`.github/`、`.gitignore`、`package.json`，以及不参与插件运行的辅助文件 `e2e-image.mjs`、`zcode-cli-adapter/`。文档、`bin/cli.mjs`、locale、脚本、测试、图标、README、CHANGELOG、LICENSE、CONTRIBUTORS 原样保留。上游 `README.md` 中旧的安装、兼容矩阵与个别过时配置示例不代表本整合包；字段以 `src/config.js` 与 [docs/CONFIGURATION.md](docs/CONFIGURATION.md) 为准。

### 根目录的整合层（非 vendor）

以下由本整合项目维护，上游没有：

- `index.js`、`src/config.js`、`src/volatile.js`、`src/zcode-plan.js`、`src/zcode-plan-preferences.js`、`src/zcode-plan-defaults.js`、`src/zcode-plan-provider.js`、`src/zcode-plan-wire.js`、`src/client-shell.js`。
- `scripts/build-client.mjs` 与生成的 `client.js`。生成器在构建时把两份 vendor 客户端工厂合并，并在**生成物中**改写包身份常量；`vendor/*/client.js` 文件自身保持上游原样。
- `tests/*.test.mjs` 与 `tests/helpers.mjs`。
- 根 `cordis.patch.yml`、`locale/`、`package.json`、`icon.svg`、根 `LICENSE`（取自 ZCode 的 GPLv3 全文）及所有根文档。
- 当前总版本 `1.6.3`、peer 范围（`@deepseek-ai/dsh-llm ^0.4.0-rc.2`、`@deepseek-ai/cordis ^4.1.0`、`react ^18||^19`）与 DSH 元数据（fiber/bundle id `dsh-connect-suite` / `connect-suite`）。`vendor/zcode-startplan/lib/attribution.js` 是整合层新增的根侧归属辅助，随 vendor 调用。

## 测试现状与已知差异

根 `npm run verify` 运行整合层测试：`tests/*.test.mjs`，当前 **81 项全部通过**（以每次发布时的 `docs/VERIFICATION.md` 记录为准）。

- **ZCode 上游回归**：`npm run test:upstream:zcode` 调用上游同进程 runner，当前在本机 **381/381 通过**。其 `tests/support/resolve-profile-deps.mjs` 会从用户 profile 的 `desktop/node_modules` 解析 `@deepseek-ai/*` 宿主依赖；因此运行前需要本机已安装 DSH 桌面 profile。若换机器/CI 没有该 profile，这项上游测试可能因找不到宿主依赖失败，这属于测试环境缺失，不是 ZCode 业务逻辑改动。
- **AutoClaw 上游原始测试套件未作为根 npm 脚本发布**：直接对 vendor 运行上游原测试会有已知失败：
  - `vendor/autoclaw/tests/runtime.test.mjs` 从 `../index.js` 导入 `Config`，而整合后的 vendor index 已刻意移除该导出（见上）；该文件会因缺少命名导出报错。
  - 归因/请求头相关用例从源码目录解析不到可选的 `@deepseek-ai/dsh-llm` peer，期望的 DSH 归因 token 或错误分类不成立；在真实 DSH profile 里安装后由宿主提供该 peer，行为可能不同。
  - 当前环境直接运行上游套件的结果为 246 项中 239 通过、7 失败，原因即上述两点。失败记录不作为本整合包的质量声明。后续如果要重新启用 AutoClaw 上游套件，可以给 vendor 增加一个测试专用导出/环境适配层，或将其移到“需要宿主 peer 和原始平铺契约”的独立检查中；不要直接把上游平铺 `Config` 重新挂回根包，否则会与合并 schema 重复。
- AutoClaw 上游作者原本在带 `.git` 与 `package.json` 的工作树里跑测试；vendor 没有 package.json 是整合的有意裁剪，不会影响 Host/Client 运行时导入（两者都使用相对路径），但上游测试里的 `..` 包自引用与依赖解析可能因此需要额外适配。

## 同步上游的推荐流程

1. 在仓库外另建临时目录 clone/fetch 上游目标 tag 或提交，先读上游 `CHANGELOG.md` 与 DSH 兼容性说明。
2. 对照 `vendor/` 做 diff，重点检查上游是否改了 `index.js`、`src/settings.js`、`client.js` 的工厂形态、包身份常量、配置字段、服务注入和路由/工具名。
3. 把上游运行文件复制进 `vendor/autoclaw/` 或 `vendor/zcode-startplan/`（排除 VCS/包清单等，按现有裁剪规则）。对 AutoClaw 重新应用本文列出的 3 处 `index.js` 适配与 `settings.js` 的 Config 移除；若上游已改相关代码，手动合并而不是盲目覆盖。
4. 更新 `src/config.js` 中受影响的字段投影、`ZCODE_DESCRIPTIONS` 等；新增字段必须有测试。同步更新 `index.js` 的 `bundled` 版本、根 `README.md`、`UPSTREAM.md`、`THIRD_PARTY_NOTICES.md`、许可证文件（如有变化）。
5. 运行 `npm run build:client` 重新生成根 `client.js`；若提取失败，更新 `scripts/build-client.mjs` 的边界与身份改写并补 `tests/client.test.mjs`。
6. 运行 `npm run verify` 与 `npm run test:upstream:zcode`；真实 DSH 环境里做安装、设置保存、两套供应商切换和至少一次只读状态刷新的冒烟。检查 `git diff --stat`，不要提交上游 `.git`、账号文件、日志或本地依赖。
7. 在 `CHANGELOG.md` 记录上游版本与行为变化，按 `CONTRIBUTING.md` 发布新版本。

## 许可保留提醒

- 不得删除 `vendor/autoclaw/LICENSE`、`vendor/zcode-startplan/LICENSE`、上游 `THIRD_PARTY_NOTICES.md`、`CONTRIBUTORS.md`、CHANGELOG/README 中的版权与来源声明。
- 根项目分发整体按 GPL-3.0-or-later；保留 AutoClaw 的 MIT 声明。新增依赖或从其它项目拷入代码时，在 `THIRD_PARTY_NOTICES.md` 记录来源和许可。
