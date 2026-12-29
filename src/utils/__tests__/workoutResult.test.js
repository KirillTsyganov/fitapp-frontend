import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildTimeline } from '../flowSteps.js'
import { effectiveRoutine } from '../flowCustomization.js'
import { completedSets } from '../workoutResult.js'

const ex = (name, sets) => ({ name, sets, reps_or_duration: '10 reps', allocated_seconds: 40, rest_seconds: 20 })
const flow = { routine_data: { blocks: [{ block_name: 'Primary Skill / Strength', exercises: [ex('A', 2), ex('B', 1)] }] } }
// A 0-40, rest 40-60, A 60-100, rest 100-125, B 125-165
const { steps, totalSeconds } = buildTimeline(effectiveRoutine(flow).blocks)

test('a finished workout counts every set', () => {
  assert.equal(totalSeconds, 165)
  assert.deepEqual(completedSets(steps, totalSeconds), { '0:0': 2, '0:1': 1 })
})

test('stopping early counts sets that were at least half done', () => {
  assert.deepEqual(completedSets(steps, 10), {})
  assert.deepEqual(completedSets(steps, 79), { '0:0': 1 })
  assert.deepEqual(completedSets(steps, 80), { '0:0': 2 })
})

test('sets skipped too early do not count', () => {
  assert.deepEqual(completedSets(steps, totalSeconds, new Set([0, 4])), { '0:0': 1 })
})
