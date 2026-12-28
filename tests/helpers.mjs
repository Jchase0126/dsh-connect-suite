import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Create an empty temp directory that is removed by cleanup(). */
export function tempDir(prefix = 'connect-suite-') {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}

/**
 * Minimal Cordis-like host context for host-entry tests.
 *
 * It records every registration so assertions inspect what the real plugins
 * exposed, and it implements the optional configEditor service well enough for
 * AutoClaw's real persistence path to run against an in-memory raw config.
 */
export function createFakeContext({ rawConfig = {}, failAdapter = null, captureWebServer = false } = {}) {
  const state = {
    logs: { info: [], warn: [], error: [] },
    effects: [],
    adapters: [],
    providers: [],
    discoveries: [],
    tools: [],
    timers: [],
    webRoutes: [],
    injections: [],
    listeners: new Map(),
    edits: [],
    emitUpdates: 0,
    adapterReplaces: [],
    rawConfig: structuredClone(rawConfig),
  }

  const remove = (array, item) => {
    const index = array.indexOf(item)
    if (index !== -1) array.splice(index, 1)
  }

  let ctx
  const llm = {
    registerAdapter(routes, adapter) {
      const record = { routes: [...routes], adapter, active: true }
      if (failAdapter && routes.includes(failAdapter)) throw new Error(`simulated ${failAdapter} registration failure`)
      state.adapters.push(record)
      const undo = () => { record.active = false; remove(state.adapters, record) }
      undo.replace = nextRoutes => {
        record.routes = [...nextRoutes]
        state.adapterReplaces.push([...nextRoutes])
      }
      return undo
    },
    registerConfigurableProviders(entries) {
      const record = { entries: structuredClone(entries), active: true }
      state.providers.push(record)
      return () => { record.active = false; remove(state.providers, record) }
    },
    registerModelDiscovery(namespace, discover) {
      const record = { namespace, discover, active: true }
      state.discoveries.push(record)
      return () => { record.active = false; remove(state.discoveries, record) }
    },
    emitAdaptersUpdated() { state.emitUpdates += 1 },
    fileRequestText() { return '' },
  }

  const tools = {
    register(tool) {
      const record = { name: tool.name, tool, active: true }
      state.tools.push(record)
      return () => { record.active = false; remove(state.tools, record) }
    },
  }

  const timer = {
    interval(fn, ms) {
      const record = { fn, ms, active: true }
      state.timers.push(record)
      return () => { record.active = false; remove(state.timers, record) }
    },
  }

  /** Optional-service scopes handed to callback-style ctx.inject(). */
  function scopedContext(names) {
    const scoped = {
      effect(fn) {
        const undo = fn()
        if (typeof undo === 'function') state.effects.push(undo)
        return undo
      },
    }
    if (names.includes('attachments')) scoped.attachments = { kind: 'test-attachments' }
    if (names.includes('tools')) scoped.tools = tools
    if (names.includes('webServer')) {
      scoped.webServer = {
        register(route) {
          const record = { route, active: true }
          state.webRoutes.push(record)
          return () => {
            record.active = false
            remove(state.webRoutes, record)
          }
        },
      }
    }
    if (names.includes('configEditor')) {
      scoped.configEditor = {
        async edit(entry, updater) {
          state.edits.push({ entry })
          state.rawConfig = updater(structuredClone(state.rawConfig))
          return state.rawConfig
        },
      }
    }
    return scoped
  }

  ctx = {
    logger: {
      info(message) { state.logs.info.push(String(message)) },
      warn(message) { state.logs.warn.push(String(message)) },
      error(message, error) { state.logs.error.push({ message: String(message), error }) },
    },
    fiber: { entry: { options: { id: 'connect-suite' } } },
    effect(fn, label) {
      const undo = fn()
      if (typeof undo === 'function') {
        state.effects.push(undo)
        return undo
      }
      return () => {}
    },
    on(event, listener) {
      const list = state.listeners.get(event) ?? []
      list.push(listener)
      state.listeners.set(event, list)
      return () => remove(list, listener)
    },
    emit(event, ...args) {
      for (const listener of [...(state.listeners.get(event) ?? [])]) listener(...args)
    },
    llm,
    tools,
    // DSH 0.4 moved the official Timer service into the std namespace.
    // Deliberately expose no legacy `ctx.timer`: the new facade does not either.
    std: { timer },
    inject(names, callback) {
      state.injections.push([...names])
      // Most merged tests do not need web routes. Tests that inspect them opt in.
      if (names.includes('webServer') && !captureWebServer) return
      callback(scopedContext(names))
    },
  }

  return {
    ctx,
    state,
    async disposeEffects() {
      for (const undo of state.effects.splice(0).reverse()) await undo()
    },
  }
}

export async function waitFor(predicate, { timeoutMs = 5000, label = 'condition' } = {}) {
  const deadline = Date.now() + timeoutMs
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${label}`)
    await new Promise(resolve => setTimeout(resolve, 10))
  }
}

/** Run a callback with globalThis.fetch temporarily replaced. */
export async function withFetch(fetchImpl, callback) {
  const original = globalThis.fetch
  globalThis.fetch = fetchImpl
  try {
    return await callback()
  } finally {
    globalThis.fetch = original
  }
}
