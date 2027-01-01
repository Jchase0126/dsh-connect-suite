# 验证记录

本文先记录 v1.7.3 的验证，再保留 v1.7.2 及更早版本的验收记录。所有结果只对当时环境与提交有效，不是对未来宿主或上游版本的保证。

## v1.7.3（2027-01-01）

修复 ZCode Plan 在长对话中上下文窗口被低估、自动压缩来不及触发的问题，并补充可在原生模型菜单和「运行与生态」中调整的上下文预算与压缩阈值。只调整插件自身的模型元数据与设置，不修改 DSH 安装目录或上游供应商源码。

| 检查 | 实际结果 |
| --- | --- |
| 窗口预算 | 付费目录已识别模型（GLM-5.4 / GLM-5.3 等）使用原生 1,000,000 上下文与最高 128,000 输出预算；未知模型保守回退 200K / 32K。Start Plan 继续使用其既有模型元数据与独立预算，不混入付费目录 |
| 压缩设置 | `runtime-settings.js` 新增 `contextWindow` 预算字段（跟随模型 / 128K / 256K / 512K / 1M），与已有 `autoCompactThreshold` 一起持久化；窗口只缩小，不超过模型原生上限。有效窗口 = 模型上限、用户窗口预算、压缩阈值派生预算三者取最小，交给 DSH 自身管理压缩。非法输入/旧配置保守回退，保存接口继续要求宿主鉴权 |
| 原生模型菜单 | 通过宿主模型选项详情页扩展点加入「上下文与压缩」，仅 ZCode 两个供应商显示；可修改窗口与阈值、查看生效预算并返回原生思考强度。未修改宿主，也未伪造“思考强度”选项 |
| 设置页 | 「运行与生态」新增上下文窗口预算控件、当前生效预算摘要与压缩阈值快捷值；保存后刷新模型目录，下一次请求起生效；不写 DSH 全局设置 |
| 客户端生成物 | `npm run build:client` 生成根 `client.js` 为 364307 字节；`npm run check` 验证语法与确定性生成物一致 |
| `npm run verify` | 退出码 `0`；整合工程 **97/97 通过**（新增窗口预算纯函数、设置保存/归一化、模型元数据、客户端菜单与设置页渲染回归） |
| `npm run test:upstream:zcode` | 退出码 `0`；ZCode 上游离线回归 **389/389 通过** |
| 构建与打包 | `npm pack --pack-destination dist` 的 `prepack` 自动重建并检查；发布产物为 `dist/dsh-connect-suite-1.7.3.tgz`，实际大小与 SHA-256 以 GitHub Release 资产为准 |

**未验收与边界：**本轮验证是宿主契约源码对照与离线回归，没有在重启后的桌面 DSH 中实际点击新菜单或发起新的真实模型推理，也未等待自动压缩真实触发。已经超过窗口的历史必须先由 DSH 压缩或新开会话。更新代码后需完全重启 DSH；仅刷新网页不能重载宿主适配器。压缩阈值不保证降低总消耗，也不替代用户备份历史。

## v1.6.3（2026-12-31）

调整 Zcodivity 设置页的页签布局：从左到右改为 **ZCode Plan / ZCode Start Plan / AutoClaw**，AutoClaw 位于最右侧。首次打开仍默认选中并只挂载 AutoClaw；ZCode 两个页签仍首次访问才挂载，切换后保留状态。不更改宿主声明、账号池、凭据、模型通道或上游代码。

| 检查 | 实际结果 |
| --- | --- |
| 变更范围 | `src/client-shell.js` 仅重排 `tabs` 数组并更新注释；`tests/client.test.mjs` 更新三页签顺序、ARIA、选中状态、点击和键盘回归；`package.json` 两处元数据版本升至 `1.6.3`。未改 DSH 安装目录、上游目录或后端逻辑 |
| 三页签壳层回归 | `one settings entry keeps all three distinct views alive while switching tabs lazily` 通过：左到右标签为 ZCode Plan / ZCode Start Plan / AutoClaw；初始仅最右侧 AutoClaw 的 `aria-selected` 为 true 且面板已挂载；首次访问 Start Plan 才挂载 ZCode 面板，之后两面板保持挂载；点击和 ARIA 的 `aria-controls` / `aria-labelledby` 对应新顺序；从最右侧 AutoClaw 按 ArrowRight 首尾循环选中左侧 ZCode Plan |
| 客户端生成物 | `node scripts/build-client.mjs` 重建根 `client.js` 为 319438 字节；`npm run check` 验证语法与确定性生成物一致 |
| `npm run verify` | 退出码 `0`；整合工程 **81/81 通过** |
| `npm run test:upstream:zcode` | 退出码 `0`；ZCode 上游离线回归 **381/381 通过**，本次未修改上游文件 |
| 构建与打包 | `npm pack --pack-destination dist` 的 `prepack` 重建并检查通过，产物 `dist/dsh-connect-suite-1.6.3.tgz`；最终大小与 SHA-256 见对应 GitHub Release 资产说明 |

**未验收与边界：**本轮完成了生成客户端的离线组件回归与完整验证，没有在运行中的桌面窗口手动点击新布局；只调整页签位置，不涉及任何真实付费推理、AutoClaw 额度操作、Start Plan 领取或桌面端重启。已加载旧版的桌面端须完全重启或重新加载插件才会显示 1.6.3 的新顺序。

## v1.6.2（2026-12-31）

适配 DeepSeek Harness **0.4.0-rc.2**：更新宿主声明范围并核对实际升级说明与接口契约。AutoClaw、ZCode Plan、ZCode Start Plan 的业务代码与用户界面没有新增功能；继续使用 1.6.1 的 `std:timer` 接线和推理请求归属。

| 检查 | 实际结果 |
| --- | --- |
| 真实宿主与声明 | 本机桌面版运行 0.4.0-rc.2；插件管理中 Zcodivity 仍为 enabled/active。`package.json` 的 `engines.dsh` 与可选 peer `@deepseek-ai/dsh-llm` 下界升至 `^0.4.0-rc.2`，两处元数据版本升至 `1.6.2`，没有修改宿主安装文件。此处验证的是运行中的既有模块；新 tgz 安装后须完全重启宿主 |
| 升级说明核对 | 读取本机安装的 rc.2 `upgrade-guide`：`v0.4.0-rc.1` 无迁移条目，`v0.4.0-rc.2` 的 `new-text-file-permissions` 针对 POSIX 上经宿主文件服务新建的文本默认权限。项目没有经 `ctx.fs` 写文件；插件的选择/偏好文件直接以 Node.js 原子写，敏感凭据写入继续显式限定私有权限，故不适用该迁移，无需改写运行逻辑 |
| 接口与只读工具冒烟 | 对照活动 `@deepseek-ai/dsh-llm@0.4.0-rc.2` 的 `LlmAdapter`、`registerAdapter`、模型目录与默认模型入口。`zcode_start_plan_status` 返回 `provider: zcode-start-plan`、`adapterRegistered: true`、`error: null`、启用账号 1 个、模型 `GLM-5.4`；`autoclaw_manage` 可读到账号状态与官方模型目录（当时账号过期，`signedIn: false`，不是注册失败）。这两次是只读调用，没有新增真实推理或领取，也未输出凭据 |
| 活动归属解析 | Electron asar 运行时实际解析 `@deepseek-ai/dsh-llm@0.4.0-rc.2` 的 `userAgent()`：`deepseek-harness/0.4.0-rc.2 (+https://github.com/deepseek-ai/deepseek-harness)`。Start Plan 归属辅助构造 `ZCode/4.2.1 deepseek-harness/0.4.0-rc.2 (+https://github.com/deepseek-ai/deepseek-harness)`，AutoClaw 辅助构造 `AutoClaw/test deepseek-harness/0.4.0-rc.2 (+https://github.com/deepseek-ai/deepseek-harness)`；两个客户端身份与宿主令牌都保留，未验真实上游收件或新推理 |
| `npm run verify` | 退出码 `0`；语法、生成物一致性及整合工程 **81/81 通过** |
| `npm run test:upstream:zcode` | 退出码 `0`；ZCode 上游离线回归 **381/381 通过**，含 `std:timer` 注入与归属头行为 |
| 构建与打包 | `npm pack --pack-destination dist` 的 `prepack` 重建并检查通过，产物 `dist/dsh-connect-suite-1.6.2.tgz`；最终大小与 SHA-256 记录在对应 GitHub Release 资产说明，不把可变摘要写进包内造成自引用 |

**未验收与边界：**没有在重启后的桌面窗口逐项点击 UI、发送新的真实模型推理、等待完整定时周期或执行新的 Start Plan 领取；只读状态调用、活动宿主归属解析与离线回归证明本次可核对的兼容范围，不保证第三方账号状态、额度或远程接口行为。1.6.1 及旧版本的历史验收保留在下方，不代表 1.6.2 的新增推理结果。

## v1.6.1（2026-12-28）

适配 DeepSeek Harness **0.4.0-rc.1**：Timer 服务迁移到 `std:timer` / `ctx.std.timer`，宿主声明范围更新，模型推理请求转发 DSH 应用归属。AutoClaw 账号、ZCode Plan 与 Start Plan 的业务功能没有新增用户界面。

| 检查 | 实际结果 |
| --- | --- |
| 真实宿主 | 本机桌面版 DeepSeek Harness 0.4.0-rc.1 已成功加载插件；工具目录实际出现 `autoclaw_manage` 与 `zcode_start_plan_status`，不是只做版本字符串推算 |
| 模型适配器与账号状态 | `zcode_start_plan_status` 返回 `provider: zcode-start-plan`、`adapterRegistered: true`、`error: null`、启用账号 1 个、模型 `GLM-5.4`；`autoclaw_manage` 返回 `signedIn: true`、启用账号 1 个与远程模型目录。仅调用只读/状态接口，未发新真实推理或领取 |
| 定时器迁移 | 根与 vendor 入口 `inject` 改用 `std:timer`；`vendor/zcode-startplan/lib/assemble.js` 仅从 `ctx.std.timer` 读取 `interval`，注册每小时清理与 60 秒自动领取心跳；mock/e2e/smoke 不再提供旧 `ctx.timer` |
| 请求归属契约 | 对照本机 `@deepseek-ai/dsh-llm/src/index.ts` 的 `LlmAdapter` 注释与 `attribution.ts` 的 `userAgent()` / `attributionHeaders()`：保留 ZCode 官方 UA，仅推理请求追加 `composeUserAgent()` 得到的宿主令牌；AutoClaw 经既有 `withAttribution()` 包装推理头。两个归属辅助在 Electron asar 运行时中实测解析到活动安装的 `deepseek-harness/0.4.0-rc.1`，并优先使用 `DSH_INSTALL_DIR`；独立环境缺可选 peer 时降级保留客户端 UA |
| `npm run verify` | 退出码 `0`；语法、生成物一致性及整合工程 **81/81 通过** |
| `npm run test:upstream:zcode` | 退出码 `0`；**381/381 通过**（含 `std:timer` 注入、旧 `ctx.timer` 不存在时定时器清理和自动领取仍安装，以及归属头行为） |
| 构建与打包 | `npm pack --pack-destination dist` 的 `prepack` 重建并检查通过，产物 `dist/dsh-connect-suite-1.6.1.tgz`；最终大小与 SHA-256 见 Release 资产 |

**未验收与边界：**状态读取证明整合入口和新宿主装配可用，但本次没有在桌面界面逐项点击、发送新的真实模型推理、等待一个完整定时周期或执行新的 Start Plan 领取；归属覆盖活动宿主 peer 解析实测和请求构造/mock wire 验证，未读取或输出任何凭据。宿主 0.4 移除了旧 Timer 属性，因此 1.6.1 最低要求新 `std:timer` 契约，旧版 DSH 请继续使用 1.6.0。安装或更新后需完全重启宿主，而不仅是刷新页面。

## v1.6.0（2026-12-27）

本次在 **ZCode Plan** 页增加三个真正接入的偏好：DSH 默认模型（设为默认 / 恢复 DSH 内置默认）、默认推理等级（自动 / 低 / 高 / 最高）和回答详略（跟随模型 / 简洁 / 均衡 / 详细）。不动 Start Plan 免费账号池、AutoClaw 配置或其它供应商模型目录；未照搬无法真实控制的输入区选项。

| 检查 | 实际结果 |
| --- | --- |
| 客户端生成物 | `npm run verify` 中的生成物检查通过，`client.js is up to date (319378 bytes)` |
| `npm run verify` | 退出码 `0`；语法、生成物一致性及整合工程 **81/81 通过**（上次 v1.5.8 为 65/65）。新增 16 项覆盖偏好读取/保存/损坏回退/读写隔离/会话鉴权，默认模型写回与恢复及失败路径，默认推理的 auto/能力检查/显式优先，回答详略进入真实 system，以及 `ZcodePlanPreferencesSection` 的渲染、禁用、错误与保存行为 |
| `npm run test:upstream:zcode` | 退出码 `0`；ZCode 上游离线回归 **379/379 通过**。上游 Start Plan 账号池与既有面板行为没有回归 |
| 源码核对 | 控制器按本机 DSH `0.3.0` 接口源码建模：`llm.defaultModel` 的 `currentSelection` / `saveSelection`，配置编辑器的读取/移除覆盖，适配器的 `defaultReasoningLevel` 与调用时显式 `reasoningEffort` 的优先级，以及 `llm/models-updated` 刷新通知；没有修改宿主安装目录或全局其它供应商的配置 |
| 离线界面预览 | 将生成 `client.js` 中的实际 `ZcodePlanPreferencesSection` 与整合 CSS 用 React 元素改写为静态 HTML，在离线 Chromium 以 760px 宽截图（760×640）。确认标题、默认模型状态与按钮、两组分段控件、保存按钮均可读，无横向溢出；详见本轮交付的预览图。**这是静态组件+近似宿主主题变量的截图，不是桌面窗口点击验收** |
| 构建与打包 | 完成文档后运行 `npm pack --pack-destination dist`（`prepack` 自动重建并检查）；发布资产为 `dist/dsh-connect-suite-1.6.0.tgz`，实际大小与 SHA-256 以 Release 资产/交付说明为准 |

**未验收与边界：**本版本未在重启后的桌面 DSH 中实际点击这些控件、改写真实用户默认模型、切换档位或发送采用新偏好的模型推理请求。没有新的真实上游额度/模型调用；没有在本机官方接口上实测“回答详略”是否被上游直接支持，因此明确实现为只在 ZCode Plan system 追加可被用户明确要求覆盖的文字提示，**不是原生 `verbosity` / `max_tokens` 参数**。默认模型重置只清理本插件管理的覆盖并验证继承，不伪造恢复一个可能属于其它插件的旧快照。标准/高速切换、输入框模型菜单开关、输入栏速度显示、输入预测 Beta、推理摘要档位与原生输出详略等截图控件不属于本次新增能力。磁盘版本已是 `1.6.0`；运行中的桌面 DSH 必须完全重启或重新加载插件，刷新页面或更新磁盘链接不能替代进程重载。

## v1.5.8（2026-12-27）

本次修复 ZCode Start Plan 登录后付费账号整卡被隐藏的问题，并精简设置页无用管理入口。目标是：付费账号仍可见为已登录成员，但不把订阅额度混入赠送 Start Plan；不改变后端可用性与凭据处理。

| 检查 | 实际结果 |
| --- | --- |
| `npm run build:client` | 退出码 `0`；由 vendor AutoClaw 与 ZCode Start Plan 客户端重建根 `client.js`，299991 字节 |
| `npm run verify` | 退出码 `0`；`node --check`、根客户端生成物一致性检查通过，整合工程 **65/65 通过** |
| 专项组件渲染 | `node --test --test-isolation=none vendor/zcode-startplan/tests/client-panel.test.mjs`：**60/60 通过**。OtherPlanAccountCard 在账号为付费时显示昵称/序号/渠道/成员说明，不渲染订阅额度、`role=progressbar` 或输入开关；第一次点击只请求确认，确认后才调用 onRemove 一次；Panel 源码确认从过滤前 `giftAccounts` 与过滤后 `accounts` 取差额、保留活动领取使用 `claimAccounts`、仅在确认完整池为空时显示空池提示 |
| `npm run test:upstream:zcode` | 退出码 `0`；**379/379 通过**（含新成员卡行为与 Panel 生成物回归） |
| 根整合回归 | 新增用例验证生成的 `client.js` 含 `OtherPlanAccountCard` 与差额渲染、说明文案与删除回调；Panel 不再调用 `OpenAiGatewaySection` / `DistributionKeysSection`，已移除分发 key state、`/openai-gateway` 状态合并与 `/distribution-keys` 的初始读取。底层这两个通用组件的定义仍留在 vendor 客户端中（不挂载就不会请求），后端接口亦保留；付费额度/赠送额度隔离、真实付费通道适配与既有三页签/隔离加载等回归继续通过 |
| 构建与打包 | `npm pack` 生成 `dist/dsh-connect-suite-1.5.8.tgz`；`prepack` 的构建与检查通过 |

**未验收与边界：**此版本只运行了离线源码、生成物和组件渲染测试，**没有**在重启后的桌面 DSH 窗口里实际点击登录、查看成员卡或检查布局，也没有进行新的真实额度/模型请求；用户截图的线上登录结果来自 1.5.7 环境。现有桌面 DSH 必须完全重启/重新加载插件后才加载 1.5.8，磁盘链接更新或刷新网页不等同于桌面已验收。隐藏的只是 OpenAI 兼容网关/推理端点/API Keys 管理 UI 及面板自动请求，相关后端路由、组件和配置兼容未删除；不主动更改已启用网关配置。

## v1.5.7（2026-12-27）

本次修复 ZCode Plan 对真实 DSH 对话/工具历史的转换与失败诊断。修复不改变 Start Plan 免费账号池规则或桌面 DSH 本身。

| 检查 | 实际结果 |
| --- | --- |
| `npm run verify` | 退出码 `0`；语法检查、根 `client.js` 生成物一致性和整合工程 **64/64 通过** |
| `npm run test:upstream:zcode` | 退出码 `0`；**378/378 通过** |
| 真实消息协议转换 | `tests/zcode-plan-wire.test.mjs` 的 5 项新增回归覆盖顶层 system、assistant `tool-call`、真实 `role: tool` / 旧工具结果块、提示排在结果后、丢失结果补明确错误、孤立/重复结果移除、无 Start Plan CLI 提示、图片附着与缺失占位、错误码/提示分类。provider 新增真实形状的工具历史、流内 1261 与 1261 脱敏回归；既有 400/413/429/502 单次重试、账号切换及不重放规则保持通过 |
| 真实付费通道小额 smoke | 经本机付费 `GLM-5.3-Flash` 发送 system + assistant `lookup_token` 调用 + `role: tool` 内容 `PAID_WIRE_OK_7319` + 后续 user 请求，限制 `maxTokens: 1024`、低推理强度。返回 `finish.kind = stop`，usage `inputTokens: 234`、`outputTokens: 11`，耗时约 1.56 秒，回复准确包含该值。探测脚本仅在本机临时目录，不进入仓库，不输出凭据 |
| 真实历史重放诊断 | 将本机历史中一个自然的末轮（19 条消息、88 个工具，约 182 KB）转换后重放给官方付费端点，HTTP 200。对照：更大历史（14.95 MB 请求体）官方返回 HTTP 400、业务码 `1261`；新适配器映射为 `CONTEXT_WINDOW_EXCEEDED` 且不回显上游详情。该诊断**不证明**旧超大桌面会话已可用，也未自动压缩或删除历史 |
| 网络与流 | TypeError 发生在尚未输出前会尝试下一个候选付费账号，不泄露原始网络报错；已输出后断流仍终止且不自动重放；流内 1261 同样脱敏映射标准上下文超限。上行包中不包含诊断脚本 |
| 构建与打包 | `npm run build:client` / `npm run check` 通过；`npm pack` 生成 `dist/dsh-connect-suite-1.5.7.tgz`，`prepack` 构建和检查通过 |

**未验收与边界：**以上真实调用验证了适配器与官方付费接口的协议兼容，不是重启后的桌面窗口里手动续跑整段旧会话；非常长的上下文仍由官方拒绝，需要新开会话或减少上下文。没有验证 Z.AI 国际站真实付费账号；其兼容路径沿用既有契约与 mock 回归。运行中的桌面 DSH 需重启或重载后才加载 1.5.7；只重启 Web 页面不能替换宿主持有的旧模块。

## v1.5.6（2026-12-27）

本次修复保存 ZCode Plan 模型后模型目录不即时更新的问题，在 Start Plan 页为官方赠送 Start Plan 增加独立的活动抓取与领取模块，并加固付费模型调用的错误处理与流式生命周期。

| 检查 | 实际结果 |
| --- | --- |
| `npm run verify` | 退出码 `0`；语法检查、根 `client.js` 生成物一致性和整合工程 **55/55 通过** |
| `npm run test:upstream:zcode` | 退出码 `0`；**378/378 通过** |
| 模型目录即时刷新 | 新增整合 host 回归：经真实 `/api/zcode-plan/models` 保存路由选中付费模型后，观察 `llm/models-updated` 事件携带 `zcode-plan`，并且 `registerAdapter` 返回句柄的 `replace` 收到该 provider 路由；不再依赖不存在的私有方法 |
| 官方赠送 Start Plan 领取模块 | 新增 Stateful 客户端渲染回归：点击“领取”展开后可见“官方赠送 Start Plan · 活动抓取与领取”及官方 marketing/touch 说明；当账号被 `/paid-accounts` 过滤时仍保留完整账号池、显示“付费套餐账号”标记并继续传入领取组件；源码与生成物一致性通过 |
| 付费调用错误与流式 | 定向适配器回归覆盖 HTTP 400/413/429/403 的本地化提示与脱敏、无 `retry-after` 的 502 在同账号重试一次、流内 `rate_limit_error` 映射为 `RATE_LIMIT` 且不泄露上游正文、相邻用户批中 `tool_result` 排到最后一条 reminder 之前；空选择隐藏 provider、未输出前切换下个账号、开始输出后不自动重放工具调用由适配器实现与回归覆盖 |
| 构建与打包 | `npm run build:client` 成功；根 `client.js` 重新生成（296672 bytes）；`npm pack` 生成 `dist/dsh-connect-suite-1.5.6.tgz`，`prepack` 构建和检查通过 |

**未验收与边界：**没有实际点击领取任何活动（会消耗账号资格与设备 captcha），也没有在重启后的桌面 DSH 中人工验收“保存即刷新”。领取模块的探测/领取仍由现有受认证管理路由执行，用户开启自动领取或手动点击才会继续真实请求；付费账号只在领取模块保留完整池可见，不会被加入 Start Plan 的免费余额、额度或选号。加载更新后的插件代码仍需先重启或重载一次桌面 DSH。

## v1.5.5（2026-12-27）

本次将 ZCode Plan 从状态与模型选择页升级为真正可用的独立付费模型供应商 `zcode-plan`。它继续与官方赠送额度的 ZCode Start Plan 分开管理。

| 检查 | 实际结果 |
| --- | --- |
| `npm run verify` | 退出码 `0`；语法、根客户端生成物一致性通过；整合工程 **50/50 通过** |
| `npm run test:upstream:zcode` | 退出码 `0`；**376/376 通过** |
| 新增适配器自动测试 | **18/18 通过**（本次聚焦的 provider/integration/client 三个文件合计）；覆盖项目与 `apiKey` 标识选择、业务凭据换项目令牌、官方 Anthropic 兼容 SSE、不发送 Start Plan JWT、无选择隐藏 provider、401/403 与 400 的脱敏失败、2 个 provider 契约方法及图片投影 |
| 真实本机付费调用 | 使用本机账号池中已归入付费的 BigModel 账号运行 `D:/Deepseek/tmp/probe-paid-adapter.mjs`；先经官方客户信息、项目、API Key 与 `access_tokens` 接口换取项目令牌，再请求 `https://open.bigmodel.cn/api/anthropic/v1/messages`，模型 `GLM-5.4`；事件包含 `text-delta`、`usage`，`finish` 为 `{"kind":"stop"}`，返回文本「可用」。同一次真实解析确认列表条目的 `apiKey` 才是 `access_tokens` 的 URL 标识，测试 mock 已按真实形状更新。 |
| 界面与宿主契约 | ZCode Plan 提示保存后在 DSH 模型选择器使用；providerInfo 返回 `{id,name}`，提供注册时必需 `providerRetryPolicy`，`imageRequestTarget` 对空图片安全；`npm run build:client` 重新生成根 `client.js`（295419 bytes） |
| `npm pack` | 生成 `dist/dsh-connect-suite-1.5.5.tgz`，`prepack` 构建与检查通过；包内包含新适配器源码、适配器测试与更新后的根 `client.js` |

**未验收与边界：**真实本机探测验证了付费通道的凭据交换、SSE 与文本输出，但没有在**重启后的桌面 DSH 窗口**里手动点击模型选择器完成一次界面端到端请求；桌面端需重启/重载加载 1.5.5 后按说明操作。适配器为社区独立实现，不读取官方 `credentials.json`、不保证所有模型参数或官方权益都受支持；真实推理会使用付费套餐额度，不消耗 Start Plan 赠送额度。未验证 Z.AI 的真实账号通道（由离线 mock 覆盖）；探测脚本仅在本机临时目录，不进入 Git 仓库或发布包。

## v1.5.4（2026-12-27）

本次只调整 AutoClaw 积分卡的视觉与布局，并同步优化输入区积分弹窗；不改动积分数据、模型推理、账号或额度逻辑。

| 检查 | 实际结果 |
| --- | --- |
| `node --check vendor/autoclaw/client.js`、`npm run build:client` | 通过；根 `client.js` 重新生成且与两侧 vendored 客户端一致 |
| AutoClaw 离线回归（`unit`、`login`、`startup-session`、`client-render`、`client-contract`） | **87/87 通过**；新增积分卡摘要、明细行、无旧四列网格及 `dt/dd` 缩进清理断言 |
| `npm run verify` | 退出码 `0`；整合工程 **45/45 通过** |
| 真实组件 CSS 静态预览 | Chrome 无头渲染 523px 宽的积分设置卡与积分弹窗，确认更新时间胶囊、32px 主余额数字、订阅状态胶囊、明细行左右对齐与底部边界正常 |
| `npm pack` | 生成 `dist/dsh-connect-suite-1.5.4.tgz`，`prepack` 构建与检查通过 |

**未验收与边界：**静态预览使用本机 Chrome 与按宿主变量取的深色主题值，不是运行中 DSH 的真实组件挂载截图；没有进行真实模型推理或付费测速。运行中的桌面 DSH 需要重启/重载插件后才会加载此版本。中文/英文语言资源、内嵌字典与翻译占位符一致性由 `client-contract` 回归验证。

## v1.5.3（2026-12-27）

本次修复 AutoClaw 桌面端本机账号自动续期：官方 2.9 刷新网关返回 `access_token`/`refresh_token`，并需要稳定的设备标识。

| 检查 | 实际结果 |
| --- | --- |
| AutoClaw 离线回归（`unit.test.mjs`、`login.test.mjs`、`startup-session.test.mjs`） | **51/51 通过**；覆盖 `access_token` 刷新响应轮换、设备标识读取与启动会话持久化 |
| `npm run verify` | 退出码 `0`；整合工程 **45/45 通过** |
| 真实本机 AutoClaw 刷新 | 使用本机已登录官方账号成功刷新；面板运行时快照 `hasCredential=true`、`expired=false`；刷新态写入插件自有会话文件，未修改官方凭据 |
| 模拟重启复用 | 新建运行时重新扫描本机官方旧令牌，合并到已保存的新会话；刷新调用次数为 `0`，有效期保持新值 |
| `npm pack` | 生成 `dist/dsh-connect-suite-1.5.3.tgz`，`prepack` 构建与检查通过 |

**未验收与边界：**真实刷新只针对本机测试时的 AutoClaw 2.9 账号完成一次，不代表所有桌面版本或刷新网关行为；未在桌面 DSH 窗口内完成交互点击、真实模型推理或付费测速。运行中的 DSH 需要卸载旧模块并重启/重载插件后才会加载修复。测试输出不包含访问令牌或刷新令牌。

## v1.5.2（2026-12-27）

本次精简 ZCode Plan 页面底部，移除用户不需要的状态缓存凭据提示及“与 ZCode Start Plan 的区别”说明块。

| 检查 | 实际结果 |
| --- | --- |
| `npm run build:client` | 通过；根 `client.js` 已重新生成，289359 bytes |
| `npm run verify` | 退出码 `0`；整合工程 **45/45 通过**（断言底部说明不存在，付费账号/进度条/模型选择测试仍通过） |
| `npm pack` | 生成 `dist/dsh-connect-suite-1.5.2.tgz`，`prepack` 构建与检查通过 |

**未验收与边界：**版本差异由客户端组件渲染测试验证；运行中的 DSH 需重载或重启后使用新模块。其余功能与边界同 v1.5.1。

## v1.5.1（2026-12-27）

本次为 ZCode Plan 付费账号的每个额度窗口增加剩余比例进度条。

| 检查 | 实际结果 |
| --- | --- |
| `npm run build:client` | 通过；根 `client.js` 已重新生成，包含 `.dcs-plan-progress` 轨道/填充与可访问 `progressbar` |
| `npm run verify` | 退出码 `0`；整合工程 **45/45 通过**（新增进度条百分比派生、未知值保守处理测试） |
| 用户界面实机前提 | v1.5.0 重启后用户截图确认 ZCode Plan 已显示付费账号及实时额度；v1.5.1 需要在重载/重启后查看进度条 |
| `npm pack` | 生成 `dist/dsh-connect-suite-1.5.1.tgz`，`prepack` 构建与检查通过 |

**未验收与边界：**进度条只在组件渲染测试与构建产物中验证，未在运行中的新版本 DSH 窗口内截图验收。优先使用官方 `remainingPercent`；缺失时依次尝试 `remaining/usage`、`100 - percentage`、`100 - currentValue/usage`；所有字段缺失时显示空轨道与“剩余比例未知”，不推断额度。其余版本边界同 v1.5.0。

## v1.5.0（2026-12-27）

本次修复付费 Coding Plan 账号误显示在 ZCode Start Plan 的问题，并在 ZCode Plan 页增加真实账号额度和公开付费模型候选选择。

| 检查 | 实际结果 |
| --- | --- |
| `npm run check` / `npm run build:client` | 通过；根 `client.js` 已重建并包含付费账号归类和候选选择 UI |
| `npm run verify` | 退出码 `0`；整合工程 **44/44 通过** |
| `npm run test:upstream:zcode` | 更新旧路由计数断言后 **376/376 通过**（新增付费账号分类与 `/paid-accounts` 用例） |
| 真实本机只读探测 | 本机账号池 1 个 BigModel 账号被归类为付费；5 小时剩余 2000/2000，周剩余 7859/10000；响应无凭据字段 |
| 官方公开模型目录 | 实际请求成功：revision 52，5 个候选模型（GLM-5.4、GLM-5.3、GLM-5.3-Flash、GLM-5.2、GLM-5-Turbo），每个包含 bigmodel/zai 的 individual/team 模式 |
| `npm pack` | 生成 `dist/dsh-connect-suite-1.5.0.tgz`，`prepack` 构建与检查通过，内容包含新路由/UI/测试 |

**未验收与边界：**付费账号归类依据额度响应中的 `CREDIT_LIMIT` 类型和 5 小时/每周窗口，只影响面板展示，不修改账号池数据。模型候选只保存于插件自己的选择文件，**没有注册付费模型供应商，也没有写入 DSH 模型选择器或发起付费推理**；实际接入仍需后续合法客户端/CLI 桥接。未在运行中的桌面 DSH 手动点击验证新页面；更新后需重载/重启宿主加载新模块。

## v1.4.0（2026-12-27）

本次将 Zcodivity 扩展为 **AutoClaw / ZCode Plan / ZCode Start Plan** 三个页签：新增的 ZCode Plan 是官方**付费** Coding Plan 的只读本机状态页，ZCode Start Plan 仍是官方**赠送**额度账号池，并隔离两者余额。

| 检查 | 实际结果 |
| --- | --- |
| `npm run build:client` | 退出码 `0`；根 `client.js` 重新生成并包含 ZCode Plan 只读页与三页签导航 |
| `npm run verify` | 退出码 `0`；语法/生成物一致性通过，整合工程 **38/38 通过** |
| `npm run test:upstream:zcode` | 退出码 `0`；ZCode 离线套件 **374/374 通过** |
| 本机官方 ZCode 状态缓存只读探测 | `ok:true, available:true`；BigModel Coding Plan（智谱）`available`，Z.AI Coding Plan（国际站）`coding_plan_not_authenticated`；未修改官方文件 |
| `npm pack` | `dist/dsh-connect-suite-1.4.0.tgz` 已生成，`prepack` 构建与检查通过，发布内容含 ZCode Plan 模块与测试 |

覆盖范围：设置壳三页签（ARIA、键盘、懒加载、错误隔离与清理）、ZCode Plan 状态投影白名单/不可用与未知原因/缓存缺失与畸形处理、GET-only 与宿主会话认证、宿主路由注册及释放隔离；Start Plan 余额对 Start Plan 与显式付费 Coding Plan 的分流（检测到两类时赠额汇总不含付费套餐，付费套餐的待生效权益不混入赠送 pending），以及没有类型信息的旧响应兼容。新增测试锁定付费套餐不可被误呈为赠送实际用量/资格。

**未验收的部分：**ZCode Plan 当前是官方本机 `coding-plan-cache.json` 的**只读状态展示**，不会发起付费模型推理，也不验证官方付费套餐余额；该缓存不等于实时权益。没有在运行中的桌面 DSH 里手动点击验证新页签渲染；源码仓库已更新后需重载/重启宿主，单刷新页面不足以卸载旧 Host 模块。请重载后在 Zcodivity 设置中确认三个页签及真实状态提示。

## v1.3.2（2026-12-27）

本次修复 AutoClaw 需手动刷新才恢复账号的问题，并补齐 ZCode Start Plan 的真实用量/到期展示及 5 小时重置字段缺省提示。

| 检查 | 实际结果 |
| --- | --- |
| `npm run build:client` | 退出码 `0`；根 `client.js` 重新生成（263264 bytes） |
| `npm run verify` | 退出码 `0`；语法/生成物一致性通过，整合工程 **33/33 通过** |
| `npm run test:upstream:zcode` | 退出码 `0`；ZCode 离线套件 **374/374 通过** |
| AutoClaw 启动自动发现/桌面续期定向测试 | `startup-session.test.mjs` **2/2 通过** |
| AutoClaw vendor 全量 | 241/248；7 项为修改前即存在的旧快照/抽取环境失败，本次未触碰相关模块，新增用例全通过 |

覆盖范围：Host 启动后自动强制扫描本地登录态、每 60 秒周期检查、异常不阻塞启动、清理定时器；桌面端派生的刷新令牌与来源指纹持久化、重启复用且不重复刷新、官方更新凭据时让位。ZCode 实际 Start Plan 从官方余额套餐/额度桶提取真实用量与到期、无自身到期时继承套餐到期、资格预览/实际用量空态与领取失败时的信息保留；对缺少 `nextResetTime` 的窗口显示“官方未返回此窗口的重置时间”。

**未在线验收的部分：**所有结果为本地离线回归。没有在运行中的 DSH 桌面窗口里重载 1.3.2 后使用真实 AutoClaw 桌面登录态确认启动即恢复，也没有用真实 ZCode 账号重新领取 Start Plan 确认上游余额回流；实际 5 小时重置字段是否下发取决于官方账号响应，客户端不会伪造。请安装后重开设置页/重载插件按真实账号验收。

## v1.3.1（2026-12-26）

本次修复 DSH 0.3.0 图片请求目标契约升级导致的 `INVALID_ATTACHMENT_REF`。

| 检查 | 实际结果 |
| --- | --- |
| 图片契约定向回归 | AutoClaw/ZCode 适配器、消息协议、附件解析 **101/101 通过** |
| `npm run verify` | 退出码 `0`；语法/生成物一致性通过，整合工程 **33/33 通过** |
| `npm run test:upstream:zcode` | 退出码 `0`；ZCode 离线套件 **371/371 通过** |
| DSH 源码对照 | 提取的 `0.3.0-rc.5` `LlmAdapter.imageRequestTarget` 返回 `{ width, height, maxImageBytes, imageTargetBytes }`；附件层 `validateTarget` 要求两个字节字段为正整数且首选预算不超过硬上限，不再读取 `maxBytes` |

覆盖范围：AutoClaw 显式/默认图片目标、ZCode 原生/PiAi 与 Anthropic 图片解析均传递新字段，保留不缩放语义。真实 DSH 会话发图仍需在加载 1.3.1 的桌面实例中确认；未把离线契约测试表述为已在线发送图片。

## v1.3.0（2026-12-26）

本次新增 AutoClaw 每日自动签到、手动签到、账号签到状态与开关，并携带此前未发布的偏好降级持久化和登录态临期续期修复。

| 检查 | 实际结果 |
| --- | --- |
| `npm run build:client` | 退出码 `0`；重新生成根 `client.js` 并包含 AutoClaw 手动签到与开关界面 |
| `npm run verify` | 退出码 `0`；语法/生成物一致性通过，整合工程 **33/33 通过** |
| `npm run test:upstream:zcode` | 退出码 `0`；ZCode 离线套件 **371/371 通过** |
| AutoClaw 上游客户端回归 | `client-contract.test.mjs` + `login.test.mjs` **39/39 通过** |
| 真实签到卡只读核验 | 本机已登录账号返回今日已签 600 积分、连签 2 天；运行时的 `checkin` 动作返回 `status: claimed` 且不重复领取 |

覆盖范围：官方卡状态解析、领取请求头/请求体与 `650304` 幂等处理、`not_eligible` 失败分类、多账号自动签到与同日缓存、跨天状态键、管理路由和客户端接口约定。实际领取写路径由离线模拟协议测试覆盖；为不消耗用户上游权益，本轮仅对真实账号执行只读签到卡与已签状态查询。

## v1.2.4 与偏好/续期修复（2026-12-26）

本次修复 AutoClaw「登录账号」空白页（条件 return 后调用 Hook），补齐面板登录/退出路由与多账号持久化；后续补强偏好降级保存、写入失败提示和登录态临期续期。

| 检查 | 实际结果 |
| --- | --- |
| `npm run build:client` | 退出码 `0`；生成 `client.js`（`257861` 字节） |
| `npm run verify` | 退出码 `0`；构建/语法与生成物一致性通过，整合工程 **29/29 通过** |
| `npm run test:upstream:zcode` | 退出码 `0`；ZCode 离线套件 **371/371 通过** |
| AutoClaw 上游客户端回归 | `vendor/autoclaw/tests/client-contract.test.mjs` + `login.test.mjs` **39/39 通过**（不包含历史失修的上游运行时测试） |

覆盖范围：登录面板不再因 Hook 调用顺序崩溃；面板登录/退出管理路由完整；多账号独立保存且不写回桌面端文件；DSH 偏好写入失败时会话文件兜底并在下次保存补写，外部明确修改仍优先；带刷新令牌的临期登录账号合并续期、轮换凭据，续期拒绝进入缓存而不再反复轮询。桌面端仍需刷新客户端或重启宿主以加载新 bundle；本轮未连接真实 AutoClaw 账号执行在线续期或桌面 UI 点击验收。

## v1.2.2 增量验证（2026-12-26）

本次仅将整合包的可见名称从“连接套件 / Connect Suite”改为 **Zcodivity**，不改变包名、fiber、设置分区 id、路由或供应商 id。

| 检查 | 实际结果 |
| --- | --- |
| `npm run verify` | 退出码 `0`；构建/语法检查通过，根工程 **22/22 通过**；新增中英文 label、title、tabsLabel 均为 Zcodivity 品牌名的断言 |
| `npm run test:upstream:zcode` | 退出码 `0`；ZCode 离线套件 **370/370 通过** |
| 发布包检查 | `npm pack --pack-destination dist` 生成 `dsh-connect-suite-1.2.2.tgz`，`prepack` 构建/检查通过 |

品牌改动覆盖生成客户端中的双语设置入口、`package.json` 的 DSH 显示名、根 locale 标题、配置 schema 描述、图标 `aria-label` 和当前使用文档。自动测试覆盖界面与生成物；桌面端仍需重启宿主以重新加载 bundle。

## v1.2.1 增量验证（2026-12-26）

本次修复两个实际运行问题：合并面板内残留 ZCode 独立侧栏入口，以及新版 DSH 不再注入旧 `connection` 服务导致 AutoClaw 管理接口异常。

| 检查 | 实际结果 |
| --- | --- |
| `npm run build:client` | 退出码 `0`；生成 `client.js`（`253772` 字节），ZCode 面板以 `{ registerSidebar: false }` 挂入统一页签 |
| `npm run check` | 退出码 `0`；生成物一致性与语法检查通过 |
| `npm test` | 退出码 `0`；根工程 **22/22 通过** |
| `npm run test:upstream:zcode` | 退出码 `0`；ZCode 离线套件 **370/370 通过** |
| AutoClaw 客户端契约 | `vendor/autoclaw/tests/client-contract.test.mjs` **19/19 通过**（不含历史失修的上游运行时测试） |
| 发布包检查 | `npm pack --pack-destination dist` 生成 `dsh-connect-suite-1.2.1.tgz`，`prepack` 构建/检查通过 |

覆盖的行为与边界：

- 合并客户端不再注册 ZCode 的 `main` / `sidebar.panellist` 独立入口；单独使用 vendor 默认参数仍保留原入口。统一“连接套件”页签与懒加载行为不变。
- AutoClaw 的 `/api/autoclaw` 注册为 `auth: 'required'`；测试确认不注入旧 `connection` 服务、读取 `status` 返回有效快照字段、`refresh` GET 仍被拒绝。真实部署中的身份认证由 DSH WebServer 在进入 handler 前执行，不依赖插件读取旧连接对象。
- 以上为自动化与离线验证；本机桌面端更新后仍需重新加载插件并重启 DSH 才能运行新 bundle，未由本记录声称已完成在线账号验证。

## v1.2.0 增量验证（2026-12-26）

本次改动只涉及客户端整合：将 AutoClaw 与 ZCode Start Plan 收进一个设置入口，不修改 Host 配置、供应商、账号池或上游协议。

| 检查 | 实际结果 |
| --- | --- |
| `npm run check` | 退出码 `0`；`client.js is up to date (253433 bytes)`；新增壳脚本与生成物一致性检查通过 |
| `npm test` | 退出码 `0`；根工程 **20/20 通过**（新增一个设置入口、懒加载、切换保留面板、键盘导航与释放测试） |
| `npm run test:upstream:zcode` | 退出码 `0`；ZCode 离线套件 **370/370 通过** |
| 发布包检查 | `npm pack --pack-destination dist` 生成 `dsh-connect-suite-1.2.0.tgz`，`prepack` 构建/检查通过 |

覆盖的行为与边界：

- 根客户端只注册一个 `settings.section` 与一个 `settings.section.icon`，初始仅挂载 AutoClaw；切到 ZCode 页签后才挂载账号池，此后来回切换两块面板都保持挂载，只用 `hidden` 控制显示。
- 壳检查页签的 `role="tab"`、`aria-selected`、`aria-controls`、`aria-labelledby` 与左右方向键切换；释放时设置分区、图标、词典与两半面板资源都清理干净。
- 该验证为离线组件/生成物测试；如在正在运行的桌面 DSH 中验收，需要刷新或重启以加载新客户端 bundle。

## v1.1.0 增量验证（2026-12-26）

本次改动的范围：ZCode 账号面板的 5 小时/每周实时额度、主动重置只读状态、Start Plan 体验套餐预览，以及对应测试与文档。AutoClaw 行为未改。

| 检查 | 实际结果 |
| --- | --- |
| `npm run verify` | 退出码 `0`；`client.js is up to date (241675 bytes)`；根工程测试 **19/19 通过** |
| `npm run test:upstream:zcode` | 退出码 `0`；ZCode 离线套件 **370/370 通过**（原 346 项 + 本次 24 项） |
| 新增后端协议用例 | `vendor/zcode-startplan/tests/usage-quota.test.mjs`：11/11 通过 |
| 新增/扩展组件用例 | `vendor/zcode-startplan/tests/client-panel.test.mjs`：新增 12 项，全文件 55/55 通过 |
| 路由/预览透传回归 | `claim-routes.test.mjs` 17/17 通过；`e2e.test.mjs` 中路由数断言由 18 更新为 19，并确认注册 `/usage` |
| 发布包检查 | `npm pack --pack-destination dist` 成功生成 `dsh-connect-suite-1.1.0.tgz`（160 个文件，解包后约 2.4 MB）；文件列表不含 `.git`、`node_modules`、`dist`、数据库、日志或归档；未对 1.1.0 重新做隔离 profile 安装 |

覆盖的行为与边界：

- 额度响应中 `percentage` 是已用占比，归一化后换算出 `remainingPercent`；还验证了秒/毫秒 `nextResetTime`、字符串数字、缺失/null 字段、业务码与超时错误。
- 主动重置查询只发 `GET .../reset/status`，验证双凭据请求头、snake_case/camelCase 响应归一、过期时间排序与过期机会不显示，以及缺 `bigmodel_access_token` 时仅重置区降级。
- Start Plan 预览从 `client/configs.startPlanPreview` 提取并过滤字段，明确区分“没有预览”和“请求失败”；`/claimable` 在活动探测失败时也尽量返回预览，原有赠送活动领取流程不变。
- 面板为每个账号独立请求 `/usage`，新的实时额度条使用独立 CSS 类，不改变原有余额桶条的数量与语义。

**未完成的验收：**以上协议/路由/组件均以官方 ZCode 4.2.1 客户端代码的响应形状和本地模拟上游验证，**没有连接真实已登录 ZCode 账号在线请求额度或重置状态**，也没有在本轮验证运行中 DSH 桌面窗口里的真实渲染、主动重置后端动态行为、Start Plan 的实际领取或模型使用。这些依赖真实账号、上游投放与运行中宿主，请安装后按面板实际返回值验收。

---

# v1.0.0 合并交付记录（历史）

验证日期：2026-12-25（Asia/Shanghai）。以下保留当时合并版本的**实际验收记录与原检查项**；其中的版本号、测试数量和生成物字节数均为历史值，不代表 v1.1.0 当前状态，也未在本轮全部重新执行。

## 环境

| 项 | 实际值 |
| --- | --- |
| 操作系统 | Windows；本机工作目录（文档中不记录个人绝对路径） |
| Node.js | `v26.15.1` |
| npm | `12.2.3` |
| 目标 DSH | `0.3.0-rc.5`（从桌面安装包提取的 runtime 副本用于配置/加载冒烟） |
| 整合包版本 | `1.0.0` |
| 根 `client.js` 生成物 | 226207 字节；由 `npm run check` 对比通过 |

## 已通过

### 1. 整合层检查与离线回归

命令：

```bash
npm run verify
```

结果：退出码 `0`；`node --check` 四份源码通过；`client.js is up to date (226207 bytes)`；`node --test --test-isolation=none tests/*.test.mjs` 报告 **tests 19 / pass 19 / fail 0 / skipped 0**。

| 测试文件 | 覆盖要点 | 结果 |
| --- | --- | --- |
| `tests/config.test.mjs` | 合并 `Config({})` 两子树默认值来自上游；覆盖与列表归一化；旧平铺字段被拒绝并带迁移提示；AutoClaw/ZCode 非法配置被拒绝；原生 schemastery 投影只有 `autoclaw` 为 volatile；Standard Schema 返回 values/issues 而不抛出 | 通过 |
| `tests/volatile.test.mjs` | 稳定引用、实时快照、数据冻结；`volatileEntries` 只识别 `[autoclaw]`；模拟 DSH 差异判断只把 AutoClaw 编辑视为 volatile；模拟 `_commitVolatile` 热路径保留引用并通知监听者 | 通过 |
| `tests/integration.test.mjs` | 根入口 `apply` 同时装载两半；AutoClaw 编辑热生效；AutoClaw 配置持久化只写 `autoclaw` 并保留 `zcode`；清理顺序；AutoClaw 同步启动抛错时错误隔离、ZCode 仍运行并正确释放 | 通过 |
| `tests/client.test.mjs` | 根 `client.js` 由两份 vendor 客户端确定性生成且无漂移；工厂无顶层副作用且只 require React；两个客户端半部贡献页面身份并在释放后清理；ZCode 可选服务存在时路由徽章注册；一个半部抛错时另一个半部仍挂载 | 通过 |
| `tests/autoclaw-tool-output.test.mjs` | `autoclaw_manage` 的原始工具结果与渲染文本都能通过 DSH 的无损 JSON 契约；固定运行时快照含 `undefined` 的场景防止回归 | 通过 |

这些测试使用本地假宿主/模拟 DSH 行为，不是真实的 DSH 运行时端到端测试。

### 2. ZCode 上游回归

命令：

```bash
npm run test:upstream:zcode
```

结果：退出码 `0`，runner 输出 **`346/346 通过`**。该套件是 ZCode 上游自带的同进程测试；整合层没有修改 vendor 内 ZCode 业务源码。

依赖说明：这套 runner 通过本机 DSH 桌面 profile 的 `node_modules` 解析 `@deepseek-ai/*` 宿主依赖。本机验证通过；在干净 CI 或未初始化桌面 profile 的机器上可能需要先准备宿主环境。

### 3. DSH 宿主的配置投影/volatile 语义兼容

在提取的 DSH `0.3.0-rc.5` runtime 中，用宿主的实际配置投影与 `volatile` 处理逻辑对根 `src/config.js` 的合并 schema 做了检查：

- 合并 schema 的原生 schemastery 形状被宿主接受；
- 配置投影保留 `autoclaw` 子树的 `volatile` 标记，`zcode` 保持普通配置；
- 模拟宿主对 AutoClaw-only 修改走热路径（稳定引用 + 快照通知），对 ZCode 修改按普通配置处理；
- 对应根离线测试中已有同语义断言，但**没有**在正在运行的 DSH 设置页里实际测试保存按钮和重启行为。

### 4. DSH 插件安装与 `--dump-config` 冒烟（隔离 profile）

在独立的 smoke home（不触碰用户的真实 DSH profile）中，用提取的 DSH `0.3.0-rc.5` CLI 以本地目录安装本整合包：

- smoke profile 的 `package.json` 登记依赖为指向本整合仓库的 `link:` 本地目录，`dsh.profile.bundles` 包含 `@deepseek-ai/dsh-base` 与 `dsh-connect-suite`。
- 执行 `dsh --profile smoke --dump-config` 退出码 `0`，合成配置中出现：

  ```yaml
  # == dsh-connect-suite
  - id: connect-suite
    name: dsh-connect-suite
    config: {}
  ```

- 这一步证明的是打包/声明/加载器可以识别并登记根插件；**不等于**已经真正启动桌面 UI 或跑过两套供应商。提取副本缺少 Windows 原生绑定，未完成真实交互式启动。

### 5. 发布包内容检查与实际 `.tgz` 安装冒烟

命令（生成物在 `dist/`，不入库）：

```bash
npm pack --pack-destination dist
tar -tzf dist/dsh-connect-suite-1.0.0.tgz
```

`prepack`（`npm run build:client && npm run check`）通过。tarball 共 158 个文件，包含根运行文件 `package.json`、`index.js`、`client.js`、`src/`、`vendor/`（AutoClaw 48 个文件、ZCode 85 个文件）、`scripts/`、`locale/`、`tests/`、`icon.svg`、`cordis.patch.yml` 与全部根/`docs/` Markdown 文档及 `LICENSE`。不包含根 `node_modules/`、`dist/`、日志、`.git/`、真实 profile、账号数据或上游仓库辅助清单。打包清单另经人工扫描确认无本机路径或真实凭据；测试中的账号/手机号/令牌均为占位 fixture。

随后在**另一个**全新的隔离 DSH home 中，用同一提取的 DSH `0.3.0-rc.5` CLI 执行 `dsh plugin --profile smoketgz add <绝对路径>/dsh-connect-suite-1.0.0.tgz`：pnpm 退出码 `0`，依赖登记为 `file:.../dsh-connect-suite-1.0.0.tgz`，解包出的 `node_modules/dsh-connect-suite/` 含运行文件与四篇 `docs/`；再跑 `dsh --profile smoketgz --dump-config` 退出码 `0`，同样输出 `id: connect-suite`、`name: dsh-connect-suite`、`config: {}`。这验证了实际 Release 形状的 `.tgz` 能被 DSH 安装与配置加载器登记；仍不等于桌面 UI 启动或在线调用验收。

## 已知未通过/未纳入根脚本的检查

- AutoClaw 上游原始测试（`vendor/autoclaw/tests`）未作为根 npm 脚本发布。开发期间直接对原始 vendor 源码树运行得到 **246 项中 239 通过、7 失败**；根因是 (a) 上游测试从 `../index.js` 导入 `Config`，而整合快照刻意移除了该平铺导出，(b) 归因/请求头测试在源码目录解析不到可选的宿主 peer `@deepseek-ai/dsh-llm`。这些失败说明的是“上游原始测试契约与合并适配/裸源码环境不同”，不是根离线测试失败；详见 [UPSTREAM.md](../UPSTREAM.md)。后续若要恢复这项检查，需要测试专用适配或真实宿主依赖环境。
- 根测试 19 项中没有一项连接真实的外部 AutoClaw/ZCode 服务。

## 未在本次环境完成

以下属于需要你在自己的桌面 DSH 中确认的验收项：

1. 在真实运行中的 DSH 桌面端完整渲染合并后的设置页、账号池面板、会话内积分徽章与模型选择器，并实际点击保存。
2. 保存 AutoClaw 设置时确认 ZCode 运行时不重建；保存 ZCode 设置时确认整个整合 fiber 正常重建且两套功能都恢复。
3. 真实 AutoClaw Windows 登录态扫描、令牌过期后重扫、积分刷新、账号自动故障切换与模型测速。
4. 真实 ZCode 设备登录/验证码（`cn`/`intl`）、赠送 plan 领取、账号池分配与模型推理。
5. 可选本地 Anthropic 推理端点/OpenAI 兼容网关在真实端口上的请求（默认关闭，本次未启用）。
6. 直接在 DSH 中通过 `github:Jchase0126/dsh-connect-suite` 从 GitHub URL 安装，以及在 GitHub Releases 页面点击下载附件（本次验证了本地 `npm pack` 产出的 `.tgz` 安装与本地目录 `link:` 登记；GitHub URL 安装和发布页下载未实际执行）。
7. Linux/macOS 真实运行（AutoClaw 本机凭据读取依赖 Windows DPAPI）与 DSH 后续版本兼容性。
8. 上游远程服务的额度、地区限制或风控行为；这些由服务提供方控制，不属于本地回归可保证的范围。

## 如何复现本地检查

```bash
npm run verify
npm run test:upstream:zcode   # 仅在已有本机 DSH 桌面 profile 依赖的环境
mkdir -p dist
npm pack --pack-destination dist
tar -tzf dist/dsh-connect-suite-1.0.0.tgz | head -40
```

更详细的排障见 [TROUBLESHOOTING.md](TROUBLESHOOTING.md)，迭代与发布步骤见 [CONTRIBUTING.md](../CONTRIBUTING.md)。
