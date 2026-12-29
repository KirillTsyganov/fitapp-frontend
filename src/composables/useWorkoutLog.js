import { authFetch } from './useAuth.js'

// Workouts wait here until the server has them, so a gym without signal does not lose any.
const QUEUE_KEY = 'quokka_pending_workouts'
const MAX_PENDING = 50
let sending = null
const storedIds = new Set()

function readQueue() {
  try {
    const queue = JSON.parse(localStorage.getItem(QUEUE_KEY))
    return Array.isArray(queue) ? queue : []
  } catch {
    return []
  }
}

function writeQueue(queue) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue.slice(-MAX_PENDING)))
  } catch {
    // Storage full or blocked
  }
}

async function sendAll() {
  for (const workout of readQueue()) {
    let res
    try {
      res = await authFetch('/api/workouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(workout),
      })
    } catch {
      return // offline
    }
    // Keep it for later unless it was stored or can never be accepted (e.g. its flow was deleted).
    if (!res.ok && ![404, 422].includes(res.status)) return
    if (res.ok) storedIds.add(workout.client_id)
    writeQueue(readQueue().filter((item) => item.client_id !== workout.client_id))
  }
}

export function syncWorkouts() {
  sending ??= sendAll().finally(() => { sending = null })
  return sending
}

// Resolves to 'saved', 'pending' (only on this device for now) or 'failed' (the server will never accept it).
export async function recordWorkout({ flowId, elapsedSeconds, setsCompleted }) {
  const workout = {
    client_id: crypto.randomUUID(),
    flow_id: Number(flowId),
    elapsed_seconds: Math.max(1, Math.round(elapsedSeconds)),
    sets_completed: setsCompleted,
  }
  writeQueue([...readQueue(), workout])
  await sending // an earlier run may have read the queue before this workout was added
  await syncWorkouts()
  if (storedIds.has(workout.client_id)) return 'saved'
  return readQueue().some((item) => item.client_id === workout.client_id) ? 'pending' : 'failed'
}
