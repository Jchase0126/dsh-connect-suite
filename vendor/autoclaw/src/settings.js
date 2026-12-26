export const DEFAULT_SETTINGS = Object.freeze({
  selectedAccountKey: '', autoFailover: true, autoCheckin: true, showComposerCredits: true, creditsPosition: 'input',
  refreshIntervalSeconds: 60, disabledModels: [], imageDisabledModels: [], contextOverrides: {}
})

export const CREDITS_POSITIONS = Object.freeze(['input', 'below'])
// Vendored integration note (dsh-connect-suite):
// The original `Config` schemastery object lived here. Its validation rules are
// expressed by `src/config.js` in the merged package instead, so this vendored
// plugin has no runtime dependency on @deepseek-ai/schemastery.

const keys = new Set(Object.keys(DEFAULT_SETTINGS))
export function normalizeSettings(raw = {}) {
  const filtered = Object.fromEntries(Object.entries(raw).filter(([k]) => keys.has(k)))
  // Stored configs may predate creditsPosition or carry a stale value; fall back instead of failing the fiber.
  if (filtered.creditsPosition !== undefined && !CREDITS_POSITIONS.includes(filtered.creditsPosition)) delete filtered.creditsPosition
  return validateSettings(DEFAULT_SETTINGS, filtered)
}
export function validateSettings(current, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new TypeError('设置必须是对象')
  const next = structuredClone(current)
  for (const [key, value] of Object.entries(patch)) {
    if (!keys.has(key)) throw new TypeError(`未知设置: ${key}`)
    if (key === 'selectedAccountKey') {
      if (typeof value !== 'string' || value.length > 128) throw new TypeError('账号标识无效')
    } else if (key === 'creditsPosition') {
      if (!CREDITS_POSITIONS.includes(value)) throw new TypeError('积分位置必须是 input 或 below')
    } else if (['autoFailover', 'autoCheckin', 'showComposerCredits'].includes(key)) {
      if (typeof value !== 'boolean') throw new TypeError(`${key} 必须是布尔值`)
    } else if (key === 'refreshIntervalSeconds') {
      if (!Number.isSafeInteger(value) || value < 15 || value > 600) throw new TypeError('刷新间隔必须是 15–600 秒的整数')
    } else if (key === 'contextOverrides') {
      if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) throw new TypeError('上下文设置必须是对象')
      if (Object.keys(value).length > 200) throw new TypeError('上下文设置过多')
      for (const [id, limit] of Object.entries(value)) {
        if (!id || ['__proto__', 'prototype', 'constructor'].includes(id) || !Number.isSafeInteger(limit) || limit < 8192 || limit > 2097152) throw new TypeError('上下文上限必须是 8192–2097152 的整数')
      }
    } else if (!Array.isArray(value) || value.length > 200 || value.some(v => typeof v !== 'string' || !v || v.length > 160)) {
      throw new TypeError(`${key} 必须是模型 ID 数组`)
    }
    next[key] = Array.isArray(value) ? [...new Set(value)] : structuredClone(value)
  }
  return next
}

export function redact(value, secrets = []) {
  let text = String(value?.message ?? value ?? '')
  for (const secret of secrets) if (typeof secret === 'string' && secret.length > 5) text = text.split(secret).join('[redacted]')
  return text.replace(/Bearer\s+[^\s"'<>]+/gi, 'Bearer [redacted]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[redacted]')
    .replace(/((?:access[_-]?token|refresh[_-]?token|api[_-]?key|token)\s*[=:]\s*["']?)[^\s"',}]+/gi, '$1[redacted]').slice(0, 600)
}
export function maskPhone(phone) {
  const text = String(phone ?? '')
  return text.length >= 7 ? `${text.slice(0, 3)}****${text.slice(-4)}` : text ? '***' : ''
}
