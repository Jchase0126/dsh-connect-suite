# 更新日志

本文件记录 `dsh-connect-suite` 整合包的变化。上游各自的变更历史保留在 [vendor/autoclaw/CHANGELOG.md](vendor/autoclaw/CHANGELOG.md) 与 [vendor/zcode-startplan/CHANGELOG.md](vendor/zcode-startplan/CHANGELOG.md)。

## [1.7.3] — 2027-01-01

- **修复 ZCode Plan 的上下文窗口低估。** 已识别的官方付费模型（GLM-5.4、GLM-5.3 等）改用原生 1M 上下文与最高 128K 输出预算，不再统一压到 128K；未知或已移除的模型保留保守回退。Start Plan 原有预算与通道隔离不变。
- **真实接入 DSH 自动压缩。** 在“运行与生态”中新增上下文窗口预算（跟随模型 / 128K / 256K / 512K / 1M），并支持已有自动压缩阈值（默认、85%、70%、50% 或自定义）。窗口只缩小、不超过模型原生上限；阈值按所选预算提前触发 DSH 自身的压缩。保存后即时刷新两个 ZCode 供应商的模型元数据，下一次请求起生效，不改写 DSH 全局配置或其它供应商。
- **原生模型菜单快捷入口。** ZCode Plan / ZCode Start Plan 的模型选项详情中新增“上下文与压缩”，可直接选择窗口、压缩阈值、查看生效预算并返回思考强度；不会接管或伪造 DSH 的思考强度设置。
- 这些设置只控制何时交给 DSH 压缩，不伪造摘要、不修改或删除历史。已经超限的会话仍需先在 DSH 中压缩历史或新开会话；窗口扩大也不保证总 Token/费用消耗降低。无需重启即可保存设置，但更新插件代码后仍需完全重启 DSH。
- 整合工程回归 97/97，ZCode 上游离线回归 389/389。

## [1.7.2] — 2027-01-01

- 新增「运行与生态」设置标签页，仿照 AGY 精选并适配 ZCode 通道的有效能力：支持配置上下文自动压缩阈值（如 `50%`、`80k`、`120000`，留空使用默认）与单次最大输出 Token 上限（`4096`–`128000`），保存后即时刷新模型上下文预算。
- ZCode Plan 与 ZCode Start Plan 均接入动态有效 `contextWindow` / `defaultMaxTokens`、上游 `1261` / `413` 精确识别为 `CONTEXT_WINDOW_EXCEEDED`（不误切号、不盲目重试），以及输出触达 `max_tokens` 上限时的有界自动续写（最多 2 次，跳过工具调用，可在设置中开关）。
- 「运行与生态」同步提供断流自动重连与提前结束核对的独立开关。
- 整合测试 90/90，ZCode 上游回归 389/389。

## [1.7.1] — 2027-01-01

- Start Plan 对有工具历史、只宣布行动就正常停止的部分中文回复追加一次未完成步骤核对，不直接重放命令，可能额外消耗额度。
- 整合测试 85/85，ZCode 测试 389/389。

## [1.7.0] — 2027-01-01

- 官方赠送活动改为蓝白票券，显示活动名、赠送总量、权益名称、领取状态和有效期，活动 ID 移至悬停提示。
- 整合测试 84/84，ZCode 测试 389/389。

## [1.6.9] — 2027-01-01

- Start Plan 原生适配器：异常断流或短暂网络故障后，等待 3、6 秒最多续接两次。沿用原对话与已输出正文，工具调用延迟至完整流结束后交付。可能额外消耗额度。
- 模型栏显示同模型重连状态和等待时间，不重启已正常结束的任务。
- 离线测试 84/84、389/389。

## [1.6.8] — 2027-01-01

- 移除活动区静态体验套餐预览，过滤已结束的活动、到期领取记录及失效用量。保留有效赠送。
- 整合测试 82/82，ZCode 测试 389/389。

## [1.6.7] — 2027-01-01

- 在模型栏账号旁显示赠送额度已用百分比，未知时不虚构比例。
- 单启用账号时优先显示统一入口，保留旧会话路由。关闭统一选号或多账号时保留独立入口。
- 整合测试 82/82，ZCode 测试 388/388。

## [1.6.6] — 2027-01-01

- 付费账号下单独显示官方赠送额度、截止时间、已用与剩余，支持手动刷新及页面可见时每分钟更新。
- 无明确赠送归属的余额不计入；字段缺失显示未知。整合测试 82/82、ZCode 回归 387/387。

## [1.6.5] — 2027-01-01

- 本机验证未就绪时暂停手动及自动领取，保留活动探测，不触发验证冷却。
- 可在官方客户端领取后点击「刷新领取记录」，按活动记录区分已领取和待生效；不根据余额猜测。
- 整合测试 82/82、ZCode 测试 385/385 通过，未实领。

## [1.6.4] — 2027-01-01

- ZCode Plan 独立使用 128,000 上下文预算，输出最多 32,768 token，保留更小的请求值。避免按赠送通道的百万窗口推迟压缩。已超限的旧会话请先压缩或新建会话。
- Start Plan 手动领取进入验证冷却后停止立即重试，显示首次原因及等待时间，不再显示 HTTP undefined。
- 通过整合测试 82 项、ZCode 测试 384 项。未进行真实付费请求或活动领取。

## [1.6.3] — 2026-12-31

### 页签布局

- **AutoClaw 移至最右侧**：Zcodivity 设置页顶部从左到右调整为 **ZCode Plan / ZCode Start Plan / AutoClaw**。只修改 `src/client-shell.js` 的页签展示顺序，不改变三个页签的内容、设置入口、DSH 0.4.0-rc.2 兼容声明或任何供应商的业务逻辑。
- **保留原默认页与懒加载**：首次打开仍默认选中并只挂载 AutoClaw（现在位于最右侧）；ZCode Plan / ZCode Start Plan 仍在首次访问时才加载，访问后保持挂载，切换不丢草稿。ARIA 关联、左右方向键及 Home / End 按新视觉顺序工作，方向键在首尾之间循环。
- **回归与版本元数据**：更新 `tests/client.test.mjs` 的三页签顺序、选中状态、ARIA、点击切换与方向键循环断言；重建根 `client.js`（319438 字节），`package.json` 两处插件元数据版本升至 `1.6.3`。

### 验证

- `npm run verify`：**81/81 通过**，其中三页签壳层回归验证了最右侧 AutoClaw 的初始选中、从最右侧按方向键循环回 ZCode Plan，以及切换后双方面板仍保持挂载。
- `npm run test:upstream:zcode`：**381/381 通过**；本次未修改 ZCode/AutoClaw 上游或付费推理业务代码。
- `npm pack --pack-destination dist`：`prepack` 自动重建并检查通过，产物 `dist/dsh-connect-suite-1.6.3.tgz`；实际大小与 SHA-256 见对应 GitHub Release 资产说明。

**未验收与边界：**本次为客户端壳层布局与离线组件回归，没有在运行中的桌面窗口手动点击新布局；已加载旧版的桌面宿主需完全重启或重新加载插件后才会替换浏览器客户端。仅页签位置变化，付费 ZCode Plan 与赠送 ZCode Start Plan 的隔离、AutoClaw 积分与账号操作均未改变。

## [1.6.2] — 2026-12-31

### DSH 0.4.0-rc.2 兼容

- **更新宿主声明**：`engines.dsh` 与可选 peer `@deepseek-ai/dsh-llm` 的下界升至 `^0.4.0-rc.2`，`package.json` 两处插件元数据版本升至 `1.6.2`。保留 1.6.1 的 `std:timer` / `ctx.std.timer` 定时器接线与推理请求归属逻辑，不修改宿主安装目录，也不放宽到未经核对的版本。
- **核对 rc.2 实际契约**：对照本机桌面版 `@deepseek-ai/dsh-llm@0.4.0-rc.2`，适配器的注册、模型目录刷新、默认模型与归属相关入口保持兼容。rc.2 升级指南列出的 `new-text-file-permissions` 针对经宿主文件服务创建的 POSIX 文本；本插件的非敏感选择/偏好文件直接使用 Node.js 原子写入，凭据写入继续显式限定私有权限，因此无需新增迁移或改写业务逻辑。独立 ZCode 环境保留缺少可选 peer 时仅发送客户端 UA 的已有降级。
- **版本边界**：本版是面向 rc.2 的声明更新与回归发布，不是新功能版本。仍使用 DSH 0.4.0-rc.1 可继续使用 1.6.1；DSH 0.3.x 使用 1.6.0。更新后必须完全重启或重新加载宿主，刷新页面不会替换已加载模块。

### 验证

- `npm run verify`：**81/81 通过**，语法与 `client.js` 生成物一致性检查通过；`npm run test:upstream:zcode`：**381/381 通过**。
- **活动 rc.2 归属实测**：在 Electron asar 运行时中加载本机 `@deepseek-ai/dsh-llm@0.4.0-rc.2`，两个归属辅助均优先解析 `DSH_INSTALL_DIR` 指向的活动宿主。ZCode 得到 `ZCode/4.2.1 deepseek-harness/0.4.0-rc.2 (+https://github.com/deepseek-ai/deepseek-harness)`，AutoClaw 得到 `AutoClaw/test deepseek-harness/0.4.0-rc.2 (+https://github.com/deepseek-ai/deepseek-harness)`；保留各自客户端产品，并追加活动宿主令牌。
- **真实桌面 rc.2 只读验证**：插件管理记录 Zcodivity 为 enabled/active；运行中的 rc.2 工具目录可调用 `zcode_start_plan_status`，返回 `provider: zcode-start-plan`、`adapterRegistered: true`、`error: null`、启用账号 1 个与模型 `GLM-5.4`；`autoclaw_manage` 可读到账号状态与官方模型目录（当时账号过期，`signedIn: false`，不作为兼容失败）。这些是既有运行模块的只读状态验证，没有发送新推理、执行领取或输出凭据。
- `npm pack --pack-destination dist` 的 `prepack` 重建并检查，产物 `dist/dsh-connect-suite-1.6.2.tgz`；最终大小与 SHA-256 见 [docs/VERIFICATION.md](docs/VERIFICATION.md)。

**未验收与边界：**本轮没有在重启后逐项点击桌面界面、发送新的真实模型推理、等待完整定时周期或执行新的 Start Plan 领取；也未伪造新的真实宿主调用。运行时兼容范围以 rc.2 的实际契约核对、活动归属解析与离线回归为准，上游账号状态和远程服务行为不在本版保证内。

## [1.6.1] — 2026-12-28

### DSH 0.4.0-rc.1 兼容

- **定时器迁移到 `std:timer`**：DSH 0.4 将 Timer 服务移入标准命名空间并移除旧 `ctx.timer`。根入口与 ZCode Start Plan 现在声明 `std:timer` 并从 `ctx.std.timer` 取得 `interval`，因此每小时限流清理和自动领取心跳在真实新宿主中仍能安装；不再假装兼容仍停在旧 `timer` 服务的宿主。
- **宿主范围升级**：`engines.dsh` 与可选 peer `@deepseek-ai/dsh-llm` 升至 `^0.4.0-rc.1`，`package.json` 两处插件元数据版本升至 `1.6.1`；没有修改或打包宿主安装目录。
- **转发 DSH 应用归属**：按 0.4 的 `LlmAdapter` wire contract，在模型推理请求的 `User-Agent` 保留官方 ZCode/AutoClaw 客户端身份，再追加宿主 `userAgent()` 的 `deepseek-harness/<version> (+url)` 产品令牌。ZCode Plan 直连和 Start Plan 推理路径都接入；Start Plan 仅对推理请求启用，官方登录、领取和查询保持原 UA。归属解析尽力而为，独立 ZCode 环境缺少可选 DSH peer 时不会阻断客户端自身 UA。新增 `vendor/zcode-startplan/lib/attribution.js` 与之配套的回归；两个归属辅助都优先解析活动安装的 `DSH_INSTALL_DIR`，再回退到包自身依赖，避免源码链接安装被旧的 ambient `node_modules` 抢先命中而向运行中的 0.4 宿主上报旧版本。

### 验证

- `npm run verify`：**81/81 通过**，语法与 `client.js` 生成物一致性检查通过。
- `npm run test:upstream:zcode`：**381/381 通过**（新增定时器标准命名空间、旧 `ctx.timer` 不可用时的迁移和推理归属回归）。
- **真实桌面 DSH 0.4.0-rc.1 加载验证**：本机桌面端已加载本整合包，工具目录出现 `autoclaw_manage` 与 `zcode_start_plan_status`；只读状态调用返回 ZCode Start Plan 适配器已注册、启用账号 1 个及模型 `GLM-5.4`，AutoClaw 返回已登录、启用账号 1 个及官方模型目录。此次没有发送新的模型推理请求，也没有实际领取 Start Plan 活动。
- **活动宿主归属解析实测**：在能读取当前 Electron asar 安装的运行时中调用两个归属辅助，Start Plan 得到 `ZCode/4.2.1 deepseek-harness/0.4.0-rc.1 (+https://github.com/deepseek-ai/deepseek-harness)`，AutoClaw 得到 `AutoClaw/test deepseek-harness/0.4.0-rc.1 (+https://github.com/deepseek-ai/deepseek-harness)`；修复前本机源码链接会命中测试用旧副本并上报 0.3.0-rc.5。
- `npm pack` 生成 `dist/dsh-connect-suite-1.6.1.tgz`（`prepack` 自动重建客户端并检查）。

**未验收与边界：**本轮验证了新宿主的实际加载、工具注册、状态读取、活动宿主归属解析以及离线的定时器和请求归属契约；没有在桌面界面逐项点击、发送真实推理或等待一个完整小时验证限流清理。请求归属由活动宿主 peer 解析实测与请求构造/mock wire 断言覆盖，未把宿主令牌写死为版本号。旧版 DSH 宿主请继续使用 1.6.0；升级到 1.6.1 后应完全重启宿主，而不是只刷新页面。

## [1.6.0] — 2026-12-27

### ZCode Plan：默认选择与回答偏好

- **DSH 默认模型**：ZCode Plan 页新增「默认选择与回答偏好」，只对已经勾选并保存的 ZCode Plan 模型提供「设为默认」。操作使用宿主默认模型服务的真实选择入口，写入 `provider: zcode-plan` 和模型 ID，并在写入后回读当前默认确认；失败不会乐观显示已保存。可显式「恢复 DSH 内置默认」，通过宿主配置编辑器移除本插件的默认模型覆盖并回读结果；宿主缺少可验证入口或模型不再已保存时给出提示，不会改动其它供应商的模型配置。
- **默认推理等级**：可选自动、低、高、最高（`auto` / `low` / `high` / `max`）。仅当当前 ZCode Plan 模型目录声明支持所选档位时才将其设为默认；自动、不支持或元数据异常时保留模型自身默认。输入框或调用显式指定的推理档位仍然优先；本项不改写全局 DSH 默认模型，也不为不支持的模型伪造参数。
- **回答详略**：可选跟随模型、简洁、均衡、详细（`model` / `concise` / `balanced` / `detailed`）。跟随模型不追加提示；其余三档只在 ZCode Plan 请求的 system 中追加详略偏好，并明确不覆盖用户的具体要求。它是提示词偏好，**不是原生输出长度参数**，不能保证上游逐字遵循。
- **独立持久化与失败隔离**：两个偏好保存在插件自己的 `zcode-plan-preferences.json`（与模型选择分开，原子写入；文件缺失、损坏、超限或非法值回退中性默认，不阻断模型调用）。偏好读写坚持宿主会话鉴权、严格校验和服务器回读；显式保存前显示未保存状态，保存/加载期间禁用编辑。偏好写入并通知刷新失败不会伪装成功；旧宿主不提供默认模型服务时只显示不可用，不修改任何配置。

### 本次边界

- 参考的是用户提供的设置界面截图。本次只实现能在 ZCode Plan 中真实生效的三类偏好；没有照搬或放置无效控件：不增加「速度（标准/高速）」、输入框模型菜单开关、输入栏速度显示方式、输入预测 Beta、推理摘要档位、原生输出详略参数。它们涉及 DSH 宿主输入区/原生模型能力或截图中插件的供应商特性，不是套个开关就有实际效果。
- 新增 `src/zcode-plan-preferences.js`、`src/zcode-plan-defaults.js` 及对应测试，调整 `src/zcode-plan-provider.js`、`src/zcode-plan-wire.js`、`src/zcode-plan.js`、`src/client-shell.js` 与根 `index.js` 的接线。AutoClaw 与 ZCode Start Plan 的功能和账号池未改。

### 验证

- `npm run verify`：**81/81 通过**（原 65 项 + 16 项新回归），`node --check` 与生成物一致性通过。
- `npm run test:upstream:zcode`：**379/379 通过**。
- `npm run build:client` 重建 `client.js`（319378 字节）；用实际生成的客户端组件、实际整合 CSS 做离线 Chromium 截图，确认暗色面板在 760px 宽下标题、默认模型操作、推理等级分段、回答详略分段与保存区可读且不溢出。
- `npm pack` 生成 `dist/dsh-connect-suite-1.6.0.tgz`。

**未验收与边界：**本轮为离线回归、真实本机宿主接口契约核对与离线渲染预览，没有在重启后的桌面 DSH 中实际点击新控件、修改你的默认模型或发送新的真实付费请求。运行中的桌面端需重启/重新加载插件后才会加载 1.6.0；单刷新页面不够。回答详略是系统提示偏好，生成效果以实际模型为准。

## [1.5.8] — 2026-12-27

### 登录后的账号可见，同时不把订阅额度混入 Start Plan

- **修复登录成功却显示 0 个账号**：1.5.6 为隔离付费额度，从 Start Plan 列表整卡过滤了归入 ZCode Plan 的付费账号，导致已登录账号被隐藏。现在原始登录记录仍保存在 `giftAccounts`，赠号池过滤只作用于余额、实时额度、统一选号与普通账号卡；被分类为付费的账号在 Start Plan 以独立轻量成员卡展示昵称、序号、渠道与“付费 Coding Plan”标签，支持两步确认删除。成员卡只表示登录记录已保存，没有余额/用量读数、进度条、选号开关，也不会参与赠送额度免费选号或消耗付费额度。
- **保留赠送活动探领**：Start Plan 的“官方赠送 Start Plan · 活动抓取与领取”继续使用过滤前完整账号池，付费账号以“付费套餐账号”标记；仍可探领官方赠送活动。仅有付费账号时，Start Plan 明确提示赠送号池暂无可用账号，不再只见空白或误以为登录失败。
- **精简无用面板**：从 ZCode Start Plan 设置面板移除 OpenAI 兼容端点、推理端点、API Keys 与分发密钥管理区的渲染，并停止面板对 `/openai-gateway`、`/distribution-keys` 的管理请求。后端接口、组件定义与兼容配置不删除，不影响既有部署；只是设置页不再展示这些入口。

### 验证

- `npm run verify`：**65/65 通过**；`npm run test:upstream:zcode`：**379/379 通过**。新增根生成物回归与组件行为测试：付费成员卡可见、不含订阅额度/进度条/输入开关、两步确认删除；仅付费时显示赠送池为空提示；活动领取仍用完整池；OpenAI/API Keys 管理组件不出现在生成的设置面板。
- `npm run build:client` 重建 `client.js`（299991 字节），`npm run check` 验证确定性一致。
- `npm pack` 生成 `dist/dsh-connect-suite-1.5.8.tgz`。

**边界：**本轮只做了离线源码、生成物与组件渲染验证，没有重启桌面 DSH 或在实际窗口中点击验收。桌面端需重启/重新加载插件后才加载 1.5.8；仅刷新网页不能替换宿主已加载的客户端模块。隐藏入口不删除后端接口，也不改变 ZCode Plan 的付费模型调用方式。

## [1.5.7] — 2026-12-27

### ZCode Plan 正确适配真实 DSH 对话与工具历史

- **修复真实消息被错译**：新增纯转换层 `src/zcode-plan-wire.js`，按 DSH 的实际消息模型转换 `system` / `developer`、普通 `user` 文本、`assistant` 文本/工具调用、`role: tool` 工具结果、图片与异常历史，组成 Anthropic 兼容接口要求的顶层 `system` 与 `user` / `assistant` 工具轮次。旧实现只识别 `tool-result` 内容块，真实 DSH 的 `role: tool` 会被当成普通用户文本，系统快照也可能丢失；同时不再把 Start Plan 的 CLI 身份/环境提示带入付费请求。
- **保留可继续的工具对话**：相邻工具结果与后续用户提醒合并为正确的用户批次，提醒排在工具结果之后；缺失结果补明确的错误文本，移除孤立结果与重复调用。保留 `max_tokens`、`temperature`、推理强度与工具的合法参数；图片在宿主解析后转换，不支持或缺失时给可读占位，不发送空 `system` / `messages`。这是独立社区适配器的容错，不声称宿主会接受任意畸形历史。

### 标准错误码、可操作说明与失败恢复

- **识别上下文超限与请求无效**：ZCode Plan HTTP 400/413 的上游业务码 `1261` 或明确的提示过长表述映射为 `CONTEXT_WINDOW_EXCEEDED`，其余 4xx 请求拒绝映射为 `INVALID_REQUEST`；流内错误也给出同样的标准失败码。文案直接提示压缩上下文、减少工具或附件，或检查模型/工具配置，不再压成泛化“模型通道暂时不可用”。不把这两类账号无关的请求问题当成限流，也不切换账号重试。
- **脱敏与多账号恢复**：HTTP 错误只读取有界且仅用于分类的上游信息，不返回上游原文、令牌或账号信息；其余错误按鉴权、限流/额度与服务错误分类。请求未输出前遇到网络连接失败时，现在也会尝试下一个候选付费账号；已开始输出后仍不自动重放工具调用。

### 验证

- `npm run verify`：**64/64 通过**；`npm run test:upstream:zcode`：**378/378 通过**。新增 `tests/zcode-plan-wire.test.mjs` 的 5 项转换/错误分类单测，及真实工具历史、1261 与网络故障转移等 provider 回归。
- **真实付费通道小额验证**：经本机已订阅的 GLM-5.3-Flash 发送包含 system、assistant 工具调用和 `role: tool` 结果的 DSH 形状对话（`maxTokens: 1024`、低推理强度）；返回 `finish.kind = stop`、11 个输出 token，准确复述模拟工具结果 `PAID_WIRE_OK_7319`。不打印凭据，测试脚本不进入发布包。
- **真实会话重放**：把本机已记录的一段真实 DSH 工具会话转换成新请求体后由官方端点接受（HTTP 200）；对一份超大历史，官方返回 400 / `1261`，适配器现在给出标准上下文超限失败并脱敏。后者没有重放/修改原始会话，也没有自动清理历史。
- `npm pack` 生成 `dist/dsh-connect-suite-1.5.7.tgz`。

**边界：**已验证的是真实付费通道的协议兼容和标准错误映射，不是在重启后的桌面窗口里完成整段旧会话续跑。修复不会让超过模型窗口的历史变大：超长会话请新开会话，或等宿主提供压缩/裁剪后继续；若仍显示旧的泛化错误，请确认桌面 DSH 已重启并加载 1.5.7。

## [1.5.6] — 2026-12-27

### ZCode Plan 保存后即时刷新模型目录

- **修复保存模型后仍需重启 DSH 才看到变化**：`/api/zcode-plan/models` 保存成功后，整合 host 现在调用适配器注册句柄的 `replace([provider])` 并发出标准 `llm/models-updated('zcode-plan')` 事件；加载了 1.5.6 的 DSH 客户端据此立即重载模型目录。移除了对不存在的私有刷新方法的调用。
- 付费 provider 每次 `listModels()` 都读取最新选择；空选择隐藏 provider。测试覆盖真实保存路由、更新事件和适配器路由替换。

### 官方赠送 Start Plan 活动抓取与领取

- **明确独立的活动领取模块**：Start Plan 页展示“官方赠送 Start Plan / 活动抓取与领取”，仍使用官方发现端点 `/api/zcode-start-plan/claimable` 探测，再经既有 `/api/zcode-start-plan/claim` 领取；展开探测不消耗 captcha，真正的领取仍只由用户点击或显式开启的自动领取触发。
- **修复付费账号被隐藏后无法从该模块探领**：账号面板仍把付费账号从 Start Plan 的余额、额度、选号列表隐藏，但额外保留分类前完整账号池交给活动领取模块，并标出“付费套餐账号”。因此本机已归入 ZCode Plan 的账号也能检查并领取官方赠送活动，不会因此进入 Start Plan 免费模型池，也不会消耗付费套餐额度。

### 付费模型调用错误与流式健壮性

- **保留可操作且脱敏的错误说明**：400/413 等请求拒绝返回本地限定的具体提示（模型/工具历史/上下文长度或压缩上下文），其余错误按 `AUTH` / `QUOTA` / `RATE_LIMIT` / `PROVIDER_ERROR` 分类；不再把所有失败压成“模型通道暂时不可用”，不输出上游正文或令牌。
- **减少可恢复失败与重复调用**：无 `retry-after` 的 502/503/504 在同一账号重试一次；429/5xx 在未输出内容前尝试下一个付费账号；开始输出后断流则终止并报错，不自动重放工具调用。流内错误映射为脱敏终止原因。
- 规范化相邻用户消息中的 `tool_result` 顺序，并补充 HTTP 错误、流内错误、502 重试和工具结果批次回归测试。

### 验证与边界

- `npm run verify`：**55/55 通过**；`npm run test:upstream:zcode`：**378/378 通过**；根 `client.js` 已重建。
- `npm pack` 生成 `dist/dsh-connect-suite-1.5.6.tgz`。
- 没有实际执行赠送活动领取（会消耗账号资格与设备 captcha），也没有在桌面窗口中人工点击验证模型即时刷新；两者分别由既有/新增契约与渲染回归覆盖。桌面 DSH 需重启或重新加载以从旧版升级到 1.5.6；之后保存模型无需再重启。

## [1.5.5] — 2026-12-27

### ZCode Plan 官方付费通道真正接入 DSH

- **新增独立 `zcode-plan` 付费模型供应商**：在 ZCode Plan 页勾选并保存官方公开目录中的付费模型后，模型会出现在 DSH 模型选择器；请求通过 `src/zcode-plan-provider.js` 直连对应渠道的官方 Anthropic 兼容 `/api/anthropic/v1/messages`，不再只是展示状态与保存选择。
- **凭据换取只在本机进行**：仅对已归入付费、已启用且具有平台业务登录凭据的账号，调用官方客户信息/项目/API Key 接口，用 `zcode-api-key` 的项目条目标识换取短期 Coding Plan 项目令牌并在内存缓存；不读取或解密官方 `credentials.json`，不输出登录令牌、项目令牌或上游错误正文，也不发送 Start Plan 的赠送 JWT。请求失败自动尝试下一个可用付费账号，并输出脱敏的终止错误。
- **复用账号与额度边界**：付费适配器不把账号加入 Start Plan 统一选号或免费模型调用，不消耗赠送额度；官方付费套餐状态仍与本机缓存、实时付费账号归类和模型选项目录分别展示。模型目录为空时隐藏付费 provider；推理失败的账号级重试与宿主适配器生命周期保持隔离。
- **适配真实宿主契约**：实现 `providerInfo`（`{id,name}`）、`providerRetryPolicy`、`prepareCall`、`resolveModel`、`listModels`、`imageRequestPricing`、`imageRequestTarget` 与 `stream`，注册和释放均不破坏 AutoClaw / Start Plan。
- **界面与文档**：ZCode Plan 页说明保存后即可在 DSH 选择该分组调用付费通道；同步更新 README、架构、配置、排障与验证文档。

### 验证

- 真实本机探测：使用本机账号池中的 BigModel 付费账号经新适配器换取项目令牌并调用官方付费通道 `GLM-5.4`，成功返回文本「可用」与正常 `stop`。探测脚本不进入仓库，日志不输出令牌。
- `npm run verify`：**50/50 通过**（含新增付费适配器契约/SSE/脱敏/回退与既有整合、三页签回归）。
- `npm run test:upstream:zcode`：**376/376 通过**。
- `npm pack`：生成 `dist/dsh-connect-suite-1.5.5.tgz`，`prepack` 构建与检查通过。

**边界：**这是社区实现的独立付费适配器，不是 ZCode 官方发行版；未在重启后的桌面 DSH 内逐项点击模型选择器，模型实际可用性、权益与参数支持仍取决于官方账号、套餐和接口。

## [1.5.4] — 2026-12-27

### AutoClaw 积分卡界面优化

- **重新设计积分概览**：不再使用会空出第四列的旧四列网格。标题与更新时间改为左右对齐，更新时间收进轻量胶囊标签；可用积分以 32px 等宽数字作为主视觉，旁边以状态胶囊显示订阅状态。
- **修复钱包明细缩进与对齐**：为 `dl / dt / dd` 增加专用积分明细表与行布局，显式清除浏览器默认的 `dd` 左缩进；钱包名称与数值同一行左右对齐，长数值可在窄屏安全换行。`reward` 积分等明细不再出现“标签在上、数值掉到下一行且向右缩进”的问题。
- **同步优化输入区积分弹窗**：共用同一套余额摘要、订阅状态和钱包明细行样式，保持设置页与弹窗的字体层次、间距和圆角一致。
- **补齐中英文文案**：新增“积分明细 / Credit breakdown”“积分类型 / Credit types”“未订阅 / No subscription”。

### 验证

- AutoClaw 相关离线回归（`unit`、`login`、`startup-session`、`client-render`、`client-contract`）：**87/87 通过**。
- `npm run verify`：**45/45 通过**（含生成物一致性检查）。
- 使用真实组件 CSS 在 Chrome 无头模式生成 523px 宽的静态预览，检查了积分设置卡与积分弹窗的字体层次、列对齐及底部边界；该静态预览不等同于运行中 DSH 的在线验收。

## [1.5.3] — 2026-12-27

### AutoClaw 本机登录修复

- **兼容 AutoClaw 2.9 官方刷新响应**：刷新网关返回 `data.access_token` / `data.refresh_token`，此前只读取 `data.token`，导致刷新成功却被误判为“登录响应缺少令牌”，轮换后的刷新令牌也没有保存。现在兼容 `token`、`access_token` 与 `accessToken`，并继续写回插件自己的会话存储。
- **携带官方稳定设备标识**：刷新时优先使用桌面端 `device/device-id.json` 中的稳定设备 ID，避免每次随机生成；该标识只随官方刷新请求发送，不写入快照、日志或公开设置。
- **实测本机桌面账号自动续期**：使用本机已登录的官方 AutoClaw 账号完成一次真实刷新，刷新后的桌面会话已持久化到插件自有 `~/.dsh/autoclaw-accounts.json`；模拟重启确认复用新令牌且不重复调用刷新接口。未改写 AutoClaw 官方凭据文件。

### 验证

- AutoClaw 登录/设备标识/启动会话离线回归：**51/51 通过**。
- `npm run verify`：**45/45 通过**。
- 真实本机 AutoClaw 账号：刷新成功，面板运行时快照显示 `hasCredential=true`、`expired=false`。

## [1.5.2] — 2026-12-27

### 界面精简

- **移除 ZCode Plan 页底部冗长说明**：不再显示官方状态缓存的底部凭据提示，以及“与 ZCode Start Plan 的区别”整段说明；付费账号、实时额度进度条、模型候选与选择、重新读取按钮均保留。

### 验证

- `npm run build:client`、`npm run check` 通过。
- `npm run verify`：**45/45 通过**（更新断言，确保底部说明不再渲染）。
- `npm pack`：生成 `dist/dsh-connect-suite-1.5.2.tgz`。

## [1.5.1] — 2026-12-27

### 界面优化

- **ZCode Plan 付费账号额度增加进度条**：5 小时额度、每周额度等每个窗口分别显示剩余比例进度条，并为读屏提供 `progressbar` 角色、剩余百分比和可访问标签；数值来源优先使用官方 `remainingPercent`，缺失时按 `remaining/usage`、`percentage` 或 `currentValue/usage` 派生，全部缺失时显示空轨道并标记“剩余比例未知”，不臆造百分比。
- 进度条沿用宿主主题的业务主色与减少动效偏好，不改变额度数据、账号归类或 Start Plan 过滤逻辑。

### 验证

- `npm run build:client`、`npm run check` 通过。
- `npm run verify`：**45/45 通过**（新增付费额度进度条、缺省比例保守处理回归）。
- `npm pack`：生成 `dist/dsh-connect-suite-1.5.1.tgz`。

## [1.5.0] — 2026-12-27

### 新功能与修复

- **付费账号不再混入 Start Plan**：新增只读 `GET /api/zcode-start-plan/paid-accounts`，根据实时额度中的 `CREDIT_LIMIT` 5 小时/每周窗口识别付费 Coding Plan 账号；响应脱敏，不回传任何登录凭据。Start Plan 面板加载时排除已识别的付费账号；查询失败或类型不明确的账号保守保留在 Start Plan，不会静默消失。账号登录凭据仍保存在原来的本机账号池中。
- **ZCode Plan 显示付费账号及实时额度**：独立页新增“付费 Coding Plan 账号”区块，显示账号昵称、渠道、启用状态及 5 小时/每周剩余额度、已用量和可用的重置时间。
- **付费模型候选与选择持久化**：从官方公开客户端配置中投影 BigModel/Z.AI 的付费 Coding Plan 模型目录，ZCode Plan 页面支持勾选候选模型并单独保存到 `~/.dsh/zcode-start-plan/zcode-plan-selection.json`；不修改 Start Plan 的免费模型选择。

### 重要边界

- **本版本仍未把付费模型接入 DSH 推理或模型选择器。** 账号已归入 ZCode Plan 页，模型候选选择已保存，但 DSH 中实际调用付费 Coding Plan 仍需要官方 ZCode 客户端、官方 CLI 或合规的桥接；不会把未接通的模型伪装成可用供应商。实际模型权益、API Key 复制接口与推理路由留待后续迭代。

### 验证

- `npm run check`、`npm run build:client` 通过。
- `npm run verify`：**44/44 通过**；`npm run test:upstream:zcode`：**376/376 通过**。
- 本机真实账号只读验证 `/api/zcode-start-plan/paid-accounts`：识别 1 个 BigModel 付费账号（5 小时剩余 2000/2000，周剩余 7859/10000），响应不含登录凭据；公开模型目录拉取到 5 个候选。

## [1.4.0] — 2026-12-27

### 新功能

- **三个清晰区分的设置页签**：统一 Zcodivity 入口现在是 **AutoClaw / ZCode Plan / ZCode Start Plan**。新增的 **ZCode Plan** 专指官方付费 Coding Plan，只读展示官方 ZCode 桌面端/CLI 状态缓存中 **BigModel Coding Plan（智谱）** 与 **Z.AI Coding Plan（国际站）** 的可用性、不可用原因及缓存更新时间；不改动 AutoClaw 或 Start Plan 的账号池与模型调用。
- **独立的只读 Host 路由**：新增 GET `/api/zcode-plan/overview`，沿用宿主 WebServer 的会话认证并使用独立 try/catch 注册/清理，路由失败不影响 Start Plan。读取 `coding-plan-cache.json` 有 512 KB 上限、只投影非敏感状态字段，不解密、不读取或返回官方凭据、密文或路径。

### 修复与优化

- **Start Plan 赠额不再混入付费套餐余额**：`buildBalancePayload` 现在按套餐身份隔离付费 Coding Plan 与 Start Plan；检测到 Start Plan 时赠额汇总只使用 Start Plan，存在显式付费 Coding Plan 而无赠送套餐时也不把付费套餐计进赠额总余额、待生效列表或“Start Plan 实际用量”。只有旧接口不提供可识别套餐类型时才保留全量汇总兼容，避免误伤历史响应。

### 范围与验证

- **当前 ZCode Plan 是只读状态页，不是付费模型代理**：本版本不读取官方加密凭据、不新增付费套餐模型供应商，也不把官方缓存显示为已接入模型。需要实际使用官方付费 Coding Plan 时，应另行迭代接入合规的官方客户端/CLI 桥接。
- `npm run verify`：语法/生成物一致性通过，整合工程 **38/38 通过**；`npm run test:upstream:zcode`：**374/374 通过**。离线测试覆盖三页签、只读投影/鉴权/清理，以及赠额与付费套餐余额隔离。
- 已用本机官方 ZCode 状态缓存做**只读**探测：BigModel Coding Plan（智谱）可用，Z.AI Coding Plan（国际站）未登录；不修改官方文件，也未验证付费套餐的实际推理请求。

## [1.3.2] — 2026-12-27

### 修复与优化

- **AutoClaw 启动时自动发现并恢复连接**：插件 Host 启动约 300ms 后立即扫描本机 AutoClaw 桌面端登录态，之后每 60 秒周期检查，不依赖先打开设置面板或手动点“刷新”；启动扫描异常只记日志，不阻塞 DSH 启动，卸载/禁用时清理定时器。桌面端账号到期前 5 分钟会在插件内刷新并把**插件侧刷新结果**保存到自己的会话文件，重启后可继续使用；桌面端写入更新凭据时以官方文件为准，不会用插件侧旧刷新态覆盖。
- **ZCode 显示真实 Start Plan 用量与到期时间**：读取官方余额中的 `plans[]` / `balances[]`，展示已领取并生效的 Start Plan 套餐名称、状态、到期时间及倒计时，以及每个额度桶的已用/总量、使用百分比、剩余量与本期截止时间；套餐未返回单独到期时间时，关联额度桶继承套餐到期时间。资格预览仍单独标注“体验套餐”，不再被误认为已到账用量，空态也明确提示。
- **Reset 时间与领取反馈不再含糊**：额度接口未返回 5 小时窗口重置时间时，明确显示“官方未返回此窗口的重置时间”，不推算、不显示会误导的“未知”；周额度有重置时间时照常展示。赠送额度探针失败时，优先保留已取得的 Start Plan 资格预览和真实用量，不让临时探测错误遮住官方配置；领取成功/失败继续由官方接口和余额回流判定。

### 验证

- `npm run verify`：整合包回归 **33/33 通过**；`npm run test:upstream:zcode`：ZCode 离线回归 **374/374 通过**。
- AutoClaw 启动自动发现/桌面续期新增测试 **2/2 通过**；AutoClaw vendor 全量仍为 **241/248**，7 项既有失败来自上游旧快照/抽取环境，本次未修改这些无关模块。
- 根 `client.js` 已重新构建；实际桌面账号的成功/失败刷新结果与 5 小时重置字段仍以重载新版本后的真实窗口为准。

## [1.3.1] — 2026-12-26

### 修复

- **兼容 DSH 0.3.0 图片请求契约（`INVALID_ATTACHMENT_REF`）**：DSH 0.3.0 将适配器的图片目标从 `{ width, height, maxBytes }` 升级为 `{ width, height, maxImageBytes, imageTargetBytes }`，旧字段会让真实带图请求在发送前直接报 `Image request maxImageBytes must be a positive integer.`。AutoClaw 的提供者默认实现与消息准备回退路径，以及 ZCode 的原生/PiAi 适配器与 Anthropic 图片解析路径均已改用新字段，保持不缩放原图，并将硬上限与首选编码预算都设为原图字节数；无图请求与纯文本路径不变。

### 验证

- 新增/更新 AutoClaw 与 ZCode 的图片适配器、消息协议和附件解析回归测试；定向用例 **101/101 通过**。
- `npm run verify`：整合包回归 **33/33 通过**；`npm run test:upstream:zcode`：ZCode 离线回归 **371/371 通过**。
- 已对照 DSH 0.3.0-rc.5 的 `LlmAdapter.imageRequestTarget` 与附件层 `validateTarget` 字段校验确认修复；本机修复版本仍需重载/重启 DSH 后在真实带图会话中验收，在线推理结论不在此处预支。

## [1.3.0] — 2026-12-26

### 新功能

- **AutoClaw 每日自动签到**：按官方 AutoClaw 客户端实际协议接入 `GET /asset-operation/api/v2/checkin/card` 与 `POST /asset-operation/api/v2/checkin/claim`（业务鉴权、`X-Request-ID` 与 `client_request_id` 幂等键）。插件启动 5 秒后以及每 30 分钟为所有已登录且可用的账号自动读取签到状态，未签到时领取每日积分；同一 UTC+8 自然日内已签账号不会重复请求，跨天自动继续签到。
- **手动签到与状态展示**：AutoClaw 面板支持“立即签到 / 签到”，账号卡片显示今日已签积分、连签天数、不可签或失败状态；`autoclaw_manage` 增加 `checkin` 动作，`POST /api/autoclaw/checkin` 为对应管理接口。`settings.autoCheckin` 默认开启，可在设置中关闭自动签到（仍可手动签到）。
- **幂等与安全处理**：官方 `650304 already_claimed` 视为已签到成功；`650301` 标记为暂不符合条件；其他失败保留脱敏错误；签到状态不包含令牌，不写入 AutoClaw 桌面端文件。

### 修复与优化

- **AutoClaw 多账号偏好不再依赖单一路径保存**：面板登录账号的当前选择同时写入插件会话文件 `~/.dsh/autoclaw-accounts.json`；当 DSH 设置暂时不可写、读到空账号键或宿主刷新导致首次保存失败时，重启后仍恢复上次选择，并在下一次保存设置时自动补写回 DSH 配置。若 DSH 配置被外部明确修改为新账号，则以新值为准。
- **账号偏好写入失败可见且可恢复**：加载器未提供可写配置项或保存失败时，不再把成功登录报成失败；账号面板显示明确警告，退出未知账号也不会清空其他账号。下次保存成功会清除警告。
- **面板登录账号临期自动续期**：对插件自己保存且带刷新令牌的登录账号，在到期前 5 分钟自动调用官方刷新流程，合并并发刷新、轮换刷新令牌与设备标识并写回会话；续期失败不会破坏账号池，被上游拒绝的刷新令牌不再按状态轮询反复重试，用户可手动刷新或重新登录后恢复。

### 验证

- `npm run verify`：静态检查与 `client.js` 生成物一致性通过，整合包回归 **33/33 通过**（新增签到卡解析、领取协议与幂等错误处理、多账号自动签到缓存、管理路由，以及偏好降级持久化、临期续期等回归）。
- `npm run test:upstream:zcode`：ZCode 上游离线回归 **371/371 通过**。
- AutoClaw 上游客户端契约与登录回归：**39/39 通过**。
- 已用本机已登录 AutoClaw 账号执行**只读**签到卡查询及运行时签到动作实测：账号今日已签 600 积分、连签 2 天，运行时正确返回已签状态且未重复领取；真实领取写路径由离线模拟协议测试覆盖，避免为测试重复触发上游操作。

## [1.2.4] — 2026-12-26

### 修复与优化

- **修复 AutoClaw 点击“登录账号”整页空白崩溃**：`LoginPanel` 此前在 `if (!open)` 提前返回后才调用 `useSlidingIndicator` Hook，违反 React Hooks 调用顺序规则导致整页崩溃；已将 Hook 移至条件返回之前。
- **补齐 AutoClaw 登录/退出管理路由**：在 `/api/autoclaw/*` 路由表中补全 `login/config`、`login/send-code`、`login/code`、`login/oauth-url`、`login/oauth`、`login/logout` 六个接口，使面板内手机号/微信登录与退出真正可用。
- **完善 AutoClaw 多账号管理与持久化**：
  - 面板内登录的账号独立保存在插件自有会话文件 `~/.dsh/autoclaw-accounts.json`（不修改 AutoClaw 桌面端自身文件），定时扫描与重启 DSH 后不再丢失。
  - 快照输出账号来源（`桌面端` / `面板登录`），账号卡片直接提供「设为当前」一键切换按钮与面板账号「退出」按钮。
  - 微信扫码页增加回调链接/授权码粘贴完成入口，方便在外部浏览器授权后直接完成登录。

### 验证

- `npm run verify`（25/25）、`npm run test:upstream:zcode`（371/371）、AutoClaw `client-contract` + `login` 测试（39/39）全部通过。

## [1.2.3] — 2026-12-26

### 修复

- **ZCode Start Plan 实时额度 HTTP 404**：官方实时额度接口位于平台业务域名（国内 `bigmodel` 走 `https://bigmodel.cn/api/monitor/usage/quota/limit`，国际 `zai` 走 `https://api.z.ai/api/monitor/usage/quota/limit`），而不是 `zcode.z.ai`；且鉴权使用平台业务凭据 `bigmodel_access_token`（不再误传 `zcode_jwt`）。
- **ZCode 实时额度 `CREDIT_LIMIT` 解析与展示**：支持官方实测返回的 `CREDIT_LIMIT` 窗口类型，正确将 `unit=3` 映射为「5 小时额度」、`unit=6` 映射为「每周额度」，并按真实字段语义将 `usage` 识别为总量、`currentValue` 识别为已用、`number` 识别为窗口时长，避免剩余/总量显示错位。

### 验证

- `npm run verify`（22/22）、`npm run test:upstream:zcode`（371/371）、AutoClaw 客户端契约测试（19/19）全部通过。
- 已在真实 `bigmodel` 账号上执行只读实时额度查询实测，成功返回 5 小时与每周额度窗口。

## [1.2.2] — 2026-12-26

### 变更

- 整合包的可见名称正式改为 **Zcodivity**：设置侧栏入口、设置页标题与无障碍页签标签、插件页名称、插件描述、图标标签及当前使用文档统一使用新名称。
- 包名 `dsh-connect-suite`、fiber 名 `connect-suite`、设置分区 id、路由与模型供应商 id 均保持不变，已有安装和配置无需迁移。

## [1.2.1] — 2026-12-26

兼容性修复版：解决设置入口整合后暴露的两个桌面端回归，不改变账号池、额度读取或模型路由逻辑。

### 修复

- **AutoClaw 设置页“Host 返回的连接快照格式异常”**：新版 DSH 的 WebServer 在分发前完成会话认证，不再向 `webServer.register` 注入旧的 `connection` 对象。AutoClaw 管理路由改为显式声明 `auth: 'required'`，由宿主继续保护 `/api/autoclaw/*`，不再读取或序列化已移除的连接快照。
- **ZCode 遗留独立设置项**：整合客户端调用 ZCode 面板时显式关闭其独立侧栏注册；默认参数与单独使用 vendor 客户端时仍保留旧行为。设置中只保留“连接套件”一个入口，通过页签切换两套面板。

### 验证

- `npm test`：根工程 **22/22 通过**。新增 WebServer 认证路由注册回归，并验证未注入旧 `connection` 服务时 AutoClaw 仍能正常响应状态请求且无需鉴权豁免。
- `npm run check`：通过；`client.js` 为确定性的 `253772` 字节生成物。
- `npm run test:upstream:zcode`：**370/370 通过**。

## [1.2.0] — 2026-12-26

本次更新把 AutoClaw 与 ZCode Start Plan 的设置界面收进同一个“连接套件 / Connect Suite”入口；模型供应商、账号池、余额、实时额度、赠送额度领取和统一选号逻辑均未改动。

### 新增

- **统一设置入口**：设置侧栏只注册一个 `connect-suite-settings` 分区，复用 AutoClaw 图标与顺序；面板内用支持键盘左右方向键、Home / End 的页签切换 AutoClaw 与 ZCode Start Plan。
- **保留面板状态的懒加载**：首次打开只挂载 AutoClaw；只有切换到 ZCode 页签时才挂载账号池，之后切回仅隐藏、不销毁，避免重复拉取并保留未保存的草稿和页面状态。
- **客户端整合壳**：`src/client-shell.js` 随构建内嵌进根 `client.js`；ZCode 源码只额外导出既有 `Panel`，AutoClaw 在整合入口中让出独立设置注册，单独安装时仍保持原有独立设置项。

### 验证

- `npm run verify`：静态检查通过，`client.js` 生成物一致，根工程测试 **20/20 通过**；新增“一个设置入口、两边面板懒加载与切换保留状态、键盘切换/清理”测试。
- `npm run test:upstream:zcode`：ZCode 离线测试 **370/370 通过**。

## [1.1.0] — 2026-12-26

本次发布在整合包中补齐 ZCode 账号面板的官方实时额度、主动重置只读状态与 Start Plan 预览；原有账号池、余额桶、赠送活动探测/领取与自动选号链路保持不变。

### 新增

- **5 小时 / 每周实时额度**：新增 `GET /api/zcode-start-plan/usage?id=<账号>`，读取官方 `monitor/usage/quota/limit`。每个账号卡片独立显示 5 小时额度、每周额度（以及上游返回的其他窗口）的剩余比例、剩余/总量、重置日期与倒计时；额度失败、字段缺失或重置状态缺凭据时只降级对应区块，不阻塞其他功能。
- **主动重置只读状态**：读取官方 `coding-plan/reset/status`，分别展示 5 小时/每周可用次数、每次机会的过期时间与相对倒计时、上次使用时间和未读重置记录。**只读展示，不会调用 `/reset/use` 或消耗机会。**
- **Start Plan 体验套餐预览**：展开“赠送额度”探测时同时读取 `client/configs.startPlanPreview`，展示套餐名、只读 `planId` 及官方下发的权益（模型名/额度/周期）。与可领取活动分开展示；活动探测失败时仍尽量保留预览。
- **协议与回归测试**：新增 `vendor/zcode-startplan/tests/usage-quota.test.mjs`（11 项）与 `client-panel.test.mjs` 的 12 项 UI 用例；补充 `/claimable` 的 `startPlan` 透传与 `/usage` 路由注册回归。整套 ZCode 离线测试由 346 项增至 370 项。

### 使用说明

- 实时额度/主动重置在原有凭据基础上按需查询，界面显示的是上游返回值；`percentage` 是已用占比，面板展示的是换算后的剩余比例。
- 主动重置状态需要账号同时具备 `zcode_jwt` 与 `bigmodel_access_token`；缺少后者时仅该区块提示降级。插件不会替用户执行主动重置。
- Start Plan 预览是服务端下发的体验套餐资格/权益目录，不等同于营销活动列表；实际可领取的赠送计划仍以上方探测结果、`/claim` 调用及账号余额桶为准。

### 修复

- **AutoClaw 管理工具输出**：`autoclaw_manage` 现在返回无损 JSON，不再因运行时快照中的 `undefined` 字段被 DSH 拒绝（`returned invalid output: value is not lossless JSON`）。新增 `tests/autoclaw-tool-output.test.mjs` 回归测试。

### 验证

- `npm run verify`：根工程静态检查通过，19/19 测试通过；`client.js` 生成物与两个 vendor 源码一致。
- `npm run test:upstream:zcode`：370/370 通过（含离线协议/路由/组件用例）。
- 本版本新增能力使用官方协议形状与模拟上游回归验证；尚未连接真实 ZCode 账号在线验收，详见 [docs/VERIFICATION.md](docs/VERIFICATION.md)。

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
