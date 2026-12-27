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

import { access, readFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const ZCODE_PLAN_PREFIX = '/api/zcode-plan'
export const ZCODE_PLAN_OVERVIEW_PATH = `${ZCODE_PLAN_PREFIX}/overview`

const MAX_CACHE_BYTES = 512 * 1024
const PAID_PLAN_PROVIDERS = Object.freeze([
  Object.freeze({ id: 'builtin:bigmodel-coding-plan', provider: 'bigmodel', label: 'BigModel Coding Plan（智谱）' }),
  Object.freeze({ id: 'builtin:zai-coding-plan', provider: 'zai', label: 'Z.AI Coding Plan（国际站）' }),
])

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
  return [{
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
  }]
}
