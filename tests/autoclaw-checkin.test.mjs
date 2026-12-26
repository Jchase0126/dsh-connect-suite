import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import { AutoClawRuntime, createApiHandler } from '../vendor/autoclaw/index.js'
import {
  CHECKIN_CARD_PATH,
  CHECKIN_CLAIM_PATH,
  CHECKIN_CODES,
  claimCheckin,
  fetchCheckinCard,
  parseCheckinCard,
} from '../vendor/autoclaw/src/checkin.js'

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json' },
})

test('parseCheckinCard & fetchCheckinCard parse official AutoClaw v2 card shape', async () => {
  const seen = []
  const fetcher = async (url, init) => {
    seen.push({ url: String(url), init })
    return jsonResponse({
      code: 0,
      msg: 'success',
      data: {
        biz_date: '2026-12-26',
        card_visible: true,
        claim_status: 'unclaimed',
        claimed_amount: 0,
        total_claimable_amount: 600,
        daily: {
          amount: 600,
          streak: { current_streak_days: 1, today_checked_in: false },
        },
        vip_benefit: { text: '会员专享：每日签到 600 积分' },
      },
    })
  }
  const card = await fetchCheckinCard('tok-1', { fetcher })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].url.endsWith(CHECKIN_CARD_PATH), true)
  assert.equal(seen[0].init.method, 'GET')
  assert.ok(seen[0].init.headers['X-Request-ID'])
  assert.equal(card.bizDate, '2026-12-26')
  assert.equal(card.cardVisible, true)
  assert.equal(card.claimStatus, 'unclaimed')
  assert.equal(card.claimableAmount, 600)
  assert.equal(card.streakDays, 1)
  assert.equal(card.todayCheckedIn, false)
  assert.equal(parseCheckinCard(null), null)
})

test('claimCheckin sends client_request_id and treats 650304 as idempotent success', async () => {
  const seen = []
  const okResult = await claimCheckin('tok-1', {
    idempotencyKey: 'req-fixed-1',
    fetcher: async (url, init) => {
      seen.push({ url: String(url), init })
      return jsonResponse({ code: 0, data: { result: 'success', biz_date: '2026-12-26', claimed_amount: 600, items: [] } })
    },
  })
  assert.equal(seen[0].url.endsWith(CHECKIN_CLAIM_PATH), true)
  assert.equal(seen[0].init.method, 'POST')
  assert.deepEqual(JSON.parse(seen[0].init.body), { client_request_id: 'req-fixed-1' })
  assert.deepEqual(okResult, { ok: true, outcome: 'claimed', bizDate: '2026-12-26', claimedAmount: 600 })

  const dup = await claimCheckin('tok-1', {
    fetcher: async () => jsonResponse({ code: CHECKIN_CODES.alreadyClaimed, msg: 'already claimed' }),
  })
  assert.equal(dup.ok, true)
  assert.equal(dup.outcome, 'already_claimed')

  const notEligible = await claimCheckin('tok-1', {
    fetcher: async () => jsonResponse({ code: CHECKIN_CODES.notEligible, msg: 'not eligible' }),
  })
  assert.equal(notEligible.ok, false)
  assert.equal(notEligible.failure, 'not_eligible')
})

test('AutoClawRuntime auto-checks in all usable accounts, skips already-claimed today, and respects autoCheckin=false', async () => {
  const nowMs = Date.UTC(2026, 11, 26, 3, 0, 0) // 2026-12-26 11:00 UTC+8
  const future = nowMs + 3_600_000
  const cardCalls = []
  const claimCalls = []
  const runtime = new AutoClawRuntime({
    now: () => nowMs,
    scanner: async () => [
      { accountKey: 'acct-1', label: 'A1', token: 'tok-1', businessToken: 'tok-1', inferenceToken: 'tok-1', expiresAt: future, hasCredential: true, active: true },
      { accountKey: 'acct-2', label: 'A2', token: 'tok-2', businessToken: 'tok-2', inferenceToken: 'tok-2', expiresAt: future, hasCredential: true, active: false },
    ],
    localCatalog: () => [],
    fetchCheckinCard: async token => {
      cardCalls.push(token)
      if (token === 'tok-1') return { bizDate: '2026-12-26', cardVisible: true, claimStatus: 'unclaimed', claimableAmount: 600, claimedAmount: 0, streakDays: 1, todayCheckedIn: false }
      return { bizDate: '2026-12-26', cardVisible: true, claimStatus: 'claimed', claimableAmount: 0, claimedAmount: 600, streakDays: 3, todayCheckedIn: true }
    },
    claimCheckin: async token => {
      claimCalls.push(token)
      return { ok: true, outcome: 'claimed', bizDate: '2026-12-26', claimedAmount: 600 }
    },
  })

  const snap = await runtime.autoCheckinSweep()
  assert.deepEqual(cardCalls, ['tok-1', 'tok-2'])
  assert.deepEqual(claimCalls, ['tok-1'])
  const a1 = snap.accounts.find(a => a.accountKey === 'acct-1')
  const a2 = snap.accounts.find(a => a.accountKey === 'acct-2')
  assert.equal(a1.checkin.status, 'claimed')
  assert.equal(a1.checkin.claimedAmount, 600)
  assert.equal(a1.checkin.streakDays, 2)
  assert.equal(a2.checkin.status, 'claimed')
  assert.equal(a2.checkin.streakDays, 3)

  // Second sweep on the same day skips already-claimed accounts.
  await runtime.autoCheckinSweep()
  assert.equal(cardCalls.length, 2)
  assert.equal(claimCalls.length, 1)

  // When autoCheckin is disabled, autoCheckinSweep does nothing.
  runtime.settings.autoCheckin = false
  runtime.checkinStates.clear()
  assert.equal(await runtime.autoCheckinSweep(), null)
  assert.equal(cardCalls.length, 2)
  runtime.dispose()
})

test('POST /api/autoclaw/checkin route dispatches to runtime.action("checkin")', async () => {
  let seen
  const handler = createApiHandler({
    async action(action, body) { seen = { action, body }; return { ok: true, action } },
    safe: e => String(e),
  })
  const req = Readable.from([JSON.stringify({ accountKey: 'acct-1' })])
  req.url = '/api/autoclaw/checkin'
  req.method = 'POST'
  req.headers = { 'content-type': 'application/json' }
  const res = new EventEmitter()
  res.writeHead = (status, headers) => { res.status = status; res.headers = headers }
  res.end = text => { res.text = text; res.writableEnded = true }
  await handler(req, res)
  assert.equal(res.status, 200)
  assert.deepEqual(seen, { action: 'checkin', body: { accountKey: 'acct-1' } })
})
