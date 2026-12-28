# 第三方声明与来源

本文件是根项目层面的总声明；`vendor/autoclaw/THIRD_PARTY_NOTICES.md`、`vendor/autoclaw/LICENSE`、`vendor/zcode-startplan/LICENSE`、`vendor/zcode-startplan/CONTRIBUTORS.md` 及各上游 README/CHANGELOG 的原声明一并保留，均为本仓库许可与归属声明的一部分。

## 本整合包

- 项目：`dsh-connect-suite` 1.0.0
- 仓库：<https://github.com/Jchase0126/dsh-connect-suite>
- 维护者/整合作者：Jchase0126
- 许可：**GPL-3.0-or-later**，全文见根 [LICENSE](LICENSE)（取自 ZCode 上游的 GPLv3 全文）。
- 性质：社区整合，不是 DeepSeek、AutoClaw、智谱或 ZCode 官方项目。产品名称与商标仅用于说明兼容对象，归各自权利人所有。

## AutoClaw 上游

- 快照包名/版本：`dsh-connect-autoclaw` 0.2.0
- 快照来源：<https://github.com/Haruka06317/dsh-connect-autoclaw>，提交 `33420194c76471f7dae7d9e3a058bae8e46cd73c`。
- 基础项目：`lehuaner/dsh-connect-autoclaw` 0.1.0，<https://github.com/lehuaner/dsh-connect-autoclaw>；上游声明 MIT，协议、产品 persona、凭据辅助与基线测试源自该项目。
- 上游快照许可：**MIT**，版权行 `Copyright (c) dsh-connect-autoclaw contributors`，全文见 [vendor/autoclaw/LICENSE](vendor/autoclaw/LICENSE)。
- 上游参考致谢：`dingminhua/dsh-connect-trae`、`dingminhua/dsh-connect-workbuddy`、`dingminhua/dsh-connect-qoder` 用于能力与架构参考；其快照未打包进本仓库。DSH 早期契约参考本地 0.2.2-rc.5 与只读 Cordis Inspect。
- 本整合包的修改：仅在 `vendor/autoclaw/index.js` 与 `vendor/autoclaw/src/settings.js` 做配置嵌套/导出适配，详见 [UPSTREAM.md](UPSTREAM.md)。这些修改同样在 MIT 许可下保留上游版权声明。

## ZCode Start Plan 上游

- 快照包名/版本：`dsh-zcode-startplan` 1.0.13
- 快照来源：<https://github.com/Venshell/dsh-zcode-startplan>，提交 `2001f74f76ec9959a5a781297668d1c778d88aed`；作者 Venshell 与贡献者（见 [vendor/zcode-startplan/CONTRIBUTORS.md](vendor/zcode-startplan/CONTRIBUTORS.md)）。
- 上游快照许可：**GPL-3.0-or-later**，全文见 [vendor/zcode-startplan/LICENSE](vendor/zcode-startplan/LICENSE)。
- 本整合包对 vendor 内 ZCode 业务代码未做修改；根整合层调用其 `index.js` 的导出并合并其客户端。
- 上游 README 的致谢还包括 `bonus-plan-4-open-zcode`、`zai-org/ZCode`、`deepseek-harness-codearts` 等项目，以及身份块文本的 **Apache-2.0** 出处：<https://github.com/zai-org/ZCode>（`identity.ts`）；实际准入文本以 vendor 内 `lib/anthropic-body.js` 及 `vendor/zcode-startplan/docs/` 记录为准。完整列表见上游 README 与 `CONTRIBUTORS.md`。

## 运行时与宿主组件

- **DeepSeek Harness（DSH）**：宿主程序，不随本包分发。整合包声明了可选 peer `@deepseek-ai/dsh-llm ^0.4.0-rc.1`、`@deepseek-ai/cordis ^4.1.0` 与 `react ^18.2.0 || ^19.0.0`；实际由宿主安装提供。DSH 及其包归其各自权利人所有。
- **React**：由 DSH 浏览器模块加载器提供，本包不内嵌另一份 React。
- **@deepseek-ai/schemastery**：AutoClaw 原上游的运行时依赖；本整合包的根 schema 为无依赖手写投影，不再在运行时 import 该包。若开发/测试环境安装它，仍受其自身 MIT 许可约束；它不随本包源码分发。
- **AutoClaw 桌面端 / 智谱服务 / ZCode（zcode.z.ai、bigmodel.cn、Z.AI）**：外部产品与服务，不随本包分发。使用本插件不等于获得这些服务的账号、额度或商用授权；账号条款由你与对应服务商约定。

## 数据与图标

- 仓库不含任何真实账号令牌、密码、私钥、cookie、个人资料库或真实响应内容。测试中的手机号、令牌与邮箱均为占位 fixture。
- 上游客户端/供应商协议常量、端点与产品元数据属于对应上游/产品项目，仅用于兼容现有客户端。
- 根 `icon.svg` 为连接主题的图标文件；上游各有自己的 `icon.svg`。图标不代表官方品牌背书。

## 无担保

本软件按 GPL-3.0-or-later 的条款“按现状”提供，不附带任何明示或暗示担保。第三方服务、账号风控、额度变更与 API 行为由各自服务商决定。
