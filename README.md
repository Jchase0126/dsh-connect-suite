# dsh-connect-suite

把 [dsh-connect-autoclaw](https://github.com/Haruka06317/dsh-connect-autoclaw) 与 [dsh-zcode-startplan](https://github.com/Venshell/dsh-zcode-startplan) 合并为一个 DeepSeek Harness（DSH）插件包：**一次安装、一个 Host fiber、一个浏览器客户端、一个配置入口、一个统一设置入口**。设置入口提供 **AutoClaw / ZCode Plan / ZCode Start Plan** 三个页签；**ZCode Plan（官方付费 Coding Plan）与 ZCode Start Plan（官方赠送额度）是不同产品，不能互相替代**。

> 这是社区整合项目，不是 DeepSeek、AutoClaw 或 ZCode 的官方发行版。供应商名称与商标归各自权利人所有。

## 整合了什么

| 能力 | AutoClaw | ZCode Plan | ZCode Start Plan |
| --- | --- | --- | --- |
| 接入对象 | 本机 Windows AutoClaw 桌面端已登录账号及积分 | 官方 ZCode 桌面端/CLI 的**付费 Coding Plan** 本机状态、已登录账号池中的付费账号实时额度与官方付费模型通道 | `zcode.z.ai` **官方赠送额度**的多账号池 |
| 模型供应商 ID | `autoclaw` | `zcode-plan`（保存勾选的付费模型后出现在 DSH 模型选择器） | `zcode-start-plan` |
| 账号与凭据 | 读取本机桌面端登录态（DPAPI + AES-GCM 解密后仅在内存使用）；到期时用官方刷新网关自动续期，并兼容 2.9 的 `access_token` 响应与稳定设备标识；刷新后的令牌仅保存在插件自有会话文件，不写回 AutoClaw 文件。也支持面板内手机/微信登录与多账号切换 | 读取本机官方 `coding-plan-cache.json` 的可用性标志；通过额度接口归类已有账号池中的付费账号；推理时使用本机账号已有的 BigModel/Z.AI 业务登录凭据换取短期官方项目令牌，**不在界面或日志输出凭据，不解密官方 `credentials.json`，不把付费账号当作赠送额度展示** | 插件自己的账号存储；支持面板内设备登录、领取额度、按到期时间或手动选号；保留经 ZCode Plan 接口归类为付费的已登录账号记录，但在 Start Plan 只显示轻量登录成员卡，不展示/使用其订阅额度，也不让其参与赠送额度的免费选号 |
| 主要界面 | 设置 → 模型中的连接卡、会话内积分徽章或下方 dock、模型测速 | 独立页：BigModel Coding Plan（智谱）与 Z.AI Coding Plan（国际站）官方可用性、付费账号实时 5 小时/每周额度与剩余比例进度条、官方公开付费模型勾选与保存；保存后即时通知 DSH 刷新模型目录，在模型选择器选择 `ZCode Plan` 模型即可通过本插件直连官方付费通道 | 账号池面板（赠送账号的 5 小时/每周实时额度、重置时间与主动重置只读状态、Start Plan 资格预览与实际用量/到期、独立“官方赠送 Start Plan”活动抓取与领取模块、余额桶）、左侧栏入口、每账号模型栏位与统一选号。登录成功后账号会出现在本页；被归入 ZCode Plan 的付费账号也保留为独立轻量成员卡（昵称/渠道/两步确认删除），但不显示订阅额度、进度条或选号开关。领取模块使用完整账号池，因此付费账号也可检查并领取官方赠送活动，但不会进入 Start Plan 的模型选号或赠送额度展示。设置页不再显示 OpenAI 兼容端点、推理端点与 API Keys/分发密钥管理区；后端配置和接口保留兼容 |
| 工具与管理接口 | `autoclaw_manage` 工具；由宿主 WebServer 做会话认证的 `/api/autoclaw/*` 管理接口 | 宿主鉴权的 GET `/api/zcode-plan/overview`、`/api/zcode-plan/models`（读取候选/保存选择）、`/api/zcode-plan/accounts` 只读归类接口 | 账号池状态工具；可选本地 OpenAI 兼容端点与推理端点（仅保留已有后端配置/接口，设置面板不再展示入口）；`/api/zcode-start-plan/paid-accounts` 只读接口供面板区分付费账号，不再把登录成功的账号整卡隐藏 |
| 上游快照 | `0.2.0`（MIT） | 本项目新增的官方通道适配层（复用 Start Plan 的凭据存储与流转换工具） | `1.0.13`（GPL-3.0-or-later） |

两套上游的详细能力说明保留在 [vendor/autoclaw/README.md](vendor/autoclaw/README.md) 与 [vendor/zcode-startplan/README.md](vendor/zcode-startplan/README.md)。本仓库的整合入口是 [index.js](index.js) 和生成的 [client.js](client.js)。

## 已验证范围

当前环境实际做过以下验证（详见 [docs/VERIFICATION.md](docs/VERIFICATION.md)）：

- `npm run verify`：语法/生成物一致性检查通过，整合层与客户端整合测试 **81/81 通过**（含三页签、ZCode Plan 缓存/付费模型候选选择与实时目录刷新、真实付费适配器契约/凭据交换/SSE、真实 DSH 角色与工具历史的协议转换、历史修复、图片与标准上下文超限/请求无效错误、HTTP/流式错误脱敏、网络故障转移与 502 单次重试、付费账号归类与额度进度条、Start Plan 中付费账号只显示成员卡且隐藏端点/API Keys 区块，以及既有统一设置、认证、懒加载、续期与签到回归；1.6.0 新增偏好读写/路由、默认模型控制器、偏好如何进入请求和客户端控件行为的 16 项回归）。
- AutoClaw 相关离线回归（登录/设备标识/启动会话 + 客户端渲染与语言契约）**87/87 通过**；并用本机真实官方 AutoClaw 凭据完成一次刷新与模拟重启复用验证。
- `npm run test:upstream:zcode`：ZCode 上游离线回归 **379/379 通过**（含实时额度、主动重置、Start Plan 预览与实际用量/到期、付费账号归类、登录后的付费账号成员卡可见性/无订阅额度展示/两步删除、官方赠送 Start Plan 活动领取模块对完整账号池可见的端到端渲染与源码回归）。
- DSH `0.3.0` 图片请求目标契约回归：AutoClaw 与 ZCode 的图片适配器/附件解析 **101/101 通过**，使用 `maxImageBytes` 与 `imageTargetBytes`（不再发送旧 `maxBytes`）。
- 用 DSH `0.3.0-rc.5` 的插件加载器做投影检查：合并后的嵌套配置 schema 被接受；AutoClaw 子树保持 `volatile`，ZCode 子树为普通配置。
- 在隔离的 DSH profile 中执行 `dsh plugin add <本地目录>`：包被登记进 bundle 列表，`--dump-config` 能解析出 `connect-suite` 行。
- `npm pack` 生成 `dsh-connect-suite-1.6.0.tgz`（`prepack` 构建与检查通过）；`1.1.0` 的 `.tgz` 曾通过发布包内容检查，`1.0.0` 的 `.tgz` 曾安装到另一隔离 DSH profile 并通过 `--dump-config` 确认可被加载器登记。1.6.0 另用实际生成的浏览器组件与整合 CSS 做离线 Chromium 渲染截图检查；不是桌面窗口中实际点击验收。
- 真实本机探测：`/api/zcode-start-plan/paid-accounts` 正确识别 1 个 BigModel 付费账号并返回其 5 小时/每周额度，响应未泄露凭据；官方公开目录实际返回 5 个付费候选模型；新适配器通过官方项目令牌真实调用 `GLM-5.4` 成功返回文本「可用」与正常 `stop`。1.5.7 另经真实付费 `GLM-5.3-Flash` 做小额工具历史协议验证：收到正常 `stop` 并准确复述模拟工具结果；一份真实 DSH 工具会话的新请求体被官方端点接受。这些不是桌面窗口中的整段旧会话续跑验收。

**未在本机完成的验证：**AutoClaw 已验证一次真实本机凭据刷新和模拟重启复用，但没有在正在运行的桌面 DSH 窗口里完成全部交互式 UI 点击、真实推理请求或付费测速；ZCode Start Plan 的领取仍以离线契约与只读探测为准，未实际消耗活动资格或设备 captcha 执行领取。ZCode Plan 已通过同一适配器真实调用官方付费通道；1.5.7 的小额付费验证与真实会话重放不等同于在重启后的桌面 DSH 内手动完成整段旧会话续跑，超长历史仍会被官方以 1261 拒绝并需要新开会话或压缩。1.5.8 的登录后成员卡、隐藏端点/API Keys 已验证生成物、源码、组件渲染和回归测试，但没有在重启后的桌面窗口里点击验收；面板隐藏入口不删除后端配置/接口。1.6.0 的默认模型写入/恢复、新推理默认与回答详略仅完成控制器、路由、协议与组件离线验证，并与本机宿主接口源码核对；没有在重启后的桌面窗口实际点击、改写默认模型或发送新的真实偏好推理请求。1.5.6 的目录即时刷新和赠送活动领取模块的历史验证保持不变。桌面 DSH 需重启或重载插件后才加载 1.6.0 新模块。已知限制与排查见 [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)。

## 安装

要求：Windows（AutoClaw 本机凭据读取依赖 Windows DPAPI）、Node.js `^22.19.0 || >=24.0.0`、DSH `^0.3.0-rc.5`。

### 1. 先处理旧插件

**不要在同一 profile 同时启用原版 `dsh-connect-autoclaw`、原版 `dsh-zcode-startplan` 和本整合包。**三个包会注册相同的供应商标识、工具或路由，导致冲突或重复界面。先禁用或卸载两个原版，再安装 `dsh-connect-suite`；升级前备份你的 DSH profile 配置。

旧插件**配置不会自动迁移**。安装后在“Zcodivity”设置入口的 AutoClaw 或 ZCode Start Plan 页签中重新保存，或按下文“配置”手动写入 `autoclaw` / `zcode` 两个嵌套子树。ZCode Plan 没有独立账号存储或配置子树，其模型选择保存在插件数据目录的 `zcode-plan-selection.json`。

### 2. 选择一种安装方式

**A. 从 GitHub 安装（DSH CLI）**

```bash
dsh plugin --profile <你的profile> add github:Jchase0126/dsh-connect-suite
```

`dsh plugin` 会把参数转交给 profile 目录中的 pnpm；上面的命令适合能用 `dsh` 命令启动 DSH 的环境。

**B. 从 Release 的 `.tgz` 安装（适合桌面 GUI）**

从 [Releases](https://github.com/Jchase0126/dsh-connect-suite/releases) 下载最新 `dsh-connect-suite-1.6.0.tgz`，在 DSH 的“插件 → 添加插件”里选择该文件；或使用 CLI：

```bash
dsh plugin --profile <你的profile> add ./dsh-connect-suite-1.6.0.tgz
```

**C. 从源码目录安装（推荐给后续迭代）**

```bash
git clone https://github.com/Jchase0126/dsh-connect-suite.git
cd dsh-connect-suite
dsh plugin --profile <你的profile> add .
```

本地目录安装通常会以 `link:` 形式登记，修改源码后需要重启 DSH 才会加载新代码。

### 3. 重启并验收

1. 安装/更新后按 DSH 提示重启宿主，确保旧模块已从进程卸载。
2. 打开插件页确认只出现 **Zcodivity**（fiber 名 `connect-suite`），没有同时加载两个原版。
3. 打开“设置”，应只看到 **Zcodivity** 一个入口；点开后用顶部 **AutoClaw / ZCode Plan / ZCode Start Plan** 三个页签切换。默认只挂载 AutoClaw，首次点到 ZCode Plan 才读取本机付费套餐状态，首次点到 ZCode Start Plan 才加载赠送账号池。
4. 刷新状态并确认三个页签。ZCode Plan 的“可用”表示官方本机缓存把该付费套餐记为已登录/可用；勾选并保存模型后，回到 DSH 模型选择器选择 `ZCode Plan` 分组即可发送真实消息。发送前请确认当前选中的供应商，避免误触发 AutoClaw 的“测速”等会消耗上游额度的操作。

## 使用要点

### AutoClaw

1. 可以在 Windows 的 AutoClaw 桌面端登录后由插件只读扫描，也可以在 DSH 的“设置 → Zcodivity → AutoClaw”页签打开账号管理，使用面板内的手机号验证码或微信入口登录。面板登录的账号保存在插件自有会话文件 `~/.dsh/autoclaw-accounts.json`（以当前用户权限保存，不写回 AutoClaw 桌面端文件）。
2. 插件 Host 启动后会自动扫描本机桌面端登录态，之后每 60 秒周期检查，不需要先打开设置页或手动刷新；面板刷新/启动扫描的结果仍以页面连接快照为准。能取得刷新令牌的桌面端账号或面板登录账号到期前 5 分钟会在插件内续期，刷新结果只保存在插件会话文件；不会写回 AutoClaw 凭据文件。若 AutoClaw 桌面端写入了更新的凭据，插件会采用官方新值而不用旧刷新态覆盖。
3. 桌面端账号和面板登录账号会合并展示在同一列表。点击账号卡片的“设为当前”即可切换优先账号；当前选择在刷新、重启 DSH 后保留，即使 DSH 配置暂时不可写，面板也会继续使用会话中的选择并在下次保存设置时补写，同时在面板显示持久化警告。
4. 面板登录账号与带刷新令牌的桌面端账号都会在访问令牌到期前 5 分钟自动续期；续期被上游拒绝、令牌缺失或过期时，账号仍会保留在列表并显示错误，请在面板重新登录（桌面端账号可回到 AutoClaw 客户端重新登录后重扫）。插件不修改 AutoClaw 桌面端的凭据文件。
5. 启用自动换号时，只在尚未输出且鉴权失败或模型限流时尝试其它可用账号，不会在已有输出后重放。
6. 模型行右侧的“测速”在确认后发送真实模型消息并消耗上游积分；普通刷新、积分读取和保存设置不发送测试对话。
7. 默认开启每日自动签到：插件启动后及周期扫描时会读取官方签到卡，为未签到的可用账号领取积分，同一天已签账号不会重复领取；也可在账号区手动“立即签到 / 签到”。账号卡片会展示今日已签积分与连签天数，可在 AutoClaw 设置关闭自动签到。
8. “积分”页采用余额摘要与专用明细表布局：可用积分作为主数字、更新时间和订阅状态独立呈现，钱包名称与数值左右对齐，不再使用浏览器默认的明细缩进；输入区的 AutoClaw 积分弹窗共用同一套视觉规则。

### ZCode Plan（官方付费套餐）

1. 打开“设置 → Zcodivity → ZCode Plan”。本页只读当前 Windows 用户官方 ZCode 桌面端/CLI 已写入的 `~/.zcode/v2/coding-plan-cache.json`（也支持官方 `ZCODE_DATA_BASE_DIR` 数据目录），显示 **BigModel Coding Plan（智谱）** 与 **Z.AI Coding Plan（国际站）** 的官方可用性标志和原因、缓存更新时间。
2. 这是**官方付费 Coding Plan**，不是 Start Plan 的赠送额度；不读取或解密 `credentials.json`，不显示令牌、密文或本机路径，不参与 Start Plan 的免费账号池、领取或统一选号，也不会把付费套餐余额汇总进 Start Plan 的剩余额度。
3. 页面同时从当前账号池的额度响应归类付费账号：带 `CREDIT_LIMIT` 的 5 小时/每周窗口归入本页，并从 ZCode Start Plan 的订阅额度展示和免费选号中排除；登录成功的付费账号记录不会消失，在 Start Plan 仅显示为不带额度/选号开关的轻量成员卡。归类失败或类型未知的账号保守留在 Start Plan 的普通账号卡。该归类只是只读额度判断，不修改账号凭据或池归属。
4. 读取官方公开客户端配置中的付费 Coding Plan 模型候选，勾选并点击“保存已选模型”，选择会写入插件自己的 `~/.dsh/zcode-start-plan/zcode-plan-selection.json`；不会改动 Start Plan 的免费模型选择。保存后宿主模型选择器刷新，选中 `ZCode Plan` 分组的模型即可在本插件内直接调用官方付费通道（`src/zcode-plan-provider.js`），**不消耗 Start Plan 赠送额度**。
5. **默认选择与回答偏好（1.6.0）：**页内“默认选择与回答偏好”只显示 ZCode Plan 真正支持的三个设置：
   - **DSH 默认模型**：只列已保存的 ZCode Plan 模型。「设为默认」调用宿主默认模型服务写入 `provider: zcode-plan` 与所选模型并回读确认，不修改其它供应商的模型目录或设置；「恢复 DSH 内置默认」通过宿主配置编辑器移除本插件的默认覆盖并回读，不提供或伪造无法验证的恢复操作。若保存的模型被移出目录，界面提示重新启用或恢复默认；保存失败/宿主不提供该服务时显示错误或不可用，不会乐观显示成功。
   - **默认推理等级**：`自动 / 低 / 高 / 最高`。仅当模型目录声明支持该档位时才将其设为默认；自动、当前模型不支持或读取异常时回退到模型自身默认，不伪造能力。输入框显式选择的推理档位始终优先，不改写 DSH 全局默认模型。
   - **回答详略**：`跟随模型 / 简洁 / 均衡 / 详细`。跟随模型不追加提示；其它档位只在 ZCode Plan 的 system 中追加“不覆盖用户明确要求”的详略提示。它是提示词偏好，**不是上游原生 verbosity / 输出长度参数**，具体详略仍由模型遵循程度决定。
   - 两个选项保存在插件数据目录下的 `zcode-plan-preferences.json`，与已选模型、DSH 默认模型、Start Plan 账号池互不混用；缺失/损坏文件或未知值回退中性默认，显式保存采用校验、原子写入和服务端回读。偏好只属于 `zcode-plan` 付费通道，不影响 AutoClaw 或 Start Plan。
6. **本版未照搬的截图选项：**标准/高速速度切换、输入框模型菜单开关、输入栏速度显示方式、输入预测 Beta、推理摘要档位、原生输出详略等没有加入。它们不属于当前适配器可真实控制的能力：前几项属于 DSH 宿主输入区或截图中参考插件的供应商特性，原生推理摘要/输出详略需要官方接口明确支持；仅放一个按钮不会真实生效，因此不展示。详见 [CHANGELOG.md](CHANGELOG.md) 的 1.6.0 边界与 [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)。
7. 付费适配器的调用路径：使用已归入付费的启用账号的平台业务凭据 → 查询官方默认机构/项目与 `zcode-api-key` → 换取短期 Coding Plan 项目令牌（按账号缓存）→ 调用对应渠道（BigModel `open.bigmodel.cn` / Z.AI `api.z.ai`）的官方 Anthropic 兼容 `/api/anthropic/v1/messages`。账号池凭据仍只在本机使用；模型请求失败时以脱敏的终止错误返回，不输出登录令牌、项目令牌或上游响应正文。
8. **真实对话兼容（1.5.7）：**请求会保留官方付费通道所需的顶层 system 与 user/assistant 工具轮次，把真实 DSH 的 `role: tool` 结果、工具调用、图片及后续提醒转换成对应格式，不混入 Start Plan 的 CLI 提示。上下文超限返回 `CONTEXT_WINDOW_EXCEEDED`，其他请求参数/格式拒绝返回 `INVALID_REQUEST`；修好的是协议转换和错误诊断，不会扩大模型窗口，也不会自动压缩旧历史。超长会话请新开会话，已输出后的断流不会自动重放工具调用。
9. **限制：**这是本插件独立实现的社区适配器，不是 ZCode 官方发行版；不读取或解密官方 `credentials.json`，不保证所有模型、图片/推理参数或账号状态都受支持，实际可用性仍以官方套餐、账号与目录为准。官方状态缓存“尚未包含此套餐”不等于真实未订阅。若模型调用失败，请先在 ZCode Plan 页核对付费账号状态与模型选择；详见 [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)。

### ZCode Start Plan（官方赠送额度）

1. 打开“设置 → Zcodivity → ZCode Start Plan”页签，按面板指引选择渠道（`cn` 智谱 / `intl` Z.AI）登录并添加账号。登录成功后账号会出现在本页；经 ZCode Plan 归类为付费的账号仍以独立轻量成员卡显示（昵称、序号、渠道、付费标签、两步确认删除），仅确认已登录/已保存，不展示订阅额度、进度条、余额或选号开关。需要看付费额度或选择付费模型请切到 ZCode Plan。
2. 每个账号卡片的“实时额度”区按需读取官方额度：显示 **5 小时额度、每周额度**的剩余比例、剩余/总量、重置日期和倒计时；若官方响应没有返回某个窗口的 `nextResetTime`（当前账号的 5 小时窗口可能如此），会明确显示“官方未返回此窗口的重置时间”，不会用周额度重置时间冒充。下方“主动重置”是**只读**查询，展示可用重置次数、每次过期时间及上次使用时间，不会消耗重置机会。缺少 BigModel 凭据时仅这一小块给出提示；额度与重置任一侧查询失败都不影响余额和领取。
3. 展开“赠送额度”区会自动探测可领取活动；如服务端下发 `startPlanPreview`，同一行会显示 **Start Plan 体验套餐**的名称、只读 `planId`、周期与权益明细。这只是服务端配置的资格/权益预览，不是已到账额度，也不是可领取活动，不能凭其中的 `planId` 直接领取；实际可领取项以上方探测到的活动为准。
4. 已领取的套餐来自官方余额接口的 `plans[]` / `balances[]`。面板另列 **Start Plan 实际用量**，显示生效/到期状态与倒计时，以及各额度桶的已用、总量、百分比、剩余和本期截止时间；没有可用套餐时会显示空态，不会把资格预览当成到账。余额聚合将 Start Plan 与显式付费 Coding Plan 分开：检测到两类套餐时，付费套餐及其额度桶不会计入赠送账号的总额/待生效/实际用量；只有旧接口不提供任何套餐类型信息时才保留全量汇总兼容。领取成功后余额、实际用量和模型权益随之刷新，额度继续参与统一选号和模型调用。
5. 默认按“快过期先用”自动选号，也可以固定账号；每个账号有独立模型栏位，另有统一选号栏位。模型目录会合并目录、权益与迁移提示，并按自身版本闸门处理。
6. 可选本地网关默认关闭且只监听回环地址；启用后端口默认 `17899`（推理端点）/ `17900`（OpenAI 兼容网关）。
7. 设置面板只保留账号与赠送活动等必要区块，不再显示 OpenAI 兼容端点、推理端点、API Keys 或分发密钥管理界面，也不再因此发请求；后端保留这些接口与既有配置以兼容已有部署，需要时可通过配置文件或上游接口管理。
8. CLI 仍随包提供，可这样查看帮助：

```bash
node vendor/zcode-startplan/bin/cli.mjs --help
```

ZCode 的登录、领取、模型池与余额细节以账号池面板为准；分发 key、OpenAI 兼容网关、局域网开发等保留后端支持，细节与配置见 [docs/CONFIGURATION.md](docs/CONFIGURATION.md) 和上游文档。

## 配置

整合后的单个插件行只有一个配置对象，里面分成两个子树：

```yaml
config:
  autoclaw:
    selectedAccountKey: ''
    autoFailover: true
    autoCheckin: true             # 每日自动签到；同一天已签账号不重复领取
    showComposerCredits: true
    creditsPosition: input        # input | below
    refreshIntervalSeconds: 60    # 15–600
    disabledModels: []
    imageDisabledModels: []
    contextOverrides: {}          # 模型 ID → 8192–2097152
    userDataDir: ''               # 可选：专用 AutoClaw 数据目录
    tokenCacheDataDir: ''         # 可选：专用 token 缓存目录
  zcode:
    channel: cn                   # cn | intl
    selectionOrder: expiry        # expiry | manual
    models: auto                  # auto 或模型 ID 数组
    accountProviders: true
    endpoint:
      enabled: false
      port: 17899
    openaiGateway:
      enabled: false
      port: 17900
```

- 两个子树都可以省略；`config: {}` 会解析为两套上游默认值。
- **不要**把旧的顶层平铺字段（如 `autoFailover`、`channel`、`selectedAccountKey`）直接放在 `config` 根下；校验器会拒绝并提示迁移到对应子树。
- 永远不要把令牌、密码、cookie 或 API key 写进配置。AutoClaw 凭据来自其本机加密存储；ZCode 账号由插件自己管理。
- AutoClaw 子树是 `volatile` 热更新：保存 AutoClaw 设置只更新其运行时/目录，不重启 ZCode 账号池。ZCode 子树是普通配置：保存 ZCode 设置会让 DSH 重建整个整合 fiber，两半按新快照重新应用。这是为了沿用两套上游原生语义，详见 [docs/CONFIGURATION.md](docs/CONFIGURATION.md)。

全部字段、默认值和边界见 [docs/CONFIGURATION.md](docs/CONFIGURATION.md)。

## 仓库结构

```text
dsh-connect-suite/
├── index.js                     # Host 入口：合并配置、激活/释放两套上游
├── client.js                    # 由 scripts/build-client.mjs 生成的单一浏览器 bundle
├── src/
│   ├── config.js                # 无运行时依赖的嵌套 schema / volatile 投影
│   ├── zcode-plan.js            # ZCode Plan 官方付费套餐状态只读投影与路由
│   ├── zcode-plan-wire.js       # 真实 DSH 对话/工具历史 → 官方 Anthropic 协议与安全错误分类
│   ├── zcode-plan-provider.js   # ZCode Plan 付费通道适配器（业务凭据换项目令牌直连官方）
│   └── volatile.js              # 稳定引用 + 不可变快照的 volatile 协议
├── scripts/build-client.mjs     # 从两个 vendor client.js 提取并合并工厂
├── vendor/
│   ├── autoclaw/                # AutoClaw 上游源码快照（已含整合所需的最小修改）
│   └── zcode-startplan/         # ZCode 上游源码快照（含本地兼容修复）
├── tests/                       # 整合层与生成的客户端 bundle 的离线测试
├── docs/                        # 架构、配置、迭代、验证、排障
├── cordis.patch.yml             # 注册单个 fiber `connect-suite`
├── locale/                      # 插件列表标题与描述
├── icon.svg
├── package.json
├── UPSTREAM.md                  # 上游版本、改动清单与同步方法
├── THIRD_PARTY_NOTICES.md       # 版权与第三方声明
└── LICENSE                      # GPL-3.0-or-later（本整合包）
```

## 后续迭代

```bash
npm run check                  # 语法 + client.js 是否为最新生成物
npm test                       # 整合层 50 项离线测试
npm run verify                 # check + test（提交前必跑）
npm run test:upstream:zcode    # ZCode 上游离线回归 376 项
npm run build:client           # vendor 客户端有改动时重新生成 client.js
```

修改位置速查：

- **整合行为、失败隔离、热更新、配置校验**：改 `index.js`、`src/config.js`、`src/volatile.js` 和 `tests/`。
- **统一设置页、ZCode Plan 状态/模型选择与付费调用**：改 `src/client-shell.js`、`src/zcode-plan.js`、`src/zcode-plan-wire.js`、`src/zcode-plan-provider.js`、`index.js` 和 `tests/`；客户端源改动后重新构建根 `client.js`。
- **AutoClaw 自身逻辑**：改 `vendor/autoclaw/src/` 或它的 `index.js`、`client.js`；改 `vendor/autoclaw/client.js` 后必须重新运行 `npm run build:client`。
- **ZCode 自身逻辑**：改 `vendor/zcode-startplan/lib/`、`index.js`、`client.js`；同样在改客户端后重新构建根 `client.js`。
- **不要直接手改根 `client.js`**：它是生成物，`npm run check` 会发现漂移。

上游同步、版本升级、发布与回滚方法见 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [UPSTREAM.md](UPSTREAM.md)。

## 许可与致谢

- 本整合包整体按 **GPL-3.0-or-later** 发布，完整文本见 [LICENSE](LICENSE)。
- AutoClaw 上游快照为 **MIT**（[vendor/autoclaw/LICENSE](vendor/autoclaw/LICENSE)），其声明与贡献者权利保留；基础工作来自 lehuaner/dsh-connect-autoclaw，当前 0.2.0 快照来自 Haruka06317/dsh-connect-autoclaw。
- ZCode 上游为 **GPL-3.0-or-later**，作者 Venshell 与贡献者，见 [vendor/zcode-startplan/CONTRIBUTORS.md](vendor/zcode-startplan/CONTRIBUTORS.md)。
- 完整说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

遇到问题先看 [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)，欢迎在 [Issues](https://github.com/Jchase0126/dsh-connect-suite/issues) 反馈。
