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

test('AutoClawRuntime restores the preferred account from the session file when DSH settings are empty', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'autoclaw-preference-'))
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
  const runtimes = []
  try {
    const runtime = new AutoClawRuntime({ scanner: async () => [desktopAccount], localCatalog: () => [], sessionStorePath: storeFile })
    runtimes.push(runtime)
    await runtime.scan(true)
    runtime.adoptCredential({ accountId: 'login-a', phone: '13800138001', token: 'token-a', expiresAt: future, deviceId: 'device-a' }, 'sms')
    const login = runtime.adoptCredential({ accountId: 'login-b', phone: '13800138002', token: 'token-b', expiresAt: future, deviceId: 'device-b' }, 'wechat')
    assert.equal(login.settings.selectedAccountKey, 'login-b')
    assert.equal(login.account.accountKey, 'login-b')
    assert.equal(login.accounts.filter(account => account.active).length, 1, 'only the effective in-use account should be active')
    const firstSave = JSON.parse(readFileSync(storeFile, 'utf8'))
    assert.equal(firstSave.selectedAccountKey, 'login-b')
    assert.equal(firstSave.accounts.find(account => account.accountKey === 'login-b').deviceId, 'device-b')

    // DSH settings are empty after restart. The plugin's own session file must
    // still restore the account chosen by the user instead of silently returning
    // to the desktop app's active account.
    const restarted = new AutoClawRuntime({ scanner: async () => [desktopAccount], localCatalog: () => [], sessionStorePath: storeFile })
    runtimes.push(restarted)
    await restarted.scan(true)
    assert.equal(restarted.snapshot().settings.selectedAccountKey, 'login-b')
    assert.equal(restarted.snapshot().account.accountKey, 'login-b')
    assert.equal(restarted.snapshot().accounts.find(account => account.accountKey === 'login-b').selected, true)
    assert.equal(restarted.snapshot().accounts.find(account => account.accountKey === 'login-a').selected, false)

    // An explicit switch is written to both DSH settings and the session file.
    let savedConfig
    const configured = new AutoClawRuntime({
      scanner: async () => [desktopAccount],
      localCatalog: () => [],
      sessionStorePath: storeFile,
      persist: async next => { savedConfig = structuredClone(next) },
    })
    runtimes.push(configured)
    await configured.scan(true)
    await configured.saveSettings({ selectedAccountKey: 'login-a' })
    assert.equal(savedConfig.selectedAccountKey, 'login-a')
    assert.equal(JSON.parse(readFileSync(storeFile, 'utf8')).selectedAccountKey, 'login-a')
    assert.equal(configured.snapshot().account.accountKey, 'login-a')

    // Explicit DSH settings win over the session fallback.
    const configuredRestart = new AutoClawRuntime({
      config: savedConfig,
      scanner: async () => [desktopAccount],
      localCatalog: () => [],
      sessionStorePath: storeFile,
      persist: async () => {},
    })
    runtimes.push(configuredRestart)
    await configuredRestart.scan(true)
    assert.equal(configuredRestart.snapshot().account.accountKey, 'login-a')
    assert.equal(configuredRestart.snapshot().settings.selectedAccountKey, 'login-a')
  } finally {
    for (const runtime of runtimes) runtime.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('AutoClawRuntime sign-out keeps other accounts, clears only its preference, and reports persistence failure', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'autoclaw-signout-'))
  const storeFile = join(dir, 'autoclaw-accounts.json')
  const future = Date.now() + 3_600_000
  const runtime = new AutoClawRuntime({
    scanner: async () => [],
    localCatalog: () => [],
    sessionStorePath: storeFile,
    persist: async () => {},
  })
  try {
    await runtime.scan(true)
    runtime.adoptCredential({ accountId: 'login-a', token: 'token-a', expiresAt: future }, 'sms')
    runtime.adoptCredential({ accountId: 'login-b', token: 'token-b', expiresAt: future }, 'sms')

    const invalid = runtime.signOut('missing-account')
    assert.equal(invalid.accounts.length, 2, 'an invalid key must not filter out every account')
    assert.equal(invalid.settings.selectedAccountKey, 'login-b')

    const loggedOut = await runtime.action('login/logout', { accountKey: 'login-b' })
    assert.deepEqual(loggedOut.accounts.map(account => account.accountKey), ['login-a'])
    assert.equal(loggedOut.settings.selectedAccountKey, '')
    const stored = JSON.parse(readFileSync(storeFile, 'utf8'))
    assert.deepEqual(stored.accounts.map(account => account.accountKey), ['login-a'])
    assert.equal(stored.selectedAccountKey, '')

    runtime.persist = async () => { throw new Error('settings are read-only') }
    const failedSave = await runtime.action('login/logout', { accountKey: 'login-a' })
    assert.deepEqual(failedSave.accounts, [])
    assert.match(failedSave.persistenceError, /settings are read-only/)
    assert.match(runtime.snapshot().persistenceError, /settings are read-only/)
  } finally {
    runtime.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('AutoClawRuntime keeps a failed DSH preference write in the session and syncs it on the next save', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'autoclaw-preference-retry-'))
  const storeFile = join(dir, 'autoclaw-accounts.json')
  const future = Date.now() + 3_600_000
  const desktopAccount = { accountKey: 'desktop-1', label: 'Desktop 1', token: 'desktop-token', expiresAt: future, hasCredential: true, active: true }
  const runtimes = []
  try {
    // The DSH settings stay at the old value because this write fails.
    let persistedConfig = { selectedAccountKey: 'desktop-1' }
    const runtime = new AutoClawRuntime({
      config: persistedConfig,
      scanner: async () => [desktopAccount],
      localCatalog: () => [],
      sessionStorePath: storeFile,
      persist: async () => { throw new Error('config is temporarily read-only') },
    })
    runtimes.push(runtime)
    await runtime.scan(true)
    const afterLogin = await runtime.persistPreferredSelection(runtime.adoptCredential({
      accountId: 'login-a', token: 'token-a', expiresAt: future, deviceId: 'device-a',
    }, 'sms'))
    assert.equal(afterLogin.settings.selectedAccountKey, 'login-a')
    assert.match(afterLogin.persistenceError, /temporarily read-only/)
    const saved = JSON.parse(readFileSync(storeFile, 'utf8'))
    assert.equal(saved.selectedAccountKey, 'login-a')
    assert.equal(saved.settingsSelectedAccountKey, 'desktop-1')

    // A restart sees the same old DSH value it mirrored before the failed save,
    // so the newer session choice wins instead of falling back to desktop-1.
    const restarted = new AutoClawRuntime({
      config: persistedConfig,
      scanner: async () => [desktopAccount],
      localCatalog: () => [],
      sessionStorePath: storeFile,
      persist: async next => { persistedConfig = structuredClone(next) },
    })
    runtimes.push(restarted)
    await restarted.scan(true)
    assert.equal(restarted.snapshot().settings.selectedAccountKey, 'login-a')
    assert.equal(restarted.snapshot().account.accountKey, 'login-a')

    // Saving an unrelated setting retries the preference and clears the warning.
    await restarted.saveSettings({ autoFailover: false })
    assert.equal(persistedConfig.selectedAccountKey, 'login-a')
    assert.equal(persistedConfig.autoFailover, false)
    assert.equal(restarted.snapshot().persistenceError, undefined)
    const synced = JSON.parse(readFileSync(storeFile, 'utf8'))
    assert.equal(synced.settingsSelectedAccountKey, 'login-a')

    // A genuinely newer external DSH choice still wins on the next startup.
    const external = new AutoClawRuntime({
      config: { ...persistedConfig, selectedAccountKey: 'desktop-1' },
      scanner: async () => [desktopAccount],
      localCatalog: () => [],
      sessionStorePath: storeFile,
      persist: async () => {},
    })
    runtimes.push(external)
    await external.scan(true)
    assert.equal(external.snapshot().settings.selectedAccountKey, 'desktop-1')
    assert.equal(external.snapshot().account.accountKey, 'desktop-1')
  } finally {
    for (const runtime of runtimes) runtime.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('AutoClawRuntime refreshes an expiring plugin login once and surfaces a rejected refresh without breaking the pool', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'autoclaw-refresh-'))
  const storeFile = join(dir, 'autoclaw-accounts.json')
  const now = 1_800_000_000_000
  const calls = []
  const runtime = new AutoClawRuntime({
    now: () => now,
    scanner: async () => [],
    localCatalog: () => [],
    sessionStorePath: storeFile,
    persist: async () => {},
    refreshLogin: async payload => {
      calls.push(payload)
      return { token: 'fresh-access', refreshToken: 'fresh-refresh', expiresAt: now + 3_600_000 }
    },
  })
  const failing = new AutoClawRuntime({
    now: () => now,
    scanner: async () => [],
    localCatalog: () => [],
    sessionStorePath: join(dir, 'failing.json'),
    refreshLogin: async () => { throw Object.assign(new Error('refresh rejected'), { code: 'LOGIN_REJECTED' }) },
  })
  try {
    await runtime.scan(true)
    runtime.adoptCredential({
      accountId: 'login-a', token: 'old-access', refreshToken: 'old-refresh',
      expiresAt: now + 120_000, deviceId: 'device-a',
    }, 'sms')
    assert.equal(calls.length, 0, 'sign-in itself must not immediately refresh a usable token')
    await runtime.scan(true)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].refreshToken, 'old-refresh')
    assert.equal(calls[0].deviceId, 'device-a')
    assert.equal(runtime.snapshot().signedIn, true)
    assert.equal(runtime.snapshot().account.expiresAt, now + 3_600_000)
    const persisted = JSON.parse(readFileSync(storeFile, 'utf8'))
    assert.equal(persisted.accounts[0].token, 'fresh-access')
    assert.equal(persisted.accounts[0].refreshToken, 'fresh-refresh')
    assert.equal(persisted.accounts[0].deviceId, 'device-a')
    await runtime.scan(true)
    assert.equal(calls.length, 1, 'the refreshed token is no longer inside the refresh window')

    failing.adoptCredential({
      accountId: 'login-b', token: 'expiring', refreshToken: 'bad-refresh', expiresAt: now + 1_000,
    }, 'sms')
    await failing.scan(true)
    const failed = failing.snapshot()
    assert.equal(failed.signedIn, false)
    assert.equal(failed.accounts.length, 1, 'the account remains visible so the user can sign in again')
    assert.match(failed.account.error, /refresh rejected/)
    await failing.scan(true)
    await failing.scan(true)
    assert.equal(failing.loginRefreshBlocked.has('login-b'), true, 'a rejected token is not retried on every scan')
  } finally {
    runtime.dispose()
    failing.dispose()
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
