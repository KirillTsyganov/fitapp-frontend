import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createWakeLock } from '../wakeLock.js'

function setup() {
  const doc = new EventTarget()
  doc.visibilityState = 'visible'
  const locks = []
  const nav = {
    wakeLock: {
      request: async () => {
        const lock = { released: false, release: async () => { lock.released = true } }
        locks.push(lock)
        return lock
      },
    },
  }
  return { doc, nav, locks }
}
const settle = () => new Promise((resolve) => setImmediate(resolve))

test('holds the lock while enabled and requests it again after the page was hidden', async () => {
  const { doc, nav, locks } = setup()
  const lock = createWakeLock(nav, doc)
  await lock.enable()
  assert.equal(locks.length, 1)
  locks[0].released = true // the browser releases it when hidden
  doc.dispatchEvent(new Event('visibilitychange'))
  await settle()
  assert.equal(locks.length, 2)
  await lock.disable()
  assert.equal(locks[1].released, true)
  doc.dispatchEvent(new Event('visibilitychange'))
  await settle()
  assert.equal(locks.length, 2)
})

test('releases a lock granted after it was disabled', async () => {
  const { doc, nav, locks } = setup()
  const lock = createWakeLock(nav, doc)
  const enabling = lock.enable()
  lock.disable()
  await enabling
  assert.equal(locks[0].released, true)
})

test('is harmless when unsupported or refused', async () => {
  const { doc } = setup()
  await createWakeLock({}, doc).enable()
  const refused = createWakeLock({ wakeLock: { request: async () => { throw new Error('NotAllowed') } } }, doc)
  await refused.enable()
  await refused.disable()
})
