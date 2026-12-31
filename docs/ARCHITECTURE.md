# 架构与整合原理

## 目标与边界

整合包不是把两套代码合并成一个供应商，而是让它们在 DSH 中**共享一次装载**，同时保留各自独立身份：

- Host 入口：`index.js` 导出一个 Cordis fiber（`name = 'connect-suite'`）和一个 `apply(ctx, config)`。
- Client 入口：根 `client.js` 只包含一个 `window.__ModuleLoader__.load` 调用，其工厂在内部创建两个隔离的上游客户端实例，并装配三个设置页签。
- 配置：一个插件行、一个 `Config`，根节点只有 `autoclaw` 与 `zcode` 两个子树。
- 运行时：AutoClaw 与 ZCode Start Plan 保留各自的 provider id、路由、工具、定时器与账号存储；DSH 0.4 起 Timer 经 `std:timer` 注入、由 `ctx.std.timer` 使用。整合层另外注册独立的付费 provider `zcode-plan`，各供应商的模型推理请求在保留官方客户端 UA 的同时追加 DSH 应用归属令牌（`vendor/zcode-startplan/lib/attribution.js`；AutoClaw 由其 `withAttribution()` 处理）。
- 第三页签 ZCode Plan：本整合项目新增的官方付费 Coding Plan 状态、付费账号额度与模型选择页；模型请求由独立的 `src/zcode-plan-provider.js` 适配器直连官方付费通道。它与 Start Plan 赠送额度、统一选号和免费模型调用相互隔离。

没有改写的上游业务逻辑继续从 `vendor/` 直接导入，这样以后同步上游时只需要处理少量整合适配。

## 模块关系

```mermaid
flowchart TB
  subgraph DSH["DeepSeek Harness"]
    L[Plugin loader / ConfigEditor]
    LLM[llm service]
    TOOLS[tools service]
    TIMER["std:timer service"]
  end

  subgraph P["dsh-connect-suite (one fiber)"]
    CFG["src/config.js\nConfig + validate*"]
    VOL["src/volatile.js"]
    IDX["index.js\napply / dispose"]
    AC["vendor/autoclaw\napply(ctx, volatile autoclaw)"]
    ZC["vendor/zcode-startplan\napply(ctx, plain zcode)"]
    CFG --> VOL
    IDX --> AC
    IDX --> ZC
  end

  L -->|resolve / diff / validate| CFG
  L -->|"apply(ctx, resolved)"| IDX
  IDX --> LLM
  IDX --> TOOLS
  IDX --> TIMER
  L -. "loader/volatile-update" .-> AC
  AC --> LLM
  AC --> TOOLS
  ZC --> LLM
  ZC --> TOOLS
  ZC --> TIMER
```

## 为什么配置是一棵嵌套树

原版各自有自己的 Config：

- AutoClaw 0.2.0 用 schemastery `.volatile()` 包装平铺字段，通过 `loader/volatile-update` 接收热更新。
- ZCode 1.0.13 用手写原生 schemastery 形状的 schema，字段平铺，配置变化时由 loader 重建 fiber。

若整合包直接合并两套平铺字段，会有两个问题：第一，两边可能共用或冲突于顶层字段名，而且 DSH 只会按一个插件的 `Config` 统一执行 volatile 差异算法；第二，无法让 AutoClaw 热更新而 ZCode 走重建语义。

因此根 `Config` 只声明两个 object 子节点，`autoclaw` 节点带 `meta.volatile = true`，ZCode 节点是普通 object。内部字段、默认值、范围与描述由 [src/config.js](../src/config.js) 从上游默认值和校验函数投影而来。

### 为什么手写 schema 而不依赖 schemastery 包

DSH 安装 bundle 常用 `link:` 到独立目录，插件目录下不一定能解析到宿主 profile 的 `@deepseek-ai/schemastery`。整合层只实现 DSH 实际读取的最小协议：

- `Symbol.for('schemastery') === true`
- `type: 'object'`
- `meta`、`dict`、`meta.default` 等描述字段
- `~standard`（vendor 为 `schemastery`）的 `validate(value)`：成功返回 `{ value }`，失败返回 `{ issues: [{ message }] }`

DSH 的 loader 根据 schema vendor 和 `meta.volatile` 做结构化 diff，因此 AutoClaw 子树的修改被判定为 volatile；根节点本身不会被整体标记为 volatile。`tests/volatile.test.mjs` 里用一个模拟的 DSH `_commitVolatile` 热路径锁定了这一契约。

## 配置解析与激活

`apply(ctx, config)` 有两种调用路径：

1. **DSH 正常加载**：loader 已经用 `Config` 校验并规范化，传入 `{ autoclaw: VolatileRef, zcode: plainObject }`。`index.js` 通过 `isResolvedRoot()` 识别并直接使用，避免把已解析的 volatile 引用再次当作原始输入处理。
2. **直接调用/测试**：传入普通对象或省略 config，`apply` 自己调用 `Config(config ?? {})`。无效配置在启动前抛错，不会半启动。

激活顺序与失败隔离：

- 先调用 `autoclawPlugin.apply(ctx, resolved.autoclaw)`，再调用 `zcodePlugin.apply(ctx, resolved.zcode)`。
- 任一半同步抛错都会被捕获并记录，另一半仍继续激活。返回的 disposer（函数或带 `dispose()` 的对象）被收集；若上游返回 Promise，则在 resolve 后登记其 disposer，并处理“已经释放后才到达”的竞态。
- 返回的合并 disposer 按**逆激活顺序**逐个调用并分别捕获错误，避免一边清理失败阻断另一边。两边本身上游注册都使用 `ctx.effect`/自己的清理钩子，所以这里只需调用其顶层 disposer。

> 失败隔离只能保证 `apply` 同步异常不阻断另一半；上游异步初始化在后台失败时由上游自己的清理和日志处理。真正的端到端异常路径仍需在运行的 DSH 里验证。

## 热更新与重启边界

| 操作 | 结果 |
| --- | --- |
| 保存 AutoClaw 设置 | DSH 将 `autoclaw` 子树作为 volatile 更新；AutoClaw 自己的 `loader/volatile-update` 监听器就地更新运行时/目录，ZCode 账号池不重启。 |
| 保存 ZCode 设置 | ZCode 子树是普通值；DSH 重建整个 `connect-suite` fiber，先释放 AutoClaw，再释放 ZCode，然后用新快照重新激活两半。 |
| 保存 ZCode Plan 已选模型 | `/api/zcode-plan/models` 成功后替换付费适配器的 provider 路由并发出 `llm/models-updated('zcode-plan')`；已加载 1.5.6 的 DSH 客户端立即重载模型目录，不需要重启宿主。 |
| 修改插件代码（link 安装） | 需要重启 DSH，运行中的宿主仍持有旧模块。 |
| 修改 `vendor/*/client.js` 或构建脚本 | 需要重新运行 `npm run build:client`，然后重启/刷新客户端加载新 bundle。 |

## 客户端整合

两个上游的浏览器代码都是自包含的 `__ModuleLoader__.load({ id, factory(require) { ... } })` 文本，而不是可直接 import 的 ESM。`scripts/build-client.mjs` 的处理步骤：

1. 读取两个 `vendor/*/client.js`，按括号配对标记提取 `factory(require){...}` 的函数体，提取失败即报错，不做模糊截断。
2. 在两个独立 IIFE 中运行各自工厂，分别注入最小 `require` 实现（实际依赖由宿主模块加载器提供，主要是 React 与 DSH 客户端包），得到 `__autoclaw`、`__zcode` 实例。
3. 把原始工厂中硬编码的包身份改为整合包身份：
   - `const PACKAGE = 'dsh-connect-autoclaw'` → `'dsh-connect-suite'`
   - `const BUNDLE_KEY = 'dsh-zcode-startplan'` → `'dsh-connect-suite'`
   这样两半的配置保存/注册都归到同一个插件行。
4. 输出一个以 `dsh-connect-suite` 为 id 的新 loader 调用。合并后的 `apply(ctx)` 依次执行两半，记录 disposers；某一半同步抛错不会阻止另一半挂载；释放时逆序清理。工厂本身无副作用，只返回实例。
5. 在 `src/client-shell.js` 中维护统一设置页的 React 壳：它只注册一个 `settings.section`（id `connect-suite-settings`、顺序 32、复用 AutoClaw 图标与词典机制），内部用可键盘操作的 ARIA 页签切换 **ZCode Plan / ZCode Start Plan / AutoClaw**（1.6.3 起 AutoClaw 页签位于最右侧，但仍是初始默认视图）。AutoClaw 收到 `registerSettings: false` 时不再单独占用设置分区，而是把 `ConnectionCard`、store 与本地化函数交给壳；ZCode 仅额外导出既有 `Panel`。ZCode Plan 是壳内置的独立组件：访问该页签时才请求 `/api/zcode-plan/overview`，并可读取公开候选、保存付费模型选择，始终不调用 Start Plan 的账号或领取 API；首次切到 Start Plan 后才挂载其 `Panel`。已访问的页签用 `hidden` 隐藏而非卸载，以保留输入与加载状态。若 ZCode 未提供 `Panel`，整合层自动退回 AutoClaw 独立设置项。
6. 加头部注释“不要手改生成物”。

`--check` 模式会重新生成并与现有 `client.js` 字节比较，因此提交生成物与源一致时可作为漂移门禁。

**边界：**整合层只改写两个身份常量、通过选项关闭 AutoClaw 的独立设置注册，并新增一个外层设置壳；不重写两套面板的内部 UI 逻辑、i18n key、业务样式或 store。设置壳使用独立的 `.dcs-*` 样式；AutoClaw 页签只中和外层 `.ac-page` 的宽度与留白，避免其通用后代样式影响 ZCode。如果未来上游客户端改变工厂形态或包身份变量格式，构建脚本会显式失败，需要更新 `scripts/build-client.mjs` 与 `tests/client.test.mjs`。如果上游新增了对宿主服务的顶层依赖，应把对应包加入 `package.json` 的 `dsh.client.inject` 并验证加载顺序。

### ZCode Plan 状态、账号与付费调用边界

- `src/zcode-plan.js` 只读官方 `coding-plan-cache.json` 的 `entryStatus`，把 `builtin:bigmodel-coding-plan` 与 `builtin:zai-coding-plan` 投影为固定白名单字段（`status/available/reason/reasonLabel` 等）。读取失败、文件缺失、超限或格式不符统一降级为空态/状态说明，不抛敏感细节。
- `/api/zcode-plan/overview`、`/api/zcode-plan/models` 与付费账号归类接口由 `index.js` 通过 `ctx.inject(['webServer'], ...)` 注册，由宿主 WebServer 做会话认证并独立释放；不参与 `Config`。保存模型选择后对注册句柄调用 `replace([provider])`，再发出标准 `llm/models-updated(provider)` 事件刷新客户端目录。
- `src/zcode-plan-provider.js` 注册新 provider `zcode-plan`。当保存的选择非空时，`listModels` 仅暴露所选官方付费目录模型；`prepareCall` / `stream` 调用官方 Anthropic 兼容通道。适配器复用现有账号池中的已启用付费账号，用平台业务登录凭据向官方换取短期 Coding Plan 项目令牌并缓存，然后直连 BigModel（`open.bigmodel.cn`）或 Z.AI（`api.z.ai`）。它不读取或解密官方 `credentials.json`，不把付费账号加入 Start Plan 免费选号池，也不消耗赠送额度。
- `src/zcode-plan-wire.js` 是付费请求的纯转换层，不复用 Start Plan 的 `buildUpstreamBody`。DSH 在请求里给适配器的消息是带角色的对话记录（`system` / `developer` / `user` / `assistant` / `tool`，以及文字、思考、工具调用、工具结果、图片等块）；它把系统/开发者说明提升到顶层 `system`（输入中的 system 快照依序累积），把 assistant 工具调用转成 `tool_use`、把 `role: tool` 或 `tool-result` 转成配对的 `user.tool_result`，合并相邻同角色消息，并把同一用户批次中的提醒排在结果之后。无签名的历史思考不重发；缺失结果补明确错误，孤立/重复结果移除。图片先经宿主附件服务解析为官方可接受的图像内容，或降级为可读占位；非法工具参数容错为空对象。它不会重写原始会话事件。HTTP 400/413 的业务码 `1261` 或明确长提示文本与流内同类错误归一为 `CONTEXT_WINDOW_EXCEEDED`；其余 4xx → `INVALID_REQUEST`。这两种请求问题不切换账号，调用方应减少上下文/工具或检查参数，而不是重试。其余错误只输出本地白名单文案，上游原文最多用于有界分类，不原样透传。
- 官方付费套餐与官方赠送的 Start Plan 是两种不同产品。ZCode Plan 页的套餐可用性来自官方**本机状态缓存**，不证明实时服务器权益；真实调用能力只由已选模型、付费账号与官方接口决定。Start Plan 余额投影在 `upstream-api.js` 中隔离显式付费套餐，只有缺少类型信息的旧响应退回全量聚合。付费推理失败返回脱敏终止错误，不输出上游正文或任何凭据。
- Start Plan 面板在过滤付费账号前保存一份完整的原始账号摘要。过滤后的 Start Plan 账号用于赠送余额、实时额度、账户卡与免费选号；原始摘要与过滤后的并集差额用于显示“已登录的其他套餐账号”轻量成员卡，只展示昵称/序号/渠道与两步确认删除，不读取或展示其订阅额度、进度条或选号开关，因此登录成功后不会看起来是 0 个账号。完整的原始摘要同时供“官方赠送 Start Plan · 活动抓取与领取”模块探领：被归入 ZCode Plan 的账号在领取模块标为“付费套餐账号”，可检查并领取官方赠送活动，但不会进入 Start Plan 的赠送额度展示、免费模型池或消耗付费额度。ZCode Start Plan 的设置面板不再渲染 OpenAI 兼容网关、API Keys 与分发密钥管理组件，也不请求对应管理接口；这些后端路由、组件定义及配置保留用于兼容。

## 运行时污染控制

- 三个部分共享同一个 `ctx`，但各自只注册自己的内容；`config.autoclaw` 与 `config.zcode` 不互相可见，也不能通过配置串改对方字段。
- 账号与令牌不集中到整合层：AutoClaw 继续走本机只读凭据，ZCode Start Plan 与 ZCode Plan 继续使用插件自己的账号存储；付费适配器只在本机内存中换取/缓存短期项目令牌，持久化的付费选择只有模型 ID。
- 不要在同一 profile 启用两个原版。供应商 id、工具名、`/api/autoclaw/*` 路由和若干 UI 座位按上游设计是独占的；本整合包不提供多实例命名空间。
- 根包没有运行时 npm 依赖；本地开发为了跑验证脚本临时装过的依赖不会进入发布包（`files` 白名单控制）。

## 目录与模块所有权

| 路径 | 所有权 | 说明 |
| --- | --- | --- |
| `index.js`, `src/`, `tests/` | 本整合项目 | 可以自由演进合并逻辑、付费适配器与契约测试 |
| `scripts/build-client.mjs`, 根 `client.js` | 本整合项目 | 生成器与生成物必须一起提交 |
| `vendor/autoclaw/` | AutoClaw 上游 + 整合适配 | MIT；当前副本的改动记录在 `UPSTREAM.md` |
| `vendor/zcode-startplan/` | ZCode 上游 + 本地适配 | GPL；已包含额度/赠额与宿主兼容修复；改动时遵守许可证与上游约定 |

具体修改清单见 [UPSTREAM.md](../UPSTREAM.md)，迭代流程见 [CONTRIBUTING.md](../CONTRIBUTING.md)。
