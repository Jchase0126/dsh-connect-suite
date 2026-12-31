# 配置参考

整合插件在 DSH 中只有**一行配置**，形状固定为：

```json
{
  "autoclaw": {},
  "zcode": {}
}
```

在插件行里它位于 `config` 字段下。通常建议通过 Zcodivity 设置中的 ZCode Plan / ZCode Start Plan / AutoClaw 页签（AutoClaw 在最右侧）修改对应配置；手动编辑时请保留嵌套结构。两个子树都可省略，空对象解析为各自上游默认值。顶层只允许 `autoclaw`、`zcode`；任何旧的原版平铺字段都会被拒绝并提示放到对应子树。ZCode Plan（官方付费套餐）没有独立配置项、独立凭据或独立账号池：它的状态只读官方 ZCode 的本机缓存，模型选择单独保存在 `zcode` 数据目录下的 `zcode-plan-selection.json`，付费适配器复用现有账号池中已识别的付费账号，不能加入 Start Plan 免费账号池。

## ZCode Plan 偏好与 DSH 默认模型（v1.6.0）

ZCode Plan 页的「默认选择与回答偏好」**不写入**插件的 `autoclaw` / `zcode` 配置子树。两个本地偏好保存在插件 ZCode 数据目录下的 `zcode-plan-preferences.json`，版本为 `1`；推荐通过面板保存，不建议手动编辑。文件不存在、JSON 损坏、超过 16KB、未知版本或字段值非法时读取回退中性默认，不会中断面板或模型请求；写入则先校验并在同目录临时文件落盘后替换，显式保存后由服务端回读。

| 偏好 | 可选值 | 中性默认 | 实际行为 |
| --- | --- | --- | --- |
| `defaultReasoningEffort` | `"auto"`、`"low"`、`"high"`、`"max"` | `"auto"` | 仅当已保存模型目录声明支持该档位时才将其作为模型默认推理等级；`auto`、不支持或读取异常时回退模型自身默认。用户在输入框显式选档始终优先。修改偏好不会改写 DSH 全局默认模型 |
| `responseDetail` | `"model"`、`"concise"`、`"balanced"`、`"detailed"` | `"model"` | `model` 不追加内容；其它档位为 ZCode Plan 请求的 system 追加「先结论/详略按需要」的指令，并注明不覆盖用户明确要求。它是提示词偏好，不是原生 `verbosity` 参数，也不更改 `max_tokens` |

`POST /api/zcode-plan/preferences` 只接受上述两个字段，保存成功才返回回读后的偏好；读取为 `GET /api/zcode-plan/preferences`。两个路由以及下面的默认模型写操作都要求已认证的 DSH 会话。

**「设为默认」修改的是宿主 DSH 的默认模型选择**：`POST /api/zcode-plan/default-model` 的 `{ "model": "<已保存的 zcode-plan 模型 id>" }` 通过宿主 `llm.defaultModel` 服务写入 `provider: "zcode-plan"` 与对应模型，并回读确认。模型必须仍在 ZCode Plan 已选并已注册的目录中；不会为其它供应商设置默认模型，也不修改其模型目录。`{ "action": "reset" }` 通过宿主配置编辑器清理本插件对默认模型的覆盖并回读继承状态，恢复到宿主内置/原有效默认；它不是其它插件旧值的通用备份。宿主未提供相应服务或不能成功回读时界面显示不可用/失败，不伪造成功。默认模型属于宿主共享偏好，不是本插件配置文件里第三个字段，也不会由 Start Plan 或 AutoClaw 请求读取这两个偏好。

## AutoClaw 子树（volatile 热更新）

| 字段 | 默认值 | 校验/范围 | 说明 |
| --- | --- | --- | --- |
| `selectedAccountKey` | `""` | 字符串，≤128 字符 | 优先使用的账号标识；留空自动选择。面板“设为当前”也会把最新选择写入 `~/.dsh/autoclaw-accounts.json` 作为降级副本：DSH 配置暂时不可写或读到时为空，重启仍恢复会话选择；若检测到 DSH 配置被外部明确改为其他值，则以新的配置值为准 |
| `autoFailover` | `true` | 布尔值 | 尚未输出且鉴权失败/模型限流时是否切到其它可用账号；输出后不重放，测速不换号 |
| `showComposerCredits` | `true` | 布尔值 | 会话内积分入口总开关 |
| `creditsPosition` | `"input"` | `input` 或 `below` | 积分显示在输入框内还是输入框下方 dock；两处互斥 |
| `refreshIntervalSeconds` | `60` | 15–600 的整数（秒） | 可见连接卡/积分入口的元数据刷新间隔 |
| `disabledModels` | `[]` | 字符串数组，≤200 项，每个 ID 非空且≤160 字符；自动去重 | 在选择器中隐藏的 AutoClaw 模型 ID |
| `imageDisabledModels` | `[]` | 同上 | 禁止向这些 AutoClaw 模型发送图片输入 |
| `contextOverrides` | `{}` | 对象，≤200 项；值为 8192–2097152 的整数；拒绝 `__proto__`、`prototype`、`constructor` 等键 | 按模型 ID 覆盖上下文窗口上限 |
| `userDataDir` | `""` | 字符串 | AutoClaw 桌面数据目录覆盖；留空自动探测。当前包装器保留该字段并透传，不把它当作普通设置写入 |
| `tokenCacheDataDir` | `""` | 字符串 | token 缓存目录覆盖；留空自动探测。同上 |

未知 AutoClaw 字段会抛 `TypeError`（含 `config.autoclaw 无效` / `config.autoclaw 未知设置: ...` 信息）。非法值不会静默写入。

AutoClaw 整个子树在 schema 中带 `meta.volatile = true`，由 `src/volatile.js` 包装成稳定引用：

- 引用对象身份不变，`get()` 返回当前冻结快照。
- 写入通过 `Symbol.for('cosmokit.volatile.write')` 方法完成，旧快照不被修改。
- DSH 只对 `autoclaw` 的差异走 `_commitVolatile` 路径，所以保存 AutoClaw 设置不会重启 ZCode；其运行时由上游自己的 `loader/volatile-update` 监听器热更新。
- 若修改 `userDataDir` / `tokenCacheDataDir`，上游会清空扫描与目录缓存并重新扫描。

## ZCode 子树（普通配置，变更重建 fiber）

| 字段 | 默认值 | 校验/范围 | 说明 |
| --- | --- | --- | --- |
| `provider` | `"zcode-start-plan"` | 非空字符串 | DSH 内的 provider id；除非做自定义路由，否则不要改 |
| `displayName` | `"ZCode Start Plan（赠送免费 plan）"` | 字符串 | 模型选择器里的显示名 |
| `models` | `"auto"` | `"auto"` 或字符串数组 | `"auto"` 跟随上游目录与权益；数组可作为白名单 |
| `accountProviders` | `true` | 布尔值 | 是否为每个启用账号注册独立供应商栏位 |
| `selectionOrder` | `"expiry"` | `expiry` 或 `manual` | 统一选号顺序：快过期先用 / 手动置顶优先 |
| `headTimeoutMs` | `90000` | 整数（毫秒）；≤0 回落默认 90000 | 首内容超时 |
| `readTimeoutMs` | `180000` | 整数（毫秒）；≤0 回落默认 180000 | 流内事件间隔超时 |
| `modelCacheMs` | `600000` | ≥0 的整数（毫秒） | 上游模型目录缓存时长 |
| `dataDir` | `""` | 字符串 | 插件数据目录；留空默认 `~/.dsh/zcode-start-plan` |
| `channel` | `"cn"` | `cn` 或 `intl` | 登录渠道：bigmodel.cn（国内智谱）/ Z.AI 国际站 |
| `captcha.mode` | `"cdp"` | `cdp` 或 `manual` | `cdp` 用桌面宿主浏览器自动产出；`manual` 手动粘贴验证码参数 |
| `captcha.debugPort` | `9229` | 1–65535 的整数 | 验证码载体使用 Electron 远程调试端口 |
| `captcha.origin` | `"https://zcode.z.ai/"` | 以 `http` 开头的字符串 | 验证码页面 origin |
| `endpoint.enabled` | `false` | 布尔值 | 启用本地 Anthropic 兼容端点 |
| `endpoint.port` | `17899` | 0–65535 的整数 | Anthropic 兼容端点端口 |
| `openaiGateway.enabled` | `false` | 布尔值 | 启用本地 OpenAI 兼容网关 |
| `openaiGateway.port` | `17900` | 0–65535 的整数 | OpenAI 兼容网关端口 |
| `autoClaim.enabled` | `false` | 布尔值 | 是否定时扫描并自动领取新 plan |
| `autoClaim.intervalMs` | `1800000` | ≥300000 的整数（毫秒，最少 5 分钟） | 自动领取扫描周期 |
| `statusTool` | `true` | 布尔值 | 注册 `zcode_start_plan_status` 状态工具 |

ZCode 默认值直接来自 `vendor/zcode-startplan/index.js` 的 `resolveConfig({})`，校验直接调用上游 `validateConfig`，因此不会与上游漂移。错误信息带 `config.zcode 无效` 前缀并保留上游原文。

> 上游 README 中个别较旧的示例字段（例如 `openaiGateway.lan`）在当前 1.0.13 上游校验器中并不被接受；包装器没有新增该字段。以上表与 schema 为准。上游账号数据、分发 key、领取状态不在这里，而在 `dataDir` 指定的插件数据目录。

## 完整示例

```yaml
config:
  autoclaw:
    selectedAccountKey: ''
    autoFailover: true
    showComposerCredits: true
    creditsPosition: input
    refreshIntervalSeconds: 60
    disabledModels: []
    imageDisabledModels: []
    contextOverrides:
      zai_glm-5.3-flash: 262144
    userDataDir: ''
    tokenCacheDataDir: ''
  zcode:
    provider: zcode-start-plan
    displayName: ZCode Start Plan（赠送免费 plan）
    models: auto
    accountProviders: true
    selectionOrder: expiry
    headTimeoutMs: 90000
    readTimeoutMs: 180000
    modelCacheMs: 600000
    dataDir: ''
    channel: cn
    captcha:
      mode: cdp
      debugPort: 9229
      origin: https://zcode.z.ai/
    endpoint:
      enabled: false
      port: 17899
    openaiGateway:
      enabled: false
      port: 17900
    autoClaim:
      enabled: false
      intervalMs: 1800000
    statusTool: true
```

只写想覆盖的字段即可；部分对象字段（如 `captcha`、`endpoint`、`openaiGateway`、`autoClaim`）会与默认值合并。不要写 `token`、`apiKey`、`password`、`cookie` 到配置。

## 整合层导出 API（便于二次开发）

`index.js` 重新导出：

- `Config`：根 schema，可像函数一样调用 `Config(value)` 得到规范化结果，也可通过 Standard Schema 的 `~standard.validate` 获取值或 issues。
- `AUTOCLAW_DEFAULTS`、`ZCODE_DEFAULTS`、`AUTOCLAW_KEYS`、`ZCODE_KEYS`：冻结的默认值与字段名。
- `validateAutoclawConfig(raw)`、`validateZcodeSubtree(raw)`、`validateMergedConfig(value)`：分别校验子树或整棵树，非法输入抛错。
- `VOLATILE_WRITE`、`createVolatile`、`isVolatile`、`volatileEntries`、`updateVolatile`：volatile 协议辅助函数。
- `AutoClawRuntime`、`createHttpAdapter`：上游导出的 AutoClaw 运行时构造器与适配器工厂。

### 新增/修改字段的落点

- **AutoClaw 新字段**：编辑 `vendor/autoclaw/src/settings.js` 的 `DEFAULT_SETTINGS` 与 `validateSettings`，再在 `src/config.js` 的 `autoclawSchema` 中补投影（type/meta/default/description 等），并在 `tests/config.test.mjs` 或新的整合测试中锁定校验与热更新语义。如果验证逻辑仍依赖上游，优先让 `src/config.js` 复用而不是重复写一份。
- **ZCode 新字段**：更新 `vendor/zcode-startplan/index.js` 的 `DEFAULT_CONFIG` / `resolveConfig` / `validateConfig`；`ZCODE_DEFAULTS` 自动跟随。`describeZcodeValue` 会按默认值类型生成 schema 节点；若新字段有特殊联合类型（类似 `models` 的 `"auto" | string[]`）或说明文字，需在 `ZCODE_DESCRIPTIONS` 与 schema 生成处补充，并新增测试。
- **需要改变 volatile 边界**：同时改 `src/config.js` 的 `meta.volatile`、`index.js` 的 `isResolvedRoot` 判断和 `tests/volatile.test.mjs`；不要只改 schema 标志，否则 DSH 热路径可能拿到普通对象。
- 保持根 `Config` 对空输入、非对象输入、未知顶层字段的错误行为不变；这些是迁移提示的一部分。
