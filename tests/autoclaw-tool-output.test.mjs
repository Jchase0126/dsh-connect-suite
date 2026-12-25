import test from 'node:test'
import assert from 'node:assert/strict'
import { AutoClawRuntime, createManagementTool } from '../vendor/autoclaw/index.js'

// DSH snapshots tool results as lossless JSON before invoking the renderer.
// JSON.parse(JSON.stringify(value)) dropping an undefined property is exactly
// the kind of loss that `value is not lossless JSON` rejects.
test('autoclaw_manage results survive DSH lossless JSON validation', async () => {
  const runtime = new AutoClawRuntime({
    scanner: async () => [],
    localCatalog: () => [],
    fetchCatalog: async () => [],
    fetchWallet: async () => ({}),
    persist: async () => {},
  })
  try {
    await runtime.scan()
    const tool = createManagementTool(runtime)
    // Guard the fixture: the raw runtime snapshot really does contain undefined.
    assert.ok(Object.values(runtime.snapshot()).some(value => value === undefined))

    const value = await tool.execute({ action: 'status' }, { signal: new AbortController().signal })
    assert.deepEqual(JSON.parse(JSON.stringify(value)), value)
    assert.deepEqual(JSON.parse(tool.output.render({ action: 'status' }, value)[0].text), value)
  } finally {
    runtime.dispose()
  }
})
