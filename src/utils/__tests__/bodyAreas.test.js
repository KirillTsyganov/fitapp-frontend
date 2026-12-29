import assert from 'node:assert/strict'
import { test } from 'node:test'
import { areaList, daysAgo, localDate, performedAt, singleExerciseRoutine } from '../bodyAreas.js'
import { buildTimeline } from '../flowSteps.js'
import { effectiveRoutine } from '../flowCustomization.js'

test('area names read naturally', () => {
  assert.equal(areaList(['upper_back']), 'Upper back')
  assert.equal(areaList(['chest', 'upper_back', 'core']), 'Chest, upper back and core')
  assert.equal(areaList([]), '')
  assert.deepEqual([null, 0, 1, 5].map(daysAgo), ['Not yet', 'Today', '1 day ago', '5 days ago'])
})

test('a logged day stays on that local day and today is never in the future', () => {
  const now = new Date(2026, 4, 10, 8, 30)
  assert.equal(performedAt('2026-05-10', now), now.toISOString())
  assert.equal(localDate(new Date(performedAt('2026-05-08', now))), '2026-05-08')
})

test('a single exercise runs in the normal workout player', () => {
  const routine = singleExerciseRoutine({ name: ' Pull-Up ', modality: 'calisthenics', unit: 'reps', amount: 8, sets: 3, rest: 60, areas: ['upper_back', 'arms'] })
  assert.equal(routine.flow_name, 'Pull-Up')
  assert.equal(routine.target_focus, 'Upper back and arms')
  const { steps, totalSeconds } = buildTimeline(effectiveRoutine({ routine_data: routine }).blocks)
  assert.equal(steps.filter((s) => s.kind === 'work').length, 3)
  assert.equal(totalSeconds, 3 * 24 + 2 * 60)
})
