/**
 * ZCode Plan — direct adapter for the official paid Coding Plan entitlement.
 *
 * This is deliberately separate from ZCode Start Plan (gift quota):
 *   - accounts come from the local account pool, but only for exchanging an
 *     already-issued platform business token for a Coding Plan project token;
 *   - inference goes straight to the official Anthropic-compatible Coding Plan
 *     endpoint, never to zcode.z.ai and never through the gift-quota client;
 *   - credentials never leave this module except in outgoing request headers.
 */

import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { SqliteStore, AccountPool, resolveDbFile } from '../vendor/zcode-startplan/lib/pool.js'
import { buildUpstreamBody, resolveImages } from '../vendor/zcode-startplan/lib/anthropic-body.js'
import { AnthropicStreamTranslator, mapErrorCode } from '../vendor/zcode-startplan/lib/stream-translator.js'
import { setTimeout as delay } from 'node:timers/promises'
import { readSseEvents } from '../vendor/zcode-startplan/lib/sse.js'
import { scrubFailureChunk } from '../vendor/zcode-startplan/lib/fallback.js'
import { ZCODE_FALLBACK_MODELS } from '../vendor/zcode-startplan/lib/upstream.js'
import { readZcodePlanSelection } from './zcode-plan.js'

export const ZCODE_PLAN_PROVIDER = 'zcode-plan'
export const ZCODE_PLAN_DISPLAY_NAME = 'ZCode Plan（官方付费 Coding Plan）'
const OFFICIAL_CLIENT_VERSION = '4.2.1'
const ORIGIN = Object.freeze({
  bigmodel: 'https://open.bigmodel.cn',
  zai: 'https://api.z.ai',
})

function channelOf(credential) {
  return credential?.login_channel === 'zai' ? 'zai' : 'bigmodel'
}

function loginTokenOf(credential, channel) {
  const raw = channel === 'zai'
    ? (credential?.zai_access_token ?? credential?.bigmodel_access_token)
    : credential?.bigmodel_access_token
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : ''
}

function fingerprint(token) {
  return createHash('sha256').update(token).digest('hex').slice(0, 16)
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

async function readJson(response, label) {
  if (!response || response.ok !== true) {
    throw Object.assign(new Error(`${label}请求失败（HTTP ${response?.status ?? 'unknown'}）`), {
      code: response?.status === 401 || response?.status === 403 ? 'AUTH' : 'PROVIDER_ERROR',
    })
  }
  const text = await response.text()
  if (text.length > 2_000_000) throw new Error(`${label}响应过大`)
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`${label}返回了无法解析的 JSON`)
  }
}

function projectList(document) {
  const data = document?.data ?? document
  const orgs = Array.isArray(document) ? document : (data?.organizations ?? data?.orgs ?? [])
  return Array.isArray(orgs) ? orgs : []
}

function nestedProjects(org) {
  return Array.isArray(org?.projects) ? org.projects : []
}

function isUsableProject(project) {
  const projectId = project?.id ?? project?.projectId
  return String(project?.projectType ?? '').trim() !== '2'
    && String(project?.status ?? '').toLowerCase() !== 'cancelled'
    && typeof projectId === 'string' && projectId.length > 0
}

export function chooseCodingPlanProject(document) {
  const orgs = projectList(document).filter(org => org && Array.isArray(org.projects) && org.projects.some(isUsableProject))
  if (orgs.length === 0) throw new Error('本机账号没有可用于 ZCode Plan 的默认项目')
  const org = orgs.find(item => String(item.organizationName ?? item.name ?? '').includes('默认机构')) ?? orgs[0]
  const projects = nestedProjects(org).filter(isUsableProject)
  if (projects.length === 0) throw new Error('本机账号没有可用于 ZCode Plan 的可用项目')
  const project = projects.find(item => String(item.projectName ?? item.name ?? '').includes('默认项目')) ?? projects[0]
  const orgId = org.id ?? org.organizationId
  if (typeof orgId !== 'string' || orgId.length === 0) throw new Error('官方机构信息缺少标识')
  return { orgId, projectId: project.id ?? project.projectId }
}

export function chooseZcodeApiKey(document) {
  const data = document?.data ?? document
  const entries = Array.isArray(data) ? data : (Array.isArray(data?.apiKeys) ? data.apiKeys : (Array.isArray(data?.list) ? data.list : []))
  const entry = entries.find(item => item?.name === 'zcode-api-key')
  // 官方 zcode.cjs 的列表映射把条目的 apiKey 字段当作 access_tokens 的 URL 标识（不是密钥值）。
  const apiKeyId = entry?.apiKey ?? entry?.id ?? entry?.apiKeyId ?? entry?.keyId
  if (typeof apiKeyId !== 'string' || apiKeyId.length === 0) throw new Error('本机账号尚未创建官方 ZCode API Key')
  return apiKeyId
}

/**
 * Exchange the account's existing login token for a short-lived official
 * Coding Plan project access token. Only metadata responses are parsed; the
 * caller's secret is never included in error messages.
 */
export async function getCodingPlanAccessToken({ account, fetchImpl = globalThis.fetch, now = Date.now, signal }) {
  const credential = account?.credential
  const channel = channelOf(credential)
  const loginToken = loginTokenOf(credential, channel)
  if (!loginToken) throw Object.assign(new Error('该账号缺少平台访问凭据，请重新登录后再试'), { code: 'AUTH' })
  const origin = ORIGIN[channel]
  const authHeader = channel === 'zai' ? `Bearer ${loginToken}` : loginToken
  const headers = { accept: 'application/json', authorization: authHeader, origin }
  const requestSignal = signal ?? AbortSignal.timeout(15_000)
  const customer = await readJson(await fetchImpl(`${origin}/api/biz/customer/getCustomerInfo`, { method: 'GET', headers, signal: requestSignal }), '官方账号信息')
  const { orgId, projectId } = chooseCodingPlanProject(customer)
  const keysUrl = `${origin}/api/biz/v1/organization/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/api_keys`
  const keys = await readJson(await fetchImpl(keysUrl, { method: 'GET', headers, signal: requestSignal }), '官方 API Key 列表')
  const apiKeyId = chooseZcodeApiKey(keys)
  const token = await readJson(await fetchImpl(`${keysUrl}/${encodeURIComponent(apiKeyId)}/access_tokens`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ clientType: 'zcode', clientVersion: OFFICIAL_CLIENT_VERSION }),
    signal: requestSignal,
  }), '官方 Coding Plan 项目令牌')
  const data = token?.data ?? token
  const accessToken = data?.accessToken ?? data?.access_token
  const expiresIn = Number(data?.expiresIn ?? data?.expires_in ?? 18000)
  if (typeof accessToken !== 'string' || accessToken.length === 0) {
    throw Object.assign(new Error('官方 Coding Plan 项目令牌响应缺少访问令牌'), { code: 'AUTH' })
  }
  return {
    channel,
    origin,
    accessToken,
    expiresAt: now() + (Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 18000) * 1000,
  }
}

function metadataFor(id) {
  const known = ZCODE_FALLBACK_MODELS.find(model => model.id === id)
  if (known !== undefined) {
    return {
      id,
      name: known.name,
      contextWindow: known.contextWindow,
      maxTokens: known.maxTokens,
      supportsImage: known.supportsImage !== false,
      reasoningLevels: known.reasoningLevels,
      defaultReasoningLevel: known.defaultReasoningLevel,
    }
  }
  return { id, name: id, contextWindow: 128_000, maxTokens: 32_768, supportsImage: false, reasoningLevels: [], defaultReasoningLevel: undefined }
}

function toModelInfo(provider, model) {
  const info = {
    provider,
    id: model.id,
    name: model.name,
    inputModalities: model.supportsImage ? ['text', 'image'] : ['text'],
    context: { contextWindow: model.contextWindow },
    defaultMaxTokens: model.maxTokens,
  }
  if (model.reasoningLevels?.length > 0) {
    info.reasoning = {
      efforts: model.reasoningLevels.map(id => ({ id, name: id.charAt(0).toUpperCase() + id.slice(1) })),
      ...(model.defaultReasoningLevel ? { defaultEffort: model.defaultReasoningLevel } : {}),
    }
  }
  info.description = '通过官方付费 Coding Plan 通道调用；不消耗 Start Plan 赠送额度。'
  return info
}

// Tool results must precede any reminders in the user turn following tool_use.
function groupToolResults(messages) {
  for (let i = 1; i < messages.length; i++) {
    if (!messages[i - 1].content.some(b => b.type === 'tool_use') || messages[i].role !== 'user') continue
    let end = i + 1
    while (messages[end]?.role === 'user') end++
    const blocks = messages.slice(i, end).flatMap(m => m.content)
    const results = blocks.filter(b => b.type === 'tool_result')
    if (results.length) messages.splice(i, end - i, { role: 'user', content: [...results, ...blocks.filter(b => b.type !== 'tool_result')] })
  }
}

function failureOf(error) {
  let code = typeof error?.code === 'string' && error.code.length > 0 ? error.code : 'PROVIDER_ERROR'
  if (error?.name === 'AbortError' || error?.name === 'TimeoutError') code = 'ABORTED'
  if (!['AUTH', 'QUOTA', 'RATE_LIMIT', 'ABORTED', 'PROVIDER_ERROR'].includes(code)) code = 'PROVIDER_ERROR'
  const message = code === 'AUTH' ? 'ZCode Plan 账号未获付费套餐授权或凭据已失效，请检查账号状态后重试。'
    : code === 'RATE_LIMIT' || code === 'QUOTA' ? 'ZCode Plan 当前账号配额或频率受限，请稍后重试或检查套餐额度。'
      : code === 'ABORTED' ? 'ZCode Plan 请求已取消或超时。'
        : 'ZCode Plan 上游请求失败，请稍后重试。'
  return { code, message }
}

/**
 * Create the third provider adapter and its private read-only pool handle.
 * The DSH provider catalogue is refreshed whenever selection is saved.
 */
export function createZcodePlanProvider(options = {}) {
  const provider = options.provider ?? ZCODE_PLAN_PROVIDER
  const dataDir = typeof options.dataDir === 'string' && options.dataDir.trim() !== ''
    ? options.dataDir.trim()
    : process.env.ZCODE_START_PLAN_DATA_DIR?.trim() || join(homedir(), '.dsh', 'zcode-start-plan')
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const resolveAttachments = typeof options.resolveAttachments === 'function' ? options.resolveAttachments : undefined
  const log = typeof options.log === 'function' ? options.log : () => {}
  const now = options.now ?? Date.now
  const modelReader = typeof options.readSelection === 'function'
    ? options.readSelection
    : () => readZcodePlanSelection({ dataDir })
  const accountsProvider = typeof options.listAccounts === 'function'
    ? options.listAccounts
    : Array.isArray(options.accounts) ? () => options.accounts : undefined
  let storePromise
  let store
  let disposed = false
  const tokenCache = new Map()

  async function pool() {
    if (disposed) return undefined
    if (accountsProvider !== undefined) return { list: () => accountsProvider() }
    if (storePromise === undefined) {
      storePromise = (async () => {
        const dbFile = resolveDbFile(process.env, dataDir)
        const opened = await new SqliteStore(dbFile)
        store = opened
        return new AccountPool({ store: opened, log })
      })()
    }
    return storePromise
  }

  async function selectedModels() {
    try {
      const ids = await modelReader()
      return Array.isArray(ids) ? ids.filter(id => typeof id === 'string' && id.length > 0).map(metadataFor) : []
    } catch {
      return []
    }
  }

  async function getToken(account, signal) {
    const credential = account.credential
    const channel = channelOf(credential)
    const loginToken = loginTokenOf(credential, channel)
    const key = `${account.id}|${channel}|${fingerprint(loginToken)}`
    const cached = tokenCache.get(key)
    if (cached && cached.expiresAt > now() + 60_000) return cached
    const fresh = await getCodingPlanAccessToken({ account, fetchImpl, now, signal })
    tokenCache.set(key, fresh)
    return fresh
  }

  const adapter = {
    providerInfo(requestedProvider) {
      return {
        id: requestedProvider ?? provider,
        name: ZCODE_PLAN_DISPLAY_NAME,
      }
    },
    // 宿主注册时会无保护地调用；undefined 表示沿用宿主默认重试策略。
    providerRetryPolicy() {},
    async listModels(requestedProvider) {
      const target = requestedProvider ?? provider
      return (await selectedModels()).map(model => toModelInfo(target, model))
    },
    async resolveModel(requestedProvider, model) {
      const target = requestedProvider ?? provider
      const found = (await selectedModels()).find(item => item.id === model)
      return found ? toModelInfo(target, found) : { provider: target, id: model, name: model }
    },
    async prepareCall(requestedProvider, model, signal) {
      return {
        model: await this.resolveModel(requestedProvider, model),
        stream: (callOptions) => this.stream({ ...callOptions, provider: callOptions?.provider ?? requestedProvider, signal: callOptions?.signal ?? signal }),
      }
    },
    imageRequestPricing() { return undefined },
    imageRequestTarget(_provider, _model, image) {
      if (!image) return undefined
      return { width: image.width, height: image.height, maxImageBytes: image.bytes, imageTargetBytes: image.bytes }
    },
    stream(callOptions) {
      return (async function* () {
        let failure
        try {
          if (callOptions?.signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'ABORTED' })
          const target = callOptions?.provider ?? provider
          const info = (await selectedModels()).find(item => item.id === callOptions?.model)
            ?? metadataFor(String(callOptions?.model ?? ''))
          const activePool = await pool()
          if (activePool === undefined) throw new Error('provider disposed')
          const accounts = activePool.list({ withCredentials: true }).filter(account => account.enabled === true && loginTokenOf(account.credential, channelOf(account.credential)).length > 0)
          if (accounts.length === 0) throw Object.assign(new Error('no candidate account'), { code: 'AUTH' })
          const resolvedImages = await resolveImages(callOptions.messages ?? [], { resolveAttachments, signal: callOptions.signal })
          const body = buildUpstreamBody({
            options: { ...callOptions, provider: target, model: info.id },
            cwd: callOptions.cwd ?? process.cwd(),
            provider: target,
            supportsImages: info.supportsImage !== false,
            resolvedImages,
            maxTokens: callOptions.maxTokens,
          })
          groupToolResults(body.messages)
          const payload = JSON.stringify(body)
          let lastFailure
          for (const account of accounts) {
            const translator = new AnthropicStreamTranslator()
            let emitted = false
            try {
              const token = await getToken(account, callOptions.signal)
              if (callOptions?.signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'ABORTED' })
              const request = () => fetchImpl(`${token.origin}/api/anthropic/v1/messages`, {
                method: 'POST',
                headers: {
                  authorization: `Bearer ${token.accessToken}`,
                  'content-type': 'application/json',
                  'anthropic-version': '2023-06-01',
                  accept: 'text/event-stream',
                  'user-agent': `ZCode/${OFFICIAL_CLIENT_VERSION}`,
                },
                body: payload,
                signal: callOptions.signal,
              })
              let response = await request()
              if ([502, 503, 504].includes(response.status) && !response.headers?.has('retry-after')) {
                await response.body?.cancel().catch(() => {})
                await delay(400, undefined, { signal: callOptions.signal })
                response = await request()
              }
              if (!response.ok) {
                const status = response.status
                await response.body?.cancel().catch(() => {})
                if (status === 401 || status === 403) tokenCache.delete(`${account.id}|${token.channel}|${fingerprint(loginTokenOf(account.credential, token.channel))}`)
                const error = Object.assign(new Error(`upstream HTTP ${status}`), { code: status === 401 || status === 403 ? 'AUTH' : status === 429 ? 'QUOTA' : status >= 500 ? 'PROVIDER_ERROR' : 'INVALID_REQUEST' })
                lastFailure = failureOf(error)
                lastFailure.message = `ZCode Plan HTTP ${status}：` + (status === 413 ? '请求过大，请压缩上下文或减少附件。' : error.code === 'INVALID_REQUEST' ? '请求被拒，请检查模型、工具历史和上下文长度。' : lastFailure.message)
                if (error.code === 'INVALID_REQUEST') break
                continue
              }
              let complete = false
              for await (const event of readSseEvents(response.body)) {
                if (event.data?.type === 'message_stop' || event.data?.delta?.stop_reason) complete = true
                for (const chunk of translator.push(event)) {
                  emitted = true
                  yield scrubFailureChunk(chunk)
                }
                if (translator.error) break
              }
              if (translator.error !== undefined) {
                failure = failureOf({ code: mapErrorCode(translator.error) })
                failure.message = '流内错误：' + failure.message
              } else if (!complete || !emitted) {
                failure = { code: 'PROVIDER_ERROR', message: 'ZCode Plan 响应为空或流提前中断，未自动重放工具调用。' }
              } else {
                for (const chunk of translator.finish()) yield scrubFailureChunk(chunk)
                return
              }
              break
            } catch (error) {
              if (error?.name === 'AbortError' || callOptions?.signal?.aborted) {
                failure = { code: 'ABORTED', message: 'ZCode Plan 请求已取消或超时。' }
                break
              }
              lastFailure = failureOf(error)
              if (emitted) {
                failure = { code: 'PROVIDER_ERROR', message: 'ZCode Plan 流式传输中断，未自动重放工具调用。' }
                break
              }
              if (error instanceof TypeError) lastFailure.message = 'ZCode Plan 连接失败，请检查网络和代理设置。'
              if (error?.code !== 'AUTH' && error?.code !== 'QUOTA' && error?.code !== 'PROVIDER_ERROR') break
            }
          }
          if (failure === undefined) failure = lastFailure ?? failureOf(new Error('no paid account available'))
        } catch (error) {
          failure = failureOf(error)
        }
        if (failure !== undefined) {
          yield { type: 'usage', usage: { inputTokens: 0, outputTokens: 0 } }
          // Only local, allowlisted descriptions reach this branch, never upstream text.
          log(`[zcode-plan] ${failure.code}: ${failure.message}`)
          yield { type: 'finish', reason: { kind: failure.code === 'ABORTED' ? 'aborted' : 'error', failure } }
          return
        }
      })()
    },
  }

  return {
    provider,
    adapter,
    ready: pool(),
    async dispose() {
      disposed = true
      tokenCache.clear()
      try { store?.close() } catch { /* already closed */ }
    },
  }
}

export { writeJson }
