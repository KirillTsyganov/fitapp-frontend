import assert from 'node:assert/strict'
import { test } from 'node:test'
import { useCoach } from '../useCoach.js'

test('deletion removes cached flow, keeps failures, and ignores stale list responses', async () => {
  const originalFetch = globalThis.fetch
  const originalStorage = globalThis.localStorage
  globalThis.localStorage = { getItem: () => 'test-token' }
  const flow = { id: 7, name: 'Hips', duration_minutes: 20 }
  let releaseList
  try {
    globalThis.fetch = async () => new Response(JSON.stringify([flow]), { status: 200 })
    const coach = useCoach()
    await coach.fetchSavedFlows(true)
    await coach.getFlowById(7)
    coach.chatMessages.value.push({ id: 1, role: 'coach', content: 'Done', created_flow: flow })

    globalThis.fetch = async () => new Response(JSON.stringify({ error: 'Network issue' }), { status: 500 })
    await assert.rejects(coach.deleteFlow(7), /Network issue/)
    assert.equal(coach.savedFlows.value.length, 1)
    assert.equal(coach.activeFlow.value.id, 7)

    globalThis.fetch = (url, options) => {
      if (options?.method === 'DELETE') {
        assert.equal(url, '/api/coach/flows/7')
        assert.equal(options.headers.get('Authorization'), 'Bearer test-token')
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      return new Promise((resolve) => { releaseList = resolve })
    }
    const staleFetch = coach.fetchSavedFlows(true)
    await coach.deleteFlow(7)
    releaseList(new Response(JSON.stringify([flow]), { status: 200 }))
    await staleFetch
    assert.deepEqual(coach.savedFlows.value, [])
    assert.equal(coach.activeFlow.value, null)
    assert.equal(coach.chatMessages.value[0].created_flow, null)
  } finally {
    globalThis.fetch = originalFetch
    globalThis.localStorage = originalStorage
  }
})

test('saving customization updates the cache and preserves it on conflict', async () => {
  const originalFetch = globalThis.fetch
  const originalStorage = globalThis.localStorage
  globalThis.localStorage = { getItem: () => 'test-token' }
  const flow = { id: 8, name: 'Hips', duration_minutes: 20, customization_version: 0 }
  const draft = { blocks: [['0:0']], edits: { '0:0': { sets: 3 } } }
  try {
    const coach = useCoach()
    globalThis.fetch = async () => new Response(JSON.stringify([flow]), { status: 200 })
    await coach.fetchSavedFlows(true)
    await coach.getFlowById(8)
    coach.chatMessages.value = [{ id: 2, role: 'coach', content: 'Done', created_flow: flow }]
    globalThis.fetch = async (url, options) => {
      assert.equal(url, '/api/coach/flows/8/customization')
      assert.equal(options.method, 'PUT')
      assert.equal(options.headers.get('Authorization'), 'Bearer test-token')
      assert.deepEqual(JSON.parse(options.body), { ...draft, version: 0 })
      return new Response(JSON.stringify({ ...flow, customization: draft, customization_version: 1 }), { status: 200 })
    }
    await coach.updateFlowCustomization(8, draft, 0)
    assert.equal(coach.activeFlow.value.customization_version, 1)
    assert.equal(coach.savedFlows.value[0].customization.edits['0:0'].sets, 3)
    assert.equal(coach.chatMessages.value[0].created_flow.customization_version, 1)
    globalThis.fetch = async () => new Response(JSON.stringify({ error: 'Flow changed elsewhere.' }), { status: 409 })
    await assert.rejects(coach.updateFlowCustomization(8, draft, 0), /changed elsewhere/)
    assert.equal(coach.activeFlow.value.customization_version, 1)
  } finally {
    globalThis.fetch = originalFetch
    globalThis.localStorage = originalStorage
  }
})

test('quick replies from the coach are kept with its message', async () => {
  const originalFetch = globalThis.fetch
  const originalStorage = globalThis.localStorage
  globalThis.localStorage = { getItem: () => 'test-token' }
  const reply = { message: 'Cardio or yoga?', target_focus: 'Full body', quick_replies: ['More cardio', ' ', 'Gentle yoga'] }
  try {
    globalThis.fetch = async () => new Response(JSON.stringify(reply), { status: 200 })
    const coach = useCoach()
    coach.resetChat()
    await coach.sendMessage('A light morning routine')
    assert.deepEqual(coach.chatMessages.value.at(-1).quick_replies, ['More cardio', 'Gentle yoga'])
  } finally {
    globalThis.fetch = originalFetch
    globalThis.localStorage = originalStorage
  }
})

test('a routine written in chat is saved as it is and stays visible to the coach', async () => {
  const originalFetch = globalThis.fetch
  const originalStorage = globalThis.localStorage
  globalThis.localStorage = { getItem: () => 'test-token' }
  const reply = {
    message: 'Here you go.', flow_name: 'Push', target_focus: 'Chest', estimated_total_minutes: 17, diagnostic_needed: false,
    blocks: [{ block_name: 'Primary Skill / Strength', exercises: [{ name: 'Push-Up', sets: 3, reps_or_duration: '10 reps' }] }],
  }
  const requests = []
  try {
    globalThis.fetch = async (url, options) => {
      requests.push([url, JSON.parse(options.body)])
      return new Response(JSON.stringify(url === '/api/coach/chat' ? reply : { id: 30 }), { status: 200 })
    }
    const coach = useCoach()
    coach.resetChat()
    await coach.sendMessage('Build a push routine')
    const suggested = coach.chatMessages.value.at(-1).suggested_flow
    assert.equal(suggested.estimated_minutes, 17)
    assert.deepEqual(coach.chatMessages.value.at(-1).quick_replies, [])
    await coach.saveRoutine(suggested.routine)
    assert.deepEqual(requests.at(-1), ['/api/coach/flows', { routine: reply }])
    await coach.sendMessage('Make it easier')
    assert.match(requests.at(-1)[1].history.at(-1).content, /^Here you go\.\n\(Attached routine "Push", 17 min: Push-Up 3 x 10 reps\)$/)
  } finally {
    globalThis.fetch = originalFetch
    globalThis.localStorage = originalStorage
  }
})
