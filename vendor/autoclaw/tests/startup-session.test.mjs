import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AutoClawRuntime, startAccountDiscovery } from '../index.js'

const NOW = 1_800_000_000_000
const MODEL = { id: 'test-model', name: 'Test model' }

function desktopAccount(token, extra = {}) {
  return {
    accountKey: 'desktop-a',
    accountId: 'desktop-a',
    phone: '13912345678',
    token,
    hasCredential: true,
    source: 'desktop',
    expiresAt: NOW - 1_000,
    ...extra,
  }
}

function makeRuntime(path, scanner, refreshLogin) {
  return new AutoClawRuntime({
    now: () => NOW,
    sessionStorePath: path,
    scanner,
    localCatalog: () => [MODEL],
    fetchCatalog: async () => [MODEL],
    fetchWallet: async () => ({ total: 0 }),
    refreshLogin,
    persist: async () => {},
  })
}

test('desktop session: 到期前刷新后跨重启复用插件刷新态，官方轮换新令牌时优先官方凭据', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ac-desktop-session-'))
  const path = join(dir, 'autoclaw-accounts.json')
  let refreshCalls = 0
  const refreshLogin = async payload => {
    refreshCalls += 1
    assert.equal(payload.refreshToken, 'official-refresh')
    assert.equal(payload.deviceId, 'device-1')
    return {
      token: 'refreshed-access-token',
      refreshToken: 'rotated-refresh',
      deviceId: 'device-1',
      expiresAt: NOW + 3_600_000,
    }
  }
  let official = desktopAccount('official-old-token', {
    refreshToken: 'official-refresh', deviceId: 'device-1',
  })
  const scanner = async () => [official]
  let runtime
  try {
    runtime = makeRuntime(path, scanner, refreshLogin)
    await runtime.scan(true)
    assert.equal(refreshCalls, 1)
    assert.equal(runtime.accounts.find(a => a.accountKey === 'desktop-a').token, 'refreshed-access-token')
    const saved = JSON.parse(readFileSync(path, 'utf8'))
    assert.equal(saved.accounts.length, 0, '桌面账号刷新态不混入面板登录账号')
    assert.equal(saved.desktopSessions.length, 1)
    assert.equal(saved.desktopSessions[0].token, 'refreshed-access-token')
    assert.equal(saved.desktopSessions[0].refreshToken, 'rotated-refresh')
    assert.match(saved.desktopSessions[0].sourceFingerprint, /^[a-f0-9]{64}$/)
    runtime.dispose()

    // AutoClaw 尚未轮换官方文件：重启后仍采用插件保存的新令牌，避免再次刷新同一凭据。
    runtime = makeRuntime(path, scanner, refreshLogin)
    await runtime.scan(true)
    assert.equal(refreshCalls, 1)
    assert.equal(runtime.accounts.find(a => a.accountKey === 'desktop-a').token, 'refreshed-access-token')
    assert.equal(runtime.accounts.find(a => a.accountKey === 'desktop-a').expiresAt, NOW + 3_600_000)

    // AutoClaw 自己写入了新令牌：放弃旧的派生刷新态，重新以官方文件为准。
    official = desktopAccount('official-new-token', {
      refreshToken: 'official-new-refresh', deviceId: 'device-2', expiresAt: NOW + 7_200_000,
    })
    await runtime.scan(true)
    assert.equal(refreshCalls, 1)
    assert.equal(runtime.accounts.find(a => a.accountKey === 'desktop-a').token, 'official-new-token')
    assert.equal(JSON.parse(readFileSync(path, 'utf8')).desktopSessions.length, 0)
  } finally {
    runtime?.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('startAccountDiscovery: 启动强制发现、随后周期保温，并吞掉后台错误；销毁后不再扫描', async () => {
  const calls = []
  const warnings = []
  let failFirst
  const first = new Promise((_, reject) => { failFirst = reject })
  const runtime = {
    controller: new AbortController(),
    scan(force) {
      calls.push(force)
      return calls.length === 1 ? first : Promise.resolve()
    },
    safe(error) { return error.message },
  }
  const logger = { warn(...args) { warnings.push(args) } }
  const dispose = startAccountDiscovery(runtime, { logger, startupDelayMs: 5, intervalMs: 15 })
  await new Promise(resolve => setTimeout(resolve, 30))
  failFirst(new Error('offline'))
  await new Promise(resolve => setTimeout(resolve, 35))
  assert.equal(calls[0], true, '启动后第一次必须是强制扫描')
  assert.ok(calls.some(force => force === false), '周期扫描应继续运行')
  assert.deepEqual(warnings, [['[connect-autoclaw] startup account discovery failed', 'offline']])
  dispose()
  const settledCalls = calls.length
  await new Promise(resolve => setTimeout(resolve, 45))
  assert.equal(calls.length, settledCalls, 'dispose 后不再安排扫描')
})
