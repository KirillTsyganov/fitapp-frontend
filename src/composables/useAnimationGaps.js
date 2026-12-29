import { authFetch } from './useAuth.js'
import { getWorkoutPose } from '@/utils/poseLookup.js'

const reported = new Set()

// Tells the backend which exercises have no illustration, so the missing ones can be drawn.
// It runs in the background: a failure is never shown and is retried the next time the flow is opened.
export async function reportAnimationGaps(flow) {
  if (reported.has(flow.id)) return
  const exercises = (flow.routine_data?.blocks ?? []).flatMap((block, blockIndex) =>
    block.exercises.flatMap((ex, index) =>
      getWorkoutPose(ex.animation_slug, ex.name, ex.notes) ? [] : [`${blockIndex}:${index}`]))
  if (!exercises.length) return
  reported.add(flow.id)
  try {
    const res = await authFetch('/api/animation-gaps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ flow_id: flow.id, exercises }),
    })
    if (!res.ok) reported.delete(flow.id)
  } catch {
    reported.delete(flow.id)
  }
}
