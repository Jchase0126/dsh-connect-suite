/**
 * Dependency-free configuration contract for the merged plugin.
 *
 * Layout of one DSH plugin row:
 *
 *   autoclaw: { ...AutoClaw settings }   // volatile: hot-applied without restart
 *   zcode:    { ...ZCode Start Plan ... } // ordinary: changing it restarts the fiber
 *
 * Why a hand-written schema instead of importing schemastery?
 * DSH installs bundles into a profile (often through a `link:` entry), and the
 * plugin runs from its own directory where the DSH profile's dependencies are
 * not resolvable. The host only requires the small native shape:
 * `Symbol.for('schemastery') === true`, `type: 'object'`, `meta`, and a
 * Standard-Schema `~standard` validator. See vendor/zcode-startplan/index.js
 * for the same pattern used by the upstream ZCode plugin.
 */

import {
  DEFAULT_SETTINGS,
  validateSettings,
} from '../vendor/autoclaw/src/settings.js'
import {
  resolveConfig as resolveZcodeConfig,
  validateConfig as validateZcodeConfig,
} from '../vendor/zcode-startplan/index.js'
import { createVolatile } from './volatile.js'

const SCHEMASTERNY_SYMBOL = Symbol.for('schemastery')

/** Deep-freeze plain data (used for exported defaults and schema defaults). */
function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child)
    Object.freeze(value)
  }
  return value
}

function cloneData(value) {
  return value === undefined ? undefined : structuredClone(value)
}

/**
 * AutoClaw's original schemastery Config declared two path overrides
 * (userDataDir / tokenCacheDataDir) that validateSettings() intentionally
 * ignores. The merged validator keeps them, defaulting both to ''.
 */
export const AUTOCLAW_DEFAULTS = deepFreeze({
  ...DEFAULT_SETTINGS,
  disabledModels: [],
  imageDisabledModels: [],
  contextOverrides: {},
  userDataDir: '',
  tokenCacheDataDir: '',
})

/** Defaults are sourced from ZCode's own resolveConfig() so they cannot drift. */
export const ZCODE_DEFAULTS = deepFreeze(cloneData(resolveZcodeConfig({})))

export const AUTOCLAW_KEYS = Object.freeze(Object.keys(AUTOCLAW_DEFAULTS))
export const ZCODE_KEYS = Object.freeze(Object.keys(ZCODE_DEFAULTS))

function isPlainRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

/** Validate and normalize only the `autoclaw` subtree. */
export function validateAutoclawConfig(raw) {
  const input = raw === undefined || raw === null ? {} : raw
  if (!isPlainRecord(input)) {
    throw new TypeError('config.autoclaw 必须是对象')
  }
  const { userDataDir, tokenCacheDataDir, ...settingsPatch } = input
  if (Object.hasOwn(input, 'userDataDir') && typeof userDataDir !== 'string') {
    throw new TypeError('config.autoclaw.userDataDir 必须是字符串')
  }
  if (Object.hasOwn(input, 'tokenCacheDataDir') && typeof tokenCacheDataDir !== 'string') {
    throw new TypeError('config.autoclaw.tokenCacheDataDir 必须是字符串')
  }
  let settings
  try {
    settings = validateSettings(DEFAULT_SETTINGS, settingsPatch)
  } catch (error) {
    throw new TypeError(`config.autoclaw 无效: ${errorMessage(error)}`, { cause: error })
  }
  return {
    ...settings,
    userDataDir: userDataDir ?? '',
    tokenCacheDataDir: tokenCacheDataDir ?? '',
  }
}

/** Validate and normalize only the `zcode` subtree. */
export function validateZcodeSubtree(raw) {
  const input = raw === undefined || raw === null ? {} : raw
  if (!isPlainRecord(input)) {
    throw new TypeError('config.zcode 必须是对象')
  }
  try {
    return validateZcodeConfig(input)
  } catch (error) {
    throw new TypeError(`config.zcode 无效: ${errorMessage(error)}`, { cause: error })
  }
}

/**
 * Resolve the merged plugin configuration.
 *
 * Effective shape: `{ autoclaw: Volatile<settings>, zcode: plainObject }`.
 * The volatile wrapper lives on the `autoclaw` subtree only, so DSH can tell
 * an AutoClaw-only edit (hot path) from a ZCode edit (ordinary restart path).
 */
export function validateMergedConfig(raw) {
  const input = raw === undefined || raw === null ? {} : raw
  if (!isPlainRecord(input)) {
    throw new TypeError('config 必须是对象: { autoclaw?: {...}, zcode?: {...} }')
  }
  for (const key of Object.keys(input)) {
    if (key !== 'autoclaw' && key !== 'zcode') {
      throw new TypeError(
        `未知的顶层配置项 "${key}"。合并后配置分为 autoclaw 与 zcode 两个子树；`
        + '原 AutoClaw 平铺字段请移到 config.autoclaw 下。',
      )
    }
  }
  const autoclaw = validateAutoclawConfig(input.autoclaw)
  const zcode = validateZcodeSubtree(input.zcode)
  return {
    autoclaw: createVolatile(autoclaw),
    zcode,
  }
}

// ---------------------------------------------------------------------------
// Static schema projection (read by DSH's config-schema projector)
// ---------------------------------------------------------------------------

const text = (en, zh) => ({ en, zh })

function mark(node) {
  Object.defineProperty(node, SCHEMASTERNY_SYMBOL, { value: true, enumerable: false })
  return node
}

function leaf(type, meta) {
  return mark({ type, meta: deepFreeze({ ...meta }) })
}

const autoclawSchema = mark({
  type: 'object',
  meta: {
    volatile: true,
    default: cloneData(AUTOCLAW_DEFAULTS),
    description: text(
      'AutoClaw provider, account and credits settings (hot-reloaded).',
      'AutoClaw 供应商、账号与积分设置（修改后热生效，不重启插件）。',
    ),
  },
  dict: {
    selectedAccountKey: leaf('string', {
      default: '', max: 128,
      description: text('Preferred AutoClaw account key; empty selects automatically.', '优先使用的 AutoClaw 账号标识；留空自动选择。'),
    }),
    autoFailover: leaf('boolean', {
      default: true,
      description: text('Automatically fail over to another signed-in AutoClaw account.', '失败时自动切换到其它已登录的 AutoClaw 账号。'),
    }),
    autoCheckin: leaf('boolean', {
      default: true,
      description: text('Automatically claim daily check-in credits for all signed-in AutoClaw accounts.', '自动为所有已登录的 AutoClaw 账号执行每日签到领取积分。'),
    }),
    showComposerCredits: leaf('boolean', {
      default: true,
      description: text('Show AutoClaw credits near the composer.', '在输入框附近显示 AutoClaw 积分。'),
    }),
    creditsPosition: leaf('string', {
      default: 'input',
      description: text('Credits placement: input or below.', '积分位置：input（输入框左侧）或 below（输入框下方）。'),
    }),
    refreshIntervalSeconds: leaf('number', {
      default: 60, min: 15, max: 600, step: 1,
      description: text('Metadata refresh interval in seconds (15–600, integer).', '元数据刷新间隔，15–600 秒的整数。'),
    }),
    disabledModels: mark({
      type: 'array',
      meta: deepFreeze({
        default: [], max: 200,
        description: text('AutoClaw model IDs hidden from the model picker.', '在模型选择器中隐藏的 AutoClaw 模型 ID。'),
      }),
      inner: leaf('string', { max: 160 }),
    }),
    imageDisabledModels: mark({
      type: 'array',
      meta: deepFreeze({
        default: [], max: 200,
        description: text('AutoClaw models that should not receive image input.', '禁止接收图片输入的 AutoClaw 模型 ID。'),
      }),
      inner: leaf('string', { max: 160 }),
    }),
    contextOverrides: mark({
      type: 'dict',
      meta: deepFreeze({
        default: {}, max: 200,
        description: text('Per-model context window overrides (8192–2097152 tokens).', '按模型覆盖上下文上限（8192–2097152 tokens）。'),
      }),
      inner: leaf('number', { min: 8192, max: 2097152, step: 1 }),
    }),
    userDataDir: leaf('string', {
      default: '',
      description: text('AutoClaw desktop data directory override; empty auto-detects.', 'AutoClaw 桌面端数据目录覆盖；留空自动探测。'),
    }),
    tokenCacheDataDir: leaf('string', {
      default: '',
      description: text('Token cache directory override; empty auto-detects.', '令牌缓存目录覆盖；留空自动探测。'),
    }),
  },
})

/** Human descriptions for the ZCode subtree; validation still lives in upstream. */
const ZCODE_DESCRIPTIONS = {
  '': text('ZCode Start Plan account pool, free-plan claiming and local gateways.', 'ZCode Start Plan 免费额度账号池、自动领取与本地网关设置。'),
  provider: text('DSH LLM adapter / provider id.', 'DSH 内的模型路由名（provider id）。'),
  displayName: text('Display name shown in the model picker.', '模型选择器中显示的供应商名称。'),
  models: text('"auto" follows upstream catalog and entitlements, or a string array whitelist.', '"auto" 跟随上游目录与权益全集，也可填字符串数组作为白名单。'),
  accountProviders: text('Expose one pinned provider entry per enabled account.', '为每个启用账号注册独立供应商栏位。'),
  selectionOrder: text('Account selection order: expiry (use soonest-expiring first) or manual.', '统一选号顺序：expiry（快过期先用）或 manual（手动置顶优先）。'),
  headTimeoutMs: text('First-content timeout in ms; <= 0 falls back to the default 90000.', '首内容超时（毫秒）；≤0 回落默认 90000。'),
  readTimeoutMs: text('Inter-event read timeout in ms; <= 0 falls back to the default 180000.', '流内事件间隔超时（毫秒）；≤0 回落默认 180000。'),
  modelCacheMs: text('Upstream model catalog cache duration in ms (>= 0).', '上游模型目录缓存时长（毫秒，≥0）。'),
  dataDir: text('Plugin data directory; empty = ~/.dsh/zcode-start-plan.', '插件数据目录；留空为 ~/.dsh/zcode-start-plan。'),
  channel: text('Login channel: cn (bigmodel.cn) or intl (Z.AI).', '登录渠道：cn（国内智谱）或 intl（Z.AI 国际站）。'),
  captcha: text('LOGIN CAPTCHA settings (captcha solving uses the local browser / CDP).', '登录验证码设置（通过本地浏览器 / CDP 产出）。'),
  'captcha.mode': text('cdp uses the desktop host browser; manual asks for a pasted captcha param.', 'cdp 使用桌面宿主浏览器；manual 手动粘贴验证码参数。'),
  'captcha.debugPort': text('Electron remote debugging port for the captcha carrier (1–65535).', '验证码载体使用的 Electron 远程调试端口（1–65535）。'),
  'captcha.origin': text('Captcha page origin URL.', '验证码页面 origin。'),
  endpoint: text('Local Anthropic-compatible endpoint settings.', '本地 Anthropic 兼容端点设置。'),
  'endpoint.enabled': text('Start the local Anthropic-compatible endpoint.', '启用本地 Anthropic 兼容端点。'),
  'endpoint.port': text('Port for the Anthropic-compatible endpoint.', 'Anthropic 兼容端点端口。'),
  openaiGateway: text('Local OpenAI-compatible gateway settings.', '本地 OpenAI 兼容网关设置。'),
  'openaiGateway.enabled': text('Start the local OpenAI-compatible gateway.', '启用本地 OpenAI 兼容网关。'),
  'openaiGateway.port': text('Port for the OpenAI-compatible gateway.', 'OpenAI 兼容网关端口。'),
  autoClaim: text('Automatic marketing-plan claiming settings.', '自动领取营销活动设置。'),
  'autoClaim.enabled': text('Periodically scan for and claim new plans.', '定时扫描并自动领取新 plan。'),
  'autoClaim.intervalMs': text('Scan interval in ms (>= 300000).', '扫描间隔（毫秒，≥300000）。'),
  statusTool: text('Register the zcode_start_plan_status management tool.', '注册 zcode_start_plan_status 状态工具。'),
}

/** Field-specific numeric ranges mirrored from upstream validateConfig(). */
const ZCODE_NUMERIC_META = {
  modelCacheMs: { min: 0, step: 1 },
  headTimeoutMs: { step: 1 },
  readTimeoutMs: { step: 1 },
  'captcha.debugPort': { min: 1, max: 65535, step: 1 },
  'endpoint.port': { min: 0, max: 65535, step: 1 },
  'openaiGateway.port': { min: 0, max: 65535, step: 1 },
  'autoClaim.intervalMs': { min: 300000, step: 1 },
}

function describeZcodeValue(value, path) {
  const description = ZCODE_DESCRIPTIONS[path]
  const base = {
    default: cloneData(value),
    ...(description ? { description } : {}),
  }
  if (typeof value === 'boolean') return leaf('boolean', base)
  if (typeof value === 'number') return leaf('number', { ...base, ...(ZCODE_NUMERIC_META[path] ?? {}) })
  if (typeof value === 'string') return leaf('string', base)
  if (Array.isArray(value)) return leaf('array', base) // models default is 'auto'; no array default here
  if (isPlainRecord(value)) {
    return mark({
      type: 'object',
      meta: deepFreeze(base),
      dict: Object.fromEntries(
        Object.entries(value).map(([key, child]) => [key, describeZcodeValue(child, path ? `${path}.${key}` : key)]),
      ),
    })
  }
  return leaf('any', base)
}

const zcodeSchema = describeZcodeValue(cloneData(ZCODE_DEFAULTS), '')
// `models` accepts either 'auto' or a string array; keep it as a free-form value
// with its upstream default and a clear description.
zcodeSchema.dict.models = leaf('any', {
  default: 'auto',
  description: ZCODE_DESCRIPTIONS.models,
})

function makeRootSchema() {
  const schema = value => validateMergedConfig(value ?? {})
  Object.defineProperty(schema, SCHEMASTERNY_SYMBOL, { value: true, enumerable: false })
  Object.defineProperty(schema, 'type', { value: 'object', enumerable: true })
  Object.defineProperty(schema, 'meta', {
    value: {
      default: cloneData({ autoclaw: AUTOCLAW_DEFAULTS, zcode: ZCODE_DEFAULTS }),
      description: text(
        'Zcodivity: AutoClaw desktop account provider + ZCode Start Plan account pool in one plugin.',
        'Zcodivity：把 AutoClaw 桌面账号供应商与 ZCode Start Plan 免费额度账号池合并为一个插件。',
      ),
    },
    enumerable: true,
  })
  Object.defineProperty(schema, 'dict', {
    value: { autoclaw: autoclawSchema, zcode: zcodeSchema },
    enumerable: true,
  })
  Object.defineProperty(schema, '~standard', {
    value: {
      version: 1,
      // DSH's loader checks this exact vendor string to use schema-aware
      // diffing (volatile fields) instead of raw deep equality.
      vendor: 'schemastery',
      validate: value => {
        try {
          return { value: validateMergedConfig(value) }
        } catch (error) {
          return { issues: [{ message: errorMessage(error) }] }
        }
      },
    },
    enumerable: false,
  })
  return schema
}

/** The merged Config contract consumed by DSH / Cordis. */
export const Config = makeRootSchema()
