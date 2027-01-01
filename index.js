/**
 * dsh-connect-suite — host entry.
 *
 * One DSH plugin bundle that composes two independently vendored upstream
 * plugins into a single fiber:
 *
 *   - AutoClaw desktop account provider   (vendored from dsh-connect-autoclaw)
 *   - ZCode Start Plan account pool       (vendored from dsh-zcode-startplan)
 *
 * Both upstream entries keep their own provider ids, routes, tools and account
 * stores. This file only resolves the merged configuration and isolates one
 * side's failure from the other.
 */

import * as autoclawPlugin from './vendor/autoclaw/index.js'
import * as zcodePlugin from './vendor/zcode-startplan/index.js'
import { Config } from './src/config.js'
import { isVolatile } from './src/volatile.js'
import { makeZcodePlanRoutes } from './src/zcode-plan.js'
import { createZcodePlanProvider } from './src/zcode-plan-provider.js'
import { createZcodePlanDefaultModel } from './src/zcode-plan-defaults.js'
import {
  makeRuntimeSettingsRoutes,
  readRuntimeSettings,
  resolveEffectiveContextWindow,
  resolveEffectiveMaxTokens,
} from './src/runtime-settings.js'

export {
  Config,
  AUTOCLAW_DEFAULTS,
  AUTOCLAW_KEYS,
  ZCODE_DEFAULTS,
  ZCODE_KEYS,
  validateAutoclawConfig,
  validateZcodeSubtree,
  validateMergedConfig,
} from './src/config.js'
export { VOLATILE_WRITE, createVolatile, isVolatile, volatileEntries, updateVolatile } from './src/volatile.js'
export { AutoClawRuntime, createHttpAdapter } from './vendor/autoclaw/index.js'

/** Cordis fiber name (the package itself is `dsh-connect-suite`). */
export const name = 'connect-suite'

/**
 * Hard dependencies are the union of both upstream plugins:
 *   llm    — both providers register adapters here
 *   tools  — zcode status tool / autoclaw management tool
 *   std:timer — zcode rate-limit cleanup timer (DSH 0.4+ std namespace)
 * Optional services (webServer, connection, configEditor, attachments, ...)
 * are injected through `ctx.inject` inside each vendored entry.
 */
export const inject = ['llm', 'tools', 'std:timer']

/** Upstream revisions merged into this release (also recorded in UPSTREAM.md). */
export const bundled = Object.freeze({
  autoclaw: Object.freeze({ package: 'dsh-connect-autoclaw', version: '0.2.0', path: 'vendor/autoclaw' }),
  zcode: Object.freeze({ package: 'dsh-zcode-startplan', version: '1.0.13', path: 'vendor/zcode-startplan' }),
})

function loggerOf(ctx) {
  const logger = ctx?.logger ?? console
  return {
    info: message => { try { logger.info?.(message) } catch { /* logging must never break activation */ } },
    warn: message => { try { logger.warn?.(message) } catch { /* ignore */ } },
    error: (message, error) => {
      try { logger.error?.(message, error) } catch { /* ignore */ }
    },
  }
}

function isResolvedRoot(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return isVolatile(value.autoclaw) && isPlainObject(value.zcode)
}

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function toDisposer(value) {
  if (typeof value === 'function') return value
  if (value && typeof value.dispose === 'function') return () => value.dispose()
  return undefined
}

/**
 * Activate both bundled plugins in the same Cordis fiber.
 *
 * `config` is normally the effective value produced by Config (autoclaw is a
 * Volatile reference, zcode a plain snapshot). Passing a raw object is also
 * supported for direct callers/tests and is normalized here.
 *
 * @returns {() => Promise<void>} async disposer for the merged plugin
 */
export function apply(ctx, config) {
  const log = loggerOf(ctx)
  let resolved
  try {
    resolved = isResolvedRoot(config) ? config : Config(config ?? {})
  } catch (error) {
    log.error('[connect-suite] 配置无效，插件未启动:', error)
    throw error
  }

  let disposed = false
  const cleanups = []

  // --- AutoClaw ------------------------------------------------------------
  // The whole `autoclaw` subtree is a volatile reference. AutoClaw's own
  // `loader/volatile-update` listener updates its runtime in place, so an
  // AutoClaw settings save never restarts zcode's account pool.
  try {
    const result = autoclawPlugin.apply(ctx, resolved.autoclaw)
    const autoclawCleanup = toDisposer(result)
    if (autoclawCleanup) cleanups.push({ label: 'autoclaw', dispose: autoclawCleanup })
    if (result && typeof result.then === 'function') {
      result.then(value => {
        const late = toDisposer(value)
        if (!late) return
        if (disposed) {
          Promise.resolve(late()).catch(error => log.error('[connect-suite] AutoClaw late dispose failed:', error))
        } else {
          cleanups.push({ label: 'autoclaw', dispose: late })
        }
      }, error => {
        log.error('[connect-suite] AutoClaw failed to start (ZCode remains available):', error)
      })
    }
  } catch (error) {
    log.error('[connect-suite] AutoClaw failed to start (ZCode remains available):', error)
  }

  const sharedDataDir = typeof resolved.zcode?.dataDir === 'string' ? resolved.zcode.dataDir.trim() : ''
  const readSuiteRuntimeSettings = () => readRuntimeSettings(sharedDataDir ? { dataDir: sharedDataDir } : {})
  const startPlanRuntimeSettings = async () => {
    const settings = await readSuiteRuntimeSettings()
    return {
      ...settings,
      applyModelBudget(model) {
        if (!model || typeof model !== 'object') return model
        const baseWindow = Number.isSafeInteger(model.contextWindow) && model.contextWindow > 0
          ? model.contextWindow
          : 1_000_000
        const baseMax = Number.isSafeInteger(model.maxTokens) && model.maxTokens > 0
          ? model.maxTokens
          : 32_768
        return {
          ...model,
          contextWindow: resolveEffectiveContextWindow(baseWindow, settings.autoCompactThreshold, settings.contextWindow),
          maxTokens: resolveEffectiveMaxTokens(baseMax, settings.maxOutputTokens, 128_000),
        }
      },
    }
  }

  // --- ZCode Start Plan ----------------------------------------------------
  // Its config is ordinary (non-volatile), so editing ZCode settings makes the
  // loader restart this merged fiber: both halves are disposed and re-applied
  // with the new snapshots.
  try {
    const result = zcodePlugin.apply(ctx, {
      ...resolved.zcode,
      runtimeSettings: startPlanRuntimeSettings,
    })
    const zcodeCleanup = toDisposer(result)
    if (zcodeCleanup) cleanups.push({ label: 'zcode', dispose: zcodeCleanup })
  } catch (error) {
    log.error('[connect-suite] ZCode failed to start (AutoClaw remains available):', error)
  }

  // --- ZCode Plan (paid Coding Plan) ---------------------------------------
  // A third settings tab reports only the non-secret paid-plan availability
  // already cached by the official ZCode client. It deliberately does not use
  // the Start Plan account pool, claim flow, or official encrypted credentials.
  // Registration is isolated so an older host without webServer still starts.
  // The paid channel exchanges the local account's business token for an
  // official Coding Plan project token and calls the official Anthropic API.
  // It never enters the Start Plan gift-quota selector.
  let planProvider
  let planAdapterHandle
  try {
    planProvider = createZcodePlanProvider({
      ...(sharedDataDir ? { dataDir: sharedDataDir } : {}),
      readRuntimeSettings: readSuiteRuntimeSettings,
      resolveAttachments: typeof ctx.get === 'function' ? () => ctx.get('attachments') : undefined,
      log: message => log.info(message),
    })
    if (typeof ctx.llm?.registerAdapter === 'function') {
      const undoPlan = ctx.llm.registerAdapter([planProvider.provider], planProvider.adapter)
      if (typeof undoPlan === 'function') {
        planAdapterHandle = undoPlan
        cleanups.push({ label: 'zcode-plan-adapter', dispose: undoPlan })
      }
      planProvider.ready.catch(error => log.error('[connect-suite] ZCode Plan 账号库初始化失败（只影响付费适配器）:', error))
    }
  } catch (error) {
    log.warn('[connect-suite] ZCode Plan 付费适配器注册失败（不影响 Start Plan）:', error)
  }

  if (typeof ctx.inject === 'function') {
    try {
      ctx.inject(['webServer'], webCtx => {
        if (!webCtx || !webCtx.webServer || typeof webCtx.webServer.register !== 'function') return
        const dataDir = sharedDataDir
        const refreshPlanModels = () => {
          // Saving models or preferences changes advertised metadata/defaults.
          // `replace` announces the topology change, and the standard
          // models-updated event makes every connected client reload it live.
          try { planAdapterHandle?.replace?.([planProvider.provider]) } catch { /* older hosts refresh on next open */ }
          try { ctx.emit?.('llm/models-updated', planProvider.provider) } catch { /* notification must not fail the save */ }
        }
        const refreshAllModels = () => {
          refreshPlanModels()
          try { ctx.emit?.('zcodivity/runtime-settings-updated') } catch { /* Start Plan listener optional */ }
        }
        const defaultModel = createZcodePlanDefaultModel({
          resolveService: () => typeof ctx.get === 'function' ? ctx.get('agentDefaultModel') : undefined,
          resolveEditor: () => typeof ctx.get === 'function' ? ctx.get('configEditor') : undefined,
        })
        for (const route of makeZcodePlanRoutes({
          dataDir,
          defaultModel,
          onSelectionSaved: refreshPlanModels,
          onPreferencesSaved: refreshPlanModels,
        })) {
          const undo = webCtx.webServer.register(route)
          if (typeof undo === 'function') cleanups.push({ label: 'zcode-plan-route', dispose: undo })
        }
        for (const route of makeRuntimeSettingsRoutes({
          dataDir,
          onSettingsSaved: refreshAllModels,
        })) {
          const undo = webCtx.webServer.register(route)
          if (typeof undo === 'function') cleanups.push({ label: 'runtime-settings-route', dispose: undo })
        }
      })
    } catch (error) {
      log.warn('[connect-suite] ZCode Plan 只读路由注册失败（不影响 Start Plan）:', error)
    }
  }

  log.info('[connect-suite] bundled AutoClaw 0.2.0 + ZCode Start Plan 1.0.13')

  return async () => {
    disposed = true
    try { await planProvider?.dispose() } catch (error) { log.error('[connect-suite] ZCode Plan 账号库清理失败:', error) }
    // Reverse activation order; each side is isolated so one cleanup failure
    // cannot leak the other side's resources.
    for (const entry of cleanups.reverse()) {
      try {
        await entry.dispose()
      } catch (error) {
        log.error(`[connect-suite] ${entry.label} cleanup failed:`, error)
      }
    }
    cleanups.length = 0
  }
}
