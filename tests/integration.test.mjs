import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Config, apply, updateVolatile } from '../index.js'
import { createFakeContext, tempDir, waitFor, withFetch } from './helpers.mjs'

const offlineFetch = async () => { throw new Error('offline during tests') }
const abortSignal = () => new AbortController().signal

test('merged host entry registers both plugins, hot-applies AutoClaw edits, persists only its subtree, and cleans up', async () => {
  const data = tempDir('connect-suite-integration-')
  const auto = tempDir('connect-suite-auto-')
  const tokens = tempDir('connect-suite-tokens-')
  let disposeMerged
  let fake
  try {
    await withFetch(offlineFetch, async () => {
      const raw = {
        autoclaw: {
          userDataDir: auto.dir,
          tokenCacheDataDir: tokens.dir,
          refreshIntervalSeconds: 60,
        },
        zcode: {
          dataDir: data.dir,
          statusTool: false,
          modelCacheMs: 0,
        },
      }
      fake = createFakeContext({ rawConfig: raw })
      const { ctx, state } = fake
      const resolved = Config(raw)
      disposeMerged = apply(ctx, resolved)
      assert.equal(typeof disposeMerged, 'function')

      await waitFor(() => state.adapters.length === 3, { label: 'all three llm adapters' })
      const byRoute = new Map(state.adapters.map(record => [record.routes[0], record]))
      assert.deepEqual([...byRoute.keys()].sort(), ['autoclaw', 'zcode-plan', 'zcode-start-plan'])
      assert.deepEqual(byRoute.get('autoclaw').routes, ['autoclaw'])
      assert.deepEqual(byRoute.get('zcode-plan').routes, ['zcode-plan'])
      assert.deepEqual(byRoute.get('zcode-start-plan').routes, ['zcode-start-plan'])
      // AutoClaw passes a plain adapter object, ZCode a class instance; both expose the stream contract.
      assert.equal(typeof byRoute.get('autoclaw').adapter.stream, 'function')
      assert.equal(typeof byRoute.get('zcode-plan').adapter.stream, 'function')
      assert.equal(typeof byRoute.get('zcode-plan').adapter.listModels, 'function')
      assert.equal(typeof byRoute.get('zcode-start-plan').adapter.stream, 'function')
      assert.equal(typeof byRoute.get('zcode-start-plan').adapter.listModels, 'function')
      assert.equal(state.adapters.every(record => record.active), true)
      assert.equal(state.emitUpdates, 1)

      // AutoClaw's configurable-provider metadata points at the merged entry and the autoclaw subtree.
      assert.equal(state.providers.length, 1)
      assert.equal(state.providers[0].entries[0].provider, 'autoclaw')
      assert.equal(state.providers[0].entries[0].settingsNs, 'connect-suite')
      assert.equal(state.providers[0].entries[0].settingsPath.length, 1)
      assert.equal(state.providers[0].entries[0].settingsPath[0], 'autoclaw')
      assert.equal(state.discoveries.length, 1)
      assert.equal(state.discoveries[0].namespace, 'connect-suite')

      // Both tools are wired: AutoClaw's always, ZCode's is disabled in this raw config.
      assert.deepEqual(state.tools.map(entry => entry.name), ['autoclaw_manage'])
      assert.equal(state.tools[0].tool.parameters.properties.action.type, 'string')
      // ZCode registered its hourly limiter sweep + auto-claim heartbeat through the timer service.
      assert.deepEqual(state.timers.map(timer => timer.ms).sort((a, b) => a - b), [60_000, 3_600_000])
      assert.equal(state.timers.every(timer => timer.active), true)
      assert.equal(state.injections.some(names => names.includes('configEditor') && names.includes('attachments')), false)
      assert.equal(state.injections.filter(names => names.includes('configEditor')).length, 1)
      assert.equal(state.injections.some(names => names.includes('tools')), true)
      assert.equal(state.injections.some(names => names.includes('webServer')), true)
      assert.equal(state.logs.error.length, 0)
      assert.equal(state.logs.warn.length, 0, `unexpected warnings: ${state.logs.warn.join('\n')}`)
      assert.equal(data.dir, resolved.zcode.dataDir)
      assert.equal(existsSync(join(data.dir, 'settings.json')) || existsSync(join(data.dir, 'accounts.sqlite')) || existsSync(data.dir), true)

      const manage = state.tools.find(entry => entry.name === 'autoclaw_manage').tool
      const before = await manage.execute({ action: 'status' }, { signal: abortSignal() })
      assert.equal(before.settings.refreshIntervalSeconds, 60)
      assert.equal(before.canSave, true)

      // A schema-aware loader would keep the volatile reference and write the new snapshot.
      const hot = Config({
        ...raw,
        autoclaw: { ...raw.autoclaw, refreshIntervalSeconds: 180 },
      })
      updateVolatile(resolved.autoclaw, hot.autoclaw)
      ctx.emit('loader/volatile-update', [['autoclaw']])
      const afterHot = await manage.execute({ action: 'status' }, { signal: abortSignal() })
      assert.equal(afterHot.settings.refreshIntervalSeconds, 180)
      assert.equal(state.adapters.length, 3, 'volatile update must not re-register adapters')
      assert.equal(state.emitUpdates, 1, 'volatile update must not emit adapters-updated')

      // Real management-tool settings action -> runtime.persist -> configEditor.edit updater.
      const saved = await manage.execute(
        { action: 'settings', settings: { refreshIntervalSeconds: 120, autoFailover: false } },
        { signal: abortSignal() },
      )
      assert.equal(saved.settings.refreshIntervalSeconds, 120)
      assert.equal(saved.settings.autoFailover, false)
      assert.equal(state.edits.length, 1)
      assert.equal(state.edits[0].entry, ctx.fiber.entry)
      // Only the autoclaw subtree was rewritten; the sibling zcode config is byte-for-byte preserved.
      assert.deepEqual(Object.keys(state.rawConfig).sort(), ['autoclaw', 'zcode'])
      assert.deepEqual(state.rawConfig.zcode, raw.zcode)
      assert.equal(state.rawConfig.autoclaw.refreshIntervalSeconds, 120)
      assert.equal(state.rawConfig.autoclaw.autoFailover, false)
      assert.equal(state.rawConfig.autoclaw.userDataDir, auto.dir, 'path override survived the patch')
      assert.equal(state.rawConfig.autoclaw.tokenCacheDataDir, tokens.dir)
      assert.equal(state.rawConfig.autoclaw.selectedAccountKey, '', 'full validated snapshot was written')
      // The running runtime kept the new setting and can read it back.
      const reread = await manage.execute({ action: 'status' }, { signal: abortSignal() })
      assert.equal(reread.settings.refreshIntervalSeconds, 120)
      assert.equal(reread.settings.autoFailover, false)
      // The daemon's config editor would re-resolve the persisted raw config and hand
      // the new snapshot to the volatile ref (the fake editor only stores rawConfig).
      const reloaded = Config(state.rawConfig)
      assert.deepEqual(reloaded.zcode, Config(raw).zcode)
      updateVolatile(resolved.autoclaw, reloaded.autoclaw)
      ctx.emit('loader/volatile-update', [['autoclaw']])
      assert.equal(resolved.autoclaw.get().refreshIntervalSeconds, 120)

      await disposeMerged()
      disposeMerged = undefined
      // AutoClaw's cleanup and ZCode's adapter/tool undo live on ctx.effect.
      await fake.disposeEffects()
      assert.deepEqual(state.adapters, [])
      assert.deepEqual(state.providers, [])
      assert.deepEqual(state.discoveries, [])
      assert.deepEqual(state.tools, [])
      assert.deepEqual(state.timers, [])
      assert.equal(resolved.autoclaw.get().refreshIntervalSeconds, 120)
    })
  } finally {
    if (disposeMerged) {
      try { await disposeMerged() } catch { /* best effort */ }
    }
    if (fake) {
      try { await fake.disposeEffects() } catch { /* best effort */ }
    }
    data.cleanup()
    auto.cleanup()
    tokens.cleanup()
  }
})

test('a failure while starting AutoClaw is isolated: ZCode still loads and disposes cleanly', async () => {
  const data = tempDir('connect-suite-isolation-')
  let fake
  let disposeMerged
  try {
    await withFetch(offlineFetch, async () => {
      const raw = {
        autoclaw: { refreshIntervalSeconds: 120 },
        zcode: { dataDir: data.dir, statusTool: false },
      }
      fake = createFakeContext({ rawConfig: raw, failAdapter: 'autoclaw' })
      const { ctx, state } = fake
      disposeMerged = apply(ctx, Config(raw))
      await waitFor(() => state.adapters.length === 2, { label: 'both ZCode adapters despite AutoClaw failure' })
      const routes = state.adapters.map(record => record.routes[0]).sort()
      assert.deepEqual(routes, ['zcode-plan', 'zcode-start-plan'])
      assert.equal(state.adapters.every(record => record.active), true)
      assert.deepEqual(state.providers, [])
      assert.deepEqual(state.discoveries, [])
      assert.deepEqual(state.tools, [])
      assert.equal(state.edits.length, 0)
      assert.equal(state.logs.error.length, 1)
      assert.match(state.logs.error[0].message, /AutoClaw failed to start \(ZCode remains available\)/)
      assert.match(state.logs.error[0].error.message, /simulated autoclaw registration failure/)
      assert.equal(state.logs.info.some(message => /bundled AutoClaw 0\.2\.0 \+ ZCode Start Plan 1\.0\.13/.test(message)), true)
      assert.equal(state.logs.info.some(message => /llm 路由已注册：1 条/.test(message)), true)

      await disposeMerged()
      disposeMerged = undefined
      await fake.disposeEffects()
      assert.deepEqual(state.adapters, [])
      assert.deepEqual(state.timers, [])
    })
  } finally {
    if (disposeMerged) {
      try { await disposeMerged() } catch { /* best effort */ }
    }
    if (fake) {
      try { await fake.disposeEffects() } catch { /* best effort */ }
    }
    data.cleanup()
  }
})
