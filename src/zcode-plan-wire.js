/**
 * ZCode Plan（官方付费套餐）的 Anthropic Messages 请求序列化。
 *
 * 这里刻意不复用 Start Plan 的 buildUpstreamBody：那条链路为赠送额度端点
 * 注入 ZCode CLI 身份、环境提示和风控字段，也不接受 DSH 的真实消息模型。
 * DSH 传入的完整消息是：
 *   - system / developer：完整系统快照及后续更新；
 *   - assistant：text / reasoning / tool-call（arguments 是 JSON 字符串）；
 *   - tool：独立的 role='tool' 消息（toolCallId、content、isError）。
 * Anthropic Messages 只有顶层的 system，工具结果必须是紧随 tool_use 的
 * user.content[].tool_result。本模块只做无损/可解释的协议转换，不读取凭据。
 */

import {
  convertTools,
  effortWireFields,
  imageBlockFromAttachment,
} from '../vendor/zcode-startplan/lib/anthropic-body.js'
import { responseDetailInstruction } from './zcode-plan-preferences.js'

export const MISSING_TOOL_RESULT_TEXT = 'Tool result is unavailable in this request history.'

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function textBlocks(content) {
  if (typeof content === 'string') return content.trim().length > 0 ? [content] : []
  if (!Array.isArray(content)) return []
  return content.flatMap(block =>
    block?.type === 'text' && typeof block.text === 'string' && block.text.trim().length > 0
      ? [block.text]
      : [],
  )
}

function systemText(content) {
  return textBlocks(content).map(text => text.trim()).filter(Boolean).join('\n\n')
}

function parseArguments(raw) {
  if (isRecord(raw)) return raw
  if (typeof raw !== 'string' || raw.length === 0) return {}
  try {
    const value = JSON.parse(raw)
    return isRecord(value) ? value : {}
  } catch {
    return {}
  }
}

function attachmentIdOf(block) {
  for (const candidate of [block?.attachment?.attachmentId, block?.attachment?.attachment_id, block?.attachment?.id, block?.attachmentId, block?.attachment_id]) {
    if (typeof candidate === 'string' && candidate.length > 0) return candidate
  }
  return undefined
}

function imageBlock(block, context) {
  if (context.supportsImages === false) {
    return { type: 'text', text: '[image omitted: this model does not accept image input]' }
  }
  const id = attachmentIdOf(block)
  if (id !== undefined) {
    const resolved = context.resolvedImages?.get(id)
    if (resolved === undefined) {
      return {
        type: 'text',
        text: `[image omitted: attachment ${id.slice(0, 15)}… could not be loaded from the attachment store]`,
      }
    }
    return imageBlockFromAttachment(resolved.ref ?? block.attachment, resolved.data)
  }
  const source = block?.source
  if (source?.type === 'base64' && typeof source.data === 'string') {
    return { type: 'image', source: { type: 'base64', media_type: source.media_type ?? 'image/png', data: source.data } }
  }
  if (source?.type === 'url' && typeof source.url === 'string') {
    return { type: 'image', source: { type: 'url', url: source.url } }
  }
  context.drop('image:missing-source')
  return undefined
}

/** user 与 tool_result 允许的块。工具结果里的图片也走同一附件解析。 */
function inputBlocks(blocks, context) {
  if (typeof blocks === 'string') return blocks.length > 0 ? [{ type: 'text', text: blocks }] : []
  if (!Array.isArray(blocks)) return []
  const out = []
  for (const block of blocks) {
    if (!isRecord(block)) continue
    if (block.type === 'text') {
      if (typeof block.text === 'string' && block.text.length > 0) out.push({ type: 'text', text: block.text })
    } else if (block.type === 'image') {
      const image = imageBlock(block, context)
      if (image !== undefined) out.push(image)
    } else if (block.type === 'reasoning' || block.type === 'thinking') {
      // 无签名的思考不能回放到 Anthropic assistant 历史；否则上游会拒绝。
    } else {
      context.drop(`input:${String(block.type ?? 'unknown')}`)
    }
  }
  return out
}

/** 工具输出可能是纯文本、DSH 内容块数组，或旧格式的 output:{type:'text',text}。 */
function toolResultContent(output, context) {
  if (typeof output === 'string') return output.length > 0 ? [{ type: 'text', text: output }] : []
  if (Array.isArray(output)) return inputBlocks(output, context)
  if (isRecord(output) && (output.type === 'text' || output.type === 'image')) {
    return inputBlocks([output], context)
  }
  if (output === undefined || output === null) return []
  try {
    return [{ type: 'text', text: JSON.stringify(output) }]
  } catch {
    return [{ type: 'text', text: String(output) }]
  }
}

function toolResultBlock(id, output, isError, context) {
  const blocks = toolResultContent(output, context)
  return {
    type: 'tool_result',
    tool_use_id: id,
    // Anthropic permits a string or block array; keep an empty result non-empty.
    content: blocks.length === 0 ? '' : blocks,
    ...(isError === true ? { is_error: true } : {}),
  }
}

function assistantBlocks(message, context) {
  const blocks = typeof message.content === 'string' ? [{ type: 'text', text: message.content }] : message.content
  if (!Array.isArray(blocks)) return []
  const out = []
  for (const block of blocks) {
    if (!isRecord(block)) continue
    if (block.type === 'text') {
      if (typeof block.text === 'string' && block.text.length > 0) out.push({ type: 'text', text: block.text })
    } else if (block.type === 'reasoning' || block.type === 'thinking') {
      // Start Plan 的翻译器不保存签名，所以历史 reasoning 无法作为 thinking 回放。
    } else if (block.type === 'tool-call') {
      if (typeof block.name !== 'string' || block.name.length === 0) {
        context.drop('tool-call:missing-name')
        continue
      }
      const id = typeof block.id === 'string' && block.id.length > 0
        ? block.id
        : `call_history_${context.nextSyntheticId++}`
      out.push({ type: 'tool_use', id, name: block.name, input: parseArguments(block.arguments ?? block.args) })
    } else {
      context.drop(`assistant:${String(block.type ?? 'unknown')}`)
    }
  }
  return out
}

function appendMerged(wire, role, blocks) {
  if (blocks.length === 0) return
  const previous = wire.at(-1)
  if (previous?.role === role) previous.content.push(...blocks)
  else wire.push({ role, content: [...blocks] })
}

/**
 * 把 DSH 的完整消息模型归一成合法的 Anthropic wire messages 与顶层 system。
 * 历史中被中断的调用、孤立的旧工具结果会被可审计地修复，而不是让整段会话
 * 永远卡在 HTTP 400；工具调用与紧随其后的结果仍保持配对与顺序。
 *
 * @param {readonly any[]} messages DSH GenerateOptions.messages
 * @param {{supportsImages?: boolean, resolvedImages?: Map<string, {data: Uint8Array, ref: any}>, onDrop?: (type: string) => void}} options
 * @returns {{system: string, messages: Array<{role: 'user'|'assistant', content: any[]}>}}
 */
export function normalizeZcodePlanMessages(messages, options = {}) {
  const dropped = new Set()
  const context = {
    supportsImages: options.supportsImages !== false,
    resolvedImages: options.resolvedImages,
    nextSyntheticId: 0,
    drop(type) {
      if (dropped.has(type)) return
      dropped.add(type)
      options.onDrop?.(type)
    },
  }
  const systemParts = []
  const wire = []
  for (const message of Array.isArray(messages) ? messages : []) {
    if (!isRecord(message)) continue
    const role = message.role
    if (role === 'system' || role === 'developer') {
      // Developer 中的工具增删已由 DSH 投影到 tools 列表；这里保留其中的文本更新。
      const text = systemText(message.content)
      if (text.length > 0) systemParts.push(text)
      continue
    }
    if (role === 'assistant') {
      appendMerged(wire, 'assistant', assistantBlocks(message, context))
      continue
    }
    if (role === 'tool') {
      if (typeof message.toolCallId !== 'string' || message.toolCallId.length === 0) {
        context.drop('tool:missing-call-id')
        continue
      }
      appendMerged(wire, 'user', [toolResultBlock(message.toolCallId, message.content, message.isError, context)])
      continue
    }
    if (role !== 'user') {
      context.drop(`message:${String(role ?? 'unknown')}`)
      continue
    }
    const blocks = []
    const content = typeof message.content === 'string' ? [{ type: 'text', text: message.content }] : message.content
    for (const block of Array.isArray(content) ? content : []) {
      if (block?.type === 'tool-result') {
        // 兼容已经由上游消息格式转换器投影过的 tool-result 块。
        const id = block.toolCallId ?? block.tool_use_id ?? block.id
        if (typeof id !== 'string' || id.length === 0) {
          context.drop('tool-result:missing-call-id')
          continue
        }
        blocks.push(toolResultBlock(id, block.output ?? block.content, block.isError ?? block.is_error, context))
      } else {
        blocks.push(...inputBlocks([block], context))
      }
    }
    appendMerged(wire, 'user', blocks)
  }

  // 工具配对校验。按最终 wire 角色处理，连续 user/assistant 已经合并。
  const repaired = []
  let pending = []
  let pendingSet = new Set()
  const missingResults = () => pending.map(id => ({
    type: 'tool_result', tool_use_id: id,
    content: [{ type: 'text', text: MISSING_TOOL_RESULT_TEXT }], is_error: true,
  }))
  for (const message of wire) {
    if (message.role === 'assistant') {
      if (pending.length > 0) {
        context.drop('tool-call:missing-result')
        repaired.push({ role: 'user', content: missingResults() })
      }
      pending = []
      pendingSet = new Set()
      const seen = new Set()
      message.content = message.content.filter(block => {
        if (block.type !== 'tool_use') return true
        if (seen.has(block.id)) {
          context.drop('tool-call:duplicate-id')
          return false
        }
        seen.add(block.id)
        return true
      })
      for (const block of message.content) {
        if (block.type !== 'tool_use') continue
        pending.push(block.id)
        pendingSet.add(block.id)
      }
      if (message.content.length > 0) repaired.push(message)
      continue
    }
    const results = []
    const rest = []
    for (const block of message.content) {
      if (block.type !== 'tool_result') {
        rest.push(block)
        continue
      }
      if (!pendingSet.has(block.tool_use_id)) {
        // 孤立的旧结果（例如切换供应商或截断留下的）不能合法出现在新请求里。
        context.drop('tool-result:orphan')
        continue
      }
      pendingSet.delete(block.tool_use_id)
      pending = pending.filter(id => id !== block.tool_use_id)
      results.push(block)
    }
    if (pending.length > 0) {
      context.drop('tool-call:missing-result')
      results.push(...missingResults())
      pending = []
      pendingSet = new Set()
    }
    // 任何用户提醒/新输入必须排在 tool_result 之后。
    const content = [...results, ...rest]
    if (content.length > 0) repaired.push({ role: 'user', content })
  }
  if (pending.length > 0) {
    context.drop('tool-call:missing-result')
    repaired.push({ role: 'user', content: missingResults() })
  }
  return { system: systemParts.join('\n\n'), messages: repaired }
}

function callerSystem(options) {
  if (typeof options.system === 'string') return options.system.trim()
  if (Array.isArray(options.system)) return systemText(options.system.map(block => ({ type: 'text', text: typeof block === 'string' ? block : block?.text })))
  return ''
}

/**
 * 构建官方付费端点的请求体。没有 Start Plan 的 CLI 前缀、日期、环境或
 * 自定义风控附加物；只在宿主/system 历史确有内容时发送顶层 system。
 */
export function buildZcodePlanBody(options, settings = {}) {
  const normalized = normalizeZcodePlanMessages(options?.messages, {
    supportsImages: settings.supportsImages !== false,
    resolvedImages: settings.resolvedImages,
    onDrop: settings.onDrop,
  })
  const body = {
    model: options.model,
    max_tokens: options.maxTokens ?? settings.maxTokens ?? 32_768,
    stream: true,
  }
  const system = [callerSystem(options), normalized.system, responseDetailInstruction(settings.responseDetail)].filter(Boolean).join('\n\n')
  if (system.length > 0) body.system = system
  if (normalized.messages.length > 0) body.messages = normalized.messages
  const tools = convertTools(options.tools)
  if (tools.length > 0) body.tools = tools
  if (typeof options.temperature === 'number') body.temperature = options.temperature
  Object.assign(body, effortWireFields(options.reasoningEffort))
  return body
}

function safeProviderCode(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined
  const text = String(value).trim()
  return /^[A-Za-z0-9_.:-]{1,40}$/.test(text) ? text : undefined
}

/** 读取上游错误 JSON 的有限元数据，绝不把 message/header/token 原样用于用户文案。 */
export function upstreamErrorInfo(text) {
  try {
    const parsed = JSON.parse(text)
    const error = isRecord(parsed?.error) ? parsed.error : parsed
    return {
      code: safeProviderCode(error?.code ?? parsed?.code),
      type: typeof error?.type === 'string' ? error.type.slice(0, 80) : '',
      message: typeof error?.message === 'string' ? error.message.slice(0, 4096) : '',
    }
  } catch {
    return { code: undefined, type: '', message: '' }
  }
}

const CONTEXT_OVERFLOW_MESSAGE = /(?:prompt|input|request|message|messages)\s+(?:is\s+|are\s+)?too\s+(?:long|large)|(?:context|prompt)[ _-]?(?:length|window)[^\n]{0,60}(?:exceed|limit|overflow)|maximum[ _-]?(?:allowed[ _-]?)?context[ _-]?(?:length|window)|too\s+many[ _-]?tokens|上下文(?:过长|超长|超出)/i

/** 识别官方业务码 1261 及明确的上下文超长表述；普通 400 不当作超长。 */
export function isContextOverflowError(info) {
  return safeProviderCode(info?.code) === '1261' || CONTEXT_OVERFLOW_MESSAGE.test(String(info?.message ?? ''))
}

/** HTTP 状态 + 安全提取的错误码 → DSH 的规范失败码。 */
export function classifyZcodePlanHttpError(status, text = '') {
  const info = upstreamErrorInfo(text)
  if (status === 401 || status === 403) return { code: 'AUTH', upstreamCode: info.code }
  if (status === 429) return { code: 'QUOTA', upstreamCode: info.code }
  if (status === 413 || (status >= 400 && status < 500 && isContextOverflowError(info))) {
    return { code: 'CONTEXT_WINDOW_EXCEEDED', upstreamCode: info.code }
  }
  if (status >= 400 && status < 500) return { code: 'INVALID_REQUEST', upstreamCode: info.code }
  return { code: 'PROVIDER_ERROR', upstreamCode: info.code }
}
