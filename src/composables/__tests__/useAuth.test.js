import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkAuthStatus, setToken, useAuth } from '../useAuth.js'

function deferred() {
  let resolve
  const promise = new Promise((done) => { resolve = done })
  return { promise, resolve }
}
const ok = (name) => new Response(JSON.stringify({ id: 1, name }), { status: 200 })

test('authentication shares requests, retries failures, and ignores stale responses', async () => {
  const oldFetch = globalThis.fetch
  const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const storage = new Map()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  } })
  try {
    let calls = 0
    const first = deferred()
    globalThis.fetch = () => { calls++; return first.promise }
    setToken('first')
    const a = checkAuthStatus()
    const b = checkAuthStatus()
    assert.equal(calls, 1, 'concurrent checks share one request')
    first.resolve(ok('First'))
    assert.deepEqual(await Promise.all([a, b]), [true, true])
    assert.equal(await checkAuthStatus(), true)
    assert.equal(calls, 1, 'a successful check is cached')

    const old = deferred()
    const fresh = deferred()
    globalThis.fetch = (_url, options) => options.headers.get('Authorization') === 'Bearer old' ? old.promise : fresh.promise
    setToken('old')
    const oldCheck = checkAuthStatus()
    setToken('new')
    const newCheck = checkAuthStatus()
    fresh.resolve(ok('New'))
    assert.equal(await newCheck, true)
    old.resolve(new Response(null, { status: 401 }))
    assert.equal(await oldCheck, true)
    assert.equal(useAuth().user.value.name, 'New')
    assert.equal(storage.get('pushlog_jwt'), 'new')

    const sameOld = deferred()
    const sameNew = deferred()
    let sameCalls = 0
    globalThis.fetch = () => (++sameCalls === 1 ? sameOld.promise : sameNew.promise)
    setToken('same')
    const staleSame = checkAuthStatus()
    setToken('same')
    const freshSame = checkAuthStatus()
    sameNew.resolve(ok('Same'))
    assert.equal(await freshSame, true)
    sameOld.resolve(new Response(null, { status: 401 }))
    assert.equal(await staleSame, true)
    assert.equal(storage.get('pushlog_jwt'), 'same')

    setToken('retry')
    globalThis.fetch = async () => new Response(null, { status: 503 })
    assert.equal(await checkAuthStatus(), false)
    assert.equal(storage.get('pushlog_jwt'), 'retry', 'server errors do not erase the token')
    globalThis.fetch = async () => ok('Retry')
    assert.equal(await checkAuthStatus(), true, 'transient failure can be retried')

    setToken('invalid')
    globalThis.fetch = async () => new Response(null, { status: 401 })
    assert.equal(await checkAuthStatus(), false)
    assert.equal(storage.has('pushlog_jwt'), false, 'invalid credentials are removed')
  } finally {
    globalThis.fetch = oldFetch
    if (storageDescriptor) Object.defineProperty(globalThis, 'localStorage', storageDescriptor)
    else delete globalThis.localStorage
  }
})
