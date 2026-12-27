/**
 * Explicit, read-back-verified management of DSH's global default model.
 *
 * Choosing "set as default" writes the ordinary DSH selection (no reasoning
 * override), not a plugin-only shadow setting. Resetting removes this plugin's
 * profile override through DSH's config editor. Both are verified by re-reading
 * the live service and stored configuration; no optimistic UI state is used.
 */

export const ZCODE_PLAN_DEFAULT_ENTRY_NAME = '@deepseek-ai/dsh-agent-default-model'
export const ZCODE_PLAN_DEFAULT_ENTRY_ID = 'agent-default-model'
const MODEL_ID = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/u

function unavailableStatus(reason) {
  return { available: false, managed: false, resetAvailable: false, reason }
}

function controllerError(code, message) {
  return Object.assign(new Error(message), { code })
}

function isDefaultEntry(entry) {
  return entry?.options?.id === ZCODE_PLAN_DEFAULT_ENTRY_ID
    || entry?.options?.name === ZCODE_PLAN_DEFAULT_ENTRY_NAME
}

export function createZcodePlanDefaultModel(options = {}) {
  const provider = options.provider ?? 'zcode-plan'
  const resolveService = typeof options.resolveService === 'function' ? options.resolveService : () => undefined
  const resolveEditor = typeof options.resolveEditor === 'function' ? options.resolveEditor : () => undefined
  let tail = Promise.resolve()

  function service() {
    try {
      const value = resolveService()
      return value && typeof value.currentSelection === 'function' ? value : undefined
    } catch {
      return undefined
    }
  }

  function editor() {
    try {
      const value = resolveEditor()
      return value && typeof value.entries === 'function' && typeof value.edit === 'function' ? value : undefined
    } catch {
      return undefined
    }
  }

  function defaultEntry(ed) {
    try {
      const matches = ed.entries().filter(isDefaultEntry)
      return matches.length === 1 ? matches[0] : undefined
    } catch {
      return undefined
    }
  }

  function isResetClean(ed, entry) {
    if (typeof ed.configuration !== 'function') return false
    try {
      const rows = ed.configuration().filter(row => row.entry === entry)
      return rows.length === 1 && Object.keys(rows[0].override ?? {}).length === 0
    } catch {
      return false
    }
  }

  function enqueue(task) {
    const run = tail.then(task, task)
    tail = run.catch(() => {})
    return run
  }

  async function status() {
    const live = service()
    if (live === undefined) return unavailableStatus('当前宿主未提供默认模型服务。')
    let current
    try {
      current = await live.currentSelection()
    } catch {
      return unavailableStatus('无法读取 DSH 当前默认模型，请稍后重试。')
    }
    if (current === null || typeof current !== 'object') return unavailableStatus('DSH 未返回默认模型选择。')
    const model = typeof current.model === 'string' ? current.model : ''
    const selectedProvider = typeof current.provider === 'string' ? current.provider : ''
    const effort = typeof current.reasoningEffort === 'string' && current.reasoningEffort.length > 0 ? current.reasoningEffort : undefined
    const ed = editor()
    const entry = ed === undefined ? undefined : defaultEntry(ed)
    return {
      available: true,
      managed: selectedProvider === provider && model.length > 0,
      resetAvailable: entry !== undefined && typeof ed.configuration === 'function',
      ...(selectedProvider ? { provider: selectedProvider } : {}),
      ...(model ? { model } : {}),
      ...(effort ? { reasoningEffort: effort } : {}),
    }
  }

  async function readBackExpected(expectedModel) {
    const live = service()
    if (live === undefined) throw controllerError('DEFAULT_MODEL_NOT_APPLIED', '默认模型服务已不可用，无法确认保存结果。')
    let current
    try {
      current = await live.currentSelection()
    } catch {
      throw controllerError('DEFAULT_MODEL_NOT_APPLIED', '保存后无法重新读取默认模型，请刷新后确认。')
    }
    if (current?.provider !== provider || current?.model !== expectedModel) {
      throw controllerError('DEFAULT_MODEL_NOT_APPLIED', '宿主未确认默认模型变更，请检查配置覆盖后重试。')
    }
    return status()
  }

  return {
    status,
    select(model) {
      return enqueue(async () => {
        if (typeof model !== 'string' || !MODEL_ID.test(model)) {
          throw controllerError('INVALID_MODEL', '默认模型 ID 格式无效。')
        }
        const live = service()
        if (live === undefined || typeof live.saveSelection !== 'function') {
          throw controllerError('DEFAULT_MODEL_UNAVAILABLE', '当前宿主未提供默认模型保存服务。')
        }
        try {
          await live.saveSelection({ provider, model })
        } catch {
          throw controllerError('DEFAULT_MODEL_SAVE_FAILED', '宿主未能保存默认模型，请检查配置权限或稍后重试。')
        }
        return readBackExpected(model)
      })
    },
    reset() {
      return enqueue(async () => {
        if (service() === undefined) throw controllerError('DEFAULT_MODEL_UNAVAILABLE', '当前宿主未提供默认模型服务。')
        const ed = editor()
        const entry = ed === undefined ? undefined : defaultEntry(ed)
        if (ed === undefined || entry === undefined) {
          throw controllerError('RESET_UNAVAILABLE', '当前无法唯一定位 DSH 默认模型配置条目，不能恢复内置默认。')
        }
        try {
          await ed.edit(entry, (_current, inherited) => inherited)
        } catch {
          throw controllerError('DEFAULT_MODEL_SAVE_FAILED', '恢复内置默认失败，请检查配置权限或稍后重试。')
        }
        if (!isResetClean(ed, entry)) {
          throw controllerError('RESET_NOT_APPLIED', '未能确认配置覆盖已清除，请刷新后检查 DSH 默认模型。')
        }
        const live = service()
        let current
        try {
          current = await live?.currentSelection()
        } catch {
          throw controllerError('RESET_NOT_APPLIED', '已清除覆盖，但无法重新读取 DSH 默认模型，请刷新后确认。')
        }
        if (!current || typeof current !== 'object' || typeof current.provider !== 'string' || typeof current.model !== 'string') {
          throw controllerError('RESET_NOT_APPLIED', '已清除覆盖，但无法确认 DSH 默认模型，请刷新后确认。')
        }
        return status()
      })
    },
  }
}
