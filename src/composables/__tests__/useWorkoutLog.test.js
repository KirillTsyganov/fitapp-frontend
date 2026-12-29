import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { recordWorkout, syncWorkouts } from '../useWorkoutLog.js'
import { authFetch, setSessionExpiredHandler } from '../useAuth.js'

const storage = new Map()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key),
} })
const pending = () => JSON.parse(storage.get('quokka_pending_workouts') ?? '[]')
const workout = { flowId: '7', elapsedSeconds: 61.4, setsCompleted: { '0:0': 2 } }

beforeEach(() => {
  storage.clear()
  storage.set('pushlog_jwt', 'token')
})

test('sends a workout and clears it', async () => {
  let body
  globalThis.fetch = async (url, options) => { body = JSON.parse(options.body); return new Response('{}', { status: 201 }) }
  assert.equal(await recordWorkout(workout), 'saved')
  assert.deepEqual({ ...body, client_id: 'x' }, { client_id: 'x', flow_id: 7, elapsed_seconds: 61, sets_completed: { '0:0': 2 } })
  assert.deepEqual(pending(), [])
})

test('keeps a workout offline and sends the same one later', async () => {
  globalThis.fetch = async () => { throw new TypeError('offline') }
  assert.equal(await recordWorkout(workout), 'pending')
  const [{ client_id: id }] = pending()
  let sent
  globalThis.fetch = async (_url, options) => { sent = JSON.parse(options.body).client_id; return new Response('{}', { status: 200 }) }
  await syncWorkouts()
  assert.equal(sent, id)
  assert.deepEqual(pending(), [])
})

test('drops workouts that can never be saved but keeps them on server errors', async () => {
  globalThis.fetch = async () => new Response('{}', { status: 500 })
  assert.equal(await recordWorkout(workout), 'pending')
  assert.equal(pending().length, 1)
  globalThis.fetch = async () => new Response('{}', { status: 404 })
  await syncWorkouts()
  assert.deepEqual(pending(), [])
  assert.equal(await recordWorkout(workout), 'failed')
})

test('a rejected token ends the session once and keeps the workout', async () => {
  let expired = 0
  setSessionExpiredHandler(() => { expired++ })
  globalThis.fetch = async () => new Response('{}', { status: 401 })
  assert.equal(await recordWorkout(workout), 'pending')
  assert.equal(expired, 1)
  assert.equal(storage.has('pushlog_jwt'), false)
  assert.equal(pending().length, 1)
  await authFetch('/api/coach/flows')
  assert.equal(expired, 1)
})
