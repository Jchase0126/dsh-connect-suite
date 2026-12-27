/**
 * User preferences for the paid ZCode Plan adapter, stored separately from
 * Start Plan accounts, model selections and DSH's own configuration.
 *
 * `defaultReasoningEffort` is applied only when the model supports that
 * effort and the caller did not choose one explicitly.
 * `responseDetail` is a system-prompt preference, not an upstream verbosity
 * parameter; `model` leaves the model's own response style untouched.
 */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const DEFAULT_ZCODE_PLAN_PREFERENCES = Object.freeze({
  defaultReasoningEffort: 'auto',
  responseDetail: 'model',
})

export const ZCODE_PLAN_REASONING_PREFERENCES = Object.freeze(['auto', 'low', 'high', 'max'])
export const ZCODE_PLAN_RESPONSE_DETAILS = Object.freeze(['model', 'concise', 'balanced', 'detailed'])
export const ZCODE_PLAN_PREFERENCES_FILE = 'zcode-plan-preferences.json'

const MAX_PREFERENCES_BYTES = 16 * 1024

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Strict shape validation for writes. Missing fields take defaults; unknown fields reject the whole value. */
export function normalizeZcodePlanPreferences(value) {
  if (!isRecord(value)) return null
  const keys = Object.keys(value)
  if (keys.some(key => !Object.prototype.hasOwnProperty.call(DEFAULT_ZCODE_PLAN_PREFERENCES, key))) return null
  const defaultReasoningEffort = Object.prototype.hasOwnProperty.call(value, 'defaultReasoningEffort') ? value.defaultReasoningEffort : DEFAULT_ZCODE_PLAN_PREFERENCES.defaultReasoningEffort
  const responseDetail = Object.prototype.hasOwnProperty.call(value, 'responseDetail') ? value.responseDetail : DEFAULT_ZCODE_PLAN_PREFERENCES.responseDetail
  if (!ZCODE_PLAN_REASONING_PREFERENCES.includes(defaultReasoningEffort)) return null
  if (!ZCODE_PLAN_RESPONSE_DETAILS.includes(responseDetail)) return null
  return { defaultReasoningEffort, responseDetail }
}

function preferencesDir(options) {
  if (typeof options.dataDir === 'string' && options.dataDir.trim() !== '') return options.dataDir.trim()
  const env = options.env ?? process.env
  if (typeof env.ZCODE_START_PLAN_DATA_DIR === 'string' && env.ZCODE_START_PLAN_DATA_DIR.trim() !== '') return env.ZCODE_START_PLAN_DATA_DIR.trim()
  return join(options.homeDir ?? homedir(), '.dsh', 'zcode-start-plan')
}

/** Read a bounded local JSON file. Missing, corrupt or unknown data falls back to the neutral defaults. */
export async function readZcodePlanPreferences(options = {}) {
  try {
    const text = await readFile(join(preferencesDir(options), ZCODE_PLAN_PREFERENCES_FILE), 'utf8')
    if (Buffer.byteLength(text, 'utf8') > MAX_PREFERENCES_BYTES) return { ...DEFAULT_ZCODE_PLAN_PREFERENCES }
    const stored = JSON.parse(text)
    if (!isRecord(stored)) return { ...DEFAULT_ZCODE_PLAN_PREFERENCES }
    if (stored.version !== undefined && stored.version !== 1) return { ...DEFAULT_ZCODE_PLAN_PREFERENCES }
    if (Object.keys(stored).some(key => key !== 'version' && !Object.prototype.hasOwnProperty.call(DEFAULT_ZCODE_PLAN_PREFERENCES, key))) return { ...DEFAULT_ZCODE_PLAN_PREFERENCES }
    const { defaultReasoningEffort, responseDetail } = stored
    return normalizeZcodePlanPreferences({ ...(defaultReasoningEffort !== undefined ? { defaultReasoningEffort } : {}), ...(responseDetail !== undefined ? { responseDetail } : {}) }) ?? { ...DEFAULT_ZCODE_PLAN_PREFERENCES }
  } catch {
    return { ...DEFAULT_ZCODE_PLAN_PREFERENCES }
  }
}

/** Atomically save only the two supported, effective preferences. */
export async function saveZcodePlanPreferences(value, options = {}) {
  const normalized = normalizeZcodePlanPreferences(value)
  if (normalized === null) {
    throw new Error('偏好设置格式无效：defaultReasoningEffort 应为 auto、low、high、max；responseDetail 应为 model、concise、balanced、detailed')
  }
  const dir = preferencesDir(options)
  await mkdir(dir, { recursive: true })
  const target = join(dir, ZCODE_PLAN_PREFERENCES_FILE)
  const temporary = `${target}.${process.pid}.${Date.now()}.tmp`
  await writeFile(temporary, `${JSON.stringify({ version: 1, ...normalized }, null, 2)}\n`, 'utf8')
  await rename(temporary, target)
  return normalized
}

/**
 * Prompt addendum for an explicitly chosen response-detail preference.
 * It must not override a detail level or format requested by the user.
 */
export function responseDetailInstruction(preference) {
  if (preference === 'concise') {
    return '回答详略偏好：当用户没有明确要求详略或固定格式时，先给结论，只保留完成任务所需的步骤、依据和关键风险，避免重复和铺陈。'
  }
  if (preference === 'balanced') {
    return '回答详略偏好：当用户没有明确要求详略或固定格式时，先给结论，再按问题复杂度补充必要的依据、步骤、边界和风险，保持简洁完整。'
  }
  if (preference === 'detailed') {
    return '回答详略偏好：当用户没有明确要求详略或固定格式时，给出完整说明，覆盖依据、关键步骤、适用边界、取舍和后续事项，使用清晰的分节或列表；不添加无关内容。'
  }
  return ''
}
