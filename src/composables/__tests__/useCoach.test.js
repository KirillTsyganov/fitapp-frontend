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
