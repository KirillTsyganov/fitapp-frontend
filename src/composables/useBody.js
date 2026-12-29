import { ref } from 'vue'
import { authFetch } from './useAuth.js'

async function request(path, options, fallback) {
  let res
  try {
    res = await authFetch(path, options)
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.')
  }
  if (res.ok) return res.status === 204 ? null : res.json()
  const body = await res.json().catch(() => null)
  throw new Error(typeof body?.error === 'string' ? body.error : fallback)
}

export function useBody() {
  const body = ref(null)

  async function load() {
    body.value = await request('/api/body', {}, 'Could not load your training.')
  }

  async function logActivity(activity) {
    await request('/api/activities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(activity),
    }, 'Could not save this. Check the details and try again.')
  }

  async function deleteWorkout(id) {
    await request(`/api/workouts/${id}`, { method: 'DELETE' }, 'Could not delete this entry.')
  }

  return { body, load, logActivity, deleteWorkout }
}
