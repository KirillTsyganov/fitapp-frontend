import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildTimeline } from '../flowSteps.js'
import { createFlowDraft, effectiveRoutine, flowDisplayMinutes, isCoachOrder, isCoachPlan, moveFlowExercise, resetFlowOrder, swapFlowExercises, updateExerciseDraft } from '../flowCustomization.js'

const ex = (name, sets = 1) => ({ name, sets, reps_or_duration: '10 reps', allocated_seconds: 30, rest_seconds: 10 })
const flow = { routine_data: { blocks: [
  { block_name: 'Primary Skill / Strength', structure: 'circuit', exercises: [ex('B', 2), ex('C', 2)] },
  { block_name: 'Prep / Dynamic Flow', structure: 'linear', exercises: [ex('A')] },
] } }

test('draft keeps original coach data and swaps in runner order across blocks', () => {
  const draft = createFlowDraft(flow)
  const swapped = swapFlowExercises(flow, draft, '1:0', 1)
  assert.deepEqual(draft.blocks, [['0:0', '0:1'], ['1:0']])
  assert.deepEqual(swapped.blocks, [['1:0', '0:1'], ['0:0']])
  const result = effectiveRoutine(flow, swapped)
  assert.deepEqual(buildTimeline(result.blocks).steps.filter((s) => s.kind === 'work').map((s) => s.exercise.name), ['B', 'B', 'A', 'C', 'C'])
  assert.equal(result.blocks[1].exercises[0].originalBlockName, 'Primary Skill / Strength')
  assert.equal(flow.routine_data.blocks[0].exercises[0].name, 'B')
})

test('drag moves exercises in runner order while keeping section sizes and edits', () => {
  const draft = createFlowDraft(flow)
  draft.edits['1:0'] = { sets: 3 }
  const moved = moveFlowExercise(flow, draft, '1:0', '0:1')
  assert.deepEqual(moved.blocks, [['0:1', '1:0'], ['0:0']])
  assert.deepEqual(moved.edits, { '1:0': { sets: 3 } })
  assert.deepEqual(draft.blocks, [['0:0', '0:1'], ['1:0']])
  assert.deepEqual(moveFlowExercise(flow, moved, '1:0', '0:0').blocks, draft.blocks)
  assert.equal(moveFlowExercise(flow, draft, 'missing', '0:0'), draft)
  assert.equal(moveFlowExercise(flow, draft, '0:0', '0:0'), draft)
})

test('reset restores coach order and sections but keeps exercise edits across save and reload', () => {
  const original = createFlowDraft(flow)
  const changed = moveFlowExercise(flow, original, '1:0', '0:1')
  changed.edits['1:0'] = { sets: 3 }
  assert.equal(isCoachOrder(flow, changed), false)
  const reset = resetFlowOrder(flow, changed)
  assert.deepEqual(reset.blocks, original.blocks)
  assert.deepEqual(reset.edits, { '1:0': { sets: 3 } })
  assert.equal(isCoachOrder(flow, reset), true)
  assert.equal(isCoachPlan(flow, reset), false)
  assert.notDeepEqual(changed.blocks, reset.blocks)
  const reloaded = { ...flow, customization: JSON.parse(JSON.stringify(reset)) }
  assert.deepEqual(createFlowDraft(reloaded), reset)
  assert.equal(effectiveRoutine(reloaded).blocks[1].exercises[0].sets, 3)
  assert.equal(isCoachOrder(reloaded), true)
})

test('editing stores only changes and can restore coach defaults', () => {
  let draft = createFlowDraft(flow)
  draft = updateExerciseDraft(flow, draft, '1:0', { sets: 3, reps_or_duration: '12 reps', allocated_seconds: 45 })
  assert.deepEqual(draft.edits['1:0'], { sets: 3, reps_or_duration: '12 reps', allocated_seconds: 45 })
  const current = effectiveRoutine(flow, draft).blocks[1].exercises[0]
  assert.equal(current.sets, 3)
  assert.equal(current.original.sets, 1)
  assert.equal(buildTimeline(effectiveRoutine(flow, draft).blocks).steps[0].seconds, 45)
  draft = updateExerciseDraft(flow, draft, '1:0', { sets: 1, reps_or_duration: '10 reps', allocated_seconds: 30 })
  assert.deepEqual(draft.edits, {})
})

test('changing reps on an old flow retains the displayed duration unless changed explicitly', () => {
  const legacy = { routine_data: { blocks: [{ block_name: 'Prep / Dynamic Flow', exercises: [{ name: 'Old', sets: 1, reps_or_duration: '10 reps' }] }] } }
  const draft = updateExerciseDraft(legacy, createFlowDraft(legacy), '0:0', { sets: 1, reps_or_duration: '20 reps', allocated_seconds: 30 })
  assert.equal(draft.edits['0:0'].allocated_seconds, 30)
  assert.equal(buildTimeline(effectiveRoutine(legacy, draft).blocks).steps[0].seconds, 30)
})

test('saved customization can be rebuilt after reload', () => {
  const saved = { ...flow, customization: { blocks: [['1:0', '0:1'], ['0:0']], edits: { '1:0': { sets: 3 } } } }
  const draft = createFlowDraft(saved)
  assert.equal(effectiveRoutine(saved, draft).blocks[0].exercises[0].sets, 3)
  assert.deepEqual(createFlowDraft(saved), draft)
})

test('a restored coach plan remains recognizable even with a saved version', () => {
  const base = { ...flow, duration_minutes: 20 }
  const original = createFlowDraft(base)
  const restored = { ...base, customization: original, customization_version: 3 }
  assert.equal(isCoachPlan(restored), true)
  assert.equal(flowDisplayMinutes(restored), 20)
  const changed = { ...base, customization: updateExerciseDraft(base, original, '1:0', { sets: 3, reps_or_duration: '12 reps', allocated_seconds: 45 }) }
  assert.equal(isCoachPlan(changed), false)
  assert.notEqual(flowDisplayMinutes(changed), 20)
})
