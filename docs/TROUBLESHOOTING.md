# 排障手册

先按“通用排查”确认是新环境/安装问题，还是某个上游自身的问题。这个整合包只负责把两者装进同一个 Host fiber 和一个浏览器客户端；**它不会改变上游账号的授权、额度规则或远程服务行为**。涉及凭据时请只提供脱敏信息，不要把真实 token、cookie、手机号或完整 profile 发到 issue。

## 通用排查顺序

1. **确认环境和版本**：Windows（AutoClaw 本机凭据读取需要 DPAPI）、Node.js `^22.19.0 || >=24.0.0`、DSH `^0.4.0-rc.2`（1.6.2 起；DSH 0.4.0-rc.1 可继续用 1.6.1，还停留在 0.3.x 请用 1.6.0）。在仓库目录运行 `node --version`、`npm run verify`；至少应看到语法/生成物检查通过、`tests` 全部通过。
2. **确认旧插件已禁用**：同一 profile 中只能启用 `dsh-connect-suite`，不能同时启用原版 `dsh-connect-autoclaw`、`dsh-zcode-startplan` 或两者的旧版本。
3. **确认 DSH 确实重启过**：安装、升级、本地 `link:` 修改源码、从 zip 覆盖后，重启 DSH 宿主并硬刷新页面（Windows `Ctrl+Shift+R`），确保旧模块没有留在进程或浏览器缓存里。
4. **确认配置在合并后的两个子树下**：`autoclaw` 与 `zcode`；旧版平铺配置不会自动迁移，见下。
5. **查看日志定位哪一半出错**：在 DSH 日志/开发者控制台按以下前缀搜索：
   - Host 侧：`[dsh-connect-suite]`、`connect-suite`、`autoclaw`、`zcode-start-plan`；
   - 浏览器侧：`[dsh-connect-suite] autoclaw client failed to apply` / `[dsh-connect-suite] zcode client failed to apply`。
   某半 apply/启动失败按设计不会拖垮另一半，但该半的界面/能力会缺失，日志里的第一条异常通常才是根因。
6. 如果怀疑是上游行为，再带着脱敏日志去读/提对应上游的 issue；整合层的差异见 [UPSTREAM.md](../UPSTREAM.md)。

升级到 DSH 0.4.0-rc.2 请使用 **1.6.2 或更新版本**，安装后完全重启宿主；只刷新页面不会替换旧模块。rc.2 调整的是经宿主文件服务创建文本的 POSIX 权限，本插件的选择/偏好文件直接原子写、敏感凭据继续私有权限，无需手工迁移文件权限；实际契约核对见 [验证记录](VERIFICATION.md)。DSH 0.4.0-rc.1 可继续用 1.6.1；1.6.1 的 `std:timer` 迁移与推理归属在 1.6.2 保留。0.4 将 Timer 移到 `std:timer` 并移除旧 `ctx.timer`，1.6.0 仍声明旧 `timer` 会在新宿主被引擎范围拦截，不要手工放宽 `engines.dsh`。推理请求保留供应商官方客户端 UA 并追加 DSH 归属；业务查询、登录和领取不追加推理归属，独立 ZCode 环境缺少可选 DSH peer 时降级保留自己的 UA。

## 插件页没有出现整合包/设置里仍出现独立入口

- **旧插件冲突**：在 DSH 的插件管理里停用并卸载原版两个插件，清理后重启。原版 id/条目名是 `dsh-connect-autoclaw`、`dsh-zcode-startplan`；整合包包名是 `dsh-connect-suite`，在插件页显示为 **Zcodivity**（fiber 名 `connect-suite`）。只禁用其中一个原版也可能导致图标/工具重复。
- **安装命令没有落到期望的 profile**：用 `dsh plugin --profile <你的profile> ...` 或 DSH GUI 插件页的“添加插件”确认装到了你实际启动的 profile。如果命令行里的 `dsh` 版本与桌面端不同，优先用你当前 DSH 窗口的插件管理界面。
- **`dsh plugin add github:...` 失败**：确认仓库已公开、GitHub CLI/DSH 所在环境能访问网络；不必为此把任何 GitHub token 写入插件配置。也可以手动 `git clone` 后用本地目录或 Release tgz 安装。
- **安装成功但没有生效**：DSH 要求重启宿主以重新加载 bundle。本地 `link:` 安装时，源码修改不会自动热重载 Host/Client 模块；重启后再试。确认根目录的 `client.js` 是最新生成物：`npm run check` 若报 stale，运行 `npm run build:client` 并重启。
- **仍看到独立的 AutoClaw 与 ZCode Start Plan 设置项**：确认加载的是本仓库生成的 1.2.2 或更新版根 `client.js`（`npm run check`），并重启/刷新旧客户端；唯一设置入口显示为“Zcodivity”，内部页签承载两边，不再各自占用设置侧栏。
- **ZCode Plan 页显示未检测到状态或“官方状态缓存尚未包含此套餐”**：先在本机官方 ZCode 桌面端或 CLI 登录并打开一次套餐页面，让官方生成/更新 `coding-plan-cache.json`，然后重试。也可设置官方 `ZCODE_DATA_BASE_DIR` 让插件定位自定义数据目录。该页只读官方状态缓存，不解密凭据；“未知”不等于未订阅。
- **ZCode Plan 显示可用，但 DSH 模型选择器没有付费模型**：先在 ZCode Plan 页确认付费账号已被实时额度归入（需出现在“付费 Coding Plan 账号”），并勾选模型后点击“保存已选模型”。1.5.6 起保存会替换适配器路由并发出 `llm/models-updated`，已加载新版的 DSH 客户端会即时重载目录，无需重启。如果仍不出现，请确认成功提示已显示且桌面端已经重启/重载到 1.5.6，再重开模型菜单；旧版 1.5.5 没有接入标准更新事件。未选择任何模型时不会注册可见的 `zcode-plan` 模型；未知套餐类型或额度查询失败的账号会保守留在 Start Plan，而不会出现在付费适配器候选中。
- **登录成功，ZCode Start Plan 的账号池里只有“付费 Coding Plan”成员卡、没有赠送额度**：这是预期的类型区分，不是登录失败或账号丢失。1.5.8 起，被归入 ZCode Plan 的付费账号会在 Start Plan 显示昵称、序号、渠道和两步确认删除，不展示其订阅额度、进度条或选号开关；这些内容在 ZCode Plan 页。该成员卡只说明本机已保存登录，不表示有赠送额度或免费选号资格。若要使用官方赠送活动，展开“官方赠送 Start Plan · 活动抓取与领取”：它仍使用过滤前的完整账号池，付费账号以“付费套餐账号”标记参与探测；标记不代表拥有资格，展开探测不消耗 captcha，真正领取或开启自动领取才会消耗机会与设备 captcha。如果账号是免费/类型未知，仍会在 Start Plan 显示普通额度卡；若显示卡片仍在旧版，确认桌面 DSH 已完全重启并加载 1.5.8。
- **ZCode Start Plan 设置底部没有 OpenAI 兼容端点、API Keys 或分发密钥入口**：1.5.8 起这是有意精简界面：这些区域与对应管理请求已从设置面板移除，后端路由、通用组件和兼容配置仍保留，不会自动开启本地网关。需要时请在配置或上游接口侧管理；不要把面板是否显示入口当作网关是否启用。
- **ZCode Plan 模型调用失败**：本插件使用官方付费 Anthropic 兼容通道，需有效付费套餐、启用且已归入的账号及本机可用的平台业务登录凭据；失败会返回脱敏错误并可能自动尝试下一个付费账号。先在 ZCode Plan 页核对账号状态与实时额度，并确认官方 ZCode 客户端/CLI 的付费套餐仍可用；不要把付费套餐加入 Start Plan 免费账号池。本整合包是社区适配器，实际模型和参数支持仍以官方接口为准。
- **ZCode Plan 提示上下文超出模型窗口 / `CONTEXT_WINDOW_EXCEEDED` / 上游错误码 `1261`（1.5.7）**：这是官方拒绝了长上下文，并非网络异常或免费额度耗尽。先新开一个会话，或减少历史附件、工具数量与冗长工具输出后再试；换付费账号不能扩大模型窗口。1.5.7 修复的是协议转换、错误识别和本地可读说明，不会自动裁剪你的原始历史或继续发送已被官方拒绝的旧记录。仍有旧泛化“通道不可用”提示时，确认加载的是 1.5.7（重启桌面 DSH）。
- **ZCode Plan 的「默认选择与回答偏好」怎么生效（1.6.0）**：打开“设置 → Zcodivity → ZCode Plan”并完全重启到 1.6.0，三个设置只在偏好区出现。推理等级与回答详略保存在插件的 `zcode-plan-preferences.json`，点「保存偏好」后下一次 `zcode-plan` 请求生效；输入框里显式选择的推理等级优先于默认推理，模型不支持的档位会回退，不会改动模型本身或 Start Plan 请求。回答详略是给模型的 system 提示，不是原生输出 token 上限，具体遵循程度取决于模型，用户明确要求的格式和详略仍优先。
- **「设为默认」失败、按钮不可用，或想恢复原来的默认模型**：1.6.0 的默认模型属于宿主 DSH 选择，不是插件独立设置。只有已保存且有效的 `ZCode Plan` 模型可以设为默认；成功会调用宿主默认模型服务并回读确认。宿主不提供该服务时显示不可用，保存没有回读成功则显示错误，不会提示已成功。想退回宿主内置/原有默认，点「恢复 DSH 内置默认」；它清理本插件对默认模型的覆盖，不承诺还原另一个插件曾经写入的值，也不改其它供应商的模型目录。若该模型已从 ZCode Plan 已选目录移除，先重新保存目录中的可用模型或恢复默认。
- **找不到截图中其它选项，例如速度、输入栏模型菜单、输入预测或推理摘要**：1.6.0 只为 ZCode Plan 增加了能真实验证的默认模型、默认推理等级与回答详略。标准/高速切换、模型菜单扩展、速度显示样式、输入预测 Beta 属于 DSH 宿主输入区或其它插件的供应商特性；推理摘要与原生输出详略需要官方付费通道明确支持。本版没有用仅外观的按钮冒充功能；需要时可继续在 DSH 自身界面调整。回答详略的“跟随模型”不会追加提示，换成“简洁/均衡/详细”才在 system 尾部追加受限说明。
- **偏好文件损坏、改坏或被删除**：偏好读取会按中性值 `auto` / `model` 回退，不影响插件其它部分；重新在面板选择并保存即可。请勿把 Start Plan 的账号/模型选择或 AutoClaw 配置复制进此文件，也不要提交真实配置到 issue。`zcode-plan-preferences.json` 与 `zcode-plan-selection.json` 是两个独立文件，只有偏好影响付费模型请求的默认推理和详略，不会影响免费 Start Plan。
- **ZCode Plan 提示上游拒绝请求格式或参数 / `INVALID_REQUEST`**：检查当前模型是否仍受官方付费接口支持、工具参数与配置是否合法、上下文是否超出窗口。它是请求问题，插件不会把同一请求转而发给其它付费账号或 Start Plan。1.5.7 会把正常 DSH 的 `system`、`assistant.tool-call`、`role: tool` 工具结果和后续提醒排成合法工具轮次，且不再把 Start Plan 的 CLI 提示混入；若仍报错，附带脱敏错误码与所用模型版本反馈，**不要发送令牌、Cookie 或完整私有会话**。已开始输出后的断流仍可能要求你检查结果并手动重试，避免重复工具副作用。
- **浏览器有旧缓存/旧 bundle**：先硬刷新；若刚升级整合包，在浏览器开发者工具的 Application/存储中清除本站点存储前请先备份重要数据。清理 localStorage 可能让上游面板的本地 UI 偏好（非账号池主体）复位。

## 配置校验失败/保存不了

- 典型报错：`未知的顶层配置项 "autoFailover"...`、`config.autoclaw 必须是对象`、`config.zcode 无效: ...`。
  - 这说明配置不是合并后的形状。把旧平铺字段移到 `autoclaw` 下；ZCode 字段移到 `zcode` 下。可用的最小配置：

    ```yaml
    config:
      autoclaw: {}
      zcode: {}
    ```

  - 不要同时保留旧平铺字段和嵌套字段。手动编辑前备份 profile；不要写入真实密钥。
- **某个字段的值被拒绝**：字段范围由上游实际校验器决定，不是 schema 描述本身。对照 [CONFIGURATION.md](CONFIGURATION.md) 的表格检查类型、最小/最大值与枚举。常见例子：
  - AutoClaw `refreshIntervalSeconds` 是 15–600 的整数；`contextOverrides` 每项是 8192–2097152 的数值；`disabledModels`/`imageDisabledModels` 应为字符串数组；`creditsPosition` 只接受 `input` 或 `below`。
  - ZCode `selectionOrder` 只接受 `expiry`/`manual`；`channel` 只接受 `cn`/`intl`；`captcha.mode` 只接受 `cdp`/`manual`；`models` 只能是字面 `auto` 或字符串数组；`autoClaim.intervalMs` 不得小于 300000。**`openaiGateway.lan` 不是当前版本接受的字段**，请删除；旧 README 中若出现它属于过时示例。
  - ZCode 的 `headTimeoutMs`/`readTimeoutMs` 小于等于 0 会回落默认值，而不是无限等待。
- **保存 AutoClaw 设置会重启吗？** 不应重启整个整合 fiber。AutoClaw 子树按上游原生语义是 `volatile`，只让 AutoClaw 运行时读取新快照；ZCode 子树是普通配置，保存它会按 DSH 普通配置流程重建整个整合 fiber。若保存 AutoClaw 时 ZCode 也在重启，先检查页面里改到的字段实际位于 `zcode` 还是全局，以及日志中保存请求的 config 路径；这可能是 DSH 版本行为与设计的差异，带着版本和日志提 issue。
- **导入旧配置/脚本**：把旧 AutoClaw 平铺配置整体搬进 `autoclaw:`，把旧 ZCode 平铺字段搬进 `zcode:`；只保留一个插件行的配置。不要将含旧保密字段的配置提交到 git。

## AutoClaw 面板/账号问题

- **“未找到本机 AutoClaw 登录态”或账号列表为空**：
  - 若想使用桌面端已有登录态，先确认 Windows 上 AutoClaw 桌面端确实已登录并至少成功打开过一次；也可以直接在 AutoClaw 账号管理中通过面板的手机号验证码或微信入口登录，无需桌面端已登录。
  - 点击 AutoClaw 连接卡的“刷新”。桌面账号仍读不到时，退出并重开 AutoClaw 让其本机会话/令牌刷新后，再在 DSH 刷新。
  - 面板登录的账号与带刷新令牌的桌面端账号由插件保存在 `~/.dsh/autoclaw-accounts.json`（请勿提交或分享该文件），访问令牌临期时会自动续期；若卡片显示刷新被拒绝或已过期，请在面板重新登录，桌面端账号也可回到 AutoClaw 客户端重新登录后重扫。插件不写回桌面端凭据文件。若运行中的 DSH 仍是旧模块，请重启 DSH 后再刷新。
  - 只有 Windows 才支持本机桌面凭据读取（DPAPI + AES-GCM）。Linux/macOS 仍可使用面板内登录，但离线测试不代表能读取真实桌面账号。
- **重启后回到了别的 AutoClaw 账号，或切换时提示保存失败**：面板登录账号的当前选择同时保存在 DSH 设置与插件会话文件。DSH 配置只读或写入失败时，面板会显示持久化警告但继续使用本次选择；下一次成功保存其他设置会自动补写。若手动编辑了 DSH 配置中的 `selectedAccountKey`，重启时以被修改的配置值为准；可再次点击“设为当前”同步两边。
- **如何退出或切换 AutoClaw 账号**：点击对应账号卡片的“设为当前”切换优先账号，卡片上的“退出”只移除该面板登录账号，不会删除其他账号或 AutoClaw 桌面端文件；退出后优先账号为空时自动选择剩余可用账号。
- **自定义数据目录后找不到账号**：`autoclaw.userDataDir` / `autoclaw.tokenCacheDataDir` 默认为空表示自动探测。只有你确实知道 AutoClaw 安装的自定义位置时才覆盖；填错路径会读不到。把两项恢复为空再试。不要填网络共享或不明目录。
- **积分/模型刷新过期或不显示**：先手动点刷新；`showComposerCredits` 控制输入区/下方入口，`creditsPosition` 需为 `input` 或 `below`；刷新间隔是 15–600 秒。是否展示具体余额受 AutoClaw 返回与当前账号状态影响；没有积分不等于授权失败。
- **自动切换账号**：`autoFailover: true` 时也只会在**尚未产生输出**且遇到鉴权失败/模型限流时尝试其它可用账号，不会重放已输出内容。`selectedAccountKey` 留空表示自动选；如果指定了失效账号键，先清空或选择有效账号。手动选定的账号未必会按自动切换逻辑跳到别的账号，按面板状态核对。
- **测速/发消息消耗积分**：模型行的“测速”会发真实模型请求，可能消耗上游积分；普通刷新/积分读取/保存设置不发送测试对话。不要在不了解额度时反复测速。
- **`autoclaw_manage` 工具或 `/api/autoclaw/*` 返回鉴权错误**：管理接口由 DSH WebServer 执行会话认证（路由声明 `auth: 'required'`）；浏览器/脚本需要与当前 DSH 会话一致。若已升级到 1.2.1 仍提示旧连接快照异常，请确认实际加载的是新 bundle 并重启宿主；不要绕过鉴权或在 issue 里公开你的 token。具体工具参数以 `autoclaw_manage` 的描述与上游 README 为准。

## ZCode 账号池、领取与选择

- **登录失败/验证码不显示**：确认 `zcode.channel`（`cn` 对应智谱国内站，`intl` 对应 Z.AI 国际站）与账号对应；默认验证码模式 `cdp` 使用本地桌面浏览器/CDP，需要 DSH 桌面宿主环境能启动相应 Electron 调试端口。若 `debugPort` 被其它程序占用，改一个空闲端口（1–65535）或按上游面板指引改用 `manual` 粘贴验证码参数。`captcha.origin` 默认 `https://zcode.z.ai/`，不要随意改成非 http(s) 或不受信页面。
- **登录成功但模型目录为空/没有赠送额度**：账号可能没有资格、地区/渠道不匹配、权益尚未到账或上游接口临时异常。先在 ZCode 面板看该账号的权益/领取状态；必要时在面板中手动刷新/领取。`models: auto` 跟随上游目录与权益；如果设置了 `models: [...]` 白名单，不在白名单里的模型不会显示，先恢复 `models: auto` 排除配置因素。上游目录缓存默认 `modelCacheMs: 600000`（10 分钟），修改后可等待或重启；不要把它设为负数。
- **过了很久才出错**：`headTimeoutMs` 默认 90000、`readTimeoutMs` 默认 180000；网络异常或上游排队的表现可能受这两个值影响。小于等于 0 会回落默认，不会变成“无限超时”。
- **选号不是自己想要的结果**：默认 `selectionOrder: expiry`（快过期先用）；想固定优先某账号用 `manual` 并在面板手动置顶。自动领取默认关闭（`autoClaim.enabled: false`），需要去面板手动领取或按上游说明开启；开启后 `autoClaim.intervalMs` 最小 300000 毫秒。
- **保存 ZCode 设置后短暂断开/页面重建**：这是普通配置子树的设计行为（重建整个整合 fiber），不是账号被删。如超过正常时间仍不可用，检查 Host 日志中 ZCode apply 的异常；另一套 AutoClaw 也会随整个整合 fiber 重载，随后按 AutoClaw 自己的 volatile 状态恢复。
- **数据与卸载清理**：ZCode 插件数据默认在 `~/.dsh/zcode-start-plan`（被 `zcode.dataDir` 覆盖时以该目录为准）；账号池/领取状态由上游管理。需要彻底移除账号时先在 ZCode 面板按上游功能退出/删除账号，再视需要备份后清理该数据目录。不要删除 AutoClaw 桌面端的原始登录数据，也不要手动编辑加密缓存。

## 本地端点、端口或网络问题

- `zcode.endpoint.enabled`（默认关闭，端口 17899）与 `zcode.openaiGateway.enabled`（默认关闭，端口 17900）是两个独立开关。端口范围为 0–65535，**0 不是“关闭”**，关闭请用 `enabled: false`。端口只用于回环地址，设计上供本机客户端使用，不要通过反向代理/防火墙暴露到公网。
- 启动失败/端口占用：先用系统工具（PowerShell `Get-NetTCPConnection -LocalPort 17899` 或 `netstat -ano | findstr :17899`）确认占用，再改配置中的端口并重启 DSH（ZCode 子树会重建整合 fiber）。
- 模型请求返回错误时先看是哪一层：DSH 显示的供应商标识应是 `autoclaw`、`zcode-plan` 或 `zcode-start-plan`（Start Plan 每账号栏位可能附带账号标识）。如果原版还开着，请求可能打到了旧实例；如果配置了自定义 `zcode.provider` 或 `displayName`，统一选号栏位用你改后的名字，而每账号栏位仍按上游规则注册。改回默认值可排除命名问题。
- 上游服务限流、地区限制、风控或额度耗尽都是远程服务行为。不要试图用此插件绕过认证或访问控制；账号相关合规责任由使用者承担。

## 测试/开发时的问题

- **`npm test` 有失败**：先运行 `npm run check` 看是否仅 `client.js is stale`；如果是，运行 `npm run build:client` 后重跑 `npm run verify`。如果源码/生成器确实有冲突再调试。
- **`npm run test:upstream:zcode` 在别的机器失败**：该测试从本机 DSH 桌面 profile 的 `node_modules` 解析 `@deepseek-ai/*` 宿主依赖。没有该 profile（干净 CI、新机器）时先安装/初始化对应 DSH 桌面端，或只运行根回归 `npm run verify`；不要把个人 `node_modules` 提交进仓库。
- **找不到 `test:upstream:autoclaw`**：这是有意从根脚本移除，不是安装漏了。AutoClaw 上游原始套件直接对 vendor 跑会有 7 项已知失败（`Config` 导出已刻意移除；`@deepseek-ai/dsh-llm` 在源码目录无法解析）。详见 [UPSTREAM.md](../UPSTREAM.md)。
- **`npm run verify` 显示生成物一致但语法错误**：`check` 中的 `node --check` 会定位到文件与行号；先修源（vendor 客户端或 `scripts/build-client.mjs`），不要手改根 `client.js`。
- **Node 版本报 `ERR_REQUIRE_ESM`/语法不支持/engine 不匹配**：升级到 `^22.19.0 || >=24.0.0`。根测试不需要 `npm install`；若上游 ZCode 测试需要宿主依赖，仅从合法安装的 DSH profile 解析。
- **本地开发改了 vendor 但运行没变化**：你改的是生成物来源，需 `npm run build:client` 并重启 DSH；确认 `npm run check` 通过，且 DSH 安装的是这个目录/最新 tgz 而非旧 Release。

## 打包与 GitHub 安装问题

- **`npm pack` 失败**：它先运行 `prepack`（`npm run build:client && npm run check`）。先在同一目录 `npm run verify` 修复；报错信息会指出语法、上游锚点不匹配或生成物漂移。需要 Node 与 npm 在 PATH；根没有第三方依赖，不需要 `npm install`。
- **安装 tgz 后功能缺失**：确认 tgz 是当前版本：`tar -tzf dist/dsh-connect-suite-<version>.tgz | head -30` 应包含 `package/index.js`、`package/client.js`、`src/`、`vendor/`、`locale/` 等；`files` 白名单漏了新增运行文件时把它加入 `package.json`。之后 DSH 重启。
- **GitHub 直接安装到了旧提交/tag**：确认远端默认分支已推送最新提交；若使用带 ref 的规格（`github:owner/repo#ref`），不要指向旧 tag。Release 资产只在创建 Release 后才出现在 Releases 页面；只用 `git tag` 不会自动上传 tgz，除非配置了 CI。
- **发布前必须过检查**：见 [CONTRIBUTING.md](../CONTRIBUTING.md) 的发布步骤；先更新 `package.json` 的 `version` 与 `dsh.version`、`CHANGELOG.md`，再 `npm run verify`、`npm pack --pack-destination dist`，确认 git 工作树干净后打 tag。

## 报 issue 时请附上

1. 操作系统、Node 版本、DSH 版本与整合包版本（`package.json` 的 `version`）；是否同时启用了其它连接类插件。
2. 你改了哪些配置字段（隐藏 token/cookie/手机号/账号标识，只写字段名和可选的安全值类型）。
3. 已采取的最小复现步骤：重启宿主、刷新、硬刷新、禁用旧插件后是否仍发生。
4. 脱敏后的日志片段，尤其是 `[dsh-connect-suite]`、`autoclaw`、`zcode-start-plan` 相关错误的第一行与堆栈。
5. 已自行验证的结果（如 `npm run verify` 是否 19/19、是否本地 `link:` 安装、是否改过源码/上游快照）。

安全提醒：如果误把凭据提交到了公开仓库或贴到 issue，请立刻在所有相关服务中吊销并轮换；仅删除消息/提交不足以消除泄露。不要指望插件作者或上游能替你恢复账号或免费额度。
