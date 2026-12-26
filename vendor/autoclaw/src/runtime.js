import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname } from 'node:path'
import { discoverAccounts, usableAccount } from './accounts.js'
import { readAccountModelCatalog, decodeJwtExpMs } from './credential.js'
import { fetchModelConfig, FALLBACK_MODELS } from './adapter.js'
import { createWalletCache } from './wallet.js'
import { streamChat, AutoClawError } from './stream.js'
import { normalizeFailure } from './failure.js'
import { normalizeSettings, validateSettings, maskPhone, redact } from './settings.js'
import * as login from './login.js'
import { checkinBizDate, fetchCheckinCard, claimCheckin } from './checkin.js'

function tokenFingerprint(token) {
  return createHash('sha256').update(String(token)).digest('hex')
}

/** Plugin-owned state: no writes to AutoClaw, no tokens in public snapshots or saved settings. */
export class AutoClawRuntime {
  constructor(options = {}) {
    this.now = options.now ?? Date.now
    this.settings = normalizeSettings(options.config)
    this.paths = {userDataDir: options.config?.userDataDir || undefined, tokenCacheDataDir: options.config?.tokenCacheDataDir || undefined}
    this.scanner = options.scanner ?? (() => discoverAccounts(this.paths))
    this.localCatalog = options.localCatalog ?? (accountKey => readAccountModelCatalog({...this.paths, accountKey}))
    this.fetchCatalog = options.fetchCatalog ?? fetchModelConfig
    this.chat = options.chat ?? streamChat
    this.fetchCheckinCard = options.fetchCheckinCard ?? fetchCheckinCard
    this.claimCheckin = options.claimCheckin ?? claimCheckin
    this.persist = options.persist
    this.refreshLogin = options.refreshLogin ?? (payload => login.refreshCredential(payload))
    this.wallets = createWalletCache({fetcher: options.fetchWallet, now: this.now})
    this.accounts = []
    this.sessionStorePath = typeof options.sessionStorePath === 'string' && options.sessionStorePath.trim() ? options.sessionStorePath.trim() : null
    this.loginAccounts = new Map()
    this.checkinStates = new Map()
    this.checkinTasks = new Map()
    this.sessionPreferredAccountKey = undefined
    this.sessionMirroredSetting = undefined
    this.persistenceError = undefined
    // Refreshed desktop tokens are kept here, never written into AutoClaw's files.
    this.desktopSessions = new Map()
    this.loadLoginAccounts()
    this.loginRefreshTasks = new Map()
    // A rejected refresh token will stay rejected. Do not hit the gateway on
    // every status poll; an explicit refresh or a new sign-in retries.
    this.loginRefreshBlocked = new Set()
    this.catalogs = new Map()
    this.refreshTasks = new Map()
    this.hydrating = new Set()
    this.refreshedAt = new Map()
    this.catalogTasks = new Map()
    this.catalogAttempts = new Map()
    this.catalogGenerations = new Map()
    this.catalogRevision = 0
    this.accountModelState = '[]'
    this.onModelsChanged = options.onModelsChanged ?? (() => {})
    this.failures = new Map()
    this.scannedAt = undefined
    this.controller = new AbortController()
    this.settingsQueue = Promise.resolve()
  }

  /** Load plugin-owned in-panel login sessions (never touches AutoClaw desktop app files). */
  loadLoginAccounts() {
    if (!this.sessionStorePath || !existsSync(this.sessionStorePath)) return
    try {
      const raw = JSON.parse(readFileSync(this.sessionStorePath, 'utf8'))
      const list = Array.isArray(raw?.accounts) ? raw.accounts : Array.isArray(raw) ? raw : []
      if (typeof raw?.selectedAccountKey === 'string' && raw.selectedAccountKey.length <= 128) {
        this.sessionPreferredAccountKey = raw.selectedAccountKey
      }
      if (typeof raw?.settingsSelectedAccountKey === 'string' && raw.settingsSelectedAccountKey.length <= 128) {
        this.sessionMirroredSetting = raw.settingsSelectedAccountKey
      }
      for (const item of list) {
        if (!item || typeof item.accountKey !== 'string' || !item.accountKey || typeof item.token !== 'string' || !item.token) continue
        this.loginAccounts.set(item.accountKey, {
          accountKey: item.accountKey,
          accountId: typeof item.accountId === 'string' ? item.accountId : undefined,
          phone: typeof item.phone === 'string' ? item.phone : undefined,
          label: typeof item.label === 'string' ? item.label : (item.phone ? maskPhone(item.phone) : undefined),
          token: item.token,
          businessToken: typeof item.businessToken === 'string' ? item.businessToken : item.token,
          inferenceToken: typeof item.inferenceToken === 'string' ? item.inferenceToken : item.token,
          refreshToken: typeof item.refreshToken === 'string' ? item.refreshToken : undefined,
          deviceId: typeof item.deviceId === 'string' ? item.deviceId : undefined,
          expiresAt: typeof item.expiresAt === 'number' ? item.expiresAt : decodeJwtExpMs(item.token),
          hasCredential: true,
          active: false,
          source: 'login',
          loginMethod: typeof item.loginMethod === 'string' ? item.loginMethod : undefined,
        })
      }
      for (const item of Array.isArray(raw?.desktopSessions) ? raw.desktopSessions : []) {
        if (!item || typeof item.accountKey !== 'string' || !item.accountKey
          || typeof item.sourceFingerprint !== 'string' || typeof item.token !== 'string' || !item.token) continue
        this.desktopSessions.set(item.accountKey, {
          accountKey: item.accountKey,
          sourceFingerprint: item.sourceFingerprint,
          token: item.token,
          refreshToken: typeof item.refreshToken === 'string' ? item.refreshToken : undefined,
          deviceId: typeof item.deviceId === 'string' ? item.deviceId : undefined,
          expiresAt: typeof item.expiresAt === 'number' ? item.expiresAt : decodeJwtExpMs(item.token),
        })
      }
      // If DSH settings changed while the plugin was not running, treat that
      // explicit edit as newer than the session copy. Otherwise the session
      // copy can be newer than settings whose save failed or was unavailable.
      if (this.sessionMirroredSetting !== undefined && this.sessionMirroredSetting !== this.settings.selectedAccountKey) {
        this.sessionPreferredAccountKey = this.settings.selectedAccountKey
      }
      if (this.loginAccounts.size > 0) this.accounts = [...this.loginAccounts.values()]
    } catch {
      // Corrupt or unreadable session cache must never block startup.
    }
  }

  /** Atomically persist plugin-owned in-panel login sessions with user-only permissions. */
  saveLoginAccounts() {
    if (!this.sessionStorePath) return
    try {
      mkdirSync(dirname(this.sessionStorePath), { recursive: true, mode: 0o700 })
      const tmp = `${this.sessionStorePath}.${process.pid}.${Date.now()}.tmp`
      const payload = JSON.stringify({
        version: 1,
        ...(typeof this.sessionPreferredAccountKey === 'string' ? {selectedAccountKey: this.sessionPreferredAccountKey} : {}),
        settingsSelectedAccountKey: this.settings.selectedAccountKey,
        accounts: [...this.loginAccounts.values()],
        desktopSessions: [...this.desktopSessions.values()],
      }, null, 2)
      writeFileSync(tmp, payload, { encoding: 'utf8', mode: 0o600 })
      renameSync(tmp, this.sessionStorePath)
      this.persistenceError = undefined
    } catch (error) {
      // Keep the in-memory session usable, but surface the failure instead of
      // letting the user believe the account will survive a restart.
      this.persistenceError = this.safe(error)
    }
  }

  /**
   * The account the user prefers for new requests.
   *
   * The session copy carries the user's latest explicit choice even when saving
   * DSH settings failed or the host did not offer a writable ConfigEditor. It
   * mirrors the last DSH value it saw, so a settings edit made outside the
   * plugin is still adopted on startup.
   */
  preferredAccountKey() {
    const exists = key => this.accounts.some(account => account.accountKey === key)
    if (typeof this.sessionPreferredAccountKey === 'string'
      && (this.sessionPreferredAccountKey === '' || exists(this.sessionPreferredAccountKey))) {
      return this.sessionPreferredAccountKey
    }
    if (this.settings.selectedAccountKey && (exists(this.settings.selectedAccountKey) || this.accounts.length === 0)) {
      return this.settings.selectedAccountKey
    }
    return ''
  }

  /** Merge desktop-discovered accounts with plugin-owned in-panel login accounts. */
  mergeAccounts(discovered) {
    const unique = new Map()
    for (const a of discovered) {
      if (a && typeof a.accountKey === 'string') {
        const candidate = { ...a, source: a.source ?? 'desktop' }
        if (candidate.source === 'desktop') {
          const saved = this.desktopSessions.get(candidate.accountKey)
          if (saved) {
            // Apply our refresh only while it still descends from the official
            // desktop credential. If AutoClaw itself wrote a newer token, adopt
            // that instead of overwriting it with our older copy.
            if (saved.token === candidate.token || saved.sourceFingerprint === tokenFingerprint(candidate.token)) {
              candidate.token = saved.token
              candidate.businessToken = saved.token
              candidate.inferenceToken = saved.token
              candidate.expiresAt = saved.expiresAt
              if (typeof saved.refreshToken === 'string' && saved.refreshToken !== '') candidate.refreshToken = saved.refreshToken
              if (typeof saved.deviceId === 'string' && saved.deviceId !== '') candidate.deviceId = saved.deviceId
              candidate.hasCredential = true
            } else {
              this.desktopSessions.delete(candidate.accountKey)
              this.saveLoginAccounts()
            }
          }
        }
        unique.set(a.accountKey, candidate)
      }
    }
    for (const [key, entry] of this.loginAccounts.entries()) {
      unique.set(key, { ...entry, source: 'login' })
    }
    const merged = [...unique.values()]
    if (this.activeAccountKey && unique.has(this.activeAccountKey)) {
      for (const account of merged) account.active = account.accountKey === this.activeAccountKey
    }
    return merged
  }

  signal(signal) {return signal ? AbortSignal.any([this.controller.signal, signal]) : this.controller.signal}
  secrets() {return this.accounts.flatMap(a => [a.token, a.businessToken, a.inferenceToken, a.refreshToken]).filter(Boolean)}
  safe(error) {return redact(error, this.secrets())}
  assertOpen(signal) {this.controller.signal.throwIfAborted(); signal?.throwIfAborted()}

  updateConfig(raw = {}) {
    const nextSettings = normalizeSettings(raw)
    const nextPaths = {userDataDir: raw?.userDataDir || undefined, tokenCacheDataDir: raw?.tokenCacheDataDir || undefined}
    const pathsChanged = nextPaths.userDataDir !== this.paths.userDataDir || nextPaths.tokenCacheDataDir !== this.paths.tokenCacheDataDir
    const settingsChanged = JSON.stringify(nextSettings) !== JSON.stringify(this.settings)
    const accountPreferenceChanged = nextSettings.selectedAccountKey !== this.settings.selectedAccountKey
    this.settings = nextSettings
    if (accountPreferenceChanged) {
      this.activeAccountKey = undefined
      this.sessionPreferredAccountKey = nextSettings.selectedAccountKey
      this.saveLoginAccounts()
    }
    if (pathsChanged) {
      this.paths = nextPaths
      this.scannedAt = undefined
      this.accounts = []
      this.catalogs.clear()
      this.catalogTasks.clear()
      this.catalogAttempts.clear()
      this.catalogGenerations.clear()
      this.refreshedAt.clear()
      this.wallets.clear()
      this.accountModelState = '[]'
    }
    if (settingsChanged || pathsChanged) this.onModelsChanged()
    return {settingsChanged, pathsChanged}
  }

  forgetAccountCatalog(key) {
    this.catalogGenerations.delete(key)
    this.catalogs.delete(key)
    this.catalogTasks.delete(key)
    this.catalogAttempts.delete(key)
    this.refreshTasks.delete(key)
    this.refreshedAt.delete(key)
    this.walletErrors?.delete(key)
    this.hydrating.delete(key)
  }

  replaceAccounts(accounts) {
    const previous = new Map(this.accounts.map(account => [account.accountKey, account]))
    const live = new Map(accounts.map(account => [account.accountKey, account]))
    this.accounts = accounts
    const now = this.now()
    for (const key of new Set([...previous.keys(), ...this.catalogs.keys(), ...this.catalogGenerations.keys()])) {
      const before = previous.get(key)
      const after = live.get(key)
      const credentialsChanged = before && after && ['token', 'businessToken', 'inferenceToken'].some(field => before[field] !== after[field])
      if (!after || !usableAccount(after, now) || credentialsChanged) this.forgetAccountCatalog(key)
    }
    // Compare with the last published state, so an expiry crossing between scans is observable.
    const state = JSON.stringify(accounts.map(account => [account.accountKey, usableAccount(account, now), Boolean(account.active)]).sort((a, b) => a[0].localeCompare(b[0])))
    const changed = state !== this.accountModelState
    this.accountModelState = state
    if (changed) this.onModelsChanged()
  }

  catalogIsCurrent(key, generation) {
    return !this.controller.signal.aborted && this.catalogGenerations.get(key) === generation && this.accounts.some(account => account.accountKey === key && usableAccount(account, this.now()))
  }

  startCatalogFetch(account, options) {
    const key = account.accountKey
    // A global monotonic revision avoids ABA when the same account key disappears and returns.
    const generation = ++this.catalogRevision
    this.catalogGenerations.set(key, generation)
    this.catalogAttempts.set(key, this.now())
    const current = () => this.catalogIsCurrent(key, generation)
    const pending = Promise.resolve().then(() => {
      if (current()) return this.fetchCatalog(account.businessToken ?? account.token, options)
    }).then(models => {
      if (!current()) return
      if (!Array.isArray(models) || !models.length) throw new Error('模型目录为空')
      this.setCatalog(key, {models: structuredClone(models), source: 'remote', updatedAt: this.now()})
    }).catch(error => {
      if (current()) this.setCatalog(key, {...this.catalogFor(account), error: this.safe(error)})
    }).finally(() => {if (this.catalogTasks.get(key) === pending) this.catalogTasks.delete(key)})
    this.catalogTasks.set(key, pending)
    return {generation, task: pending}
  }

  async scan(force = false) {
    this.assertOpen()
    if (this.scanTask) return this.scanTask
    if (!force && this.scannedAt !== undefined && this.now() - this.scannedAt < 60000) return
    this.scanTask = Promise.resolve().then(() => this.scanner()).then(async accounts => {
      this.assertOpen()
      this.scannedAt = this.now()
      this.scanError = undefined
      this.replaceAccounts(this.mergeAccounts(accounts))
      await this.refreshExpiringLoginAccounts(force)
    }).catch(async error => {
      if (this.controller.signal.aborted) throw error
      this.scanError = this.safe(error)
      this.scannedAt = this.now()
      // A failed desktop rescan drops stale desktop credentials while preserving in-panel login accounts.
      this.replaceAccounts(this.mergeAccounts([]))
      await this.refreshExpiringLoginAccounts(force)
    }).finally(() => {this.scanTask = undefined})
    return this.scanTask
  }

  /**
   * Refresh the plugin-owned login accounts shortly before their access token
   * expires. One failed refresh never fails the scan; the account card carries
   * the reason and the user can sign in again from the same panel.
   */
  async refreshExpiringLoginAccounts(force = false) {
    if (this.controller.signal.aborted) return
    const now = this.now()
    const windowMs = 5 * 60_000
    const dueEntries = [...this.loginAccounts.values(), ...this.accounts.filter(account => account.source === 'desktop')]
    const dueKeys = [...new Set(dueEntries.filter(entry =>
      typeof entry.refreshToken === 'string' && entry.refreshToken !== ''
      && typeof entry.expiresAt === 'number' && entry.expiresAt <= now + windowMs
      && (force || !this.loginRefreshBlocked.has(entry.accountKey))).map(entry => entry.accountKey))]
    const due = dueKeys.map(key => ({accountKey:key}))
    if (due.length === 0) return
    await Promise.all(due.map(entry => this.refreshLoginAccount(entry.accountKey)))
    if (this.controller.signal.aborted) return
    // Rebuild from the refreshed login entries plus the untouched desktop half.
    this.replaceAccounts(this.mergeAccounts(this.accounts.filter(account => account.source !== 'login')))
  }

  refreshLoginAccount(accountKey) {
    if (this.loginRefreshTasks.has(accountKey)) return this.loginRefreshTasks.get(accountKey)
    const loginEntry = this.loginAccounts.get(accountKey)
    const desktopEntry = loginEntry ? undefined : this.accounts.find(account => account.accountKey === accountKey && account.source === 'desktop')
    const entry = loginEntry ?? desktopEntry
    if (!entry || typeof entry.refreshToken !== 'string' || entry.refreshToken === '') return Promise.resolve(false)
    const task = Promise.resolve().then(async () => {
      // Remember which official token seeded this refresh before mutating entry.
      const previous = this.desktopSessions.get(accountKey)
      const sourceFingerprint = loginEntry ? undefined
        : previous && previous.token === entry.token ? previous.sourceFingerprint : tokenFingerprint(entry.token)
      const refreshed = await this.refreshLogin({
        refreshToken: entry.refreshToken,
        deviceId: entry.deviceId,
        signal: this.controller.signal,
      })
      this.assertOpen()
      const token = typeof refreshed?.token === 'string' ? refreshed.token.replace(/^Bearer\s+/i, '').trim() : ''
      if (token === '') throw new AutoClawError('刷新登录态缺少令牌。', 'LOGIN_REJECTED')
      entry.token = token
      entry.businessToken = token
      entry.inferenceToken = token
      if (typeof refreshed.refreshToken === 'string' && refreshed.refreshToken !== '') entry.refreshToken = refreshed.refreshToken
      if (typeof refreshed.deviceId === 'string' && refreshed.deviceId !== '') entry.deviceId = refreshed.deviceId
      entry.expiresAt = refreshed.expiresAt ?? decodeJwtExpMs(token)
      entry.error = undefined
      if (!loginEntry) {
        this.desktopSessions.set(accountKey, {
          accountKey,
          sourceFingerprint,
          token,
          refreshToken: entry.refreshToken,
          deviceId: entry.deviceId,
          expiresAt: entry.expiresAt,
        })
      }
      this.loginRefreshBlocked.delete(accountKey)
      this.saveLoginAccounts()
      return true
    }).catch(error => {
      if (!this.controller.signal.aborted) {
        entry.error = this.safe(error)
        if (['LOGIN_REJECTED', 'MISSING_CREDENTIAL', 'AUTH'].includes(error?.code)) this.loginRefreshBlocked.add(accountKey)
      }
      return false
    }).finally(() => {
      if (this.loginRefreshTasks.get(accountKey) === task) this.loginRefreshTasks.delete(accountKey)
    })
    this.loginRefreshTasks.set(accountKey, task)
    return task
  }

  candidates(model) {
    const now = this.now()
    const eligible = this.accounts.filter(a => usableAccount(a, now) && !this.cooldown(a.accountKey, model))
    const preferred = this.preferredAccountKey()
    return eligible.sort((a, b) => Number(b.accountKey === preferred) - Number(a.accountKey === preferred) || Number(Boolean(b.active)) - Number(Boolean(a.active)))
  }
  selected() {
    const preferred = this.preferredAccountKey()
    return this.accounts.find(a => a.accountKey === this.activeAccountKey && usableAccount(a, this.now()))
      ?? this.accounts.find(a => a.accountKey === preferred)
      ?? this.accounts.find(a => usableAccount(a, this.now()) && a.active)
      ?? this.accounts.find(a => usableAccount(a, this.now())) ?? this.accounts[0]
  }
  cooldown(key, model) {
    return [this.failures.get(`${key}:*`), this.failures.get(`${key}:${model}`)].find(f => f && f.until > this.now())
  }

  get refreshTask() {return this.refreshTasks.get(this.selected()?.accountKey)}
  get updatedAt() {return this.refreshedAt.get(this.selected()?.accountKey)}

  setCatalog(key, value) {
    const changed = JSON.stringify(this.catalogs.get(key)?.models) !== JSON.stringify(value.models)
    this.catalogs.set(key, value)
    if (changed) this.onModelsChanged()
  }

  catalogFor(account = this.selected()) {
    if (account && this.catalogs.has(account.accountKey)) return this.catalogs.get(account.accountKey)
    let models = []
    try {if (account && !account.accountKey.startsWith('cache-')) models = this.localCatalog(account.accountKey) ?? []} catch {}
    return {models: models.length ? models : FALLBACK_MODELS, source: models.length ? 'local' : 'fallback'}
  }
  publicModels(account) {
    return this.catalogFor(account).models.map(model => ({
      ...model,
      enabled: !this.settings.disabledModels.includes(model.id),
      imageEnabled: Boolean(model.supportsImage) && !this.settings.imageDisabledModels.includes(model.id),
      ...(this.settings.contextOverrides[model.id] ? {contextOverride: this.settings.contextOverrides[model.id]} : {})
    }))
  }

  snapshot() {
    const selected = this.selected()
    const preferred = this.preferredAccountKey()
    const token = selected?.businessToken ?? selected?.token
    const walletMeta = token ? this.wallets.metadata(token) : {}
    const catalog = this.catalogFor(selected)
    const viewAccount = a => {
      const phone = maskPhone(a.phone)
      const failure = this.cooldown(a.accountKey, '*')
      return {
        accountKey: a.accountKey, label: phone || a.label || `AutoClaw ${a.accountKey.slice(0, 8)}`,
        phone: phone || undefined, active: a === selected, selected: a === selected,
        hasCredential: Boolean(a.hasCredential), expiresAt: a.expiresAt,
        expired: Boolean(a.expiresAt && a.expiresAt <= this.now() + 60000),
        available: usableAccount(a, this.now()) && !failure,
        source: a.source ?? 'desktop',
        ...(a.loginMethod ? { loginMethod: a.loginMethod } : {}),
        ...(this.checkinStates.has(a.accountKey) ? { checkin: this.checkinStates.get(a.accountKey) } : {}),
        cooldownUntil: failure?.until, error: a.error ? this.safe(a.error) : failure?.message
      }
    }
    return structuredClone({
      signedIn: Boolean(selected && usableAccount(selected, this.now())),
      reason: this.scanError || (!selected ? '请先添加 AutoClaw 账号。' : !usableAccount(selected, this.now()) ? '所选账号登录已到期或凭据未就绪，请在账号管理中重新登录，或在 AutoClaw 客户端登录后重新扫描。' : undefined),
      refreshing: Boolean(this.refreshTask) || this.hydrating.has(selected?.accountKey), scannedAt: this.scannedAt, updatedAt: this.updatedAt,
      accounts: this.accounts.map(viewAccount), account: selected ? viewAccount(selected) : undefined,
      wallet: token ? this.wallets.peek(token) : undefined,
      walletError: selected ? this.walletErrors?.get(selected.accountKey) : undefined,
      walletStale: Boolean(walletMeta.stale), walletUpdatedAt: walletMeta.updatedAt,
      catalog: {source: catalog.source, updatedAt: catalog.updatedAt, error: catalog.error},
      models: this.publicModels(selected), settings: {...this.settings, selectedAccountKey: preferred}, canSave: typeof this.persist === 'function',
      ...(this.persistenceError ? {persistenceError: this.persistenceError} : {}),
      lastFailure: this.lastFailure, lastFailover: this.lastFailover, lastStreamDiagnostics: this.lastStreamDiagnostics
    })
  }

  async status() {
    await this.scan()
    const account = this.selected()
    if (account && usableAccount(account, this.now()) && !this.refreshTask && !this.hydrating.has(account.accountKey) && (!this.updatedAt || this.now() - this.updatedAt >= this.settings.refreshIntervalSeconds * 1000)) {
      const key = account.accountKey
      this.hydrating.add(key)
      void this.refresh({force:false}).catch(error => {if (!this.controller.signal.aborted) this.scanError=this.safe(error)}).finally(()=>this.hydrating.delete(key))
    }
    return this.snapshot()
  }

  async refresh({signal, force = true} = {}) {
    this.assertOpen(signal)
    await this.scan(force)
    const account = this.selected()
    if (!account || !usableAccount(account, this.now())) return this.snapshot()
    const key = account.accountKey
    if (this.refreshTasks.has(key)) {await this.refreshTasks.get(key); return this.snapshot()}
    const token = account.businessToken ?? account.token
    const options = {signal: this.signal(signal), force}
    if (force) this.wallets.invalidate(token)
    this.walletErrors ??= new Map()
    const {generation, task: catalogTask} = this.startCatalogFetch(account, options)
    const current = () => this.catalogIsCurrent(key, generation)
    const run = async () => {
      await Promise.all([
        this.wallets.get(token, options).then(() => {
          if (current()) this.walletErrors.delete(key)
        }, error => {if (current()) this.walletErrors.set(key, this.safe(error))}),
        catalogTask
      ])
      this.assertOpen(signal)
      if (current()) this.refreshedAt.set(key, this.now())
    }
    const task = run().finally(() => {if (this.refreshTasks.get(key) === task) this.refreshTasks.delete(key)})
    this.refreshTasks.set(key, task)
    await task
    return this.snapshot()
  }

  async saveSettings(patch) {
    const operation = this.settingsQueue.catch(() => {}).then(async () => {
      this.assertOpen()
      const selectionChanged = Object.prototype.hasOwnProperty.call(patch, 'selectedAccountKey')
      // A settings-only save also retries syncing a preference that previously
      // stayed in the session file because its settings write failed.
      const effectivePatch = selectionChanged ? patch : {...patch, selectedAccountKey: this.preferredAccountKey()}
      const next = validateSettings(this.settings, effectivePatch)
      if (next.selectedAccountKey && !this.accounts.some(a => a.accountKey === next.selectedAccountKey)) throw new AutoClawError('账号已不存在，请重新扫描', 'INVALID_SETTINGS')
      if (!this.persist) throw new AutoClawError('当前配置未提供可保存的插件条目', 'CONFIG_READ_ONLY')
      const previousPreference = this.preferredAccountKey()
      const snapshot = this.snapshot()
      await this.persist(next)
      this.settings = next
      this.persistenceError = undefined
      this.sessionPreferredAccountKey = next.selectedAccountKey
      // Also retries an earlier failed session write and clears its warning.
      this.saveLoginAccounts()
      if (next.selectedAccountKey !== previousPreference) this.activeAccountKey = undefined
      this.onModelsChanged()
      // ConfigEditor may reload this fiber before its promise resolves.
      return this.controller.signal.aborted ? {...snapshot, settings:structuredClone(next)} : this.snapshot()
    })
    this.settingsQueue = operation
    return operation
  }

  async selectAccount(accountKey) {
    await this.scan()
    const signedIn = usableAccount(this.accounts.find(account => account.accountKey === accountKey), this.now())
    const saved = await this.saveSettings({selectedAccountKey: accountKey})
    if (this.controller.signal.aborted) {
      // ConfigEditor replaced the fiber: poll the new instance, never relabel the old wallet.
      const accounts = saved.accounts.map(account => ({...account, selected: account.accountKey === accountKey}))
      return {...saved, accounts, account: accounts.find(account => account.selected), signedIn, refreshing: true,
        wallet: undefined, walletError: undefined, walletStale: false, walletUpdatedAt: undefined,
        updatedAt: undefined, catalog: {source: 'fallback'}, models: []}
    }
    return this.refresh({force:false})
  }

  async modelEntries(signal) {
    await this.scan()
    this.assertOpen(signal)
    const account = this.selected()
    if (!account || !usableAccount(account, this.now())) return []
    const key = account.accountKey
    const catalog = this.catalogFor(account)
    const due = (!catalog.updatedAt || this.now()-catalog.updatedAt>300000) && (!this.catalogAttempts.has(key) || this.now()-this.catalogAttempts.get(key)>15000)
    // A manual refresh already owns the latest generation; background discovery joins it.
    if (due && !this.catalogTasks.has(key) && !this.refreshTasks.has(key)) {
      this.startCatalogFetch(account, {signal: this.controller.signal})
    }
    const pending = this.refreshTasks.get(key) ?? this.catalogTasks.get(key)
    if (pending) await waitFor(pending,signal)
    this.assertOpen(signal)
    const selected = this.selected()
    return selected && usableAccount(selected, this.now()) ? this.publicModels(selected) : []
  }

  recordFailure(error, account, model) {
    const code = String(error.code ?? 'SERVER')
    const message = this.safe(error)
    this.lastFailure = {code, message, model, at: this.now(), diagnostics: error.diagnostics, ...(error.cause !== undefined ? {cause: error.cause} : {}), status: error.failure?.status, requestId: error.failure?.requestId}
    const auth = code === 'AUTH'
    // 810001/busy is model-scoped; never call it depleted credit.
    if (auth || code === 'RATE_LIMIT') {
      this.failures.set(`${account.accountKey}:${auth ? '*' : model}`, {until: this.now() + (auth ? 60000 : 15000), message})
    }
  }

  async captureCall(model, signal) {
    await this.scan()
    this.assertOpen(signal)
    const selected = this.selected()
    const entries = await this.modelEntries(signal)
    this.assertOpen(signal)
    const settings = structuredClone(this.settings)
    const listed = entries.find(item => item.id === model)
    if (listed && !listed.enabled || !listed && settings.disabledModels.includes(model)) {
      throw new AutoClawError('此模型已在 AutoClaw 连接卡中关闭。', 'UNKNOWN_MODEL')
    }
    // The directory is advisory in DSH. Unknown entries retain identity but do not claim capabilities.
    const entry = listed ?? {id:model, name:model, enabled:true, imageEnabled:false, supportsImage:false}

    const candidates = this.candidates(model)
    if (selected && usableAccount(selected, this.now()) && !this.cooldown(selected.accountKey, model)) {
      candidates.sort((a, b) => Number(b === selected) - Number(a === selected))
    }
    if (!settings.autoFailover && (!selected || !candidates.includes(selected))) {
      throw new AutoClawError('所选账号暂不可用，自动切换已关闭。', 'AUTH')
    }
    if (!candidates.length) throw new AutoClawError('没有可用的 AutoClaw 登录态；请重新扫描或在客户端重新登录。', 'AUTH')
    const pool = settings.autoFailover ? candidates : [selected]
    return Object.freeze({
      model,
      entry: structuredClone(entry),
      settings,
      catalogRevision: this.catalogRevision,
      accounts: pool.map(account => Object.freeze({
        accountKey: account.accountKey,
        token: account.inferenceToken ?? account.token
      }))
    })
  }

  async *stream(request, messages, prepared = undefined) {
    const snapshot = prepared ?? await this.captureCall(request.model, request.signal)
    yield* this.streamPrepared(request, messages, snapshot)
  }

  async *streamPrepared(request, messages, snapshot) {
    this.assertOpen(request.signal)
    if (request.model !== snapshot.model) throw new AutoClawError('prepareCall 的模型与 dispatch 模型不一致。', 'UNKNOWN_MODEL')
    const entry = snapshot.entry
    const settings = snapshot.settings
    const hasImage = (request.messages ?? []).some(message => (Array.isArray(message.content) ? message.content : []).some(block => block?.type === 'image' && !block.offloaded))
    if (hasImage && !entry.imageEnabled) throw new AutoClawError('所选模型未启用图片输入，请在 AutoClaw 连接卡开启或选择支持图片的模型。', 'UNSUPPORTED_CONTENT')
    if (!entry.imageEnabled && messages.some(message => Array.isArray(message.content) && message.content.some(block => block.type === 'image_url'))) {
      throw new AutoClawError('所选模型未启用图片输入。', 'UNSUPPORTED_CONTENT')
    }

    const pool = snapshot.accounts
    let previous
    for (const account of pool) {
      let emitted = false
      try {
        if (previous) this.lastFailover = {from: previous.accountKey, to: account.accountKey, model: request.model, reason: previous.reason, at: this.now()}
        for await (const chunk of this.chat({
          token: account.token,
          model: request.model,
          messages,
          signal: this.signal(request.signal),
          maxTokens: request.maxTokens,
          tools: request.tools,
          temperature: request.temperature,
          stop: request.stop,
          reasoningEffort: request.reasoningEffort,
          sessionId: request.sessionId,
          attempts: 1,
          timeoutMs: 300000,
          onDiagnostics: diagnostics => { this.lastStreamDiagnostics = diagnostics }
        })) {
          emitted = true
          yield chunk
        }
        if (this.activeAccountKey !== account.accountKey) {
          this.activeAccountKey = account.accountKey
          this.onModelsChanged()
        }
        return
      } catch (error) {
        if (request.signal?.aborted || this.controller.signal.aborted) throw error
        const failure = normalizeFailure(error, {secrets: [...this.secrets(), ...pool.map(item => item.token)]})
        this.recordFailure(failure, account, request.model)
        if (emitted || !settings.autoFailover || !['AUTH', 'RATE_LIMIT'].includes(failure.code) || account === pool.at(-1)) {
          throw failure
        }
        previous = {accountKey: account.accountKey, reason: this.safe(failure)}
      }
    }
  }

  async test(model, signal) {
    if (this.testing) throw new AutoClawError('已有模型测试正在运行', 'TEST_BUSY')
    this.testing = true
    const started = this.now()
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(new DOMException('模型测试超时', 'TimeoutError')), 45000)
    const chunks = []
    try {
      const combined = this.signal(signal ? AbortSignal.any([signal,controller.signal]) : controller.signal)
      const entries = await this.modelEntries(combined)
      if (!entries.some(m=>m.id===model && m.enabled)) throw new AutoClawError('请选择已启用且在当前目录中的模型','INVALID_MODEL')
      const request = {model,tools:[],maxTokens:64,signal:combined}
      const account = this.selected()
      if (!usableAccount(account,this.now())) throw new AutoClawError('所选账号未就绪','AUTH')
      for await (const chunk of this.chat({token:account.inferenceToken ?? account.token,...request,messages:[{role:'user',content:'只回复两个字：你好'}],attempts:1,timeoutMs:45000})) {
        if(chunk.type==='text-delta')chunks.push(chunk.text)
        if(chunk.type==='finish' && ['error','aborted'].includes(chunk.reason?.kind))throw new AutoClawError(chunk.reason.failure?.message??'测试失败',chunk.reason.failure?.code)
      }
      if(!chunks.join('').trim())throw new AutoClawError('模型未返回可见文本','EMPTY_RESPONSE')
      return {ok:true,model,reply:chunks.join('').slice(0,2000),latencyMs:this.now()-started,testedAt:this.now()}
    } catch(error) {
      if(error.code==='INVALID_MODEL')throw error
      return {ok:false,model,error:this.safe(error),code:error.code??(controller.signal.aborted?'TIMEOUT':'SERVER'),latencyMs:this.now()-started,testedAt:this.now()}
    } finally {clearTimeout(timer);this.testing=false}
  }

  async action(action, args = {}, signal) {
    this.assertOpen(signal)
    if (action === 'status') return this.status()
    if (action === 'refresh') return this.refresh({signal})
    if (action === 'select') return this.selectAccount(args.accountKey)
    if (action === 'settings') {await this.scan(); return this.saveSettings(args.settings ?? args)}
    if (action === 'test') return this.test(args.model, signal)
    if (action === 'login/config') return login.fetchCaptchaConfig({signal})
    if (action === 'login/send-code') return login.sendLoginCode({phone:args.phone, captcha:args.captcha, signal})
    if (action === 'login/code') return this.signInWithCode(args, signal)
    if (action === 'login/oauth-url') return login.requestOAuthUrl({navigateUri:args.navigateUri, captcha:args.captcha, signal})
    if (action === 'login/oauth') return this.signInWithOAuth(args, signal)
    if (action === 'login/logout') return this.persistPreferredSelection(this.signOut(args.accountKey))
    if (action === 'checkin') return this.checkin(args, signal)
    throw new AutoClawError(`未知动作: ${action}`, 'INVALID_ACTION')
  }

  /** Check in one account (or all usable accounts when accountKey is omitted). */
  async checkin(args = {}, signal) {
    this.assertOpen(signal)
    await this.scan()
    const now = this.now()
    const key = typeof args.accountKey === 'string' && args.accountKey.trim() ? args.accountKey.trim() : ''
    const targets = key
      ? this.accounts.filter(a => a.accountKey === key && usableAccount(a, now))
      : this.accounts.filter(a => usableAccount(a, now))
    if (key && targets.length === 0) throw new AutoClawError('该账号不可用或已过期，无法签到', 'INVALID_ACCOUNT')
    for (const account of targets) {
      await this.checkinOne(account, { signal, force: args.force === true })
    }
    return this.snapshot()
  }

  async checkinOne(account, { signal, force = false } = {}) {
    const key = account.accountKey
    const today = checkinBizDate(this.now())
    const existing = this.checkinStates.get(key)
    if (!force && existing && existing.bizDate === today && existing.status === 'claimed') {
      return existing
    }
    if (this.checkinTasks.has(key)) return this.checkinTasks.get(key)
    const token = account.businessToken ?? account.token
    const run = (async () => {
      try {
        const card = await this.fetchCheckinCard(token, { signal: this.signal(signal) })
        if (!card || !card.cardVisible) {
          const state = { bizDate: card?.bizDate ?? today, status: 'not_eligible', claimedAmount: 0, claimableAmount: 0, streakDays: 0, checkedAt: this.now() }
          this.checkinStates.set(key, state)
          return state
        }
        if (card.todayCheckedIn || card.claimStatus === 'claimed') {
          const state = {
            bizDate: card.bizDate ?? today,
            status: 'claimed',
            claimedAmount: card.claimedAmount || card.claimableAmount || 0,
            claimableAmount: 0,
            streakDays: card.streakDays,
            checkedAt: this.now(),
          }
          this.checkinStates.set(key, state)
          return state
        }
        const claimed = await this.claimCheckin(token, { signal: this.signal(signal) })
        if (!claimed.ok) {
          const state = {
            bizDate: card.bizDate ?? today,
            status: claimed.failure === 'not_eligible' ? 'not_eligible' : 'error',
            claimedAmount: 0,
            claimableAmount: card.claimableAmount,
            streakDays: card.streakDays,
            checkedAt: this.now(),
            error: this.safe(claimed.message),
          }
          this.checkinStates.set(key, state)
          return state
        }
        this.wallets.invalidate(token)
        const amount = claimed.claimedAmount || card.claimableAmount || 0
        const state = {
          bizDate: claimed.bizDate ?? card.bizDate ?? today,
          status: 'claimed',
          claimedAmount: amount,
          claimableAmount: 0,
          streakDays: claimed.outcome === 'claimed' ? card.streakDays + 1 : card.streakDays,
          checkedAt: this.now(),
        }
        this.checkinStates.set(key, state)
        return state
      } catch (error) {
        if (this.controller.signal.aborted) throw error
        const state = {
          bizDate: today,
          status: 'error',
          claimedAmount: 0,
          claimableAmount: 0,
          streakDays: 0,
          checkedAt: this.now(),
          error: this.safe(error),
        }
        this.checkinStates.set(key, state)
        return state
      }
    })().finally(() => {
      if (this.checkinTasks.get(key) === run) this.checkinTasks.delete(key)
    })
    this.checkinTasks.set(key, run)
    return run
  }

  /** Best-effort background auto check-in sweep for all usable accounts. */
  async autoCheckinSweep() {
    if (this.controller.signal.aborted || !this.settings.autoCheckin) return null
    try {
      return await this.checkin({ force: false })
    } catch {
      return null
    }
  }
  /**
   * Sign in with an SMS code and adopt the result as a local account.
   *
   * The credential is saved only to the plugin-owned session file (user-only
   * permissions where the platform supports them), never into the AutoClaw
   * client's own files. Those belong to the desktop app, and rewriting them
   * would corrupt the user's real session on the next client update.
   */
  async signInWithCode(args, signal) {
    const credential = await login.loginWithCode({phone:args.phone, code:args.code, signal})
    return this.persistPreferredSelection(this.adoptCredential(credential, 'sms'))
  }

  async signInWithOAuth(args, signal) {
    const credential = await login.exchangeOAuthCode({code:args.code, state:args.state, navigateUri:args.navigateUri, signal})
    return this.persistPreferredSelection(this.adoptCredential(credential, 'wechat'))
  }

  /**
   * Save the preferred account to DSH settings without turning a successful
   * sign-in into a failed one when the host settings editor is read-only or
   * the fiber reloads. The session file already holds the same preference.
   */
  async persistPreferredSelection(snapshot) {
    if (typeof this.persist !== 'function' || this.controller.signal.aborted) return snapshot
    try {
      return await this.saveSettings({selectedAccountKey: this.preferredAccountKey()})
    } catch (error) {
      if (this.controller.signal.aborted) return snapshot
      this.persistenceError = this.safe(error)
      return this.snapshot()
    }
  }

  /** Merge a freshly obtained credential into the account pool and make it active. */
  adoptCredential(credential, method) {
    const accountKey = credential.accountId ?? credential.phone ?? `session-${Date.now()}`
    const entry = {
      accountKey,
      accountId: credential.accountId,
      phone: credential.phone,
      label: credential.phone ? maskPhone(credential.phone) : undefined,
      token: credential.token,
      businessToken: credential.token,
      inferenceToken: credential.token,
      refreshToken: credential.refreshToken,
      deviceId: credential.deviceId,
      expiresAt: credential.expiresAt ?? decodeJwtExpMs(credential.token),
      hasCredential: true,
      active: true,
      source: 'login',
      loginMethod: method
    }
    const others = this.accounts.filter(account => account.accountKey !== accountKey).map(account => ({...account, active: false}))
    this.loginAccounts.set(accountKey, entry)
    this.loginRefreshBlocked.delete(accountKey)
    this.sessionPreferredAccountKey = accountKey
    this.saveLoginAccounts()
    this.replaceAccounts([entry, ...others])
    this.activeAccountKey = accountKey
    this.scannedAt = this.now()
    this.forgetAccountCatalog(accountKey)
    if (this.settings.autoCheckin) void this.checkinOne(entry, { force: false }).catch(() => {})
    return this.snapshot()
  }

  /** Drop a signed-in session from the pool without touching the desktop app's files. */
  signOut(accountKey) {
    const key = typeof accountKey === 'string' && accountKey !== '' ? accountKey : this.activeAccountKey
    if (key === undefined || !this.loginAccounts.has(key)) return this.snapshot()
    this.loginAccounts.delete(key)
    this.loginRefreshBlocked.delete(key)
    if (this.sessionPreferredAccountKey === key) this.sessionPreferredAccountKey = ''
    this.saveLoginAccounts()
    this.accounts = this.accounts.filter(account => account.accountKey !== key)
    this.forgetAccountCatalog(key)
    if (this.activeAccountKey === key) this.activeAccountKey = undefined
    this.onModelsChanged()
    return this.snapshot()
  }

  dispose() {
    this.controller.abort()
    this.loginRefreshTasks.clear()
    this.loginRefreshBlocked.clear()
    this.wallets.clear()
    this.catalogs.clear()
    this.catalogGenerations.clear()
    this.catalogAttempts.clear()
    this.refreshedAt.clear()
    this.refreshTasks.clear()
    this.catalogTasks.clear()
    this.walletErrors?.clear()
    this.hydrating.clear()
    this.checkinStates.clear()
    this.checkinTasks.clear()
    this.accounts = []
  }
}

function waitFor(task,signal) {
  if(!signal)return task
  signal.throwIfAborted()
  return new Promise((resolve,reject)=>{
    const abort=()=>{cleanup();reject(signal.reason)}
    const cleanup=()=>signal.removeEventListener('abort',abort)
    signal.addEventListener('abort',abort,{once:true})
    task.then(value=>{cleanup();resolve(value)},error=>{cleanup();reject(error)})
  })
}
