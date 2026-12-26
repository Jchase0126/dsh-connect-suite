import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import { apply } from '../vendor/autoclaw/index.js'

async function request(handler, path, method = 'GET') {
  const req = Readable.from([])
  req.url = `/api/autoclaw/${path}`
  req.method = method
  req.headers = {}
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
