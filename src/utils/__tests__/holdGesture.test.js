import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHoldGesture } from '../holdGesture.js'

function setup() {
  let callback = null
  let holds = 0
  const gesture = createHoldGesture(() => holds++, {
    schedule: (fn) => { callback = fn; return 1 },
    cancel: () => { callback = null },
  })
  const event = (x = 0, y = 0, pointerId = 1) => ({ pointerId, clientX: x, clientY: y })
  return { gesture, event, fire: () => callback?.(), holds: () => holds }
}

test('short tap does not reveal actions', () => {
  const t = setup()
  t.gesture.start(t.event())
  assert.equal(t.gesture.end(t.event()), false)
  t.fire()
  assert.equal(t.holds(), 0)
})

test('holding reveals actions and consumes the following click', () => {
  const t = setup()
  t.gesture.start(t.event())
  t.fire()
  assert.equal(t.holds(), 1)
  assert.equal(t.gesture.end(t.event()), true)
})

test('scroll movement and pointer cancellation prevent a hold', () => {
  const t = setup()
  t.gesture.start(t.event())
  t.gesture.move(t.event(0, 20))
  t.fire()
  assert.equal(t.gesture.end(t.event(0, 20)), false)
  t.gesture.start(t.event())
  t.gesture.reset()
  t.fire()
  assert.equal(t.holds(), 0)
})

test('other pointer events cannot end the active gesture', () => {
  const t = setup()
  t.gesture.start(t.event())
  assert.equal(t.gesture.end(t.event(0, 0, 2)), false)
  t.fire()
  assert.equal(t.gesture.end(t.event()), true)
})
