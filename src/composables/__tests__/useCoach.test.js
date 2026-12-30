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
    coach.chatMessages.value.push({ id: 1, role: 'assistant', content: 'Done', flow })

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
    assert.equal(coach.chatMessages.value[0].flow, null)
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
    coach.chatMessages.value = [{ id: 2, role: 'assistant', content: 'Done', flow }]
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
    assert.equal(coach.chatMessages.value[0].flow.customization_version, 1)
    globalThis.fetch = async () => new Response(JSON.stringify({ error: 'Flow changed elsewhere.' }), { status: 409 })
    await assert.rejects(coach.updateFlowCustomization(8, draft, 0), /changed elsewhere/)
    assert.equal(coach.activeFlow.value.customization_version, 1)
  } finally {
    globalThis.fetch = originalFetch
    globalThis.localStorage = originalStorage
  }
})

async function withServer(handler, run) {
  const originalFetch = globalThis.fetch
  const originalStorage = globalThis.localStorage
  globalThis.localStorage = { getItem: () => 'test-token' }
  globalThis.fetch = async (url, options = {}) => {
    const [body, status = 200] = await handler(url, options)
    return new Response(status === 204 ? null : JSON.stringify(body), { status })
  }
  try {
    const coach = useCoach()
    coach.newConversation()
    await run(coach)
  } finally {
    globalThis.fetch = originalFetch
    globalThis.localStorage = originalStorage
  }
}
const chat = (id, title = 'Chat') => ({ id, title, updated_at: '2026-01-01T10:00:00Z' })

test('a chat continues under its id and a created flow joins the saved flows', async () => {
  const sent = []
  const replies = [
    { conversation: chat(5), message: { id: 2, role: 'assistant', content: '1. Squat. Okay?', flow: null } },
    { conversation: chat(5, 'Legs'), message: { id: 4, role: 'assistant', content: 'Ready!', flow: { id: 30, name: 'Legs' } } },
  ]
  await withServer((url, options) => { sent.push(JSON.parse(options.body)); return [replies[sent.length - 1]] }, async (coach) => {
    assert.equal(await coach.sendMessage('Legs'), true)
    assert.equal(coach.conversationId.value, 5)
    await coach.sendMessage('Yes')
    assert.deepEqual(sent, [{ message: 'Legs' }, { message: 'Yes', conversation_id: 5 }])
    assert.equal(coach.chatMessages.value.length, 4)
    assert.equal(coach.savedFlows.value[0].id, 30)
    assert.equal(coach.conversations.value.filter((c) => c.id === 5).length, 1)
    assert.equal(coach.conversations.value[0].title, 'Legs')
  })
})

test('a failed message is taken back so it can be sent again', async () => {
  await withServer(() => [{ error: 'Coach service is unavailable.' }, 502], async (coach) => {
    assert.equal(await coach.sendMessage('Hi'), false)
    assert.deepEqual(coach.chatMessages.value, [])
    assert.match(coach.errorMessage.value, /unavailable/)
    assert.equal(coach.isLoading.value, false)
  })
})

test('a late reply does not appear in another chat', async () => {
  let answer
  const old = [{ id: 1, role: 'user', content: 'Old question', flow: null }]
  await withServer((url) => url.endsWith('/chat') ? new Promise((resolve) => { answer = resolve }) : [{ ...chat(9), messages: old }], async (coach) => {
    const sending = coach.sendMessage('New question')
    await coach.openConversation(9)
    assert.equal(coach.isLoading.value, false)
    answer([{ conversation: chat(10), message: { id: 3, role: 'assistant', content: 'Late', flow: null } }])
    await sending
    assert.deepEqual(coach.chatMessages.value, old)
    assert.equal(coach.conversationId.value, 9)
    assert.equal(coach.conversations.value[0].id, 10)
  })
})

test('deleting the open chat starts a new one, and a missing chat reports an error', async () => {
  await withServer((url, options) => options.method === 'DELETE' ? [null, 204]
    : url.endsWith('/9') ? [{ ...chat(9), messages: [] }] : [{ error: 'Chat not found' }, 404], async (coach) => {
    coach.conversations.value = [chat(9), chat(8)]
    await coach.openConversation(9)
    await coach.deleteConversation(9)
    assert.equal(coach.conversationId.value, null)
    assert.deepEqual(coach.conversations.value.map((c) => c.id), [8])
    assert.equal(await coach.openConversation(77), false)
    assert.equal(coach.conversationId.value, null)
    assert.equal(coach.errorMessage.value, 'Chat not found')
  })
})
