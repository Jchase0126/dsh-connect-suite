import { setTimeout as sleep } from 'node:timers/promises'
import { AnthropicStreamTranslator } from './stream-translator.js'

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

export async function* recoverStream(client, request, wait = sleep) {
  const { options, signal } = request
  const id = Symbol()
  const entries = states.get(client) ?? new Map()
  states.set(client, entries)
  reconnectStatus(client, options.model)
  let since, text = '', offset = 0
  const report = (phase, attempt) => {
    entries.set(id, { model: options.model, phase, attempt, since, until: Date.now() + (phase === 'waiting' ? 300000 : 8000) })
  }
  try {
    for (let attempt = 0; ; attempt++) {
      const translator = new AnthropicStreamTranslator()
      let decoder, complete = false, nextOffset = offset, tools = false, committed = false
      const pending = []
      try {
        signal?.throwIfAborted()
        const messages = text ? [...(options.messages ?? []),
          { role: 'assistant', content: [{ type: 'text', text }] },
          { role: 'user', content: [{ type: 'text', text: '连接中断，请从中断处继续原任务，不重复已输出的文字或已执行的操作。' }] },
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
        if (attempt) report(translator.error ? 'failed' : 'connected', attempt)
        if (!translator.error) yield* pending
        for (const chunk of translator.finish()) {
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
        if (!transient(error) || attempt >= 2) {
          if (attempt) report('failed', attempt)
          throw error
        }
        offset = nextOffset
        since ??= Date.now()
        report('waiting', attempt + 1)
      } finally {
        try { await decoder?.cancel?.() } catch { /* closed */ }
      }
      await wait(attempt === 0 ? 3000 : 6000, undefined, { signal })
    }
  } finally {
    if (signal?.aborted || entries.get(id)?.phase === 'waiting') entries.delete(id)
  }
}
