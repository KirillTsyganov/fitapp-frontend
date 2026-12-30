import { ref } from 'vue'
import { authFetch } from './useAuth.js'

/** @typedef {import('@/types/coach').FlowRecord} FlowRecord */
/** @typedef {import('@/types/coach').ChatMessage} ChatMessage */
/** @typedef {import('@/types/coach').Conversation} Conversation */

// Module-level state: chat and flows persist across navigation.
/** @type {import('vue').Ref<ChatMessage[]>} */
const chatMessages = ref([])
/** @type {import('vue').Ref<Conversation[]>} */
const conversations = ref([])
/** @type {import('vue').Ref<number | null>} */
const conversationId = ref(null) // null: a new chat that is not stored yet
const conversationLoading = ref(false)
/** @type {import('vue').Ref<FlowRecord[]>} */
const savedFlows = ref([])
/** @type {import('vue').Ref<FlowRecord | null>} */
const activeFlow = ref(null)
const isLoading = ref(false)
const flowsLoading = ref(false)
const errorMessage = ref(null)
let flowsLoaded = false
let flowsRevision = 0
let nextMessageId = 1
let chatSession = 0 // changes when another chat is shown, so late replies do not end up in it

async function errorFrom(res, fallback) {
  const body = await res.json().catch(() => null)
  if (typeof body?.error === 'string') return body.error
  if (Array.isArray(body?.errors) && body.errors.length) {
    return body.errors.map((e) => e.msg).join('; ')
  }
  return fallback
}

async function postJson(path, payload) {
  return authFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function useCoach() {
  /** Returns false when the message was not sent, so the caller can offer it again. */
  async function sendMessage(text) {
    const session = chatSession
    const pending = { id: `local-${nextMessageId++}`, role: 'user', content: text }
    isLoading.value = true
    errorMessage.value = null
    chatMessages.value.push(pending)
    try {
      const payload = { message: text }
      if (conversationId.value) payload.conversation_id = conversationId.value
      const res = await postJson('/api/coach/chat', payload)
      if (!res.ok) throw new Error(await errorFrom(res, 'The coach could not answer. Please try again.'))
      const { conversation, message } = await res.json()
      conversations.value = [conversation, ...conversations.value.filter((c) => c.id !== conversation.id)]
      if (message.flow) addFlow(message.flow)
      if (session === chatSession) {
        conversationId.value = conversation.id
        chatMessages.value.push(message)
      } else if (conversationId.value === conversation.id) {
        // The user left this chat and came back while the coach was answering.
        await openConversation(conversation.id)
      }
      return true
    } catch (err) {
      if (session !== chatSession) return true // nothing to restore in the chat shown now
      chatMessages.value = chatMessages.value.filter((m) => m.id !== pending.id)
      errorMessage.value = err.message || 'The coach could not answer. Please try again.'
      return false
    } finally {
      if (session === chatSession) isLoading.value = false
    }
  }

  function showChat(id) {
    chatSession++
    conversationId.value = id
    chatMessages.value = []
    isLoading.value = false
    conversationLoading.value = false
    errorMessage.value = null
  }

  function newConversation() {
    showChat(null)
  }

  /** Returns false when the chat could not be loaded. */
  async function openConversation(id) {
    showChat(id)
    const session = chatSession
    conversationLoading.value = true
    try {
      const res = await authFetch(`/api/coach/conversations/${id}`)
      if (!res.ok) throw new Error(await errorFrom(res, 'Could not open this chat.'))
      const { messages } = await res.json()
      if (session === chatSession) chatMessages.value = messages
      return true
    } catch (err) {
      if (session !== chatSession) return true
      showChat(null)
      errorMessage.value = err.message || 'Could not open this chat.'
      return false
    } finally {
      if (session === chatSession) conversationLoading.value = false
    }
  }

  async function fetchConversations() {
    const res = await authFetch('/api/coach/conversations')
    if (!res.ok) throw new Error(await errorFrom(res, 'Could not load your chats.'))
    conversations.value = await res.json()
  }

  async function deleteConversation(id) {
    const res = await authFetch(`/api/coach/conversations/${id}`, { method: 'DELETE' })
    if (!res.ok && res.status !== 404) throw new Error(await errorFrom(res, 'Could not delete this chat.'))
    conversations.value = conversations.value.filter((c) => c.id !== id)
    if (conversationId.value === id) newConversation()
  }

  function addFlow(flow) {
    flowsRevision++
    savedFlows.value = [flow, ...savedFlows.value.filter((f) => f.id !== flow.id)]
    activeFlow.value = flow
  }

  /** @param {import('@/types/coach').CoachWorkoutResponse} routine */
  async function saveRoutine(routine) {
    errorMessage.value = null
    try {
      const res = await postJson('/api/coach/flows', { routine })
      if (!res.ok) throw new Error(await errorFrom(res, 'Could not save this routine.'))
      /** @type {FlowRecord} */
      const flow = await res.json()
      addFlow(flow)
      return flow
    } catch (err) {
      errorMessage.value = err.message || 'Could not save this routine.'
      throw err
    }
  }

  async function fetchSavedFlows(force = false) {
    if (flowsLoaded && !force) return savedFlows.value
    flowsLoading.value = true
    errorMessage.value = null
    const revision = flowsRevision
    try {
      const res = await authFetch('/api/coach/flows')
      if (!res.ok) throw new Error(await errorFrom(res, 'Could not fetch saved flows.'))
      const flows = await res.json()
      // An older request must not restore a flow deleted while it was in flight.
      if (revision === flowsRevision) {
        savedFlows.value = flows
        flowsLoaded = true
      }
      return savedFlows.value
    } catch (err) {
      errorMessage.value = err.message || 'Could not fetch saved flows.'
      throw err
    } finally {
      flowsLoading.value = false
    }
  }

  async function updateFlowCustomization(id, draft, version) {
    const res = await authFetch(`/api/coach/flows/${id}/customization`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...draft, version }),
    })
    if (!res.ok) throw new Error(await errorFrom(res, 'Could not save your changes.'))
    const flow = await res.json()
    flowsRevision++
    savedFlows.value = savedFlows.value.map((item) => item.id === flow.id ? flow : item)
    if (activeFlow.value?.id === flow.id) activeFlow.value = flow
    for (const message of chatMessages.value) {
      if (message.flow?.id === flow.id) message.flow = flow
    }
    return flow
  }

  async function deleteFlow(id) {
    const res = await authFetch(`/api/coach/flows/${id}`, { method: 'DELETE' })
    if (!res.ok) throw new Error(await errorFrom(res, 'Could not delete flow.'))

    const numericId = Number(id)
    flowsRevision++
    savedFlows.value = savedFlows.value.filter((flow) => flow.id !== numericId)
    if (activeFlow.value?.id === numericId) activeFlow.value = null
    for (const message of chatMessages.value) {
      if (message.flow?.id === numericId) message.flow = null
    }
  }

  // No single-flow endpoint exists, so a cache miss reloads the list.
  async function getFlowById(id) {
    const numericId = Number(id)
    let found = savedFlows.value.find((f) => f.id === numericId)
    if (!found) {
      await fetchSavedFlows(true)
      found = savedFlows.value.find((f) => f.id === numericId)
    }
    activeFlow.value = found ?? null
    return activeFlow.value
  }

  return {
    chatMessages,
    conversations,
    conversationId,
    conversationLoading,
    savedFlows,
    activeFlow,
    isLoading,
    flowsLoading,
    errorMessage,
    sendMessage,
    newConversation,
    openConversation,
    fetchConversations,
    deleteConversation,
    saveRoutine,
    fetchSavedFlows,
    updateFlowCustomization,
    deleteFlow,
    getFlowById,
  }
}
