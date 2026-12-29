import { ref } from 'vue'
import { authFetch } from './useAuth.js'

/** @typedef {import('@/types/coach').FlowRecord} FlowRecord */
/** @typedef {import('@/types/coach').ChatMessage} ChatMessage */
/** @typedef {import('@/types/coach').CreateFlowPayload} CreateFlowPayload */

// Module-level state: chat and flows persist across navigation.
/** @type {import('vue').Ref<ChatMessage[]>} */
const chatMessages = ref([])
/** @type {import('vue').Ref<FlowRecord[]>} */
const savedFlows = ref([])
/** @type {import('vue').Ref<FlowRecord | null>} */
const activeFlow = ref(null)
const isLoading = ref(false)
const isGeneratingFlow = ref(false)
const flowsLoading = ref(false)
const errorMessage = ref(null)
let flowsLoaded = false
let flowsRevision = 0
let nextMessageId = 1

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

// Lets the coach change a routine it wrote earlier; the chat text alone rarely lists every exercise.
function routineSummary(routine) {
  if (!routine?.blocks?.length) return ''
  const exercises = routine.blocks.flatMap((block) => block.exercises.map((ex) => `${ex.name} ${ex.sets} x ${ex.reps_or_duration}`))
  return `\n(Attached routine "${routine.flow_name}", ${routine.estimated_total_minutes} min: ${exercises.join('; ')})`
}

function recentHistory(messages) {
  return messages
    .filter((msg) => typeof msg.content === 'string' && msg.content.trim())
    .slice(-12)
    .map((msg) => ({ role: msg.role === 'coach' ? 'assistant' : 'user', content: `${msg.role === 'coach' ? msg.content.slice(0, 1200) : msg.content}${routineSummary(msg.suggested_flow?.routine)}`.slice(0, 2000) }))
}

export function useCoach() {
  async function sendMessage(
    userMessage,
    { durationMinutes = null, structurePreference = null, contextOverrides = null } = {},
  ) {
    isLoading.value = true
    errorMessage.value = null
    const history = recentHistory(chatMessages.value)
    chatMessages.value.push({ id: nextMessageId++, role: 'user', content: userMessage })

    try {
      const payload = { message: userMessage, history }
      if (durationMinutes) payload.target_duration_minutes = durationMinutes
      if (structurePreference) payload.structure_preference = structurePreference
      if (contextOverrides) payload.context_overrides = contextOverrides

      const res = await postJson('/api/coach/chat', payload)
      if (!res.ok) throw new Error(await errorFrom(res, 'Coach communication failed.'))
      const data = await res.json()

      chatMessages.value.push({
        id: nextMessageId++,
        role: 'coach',
        content: data.message,
        diagnostic_needed: data.diagnostic_needed,
        diagnostic_question: data.diagnostic_question,
        suggested_flow:
          !data.diagnostic_needed && data.target_focus
            ? {
                focus: data.target_focus,
                estimated_minutes: data.estimated_total_minutes || durationMinutes || 20,
                // Present when the coach already wrote the full routine; it is then saved as it is.
                routine: data.blocks?.length ? data : null,
              }
            : null,
      })
      return data
    } catch (err) {
      errorMessage.value = err.message || 'Coach communication failed.'
      throw err
    } finally {
      isLoading.value = false
    }
  }

  /** @param {CreateFlowPayload} payload */
  async function generateAndSaveFlow(payload) {
    return createFlow('/api/coach/flow', { ...payload, history: recentHistory(chatMessages.value) }, 'Failed to generate flow.')
  }

  /** @param {import('@/types/coach').CoachWorkoutResponse} routine */
  async function saveRoutine(routine) {
    return createFlow('/api/coach/flows', { routine }, 'Could not save this routine.')
  }

  async function createFlow(path, payload, fallbackError) {
    isGeneratingFlow.value = true
    errorMessage.value = null

    try {
      const res = await postJson(path, payload)
      if (!res.ok) throw new Error(await errorFrom(res, fallbackError))
      /** @type {FlowRecord} */
      const flow = await res.json()
      flowsRevision++
      savedFlows.value = [flow, ...savedFlows.value.filter((f) => f.id !== flow.id)]
      activeFlow.value = flow
      return flow
    } catch (err) {
      errorMessage.value = err.message || fallbackError
      throw err
    } finally {
      isGeneratingFlow.value = false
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
      if (message.created_flow?.id === flow.id) message.created_flow = flow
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
      if (message.created_flow?.id === numericId) message.created_flow = null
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

  function resetChat() {
    chatMessages.value = []
    errorMessage.value = null
  }

  return {
    chatMessages,
    savedFlows,
    activeFlow,
    isLoading,
    isGeneratingFlow,
    flowsLoading,
    errorMessage,
    sendMessage,
    generateAndSaveFlow,
    saveRoutine,
    fetchSavedFlows,
    updateFlowCustomization,
    deleteFlow,
    getFlowById,
    resetChat,
  }
}
