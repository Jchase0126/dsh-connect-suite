/**
 * Zcodivity 运行与生态设置（仿照 AGY「运行与生态」精选适配 ZCode 通道的有效能力）。
 *
 * 持久化到与 ZCode Plan 偏好同目录的 `zcodivity-runtime.json`：
 * - `contextWindow`：向 DSH 声明的上下文窗口上限（`0` 跟随模型原生上限，或 128K/256K/512K/1M）
 * - `autoCompactThreshold`：自动压缩触发阈值（在所选窗口基础上支持百分比如 `50%` 或 token 数如 `80k`/`64000`，留空使用默认）
 * - `maxOutputTokens`：单次最大输出 token 上限（`0` 表示沿用通道默认，支持 `4096`–`128000`）
 * - `autoContinueOnMaxTokens`：遇到输出 token 上限截断（`finish: length`）时自动续写（默认开启，最多 2 次）
 * - `autoReconnectOnDrop`：上游异常断流或网络中断时同上下文有限自动重连（默认开启）
 * - `autoContinueProgressStop`：工具任务中途模型仅宣布下一步却提前结束时自动核对续检（默认开启）
 *
 * 这些设置同时作用于 ZCode Plan（付费）与 ZCode Start Plan（赠送），保存后通过
 * `llm/models-updated` 立即通知 DSH 刷新模型元数据，无需重启。
 */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const RUNTIME_SETTINGS_FILE = 'zcodivity-runtime.json'
export const RUNTIME_SETTINGS_ROUTE = '/api/dsh-connect-suite/runtime-settings'

export const MIN_CONTEXT_WINDOW = 16_000
export const MAX_CONTEXT_WINDOW = 1_000_000
export const MIN_COMPACT_PERCENT = 10
export const MAX_COMPACT_PERCENT = 95
export const MIN_OUTPUT_TOKENS = 4_096
export const MAX_OUTPUT_TOKENS = 128_000

// ZCode 官方模型目录（GLM-5.4 / GLM-5.3 / GLM-5.3-Flash）原生均为 1M。
// 这里只是预览与回退，不再把付费 Coding Plan 误当成 128K 模型。
export const PAID_BASE_CONTEXT_WINDOW = 1_000_000
export const START_PLAN_BASE_CONTEXT_WINDOW = 1_000_000
export const PAID_BASE_MAX_TOKENS = 128_000
export const START_PLAN_BASE_MAX_TOKENS = 128_000
export const CONTEXT_WINDOW_CHOICES = Object.freeze([0, 128_000, 256_000, 512_000, 1_000_000])

export const DEFAULT_RUNTIME_SETTINGS = Object.freeze({
  contextWindow: 0,
  autoCompactThreshold: '',
  maxOutputTokens: 0,
  autoContinueOnMaxTokens: true,
  autoReconnectOnDrop: true,
  autoContinueProgressStop: true,
})

const MAX_SETTINGS_BYTES = 16 * 1024

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function writeJson(res, status, body) {
  if (res.writableEnded || res.destroyed) return
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'referrer-policy': 'no-referrer',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(body))
}

async function readJsonBody(req, maxBytes = 32 * 1024) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buffer.length
    if (total > maxBytes) throw Object.assign(new Error('请求体过大'), { status: 413 })
    chunks.push(buffer)
  }
  const text = Buffer.concat(chunks).toString('utf8').trim()
  if (text.length === 0) return {}
  try {
    return JSON.parse(text)
  } catch {
    throw Object.assign(new Error('请求体不是合法的 JSON'), { status: 400 })
  }
}

/**
 * 解析上下文自动压缩阈值。
 *
 * 支持：
 * - 空串：默认
 * - 百分比：`10%`–`95%`（如 `50%`）
 * - token 数：`16000`–`1000000`，支持 `k`/`K`/`m`/`M` 后缀（如 `80k`、`128000`、`0.5m`）
 */
export function parseAutoCompactThreshold(raw) {
  if (raw === undefined || raw === null) return { kind: 'default', raw: '' }
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (trimmed === '') return { kind: 'default', raw: '' }

  const pctMatch = /^(\d{1,3})%$/.exec(trimmed)
  if (pctMatch) {
    const percent = Number(pctMatch[1])
    if (!Number.isInteger(percent) || percent < MIN_COMPACT_PERCENT || percent > MAX_COMPACT_PERCENT) return null
    return { kind: 'percent', percent, raw: `${percent}%` }
  }

  const numMatch = /^(\d+(?:\.\d+)?)\s*([kKmM])?$/.exec(trimmed)
  if (numMatch) {
    const base = Number(numMatch[1])
    if (!Number.isFinite(base) || base <= 0) return null
    const unit = numMatch[2]?.toLowerCase()
    const multiplier = unit === 'm' ? 1_000_000 : unit === 'k' ? 1_000 : 1
    const tokens = Math.round(base * multiplier)
    if (!Number.isInteger(tokens) || tokens < MIN_CONTEXT_WINDOW || tokens > MAX_CONTEXT_WINDOW) return null
    return { kind: 'tokens', tokens, raw: unit ? `${numMatch[1]}${unit}` : String(tokens) }
  }

  return null
}

/**
 * 解析「最大上下文窗口」预算。0 / null / 'auto' 表示跟随模型原生上限；
 * 其它值只接受预设档位，避免用户误填一个超过模型真实硬上限的数值。
 */
export function parseContextWindowChoice(raw) {
  if (raw === undefined || raw === null || raw === 0 || raw === '' || raw === 'auto') return 0
  const numeric = typeof raw === 'string' && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : raw
  return typeof numeric === 'number' && CONTEXT_WINDOW_CHOICES.includes(numeric) ? numeric : null
}

/**
 * 把用户选择的窗口预算应用到一个模型的原生上限上。
 * 预算只缩小窗口，绝不能放大模型原生容量。
 */
export function resolveBaseContextWindow(modelContextWindow, configuredWindow = 0) {
  const native = Number.isFinite(modelContextWindow) && modelContextWindow > 0
    ? Math.floor(modelContextWindow)
    : PAID_BASE_CONTEXT_WINDOW
  const choice = parseContextWindowChoice(configuredWindow)
  if (choice === null || choice === 0) return native
  return Math.max(MIN_CONTEXT_WINDOW, Math.min(native, choice))
}

/**
 * 根据基础窗口与自动压缩阈值计算向 DSH 声明的有效 `contextWindow`。
 * DSH 会依据该窗口预算决定何时触发自动压缩，避免拖到上游 1261 超限报错。
 */
export function resolveEffectiveContextWindow(baseContextWindow, threshold, configuredWindow = 0) {
  const native = Number.isFinite(baseContextWindow) && baseContextWindow > 0
    ? Math.floor(baseContextWindow)
    : PAID_BASE_CONTEXT_WINDOW
  const base = resolveBaseContextWindow(native, configuredWindow)
  const parsed = typeof threshold === 'string' ? parseAutoCompactThreshold(threshold) : threshold
  if (!parsed || parsed.kind === 'default') return base
  if (parsed.kind === 'percent') {
    const scaled = Math.floor((base * parsed.percent) / 100)
    return Math.max(MIN_CONTEXT_WINDOW, Math.min(base, scaled))
  }
  if (parsed.kind === 'tokens') {
    return Math.max(MIN_CONTEXT_WINDOW, Math.min(base, parsed.tokens))
  }
  return base
}

/** 计算有效单次最大输出 token。 */
export function resolveEffectiveMaxTokens(baseMaxTokens, configuredMaxOutput, hardCap = MAX_OUTPUT_TOKENS) {
  const cap = Number.isFinite(hardCap) && hardCap > 0 ? Math.floor(hardCap) : MAX_OUTPUT_TOKENS
  const fallback = Number.isFinite(baseMaxTokens) && baseMaxTokens > 0 ? Math.min(cap, Math.floor(baseMaxTokens)) : 32_768
  if (typeof configuredMaxOutput === 'number' && Number.isInteger(configuredMaxOutput) && configuredMaxOutput > 0) {
    return Math.max(MIN_OUTPUT_TOKENS, Math.min(cap, configuredMaxOutput))
  }
  return fallback
}

/** 严格校验运行与生态设置；未知字段或非法值返回 null。 */
export function normalizeRuntimeSettings(value) {
  if (!isRecord(value)) return null
  const keys = Object.keys(value)
  if (keys.some(key => !Object.prototype.hasOwnProperty.call(DEFAULT_RUNTIME_SETTINGS, key))) return null

  const rawThreshold = Object.prototype.hasOwnProperty.call(value, 'autoCompactThreshold')
    ? value.autoCompactThreshold
    : DEFAULT_RUNTIME_SETTINGS.autoCompactThreshold
  const parsedThreshold = parseAutoCompactThreshold(rawThreshold)
  if (parsedThreshold === null) return null
  const rawContextWindow = Object.prototype.hasOwnProperty.call(value, 'contextWindow')
    ? value.contextWindow
    : DEFAULT_RUNTIME_SETTINGS.contextWindow
  const contextWindow = parseContextWindowChoice(rawContextWindow)
  if (contextWindow === null) return null

  const rawMaxOutput = Object.prototype.hasOwnProperty.call(value, 'maxOutputTokens')
    ? value.maxOutputTokens
    : DEFAULT_RUNTIME_SETTINGS.maxOutputTokens
  let maxOutputTokens = 0
  if (rawMaxOutput === '' || rawMaxOutput === null || rawMaxOutput === undefined || rawMaxOutput === 0) {
    maxOutputTokens = 0
  } else {
    const numeric = typeof rawMaxOutput === 'string' && /^\d+$/.test(rawMaxOutput.trim())
      ? Number(rawMaxOutput.trim())
      : rawMaxOutput
    if (typeof numeric !== 'number' || !Number.isInteger(numeric) || numeric < MIN_OUTPUT_TOKENS || numeric > MAX_OUTPUT_TOKENS) {
      return null
    }
    maxOutputTokens = numeric
  }

  const autoContinueOnMaxTokens = Object.prototype.hasOwnProperty.call(value, 'autoContinueOnMaxTokens')
    ? value.autoContinueOnMaxTokens
    : DEFAULT_RUNTIME_SETTINGS.autoContinueOnMaxTokens
  const autoReconnectOnDrop = Object.prototype.hasOwnProperty.call(value, 'autoReconnectOnDrop')
    ? value.autoReconnectOnDrop
    : DEFAULT_RUNTIME_SETTINGS.autoReconnectOnDrop
  const autoContinueProgressStop = Object.prototype.hasOwnProperty.call(value, 'autoContinueProgressStop')
    ? value.autoContinueProgressStop
    : DEFAULT_RUNTIME_SETTINGS.autoContinueProgressStop

  if (typeof autoContinueOnMaxTokens !== 'boolean') return null
  if (typeof autoReconnectOnDrop !== 'boolean') return null
  if (typeof autoContinueProgressStop !== 'boolean') return null

  return {
    contextWindow,
    autoCompactThreshold: parsedThreshold.raw,
    maxOutputTokens,
    autoContinueOnMaxTokens,
    autoReconnectOnDrop,
    autoContinueProgressStop,
  }
}

export function runtimeSettingsPreview(settings) {
  const effective = normalizeRuntimeSettings(settings) ?? DEFAULT_RUNTIME_SETTINGS
  const makeChannelPreview = (nativeContextWindow, nativeMaxTokens, provider) => {
    const baseContextWindow = resolveBaseContextWindow(nativeContextWindow, effective.contextWindow)
    return {
      provider,
      modelContextWindow: nativeContextWindow,
      modelMaxTokens: nativeMaxTokens,
      configuredContextWindow: effective.contextWindow,
      baseContextWindow,
      effectiveContextWindow: resolveEffectiveContextWindow(nativeContextWindow, effective.autoCompactThreshold, effective.contextWindow),
      effectiveMaxOutputTokens: resolveEffectiveMaxTokens(nativeMaxTokens, effective.maxOutputTokens, MAX_OUTPUT_TOKENS),
    }
  }
  const zcodePlan = makeChannelPreview(PAID_BASE_CONTEXT_WINDOW, PAID_BASE_MAX_TOKENS, 'zcode-plan')
  const zcodeStartPlan = makeChannelPreview(START_PLAN_BASE_CONTEXT_WINDOW, START_PLAN_BASE_MAX_TOKENS, 'zcode-start-plan')
  return {
    contextWindow: effective.contextWindow,
    paidBaseWindow: zcodePlan.baseContextWindow,
    startPlanBaseWindow: zcodeStartPlan.baseContextWindow,
    paidEffectiveWindow: zcodePlan.effectiveContextWindow,
    startPlanEffectiveWindow: zcodeStartPlan.effectiveContextWindow,
    zcodePlan,
    zcodeStartPlan,
  }
}

function invalidSettingsMessage() {
  const windows = CONTEXT_WINDOW_CHOICES.slice(1).map(value => value === 1_000_000 ? '1M' : `${value / 1000}K`).join('/')
  return `运行与生态配置无效：上下文窗口支持跟随模型或 ${windows}；` +
    `压缩阈值支持留空、${MIN_COMPACT_PERCENT}%–${MAX_COMPACT_PERCENT}% 或 ${MIN_CONTEXT_WINDOW}–${MAX_CONTEXT_WINDOW}（如 80k）；` +
    `最大输出支持 0（默认）或 ${MIN_OUTPUT_TOKENS}–${MAX_OUTPUT_TOKENS}。`
}

function settingsDir(options) {
  if (typeof options.dataDir === 'string' && options.dataDir.trim() !== '') return options.dataDir.trim()
  const env = options.env ?? process.env
  if (typeof env.ZCODE_START_PLAN_DATA_DIR === 'string' && env.ZCODE_START_PLAN_DATA_DIR.trim() !== '') {
    return env.ZCODE_START_PLAN_DATA_DIR.trim()
  }
  return join(options.homeDir ?? homedir(), '.dsh', 'zcode-start-plan')
}

export async function readRuntimeSettings(options = {}) {
  try {
    const text = await readFile(join(settingsDir(options), RUNTIME_SETTINGS_FILE), 'utf8')
    if (Buffer.byteLength(text, 'utf8') > MAX_SETTINGS_BYTES) return { ...DEFAULT_RUNTIME_SETTINGS }
    const stored = JSON.parse(text)
    if (!isRecord(stored)) return { ...DEFAULT_RUNTIME_SETTINGS }
    if (stored.version !== undefined && stored.version !== 1) return { ...DEFAULT_RUNTIME_SETTINGS }
    const candidate = {}
    for (const key of Object.keys(DEFAULT_RUNTIME_SETTINGS)) {
      if (stored[key] !== undefined) candidate[key] = stored[key]
    }
    return normalizeRuntimeSettings(candidate) ?? { ...DEFAULT_RUNTIME_SETTINGS }
  } catch {
    return { ...DEFAULT_RUNTIME_SETTINGS }
  }
}

export async function saveRuntimeSettings(value, options = {}) {
  const normalized = normalizeRuntimeSettings(value)
  if (normalized === null) {
    throw new Error(invalidSettingsMessage())
  }
  const dir = settingsDir(options)
  await mkdir(dir, { recursive: true })
  const target = join(dir, RUNTIME_SETTINGS_FILE)
  const temporary = `${target}.${process.pid}.${Date.now()}.tmp`
  await writeFile(temporary, `${JSON.stringify({ version: 1, ...normalized }, null, 2)}\n`, 'utf8')
  await rename(temporary, target)
  return normalized
}

/** 注册 Zcodivity 运行与生态设置路由（GET / POST）。 */
export function makeRuntimeSettingsRoutes(deps = {}) {
  const readSettings = deps.readSettings ?? readRuntimeSettings
  const saveSettings = deps.saveSettings ?? saveRuntimeSettings
  const onSettingsSaved = typeof deps.onSettingsSaved === 'function' ? deps.onSettingsSaved : undefined
  const fileOptions = {
    ...(deps.dataDir ? { dataDir: deps.dataDir } : {}),
    ...(deps.homeDir ? { homeDir: deps.homeDir } : {}),
    ...(deps.env ? { env: deps.env } : {}),
  }

  return [{
    kind: 'exact',
    path: RUNTIME_SETTINGS_ROUTE,
    auth: true,
    async handler(req, res) {
      const method = (req.method ?? 'GET').toUpperCase()
      if (method === 'GET') {
        const settings = await readSettings(fileOptions).catch(() => ({ ...DEFAULT_RUNTIME_SETTINGS }))
        writeJson(res, 200, {
          ok: true,
          settings,
          defaults: DEFAULT_RUNTIME_SETTINGS,
          preview: runtimeSettingsPreview(settings),
        })
        return
      }
      if (method === 'POST') {
        let body
        try {
          body = await readJsonBody(req)
        } catch (error) {
          writeJson(res, error?.status ?? 400, { ok: false, error: error instanceof Error ? error.message : String(error) })
          return
        }
        const candidate = isRecord(body?.settings) ? body.settings : body
        // POST is a patch: changing one control must never reset sibling settings
        // to defaults. Validate the merged record strictly (unknown fields still fail).
        const current = isRecord(candidate)
          ? await readSettings(fileOptions).catch(() => ({ ...DEFAULT_RUNTIME_SETTINGS }))
          : null
        const normalized = isRecord(candidate)
          ? normalizeRuntimeSettings({ ...(normalizeRuntimeSettings(current) ?? DEFAULT_RUNTIME_SETTINGS), ...candidate })
          : null
        if (normalized === null) {
          writeJson(res, 400, {
            ok: false,
            error: invalidSettingsMessage(),
          })
          return
        }
        try {
          const settings = await saveSettings(normalized, fileOptions)
          try { onSettingsSaved?.(settings) } catch { /* refresh notification must not fail the save */ }
          writeJson(res, 200, {
            ok: true,
            settings,
            defaults: DEFAULT_RUNTIME_SETTINGS,
            preview: runtimeSettingsPreview(settings),
          })
        } catch (error) {
          writeJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
        }
        return
      }
      writeJson(res, 405, { ok: false, error: '运行与生态接口仅支持 GET 与 POST' })
    },
  }]
}
