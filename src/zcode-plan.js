/**
 * Read-only projection of the official ZCode desktop/CLI paid Coding Plan
 * entitlement cache.
 *
 * ZCode Plan (paid Coding Plan) and ZCode Start Plan (official gift quota) are
 * different products. This module never imports the Start Plan account pool and
 * never reads or returns official credential values. It only reports the
 * non-secret availability flags the official client already wrote to
 * `coding-plan-cache.json`.
 */

import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  normalizeZcodePlanPreferences,
  readZcodePlanPreferences,
  saveZcodePlanPreferences,
} from './zcode-plan-preferences.js'

export const ZCODE_PLAN_PREFIX = '/api/zcode-plan'
export const ZCODE_PLAN_OVERVIEW_PATH = `${ZCODE_PLAN_PREFIX}/overview`
export const ZCODE_PLAN_MODELS_PATH = `${ZCODE_PLAN_PREFIX}/models`
export const ZCODE_PLAN_PREFERENCES_PATH = `${ZCODE_PLAN_PREFIX}/preferences`
export const ZCODE_PLAN_DEFAULT_MODEL_PATH = `${ZCODE_PLAN_PREFIX}/default-model`
export const OFFICIAL_CLIENT_CONFIGS_URL = 'https://zcode.z.ai/api/v1/client/configs'

const MAX_CACHE_BYTES = 512 * 1024
const MAX_CATALOG_BYTES = 2 * 1024 * 1024
const MAX_SELECTION_BYTES = 32 * 1024
const MAX_SELECTED_MODELS = 64
const SELECTION_FILE = 'zcode-plan-selection.json'
const PAID_PLAN_PROVIDERS = Object.freeze([
  Object.freeze({ id: 'builtin:bigmodel-coding-plan', provider: 'bigmodel', label: 'BigModel Coding Plan（智谱）' }),
  Object.freeze({ id: 'builtin:zai-coding-plan', provider: 'zai', label: 'Z.AI Coding Plan（国际站）' }),
])

/**
 * Official provider ids used by paid Coding Plan rules. Start Plan and other
 * gift/off-peak providers are deliberately absent.
 */
const PAID_PROVIDER_RULES = Object.freeze({
  'account:bigmodel-individual-coding-plan': Object.freeze({ provider: 'bigmodel', mode: 'individual' }),
  'account:bigmodel-team-coding-plan': Object.freeze({ provider: 'bigmodel', mode: 'team' }),
  'account:zai-individual-coding-plan': Object.freeze({ provider: 'zai', mode: 'individual' }),
  'account:zai-team-coding-plan': Object.freeze({ provider: 'zai', mode: 'team' }),
})

const REASON_LABELS = Object.freeze({
  coding_plan_not_authenticated: '官方 ZCode 尚未登录此套餐',
  coding_plan_not_entitled: '当前官方账号未开通此套餐',
})

function safeReason(value) {
  return typeof value === 'string' && /^[a-z0-9_:-]{1,80}$/i.test(value) ? value : null
}

function reasonLabel(reason, status) {
  if (status === 'available') return '已登录并可用（官方状态缓存）'
  if (status === 'unknown') return '官方状态缓存尚未包含此套餐'
  return REASON_LABELS[reason] ?? '官方未说明当前套餐不可用的原因'
}

async function exists(path) {
  try {
    await access(path, constants.R_OK)
    return true
  } catch {
    return false
  }
}

async function readBoundedJson(path) {
  try {
    const buffer = await readFile(path)
    if (buffer.byteLength > MAX_CACHE_BYTES) return { ok: false }
    return { ok: true, value: JSON.parse(buffer.toString('utf8')) }
  } catch (error) {
    return { ok: false, missing: error?.code === 'ENOENT' }
  }
}

/**
 * Official CLI data directory candidates. A custom root is treated as the
 * user-home equivalent (the official layout appends `.zcode/v2`); an explicit
 * direct `v2` directory is also accepted for tests and unusual launchers.
 */
async function resolveDataDir(options) {
  if (typeof options.dataDir === 'string' && options.dataDir.trim() !== '') return options.dataDir.trim()
  const env = options.env ?? process.env
  const bases = []
  const configured = env.ZCODE_DATA_BASE_DIR?.trim()
  if (configured) bases.push(join(configured, '.zcode', 'v2'), configured)
  bases.push(join(options.homeDir ?? homedir(), '.zcode', 'v2'))
  for (const candidate of [...new Set(bases)]) {
    if (await exists(join(candidate, 'coding-plan-cache.json')) || await exists(join(candidate, 'credentials.json'))) {
      return candidate
    }
  }
  return bases[0]
}

/** Project the official cache into a secret-free UI model. */
export function projectOfficialCodingPlanCache(cache) {
  const entry = cache && typeof cache === 'object' ? cache.entryStatus : undefined
  const items = entry && typeof entry === 'object' ? entry.items : undefined
  const cacheUpdatedAt = entry && typeof entry === 'object' && Number.isFinite(entry.updatedAt) ? entry.updatedAt : null
  const providers = PAID_PLAN_PROVIDERS.map(definition => {
    const raw = items && typeof items === 'object' && !Array.isArray(items) ? items[definition.id] : undefined
    const status = raw?.status === 'available' ? 'available' : raw?.status === 'unavailable' ? 'unavailable' : 'unknown'
    const reason = status === 'unavailable' ? safeReason(raw?.reason) : null
    return {
      id: definition.id,
      provider: definition.provider,
      label: definition.label,
      status,
      available: status === 'available',
      reason,
      reasonLabel: reasonLabel(reason, status),
    }
  })
  return { cacheUpdatedAt, providers }
}

/** Read the official local cache without touching encrypted credentials. */
export async function readLocalZcodePlanOverview(options = {}) {
  const dataDir = await resolveDataDir(options)
  const cachePath = join(dataDir, 'coding-plan-cache.json')
  const cache = await readBoundedJson(cachePath)
  const credentialStoreDetected = await exists(join(dataDir, 'credentials.json'))
  if (!cache.ok) {
    if (cache.missing === true && !credentialStoreDetected) {
      return {
        ok: true,
        available: false,
        reason: 'official_zcode_not_detected',
        message: '未检测到本机官方 ZCode 的套餐状态。请先安装并登录官方 ZCode 桌面端或 CLI；ZCode Plan 是独立的官方付费套餐，不会使用 Start Plan 的赠送账号。',
        credentialStoreDetected: false,
        cacheUpdatedAt: null,
        providers: [],
      }
    }
    return {
      ok: true,
      available: false,
      reason: 'official_status_unreadable',
      message: credentialStoreDetected
        ? '检测到本机官方 ZCode 登录存储，但暂时读不到付费套餐状态缓存。请先打开官方 ZCode 或运行官方 CLI 刷新状态，再点“重新读取”。'
        : '本机官方 ZCode 的付费套餐状态缓存无法解析。请在官方 ZCode 中刷新后重试。',
      credentialStoreDetected,
      cacheUpdatedAt: null,
      providers: [],
    }
  }
  const projected = projectOfficialCodingPlanCache(cache.value)
  return {
    ok: true,
    available: true,
    reason: null,
    message: null,
    credentialStoreDetected,
    ...projected,
  }
}

/**
 * Pure projection of the official public client catalogue into paid-model
 * choices. This is the vendor's public capability directory, not proof that an
 * arbitrary account is entitled to every listed model.
 */
export function projectOfficialPaidModelCatalog(document) {
  const config = document?.config
  const providerRules = config?.providerConfigRules?.providerRules
  const modelRules = config?.modelConfigRules?.builtinProviderModelRules
  if (!config || !Array.isArray(providerRules) || !Array.isArray(modelRules)) {
    throw new Error('官方模型目录格式异常：缺少 provider/model 规则')
  }
  const byId = new Map()
  const add = (providerId, modelId, mode) => {
    const rule = PAID_PROVIDER_RULES[providerId]
    const id = typeof modelId === 'string' ? modelId.trim() : ''
    if (!rule || !id || id.length > 80) return
    if (!byId.has(id)) byId.set(id, { id, providers: new Map() })
    const entry = byId.get(id)
    if (!entry.providers.has(rule.provider)) entry.providers.set(rule.provider, new Set())
    entry.providers.get(rule.provider).add(mode)
  }
  for (const rule of providerRules) {
    if (!rule || typeof rule !== 'object' || !Array.isArray(rule.config?.builtinModelIds)) continue
    for (const modelId of rule.config.builtinModelIds) add(rule.providerId, modelId, PAID_PROVIDER_RULES[rule.providerId]?.mode)
  }
  for (const rule of modelRules) {
    if (!rule || typeof rule !== 'object' || rule.config?.enabled === false) continue
    add(rule.providerId, rule.modelId, PAID_PROVIDER_RULES[rule.providerId]?.mode)
  }
  const models = [...byId.values()].map(entry => ({
    id: entry.id,
    name: entry.id,
    providers: [...entry.providers.entries()].map(([provider, modes]) => ({ provider, modes: [...modes].sort() })).sort((a, b) => a.provider.localeCompare(b.provider)),
  }))
  return {
    revision: Number.isInteger(document.revision) ? document.revision : null,
    models,
  }
}

async function fetchBoundedJson(url, fetchImpl) {
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:' || !/^(?:[a-z0-9-]+\.)*z\.ai$/i.test(parsed.hostname)) {
    throw new Error('官方模型目录地址不在受信任的 z.ai 域名下')
  }
  let response
  try {
    response = await fetchImpl(parsed.href, {
      method: 'GET',
      headers: { accept: 'application/json', 'user-agent': 'dsh-connect-suite/zcode-plan-catalog' },
      signal: AbortSignal.timeout(15_000),
    })
  } catch (error) {
    throw new Error(`无法连接官方模型目录：${error instanceof Error ? error.message : String(error)}`)
  }
  if (!response || response.ok !== true) {
    throw new Error(`官方模型目录请求失败（HTTP ${response?.status ?? 'unknown'}）`)
  }
  const text = await response.text()
  if (Buffer.byteLength(text, 'utf8') > MAX_CATALOG_BYTES) throw new Error('官方模型目录响应过大')
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('官方模型目录返回了无法解析的 JSON')
  }
}

/**
 * Fetch the official public client configs and the referenced model rules.
 * No account token is read or sent. The returned catalogue is a candidate
 * capability list; actual entitlement still belongs to the official client.
 */
export async function fetchOfficialPaidModelCatalog(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const appVersion = options.appVersion ?? '4.2.1'
  const configsUrl = new URL(OFFICIAL_CLIENT_CONFIGS_URL)
  configsUrl.searchParams.set('app_version', appVersion)
  configsUrl.searchParams.set('platform', 'unknown')
  const configs = await fetchBoundedJson(configsUrl.href, fetchImpl)
  const catalogUrl = configs?.data?.configs?.builtin_provider_config_json
  if (typeof catalogUrl !== 'string' || catalogUrl.length === 0 || catalogUrl.length > 2048) {
    throw new Error('官方客户端配置没有提供付费模型目录地址')
  }
  const document = await fetchBoundedJson(catalogUrl, fetchImpl)
  return {
    ok: true,
    source: '官方公开客户端模型目录（候选模型，不代表账号实时权益）',
    fetchedAt: Date.now(),
    ...projectOfficialPaidModelCatalog(document),
  }
}

function selectionDir(options) {
  if (typeof options.dataDir === 'string' && options.dataDir.trim() !== '') return options.dataDir.trim()
  const env = options.env ?? process.env
  if (typeof env.ZCODE_START_PLAN_DATA_DIR === 'string' && env.ZCODE_START_PLAN_DATA_DIR.trim() !== '') return env.ZCODE_START_PLAN_DATA_DIR.trim()
  return join(options.homeDir ?? homedir(), '.dsh', 'zcode-start-plan')
}

function normalizeSelection(value) {
  if (!Array.isArray(value) || value.length > MAX_SELECTED_MODELS) return null
  const out = []
  const seen = new Set()
  for (const raw of value) {
    if (typeof raw !== 'string') return null
    const id = raw.trim()
    if (!id || id.length > 80) return null
    if (!seen.has(id)) { seen.add(id); out.push(id) }
  }
  return out
}

/** Selected paid model ids, stored separately from the Start Plan account pool. */
export async function readZcodePlanSelection(options = {}) {
  try {
    const text = await readFile(join(selectionDir(options), SELECTION_FILE), 'utf8')
    if (Buffer.byteLength(text, 'utf8') > MAX_SELECTION_BYTES) return []
    const parsed = JSON.parse(text)
    return normalizeSelection(parsed?.models) ?? []
  } catch {
    return []
  }
}

export async function saveZcodePlanSelection(models, options = {}) {
  const normalized = normalizeSelection(models)
  if (normalized === null) throw new Error(`模型选择格式无效：应为不超过 ${MAX_SELECTED_MODELS} 个模型名，每项 1–80 个字符`)
  const dir = selectionDir(options)
  await mkdir(dir, { recursive: true })
  const target = join(dir, SELECTION_FILE)
  const temporary = `${target}.${process.pid}.${Date.now()}.tmp`
  await writeFile(temporary, `${JSON.stringify({ version: 1, models: normalized }, null, 2)}\n`, 'utf8')
  await rename(temporary, target)
  return normalized
}

function readJsonBody(req, maxBytes = 16 * 1024) {
  return new Promise(resolve => {
    const chunks = []
    let size = 0
    let settled = false
    const finish = value => { if (!settled) { settled = true; resolve(value) } }
    req.on('data', chunk => {
      if (settled) return
      size += chunk.length
      if (size > maxBytes) { finish(null); return }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (settled) return
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        finish(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null)
      } catch { finish(null) }
    })
    req.on('error', () => finish(null))
  })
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

/** Host route consumed by the third Zcodivity tab. */
export function makeZcodePlanRoutes(deps = {}) {
  const readOverview = typeof deps.readOverview === 'function' ? deps.readOverview : readLocalZcodePlanOverview
  const fetchCatalog = typeof deps.fetchCatalog === 'function' ? deps.fetchCatalog : fetchOfficialPaidModelCatalog
  const readSelection = typeof deps.readSelection === 'function' ? deps.readSelection : readZcodePlanSelection
  const saveSelection = typeof deps.saveSelection === 'function' ? deps.saveSelection : saveZcodePlanSelection
  const onSelectionSaved = typeof deps.onSelectionSaved === 'function' ? deps.onSelectionSaved : undefined
  const readPreferences = typeof deps.readPreferences === 'function' ? deps.readPreferences : readZcodePlanPreferences
  const savePreferences = typeof deps.savePreferences === 'function' ? deps.savePreferences : saveZcodePlanPreferences
  const onPreferencesSaved = typeof deps.onPreferencesSaved === 'function' ? deps.onPreferencesSaved : undefined
  const defaultModel = deps.defaultModel
  const fileOptions = typeof deps.dataDir === 'string' && deps.dataDir.trim() !== '' ? { dataDir: deps.dataDir } : {}
  const routes = [{
    kind: 'exact',
    path: ZCODE_PLAN_OVERVIEW_PATH,
    auth: 'required',
    async handler(_req, res) {
      if (_req?.method && _req.method !== 'GET') {
        writeJson(res, 405, { ok: false, error: '只支持 GET 只读查询' })
        return
      }
      try {
        writeJson(res, 200, await readOverview())
      } catch (error) {
        writeJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    },
  }, {
    kind: 'exact',
    path: ZCODE_PLAN_MODELS_PATH,
    auth: 'required',
    async handler(req, res) {
      const method = req?.method ?? 'GET'
      if (method === 'GET') {
        let catalog
        try {
          catalog = await fetchCatalog()
        } catch (error) {
          catalog = { ok: false, error: error instanceof Error ? error.message : String(error), models: [] }
        }
        try {
          const selected = await readSelection(fileOptions)
          writeJson(res, 200, { ok: true, catalog, selectedModels: Array.isArray(selected) ? selected : [] })
        } catch (error) {
          writeJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
        }
        return
      }
      if (method === 'POST') {
        const contentType = String(req?.headers?.['content-type'] ?? '')
        if (!contentType.toLowerCase().startsWith('application/json')) {
          writeJson(res, 415, { ok: false, error: '提交模型选择时请使用 application/json' })
          return
        }
        let body
        try { body = await readJsonBody(req) } catch { body = null }
        if (!body || normalizeSelection(body.models) === null) {
          writeJson(res, 400, { ok: false, error: `模型选择格式无效：应为不超过 ${MAX_SELECTED_MODELS} 个模型名，每项 1–80 个字符` })
          return
        }
        try {
          const selectedModels = await saveSelection(body.models, fileOptions)
          try { onSelectionSaved?.(selectedModels) } catch { /* refresh notification must not fail the save */ }
          writeJson(res, 200, { ok: true, selectedModels })
        } catch (error) {
          writeJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
        }
        return
      }
      writeJson(res, 405, { ok: false, error: '模型选择接口支持 GET 与 POST' })
    },
  }, {
    kind: 'exact',
    path: ZCODE_PLAN_PREFERENCES_PATH,
    auth: 'required',
    async handler(req, res) {
      const method = req?.method ?? 'GET'
      if (method === 'GET') {
        try {
          const normalized = normalizeZcodePlanPreferences(await readPreferences(fileOptions))
          if (normalized === null) {
            writeJson(res, 500, { ok: false, error: '读取 ZCode Plan 偏好设置失败：设置文件格式无效。' })
            return
          }
          writeJson(res, 200, { ok: true, preferences: normalized })
        } catch {
          writeJson(res, 500, { ok: false, error: '读取 ZCode Plan 偏好设置失败：请检查本机配置目录。' })
        }
        return
      }
      if (method === 'POST') {
        const contentType = String(req?.headers?.['content-type'] ?? '')
        if (!contentType.toLowerCase().startsWith('application/json')) {
          writeJson(res, 415, { ok: false, error: '保存偏好设置时请使用 application/json' })
          return
        }
        let body
        try { body = await readJsonBody(req) } catch { body = null }
        const normalized = normalizeZcodePlanPreferences(body)
        if (normalized === null) {
          writeJson(res, 400, { ok: false, error: '偏好设置格式无效：defaultReasoningEffort 应为 auto、low、high、max；responseDetail 应为 model、concise、balanced、detailed' })
          return
        }
        try {
          const preferences = normalizeZcodePlanPreferences(await savePreferences(normalized, fileOptions))
          if (preferences === null) throw new Error('invalid saved preferences')
          try { onPreferencesSaved?.(preferences) } catch { /* refresh notification must not fail the save */ }
          writeJson(res, 200, { ok: true, preferences })
        } catch {
          writeJson(res, 500, { ok: false, error: '保存 ZCode Plan 偏好设置失败：无法写入本机配置目录。' })
        }
        return
      }
      writeJson(res, 405, { ok: false, error: '偏好设置接口支持 GET 与 POST' })
    },
  }, {
    kind: 'exact',
    path: ZCODE_PLAN_DEFAULT_MODEL_PATH,
    auth: 'required',
    async handler(req, res) {
      const method = req?.method ?? 'GET'
      if (method === 'GET') {
        if (!defaultModel || typeof defaultModel.status !== 'function') {
          writeJson(res, 200, { ok: true, status: { available: false, managed: false, resetAvailable: false, reason: '当前宿主未提供默认模型服务。' } })
          return
        }
        try {
          writeJson(res, 200, { ok: true, status: await defaultModel.status() })
        } catch {
          writeJson(res, 500, { ok: false, error: '读取 DSH 默认模型失败，请稍后重试。' })
        }
        return
      }
      if (method !== 'POST') {
        writeJson(res, 405, { ok: false, error: '默认模型接口支持 GET 与 POST' })
        return
      }
      const contentType = String(req?.headers?.['content-type'] ?? '')
      if (!contentType.toLowerCase().startsWith('application/json')) {
        writeJson(res, 415, { ok: false, error: '设置默认模型时请使用 application/json' })
        return
      }
      if (!defaultModel || typeof defaultModel.select !== 'function' || typeof defaultModel.reset !== 'function') {
        writeJson(res, 503, { ok: false, error: '当前宿主未提供默认模型服务，无法修改 DSH 默认模型。' })
        return
      }
      let body
      try { body = await readJsonBody(req) } catch { body = null }
      try {
        let next
        if (body?.action === 'select') {
          if (typeof body.model !== 'string' || body.model.length === 0 || body.model.length > 80) {
            writeJson(res, 400, { ok: false, error: '请选择要设为默认的 ZCode Plan 模型。' })
            return
          }
          const selected = await readSelection(fileOptions)
          if (!Array.isArray(selected) || !selected.includes(body.model)) {
            writeJson(res, 400, { ok: false, error: '该模型当前未在 ZCode Plan 中启用，请先保存已选模型。' })
            return
          }
          next = await defaultModel.select(body.model)
        } else if (body?.action === 'reset') {
          next = await defaultModel.reset()
        } else {
          writeJson(res, 400, { ok: false, error: '默认模型操作无效：action 应为 select 或 reset。' })
          return
        }
        writeJson(res, 200, { ok: true, status: next })
      } catch (error) {
        const code = typeof error?.code === 'string' ? error.code : ''
        const known = new Set(['INVALID_MODEL', 'DEFAULT_MODEL_UNAVAILABLE', 'DEFAULT_MODEL_SAVE_FAILED', 'DEFAULT_MODEL_NOT_APPLIED', 'RESET_UNAVAILABLE', 'RESET_NOT_APPLIED'])
        if (known.has(code)) {
          const status = code === 'INVALID_MODEL' ? 400 : code === 'DEFAULT_MODEL_UNAVAILABLE' || code === 'RESET_UNAVAILABLE' ? 409 : code === 'DEFAULT_MODEL_SAVE_FAILED' ? 500 : 409
          writeJson(res, status, { ok: false, error: error.message })
        } else {
          writeJson(res, 500, { ok: false, error: '修改 DSH 默认模型失败，请稍后重试。' })
        }
      }
    },
  }]
  return routes
}
