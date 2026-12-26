import { randomUUID } from 'node:crypto'
import { API_BASE } from './product.js'
import { apiBase } from './endpoint.js'
import { buildHeaders } from './headers.js'

export const CHECKIN_CARD_PATH = '/asset-operation/api/v2/checkin/card'
export const CHECKIN_CLAIM_PATH = '/asset-operation/api/v2/checkin/claim'

export const CHECKIN_CODES = Object.freeze({
  unauthenticated: 410000,
  notEligible: 650301,
  processing: 650302,
  identityUnavailable: 650303,
  alreadyClaimed: 650304,
})

function failureForCode(code) {
  switch (code) {
    case CHECKIN_CODES.notEligible: return 'not_eligible'
    case CHECKIN_CODES.processing: return 'processing'
    case CHECKIN_CODES.identityUnavailable: return 'identity_unavailable'
    case CHECKIN_CODES.alreadyClaimed: return 'already_claimed'
    case CHECKIN_CODES.unauthenticated: return 'unauthenticated'
    default: return 'unavailable'
  }
}

export function checkinFailureMessage(failure, rawMessage) {
  if (typeof rawMessage === 'string' && rawMessage.trim()) return rawMessage.trim()
  switch (failure) {
    case 'unauthenticated': return '登录已失效，请重新登录 AutoClaw 账号。'
    case 'not_eligible': return '当前账号暂不符合签到条件。'
    case 'processing': return '签到处理中，请稍后重试。'
    case 'identity_unavailable': return '身份校验暂不可用，请稍后重试。'
    case 'already_claimed': return '今日已签到。'
    default: return '签到服务暂不可用，请稍后重试。'
  }
}

/** Today's date in Asia/Shanghai (UTC+8), matching AutoClaw's `biz_date`. */
export function checkinBizDate(nowMs = Date.now()) {
  const shifted = new Date(nowMs + 8 * 3600_000)
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const d = String(shifted.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseCheckinCard(raw) {
  if (!raw || typeof raw !== 'object') return null
  const bizDate = typeof raw.biz_date === 'string' && raw.biz_date.trim() ? raw.biz_date.trim() : undefined
  const cardVisible = raw.card_visible === true
  const claimStatus = raw.claim_status === 'claimed' || raw.claim_status === 'processing' ? raw.claim_status : 'unclaimed'
  const claimableAmount = Number.isFinite(raw.total_claimable_amount) ? raw.total_claimable_amount : 0
  const claimedAmount = Number.isFinite(raw.claimed_amount) ? raw.claimed_amount : 0
  const daily = raw.daily && typeof raw.daily === 'object' ? raw.daily : {}
  const streak = daily.streak && typeof daily.streak === 'object' ? daily.streak : {}
  const streakDays = Number.isFinite(streak.current_streak_days) ? streak.current_streak_days : 0
  const todayCheckedIn = streak.today_checked_in === true || claimStatus === 'claimed'
  const vipBenefit = raw.vip_benefit && typeof raw.vip_benefit.text === 'string' && raw.vip_benefit.text.trim()
    ? raw.vip_benefit.text.trim()
    : undefined
  return {
    bizDate,
    cardVisible,
    claimStatus: todayCheckedIn ? 'claimed' : claimStatus,
    claimableAmount,
    claimedAmount,
    streakDays,
    todayCheckedIn,
    ...(vipBenefit ? { vipBenefit } : {}),
  }
}

/** Read today's check-in card (read-only). */
export async function fetchCheckinCard(token, { signal, fetcher = globalThis.fetch, timeoutMs = 15000 } = {}) {
  const res = await fetcher(apiBase(API_BASE) + CHECKIN_CARD_PATH, {
    method: 'GET',
    headers: { ...buildHeaders({ token, kind: 'business' }), 'X-Request-ID': randomUUID() },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`签到状态接口 HTTP ${res.status}: ${text.slice(0, 160)}`)
  let payload
  try { payload = JSON.parse(text) } catch { throw new Error('签到状态接口返回的不是 JSON。') }
  if (payload?.code !== 0) {
    const failure = failureForCode(payload?.code)
    throw Object.assign(new Error(checkinFailureMessage(failure, payload?.msg)), { failure, upstreamCode: payload?.code })
  }
  return parseCheckinCard(payload.data)
}

/** Claim today's check-in credits. Code 650304 (already_claimed) is idempotent success. */
export async function claimCheckin(token, { idempotencyKey, signal, fetcher = globalThis.fetch, timeoutMs = 15000 } = {}) {
  const requestId = randomUUID()
  const clientRequestId = typeof idempotencyKey === 'string' && idempotencyKey.trim() ? idempotencyKey.trim() : randomUUID()
  const res = await fetcher(apiBase(API_BASE) + CHECKIN_CLAIM_PATH, {
    method: 'POST',
    headers: { ...buildHeaders({ token, kind: 'business' }), 'X-Request-ID': requestId },
    body: JSON.stringify({ client_request_id: clientRequestId }),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
  })
  const text = await res.text()
  if (!res.ok) {
    return { ok: false, failure: 'unavailable', message: `签到接口 HTTP ${res.status}: ${text.slice(0, 160)}` }
  }
  let payload
  try { payload = JSON.parse(text) } catch {
    return { ok: false, failure: 'unavailable', message: '签到接口返回的不是 JSON。' }
  }
  if (!payload || typeof payload.code !== 'number') {
    return { ok: false, failure: 'unavailable', message: '签到响应格式异常。' }
  }
  if (payload.code === CHECKIN_CODES.alreadyClaimed) {
    return { ok: true, outcome: 'already_claimed', claimedAmount: 0, message: checkinFailureMessage('already_claimed') }
  }
  if (payload.code !== 0) {
    const failure = failureForCode(payload.code)
    return { ok: false, failure, message: checkinFailureMessage(failure, payload.msg) }
  }
  const data = payload.data && typeof payload.data === 'object' ? payload.data : {}
  const items = Array.isArray(data.items) ? data.items : []
  const replayed = items.length > 0 && items.every(item => item && item.replayed === true)
  const claimedAmount = Number.isFinite(data.claimed_amount) ? data.claimed_amount : 0
  return {
    ok: true,
    outcome: replayed ? 'already_claimed' : 'claimed',
    bizDate: typeof data.biz_date === 'string' ? data.biz_date : undefined,
    claimedAmount,
  }
}
