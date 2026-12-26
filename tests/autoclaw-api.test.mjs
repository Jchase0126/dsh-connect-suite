import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { AutoClawRuntime, apply, createApiHandler } from '../vendor/autoclaw/index.js'

async function request(handler, path, method = 'GET', body) {
  const payload = body === undefined ? [] : [JSON.stringify(body)]
  const req = Readable.from(payload)
  req.url = `/api/autoclaw/${path}`
  req.method = method
  req.headers = body === undefined ? {} : { 'content-type': 'application/json' }
  const res = new EventEmitter()
  res.writeHead = (status, headers) => { res.status = status; res.headers = headers }
  res.end = text => { res.text = text; res.writableEnded = true }
  await handler(req, res)
  return { status: res.status, headers: res.headers, data: JSON.parse(res.text) }
}

test('AutoClaw API registers with WebServer authentication and does not call the removed connection helper', async () => {
  const cleanups = []
  const injections = []
  let route
  const effect = setup => {
    const cleanup = setup()
    if (typeof cleanup === 'function') cleanups.push(cleanup)
  }
  const ctx = {
    llm: {
      registerAdapter: () => () => {},
      registerConfigurableProviders: () => () => {},
      registerModelDiscovery: () => () => {},
    },
    effect,
    inject(names, callback) {
      injections.push([...names])
      if (names.length === 1 && names[0] === 'webServer') {
        callback({
          webServer: {
            register(value) {
              route = value
              return () => {}
            },
          },
          effect,
        })
      }
    },
    logger: { info() {} },
  }
  apply(ctx, {})
  try {
    assert.equal(injections.some(names => names.includes('connection')), false)
    assert.equal(route.kind, 'prefix')
    assert.equal(route.path, '/api/autoclaw')
    assert.equal(route.auth, 'required', 'WebServer must reject unauthenticated requests before dispatch')
    assert.equal(typeof route.handler, 'function')

    const status = await request(route.handler, 'status')
    assert.equal(status.status, 200)
    assert.equal(typeof status.data.signedIn, 'boolean')
    assert.ok(Array.isArray(status.data.accounts))
    assert.ok(status.data.settings)
    assert.equal(status.headers['cache-control'], 'no-store')
    assert.equal(status.headers['content-type'], 'application/json; charset=utf-8')
    assert.equal((await request(route.handler, 'refresh', 'GET')).status, 405)
  } finally {
    for (const cleanup of cleanups.reverse()) cleanup()
  }
})

test('AutoClaw API exposes all login and logout endpoints', async () => {
  const seen = []
  const fakeRuntime = {
    async action(action, body) {
      seen.push({ action, body })
      return { ok: true, action }
    },
    safe: error => String(error?.message ?? error),
  }
  const handler = createApiHandler(fakeRuntime)
  for (const route of ['login/config', 'login/send-code', 'login/code', 'login/oauth-url', 'login/oauth', 'login/logout']) {
    const res = await request(handler, route, 'POST', { sample: route })
    assert.equal(res.status, 200, `${route} must be registered`)
    assert.equal(res.data.action, route)
  }
  assert.equal(seen.length, 6)
})

test('AutoClawRuntime preserves and persists in-panel login accounts across rescans and restarts', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'autoclaw-multi-'))
  const storeFile = join(dir, 'autoclaw-accounts.json')
  const future = Date.now() + 3_600_000
  const desktopAccount = {
    accountKey: 'desktop-1',
    label: 'Desktop 1',
    token: 'desktop-token',
    businessToken: 'desktop-token',
    inferenceToken: 'desktop-token',
    expiresAt: future,
    hasCredential: true,
    active: true,
  }
  try {
    const runtime = new AutoClawRuntime({
      scanner: async () => [desktopAccount],
      localCatalog: () => [],
      sessionStorePath: storeFile,
    })
    await runtime.scan(true)
    const afterLogin = runtime.adoptCredential({
      accountId: 'login-user-2',
      phone: '13800138000',
      token: 'login-token-2',
      expiresAt: future,
    }, 'sms')
    assert.equal(afterLogin.accounts.length, 2)
    const loginView = afterLogin.accounts.find(a => a.accountKey === 'login-user-2')
    const desktopView = afterLogin.accounts.find(a => a.accountKey === 'desktop-1')
    assert.equal(loginView.source, 'login')
    assert.equal(desktopView.source, 'desktop')

    // Rescan must keep both desktop and in-panel login accounts.
    await runtime.scan(true)
    assert.equal(runtime.snapshot().accounts.length, 2)
    assert.ok(runtime.snapshot().accounts.some(a => a.accountKey === 'login-user-2' && a.source === 'login'))

    // A new runtime instance restores persisted login accounts on startup.
    const restarted = new AutoClawRuntime({
      scanner: async () => [desktopAccount],
      localCatalog: () => [],
      sessionStorePath: storeFile,
    })
    await restarted.scan(true)
    assert.equal(restarted.snapshot().accounts.length, 2)
    assert.ok(restarted.snapshot().accounts.some(a => a.accountKey === 'login-user-2' && a.source === 'login'))

    // Signing out removes only the login account and updates persistence.
    const afterSignOut = restarted.signOut('login-user-2')
    assert.equal(afterSignOut.accounts.length, 1)
    assert.equal(afterSignOut.accounts[0].accountKey, 'desktop-1')
    const saved = JSON.parse(readFileSync(storeFile, 'utf8'))
    assert.equal(saved.accounts.length, 0)
    runtime.dispose()
    restarted.dispose()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('AutoClaw LoginPanel calls useSlidingIndicator unconditionally before early return', () => {
  const src = readFileSync(new URL('../vendor/autoclaw/client.js', import.meta.url), 'utf8')
  const start = src.indexOf('function LoginPanel(')
  assert.ok(start > 0)
  const slice = src.slice(start, start + 2600)
  const hookIndex = slice.indexOf('useSlidingIndicator(')
  const earlyReturnIndex = slice.indexOf('if (!open)')
  assert.ok(hookIndex > 0, 'LoginPanel must call useSlidingIndicator')
  assert.ok(earlyReturnIndex > 0, 'LoginPanel must have closed-state early return')
  assert.ok(hookIndex < earlyReturnIndex, 'useSlidingIndicator must run before `if (!open)` return to satisfy React Rules of Hooks')
})
