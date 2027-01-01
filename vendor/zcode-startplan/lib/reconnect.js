import { setTimeout as sleep } from 'node:timers/promises'
import { AnthropicStreamTranslator } from './stream-translator.js'

const MAX_LENGTH_CONTINUATIONS = 2

// Model-level indicator only. Never store prompts, credentials or generated text here.
const states = new WeakMap()
export function reconnectStatus(client, model) {
  const entries = states.get(client)
  if (!entries) return undefined
  let latest
  for (const [id, state] of entries) {
    if (state.until <= Date.now()) { entries.delete(id); continue }
    if (state.model !== model) continue
    if (state.phase === 'waiting') return state
    latest = state
  }
  return latest
}

function transient(error) {
  const code = error?.cause?.code ?? error?.code
  return ['TIMEOUT','ECONNRESET','ETIMEDOUT','EPIPE','UND_ERR_SOCKET','UND_ERR_CONNECT_TIMEOUT','EAI_AGAIN','ENETUNREACH','ZCODE_HEAD_TIMEOUT'].includes(code)
    || error?.phase === 'body' && error.timeoutMs > 0 || error?.name === 'TimeoutError'
    || (!code && /^(terminated|fetch failed|network error)$/i.test(error?.message ?? ''))
}

function unfinishedStep(options, text) {
  if (!options.tools?.length || !options.messages?.some(m => m.role === 'tool' || (Array.isArray(m.content) && m.content.some(b => b?.type === 'tool-result')))) return false
  const tail = text.trim().slice(-350)
  if (/需要你|等待|确认后|请确认|是否|如果|建议|暂停|授权|请先|[？?]|```/.test(tail)) return false
  return /(?:^|[。！？\n])\s*(?:我(?:现在|接下来)?|现在|接下来|然后)?(?:开始执行|继续执行|直接重跑|马上执行|先运行|接着运行|现在执行)[^。！？\n]{1,145}[。：:]?$/.test(tail)
}

function addUsage(target, usage) {
  if (!usage || typeof usage !== 'object') return
  for (const [key, value] of Object.entries(usage)) {
    if (typeof value === 'number') target[key] = (target[key] ?? 0) + value
  }
}

function resumePrompt(reason) {
  if (reason === 'checking') {
    return '[插件自动核对，非用户授权] 上一步只描述了下一步。请核对工具结果和原请求，未完成且已明确授权时继续；不要重放已执行或结果不确定的操作。已完成则总结，需要确认或遇阻则停止并说明。'
  }
  if (reason === 'length') {
    return '回答因达到单次输出上限被截断，请紧接上文未完成处继续输出，不要重复已有内容。'
  }
  return '连接中断，请从中断处继续原任务，不重复已输出的文字或已执行的操作。'
}

export async function* recoverStream(client, request, wait = sleep) {
  const { options, signal } = request
  const runtime = request.runtimeSettings ?? {}
  const autoContinueOnMaxTokens = runtime.autoContinueOnMaxTokens !== false
  const autoReconnectOnDrop = runtime.autoReconnectOnDrop !== false
  const autoContinueProgressStop = runtime.autoContinueProgressStop !== false
  const id = Symbol()
  const entries = states.get(client) ?? new Map()
  states.set(client, entries)
  reconnectStatus(client, options.model)
  let since, text = '', offset = 0, checking = false, lengthContinuations = 0, resumeReason = null
  const priorUsage = {}
  const report = (phase, attempt) => {
    entries.set(id, { model: options.model, phase, attempt, since, until: Date.now() + (phase === 'waiting' ? 300000 : 8000) })
  }
  try {
    for (let attempt = 0; ; ) {
      const translator = new AnthropicStreamTranslator()
      let decoder, complete = false, nextOffset = offset, tools = false, committed = false
      const pending = []
      try {
        signal?.throwIfAborted()
        const messages = text ? [...(options.messages ?? []),
          { role: 'assistant', content: [{ type: 'text', text }] },
          { role: 'user', content: [{ type: 'text', text: resumePrompt(resumeReason) }] },
        ] : options.messages
        const result = await client.call({ ...request, options: { ...options, messages } })
        decoder = result.decoder
        let index = 0
        while (!complete && !translator.error) {
          signal?.throwIfAborted()
          const frame = index < result.head.length ? { value: result.head[index++] } : await decoder?.read()
          if (!frame || frame.done) break
          const data = frame.value?.data
          complete = data?.type === 'message_stop' || data === '[DONE]'
          for (const chunk of translator.push(frame.value)) {
            if (chunk.blockType === 'tool-call') tools = true
            chunk.index += offset
            if (tools) { pending.push(chunk); continue }
            nextOffset = Math.max(nextOffset, chunk.index + 1)
            if (chunk.type === 'text-delta') text += chunk.text
            if (attempt && entries.get(id)?.phase === 'waiting' && chunk.type.endsWith('-delta')) report('connected', attempt)
            yield chunk
          }
        }
        signal?.throwIfAborted()
        if (!complete && !translator.error) throw Object.assign(new Error('上游提前断流'), { code: 'ECONNRESET' })
        committed = true
        const final = translator.finish()
        const finishKind = final.at(-1)?.reason?.kind
        if (autoContinueOnMaxTokens && !tools && !translator.error && (finishKind === 'max-tokens' || finishKind === 'length') && lengthContinuations < MAX_LENGTH_CONTINUATIONS) {
          for (const chunk of final) {
            if (chunk.type === 'block-end') yield { ...chunk, index: chunk.index + offset }
            if (chunk.type === 'usage') addUsage(priorUsage, chunk.usage)
          }
          offset = nextOffset
          lengthContinuations += 1
          resumeReason = 'length'
          since ??= Date.now()
          report('checking', attempt)
          continue
        }
        if (autoContinueProgressStop && !checking && !tools && !translator.error && finishKind === 'stop' && unfinishedStep(options, text)) {
          for (const chunk of final) {
            if (chunk.type === 'block-end') yield { ...chunk, index: chunk.index + offset }
            if (chunk.type === 'usage') addUsage(priorUsage, chunk.usage)
          }
          offset = nextOffset
          checking = true
          resumeReason = 'checking'
          since = Date.now()
          report('checking', attempt)
          continue
        }
        if (checking || lengthContinuations > 0) entries.delete(id)
        if (attempt) report(translator.error ? 'failed' : 'connected', attempt)
        if (!translator.error) yield* pending
        for (const chunk of final) {
          if (chunk.type === 'usage') for (const [key, value] of Object.entries(priorUsage)) {
            if (typeof value === 'number') chunk.usage[key] = (chunk.usage[key] ?? 0) + value
          }
          if (chunk.type === 'block-end') {
            chunk.index += offset
            if (translator.error && chunk.index >= nextOffset) continue
          }
          yield chunk
        }
        return
      } catch (error) {
        if (committed || signal?.aborted || error?.name === 'AbortError') throw error
        // Close only blocks already exposed. Never flush unfinished tool arguments.
        for (const chunk of translator.finish()) {
          if (chunk.type === 'block-end' && chunk.index + offset < nextOffset) yield { ...chunk, index: chunk.index + offset }
        }
        if (!autoReconnectOnDrop || !transient(error) || attempt >= 2) {
          if (attempt) report('failed', attempt)
          throw error
        }
        offset = nextOffset
        resumeReason = 'drop'
        since ??= Date.now()
        report('waiting', attempt + 1)
      } finally {
        try { await decoder?.cancel?.() } catch { /* closed */ }
      }
      await wait(attempt++ === 0 ? 3000 : 6000, undefined, { signal })
    }
  } finally {
    if (signal?.aborted || ['waiting', 'checking'].includes(entries.get(id)?.phase)) entries.delete(id)
  }
}
