import { buildTimeline, orderBlocks } from './flowSteps.js'

// IDs refer to positions in the immutable coach response, not the current order.
export function createFlowDraft(flow) {
  const blocks = flow?.routine_data?.blocks ?? []
  const originalOrder = blocks.map((block, bi) => block.exercises.map((_, ei) => `${bi}:${ei}`))
  const saved = flow?.customization
  return {
    blocks: (saved?.blocks ?? originalOrder).map((ids) => [...ids]),
    edits: JSON.parse(JSON.stringify(saved?.edits ?? {})),
  }
}

export function effectiveRoutine(flow, draft = flow && createFlowDraft(flow)) {
  if (!flow?.routine_data) return null
  const originals = flow.routine_data.blocks ?? []
  const blocks = originals.map((block, bi) => ({
    ...block,
    sourceBlockIndex: bi,
    exercises: (draft?.blocks?.[bi] ?? []).map((id) => {
      const [sourceBlock, sourceExercise] = id.split(':').map(Number)
      const original = originals[sourceBlock]?.exercises?.[sourceExercise]
      if (!original) return null
      const edits = draft?.edits?.[id] ?? {}
      return { ...original, ...edits, sourceId: id, original, originalBlockName: originals[sourceBlock].block_name }
    }).filter(Boolean),
  }))
  return { ...flow.routine_data, blocks }
}

export function isCoachOrder(flow, draft = flow && createFlowDraft(flow)) {
  if (!flow || !draft) return true
  const original = createFlowDraft({ ...flow, customization: null })
  return JSON.stringify(draft.blocks) === JSON.stringify(original.blocks)
}

export function resetFlowOrder(flow, draft) {
  return { blocks: createFlowDraft({ ...flow, customization: null }).blocks, edits: { ...draft.edits } }
}

export function isCoachPlan(flow, draft = flow && createFlowDraft(flow)) {
  if (!flow || !draft) return true
  return isCoachOrder(flow, draft) && Object.values(draft.edits).every((edit) => Object.keys(edit).length === 0)
}

export function flowDisplayMinutes(flow) {
  if (!flow?.customization || isCoachPlan(flow)) return flow?.duration_minutes ?? 0
  return Math.max(1, Math.ceil(buildTimeline(effectiveRoutine(flow)?.blocks).totalSeconds / 60))
}

// Move to a displayed position while retaining each section's fixed number of slots.
export function moveFlowExercise(flow, draft, sourceId, targetId) {
  const positions = orderBlocks(effectiveRoutine(flow, draft)?.blocks).flatMap((block) =>
    block.exercises.map((exercise, index) => ({ block: block.sourceBlockIndex, index, id: exercise.sourceId })),
  )
  const from = positions.findIndex((position) => position.id === sourceId)
  const to = positions.findIndex((position) => position.id === targetId)
  if (from < 0 || to < 0 || from === to) return draft
  const ids = positions.map((position) => position.id)
  ids.splice(to, 0, ids.splice(from, 1)[0])
  const next = { blocks: draft.blocks.map((block) => [...block]), edits: { ...draft.edits } }
  positions.forEach((position, index) => { next.blocks[position.block][position.index] = ids[index] })
  return next
}

export function updateExerciseDraft(flow, draft, sourceId, values) {
  const [bi, ei] = sourceId.split(':').map(Number)
  const original = flow.routine_data.blocks[bi].exercises[ei]
  const edits = { ...draft.edits }
  const change = {}
  if (values.sets !== original.sets) change.sets = values.sets
  if (values.reps_or_duration !== original.reps_or_duration) change.reps_or_duration = values.reps_or_duration
  if (values.allocated_seconds !== original.allocated_seconds) change.allocated_seconds = values.allocated_seconds
  if (Object.keys(change).length) edits[sourceId] = change
  else delete edits[sourceId]
  return { blocks: draft.blocks.map((ids) => [...ids]), edits }
}
