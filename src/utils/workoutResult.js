// People often tap Skip as soon as they finish their reps, so a set counts once half its time has passed.
const DONE_FRACTION = 0.5

export function isSetDone(step, elapsed) {
  return step?.kind === 'work' && elapsed - step.startAt >= step.seconds * DONE_FRACTION
}

// Sets done per exercise ("block:index" in the coach's routine). `elapsed` is the position on the workout
// timeline; `skipped` holds the indexes of sets that were skipped too early to count.
export function completedSets(steps, elapsed, skipped = new Set()) {
  const result = {}
  steps.forEach((step, i) => {
    if (skipped.has(i) || !isSetDone(step, elapsed)) return
    const id = step.exercise.sourceId
    result[id] = (result[id] ?? 0) + 1
  })
  return result
}
