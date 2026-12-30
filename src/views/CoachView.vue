<script setup>
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCoach } from '@/composables/useCoach.js'
import FlowCardPreview from '@/components/FlowCardPreview.vue'

const STARTERS = [
  'My hamstrings feel tight today',
  'I want a shoulder mobility flow',
  'Give me a quick core session',
]

const {
  chatMessages, conversations, conversationId, conversationLoading, isLoading, errorMessage,
  sendMessage, newConversation, openConversation, fetchConversations, deleteConversation,
} = useCoach()

const route = useRoute()
const router = useRouter()
const input = ref('')
const feedEnd = ref(null)
const inputBox = ref(null)
const showHistory = ref(false)
const historyLoading = ref(false)
const historyError = ref('')
const deletingId = ref(null)
const busy = computed(() => isLoading.value || conversationLoading.value)

// The address decides which chat is shown, so reload and the back button work.
watch(
  () => [route.name, route.params.chatId, route.query.ask],
  async ([name, chatId, ask]) => {
    if (name !== 'coach') return
    if (ask) {
      // Other pages can prefill a question; the user still decides to send it.
      newConversation()
      input.value = String(ask).slice(0, 2000)
      router.replace({ name: 'coach' })
      return
    }
    showHistory.value = false
    if (!chatId) {
      if (conversationId.value) router.replace(chatLink(conversationId.value)) // coming back to the chat left open
      return
    }
    if (Number(chatId) !== conversationId.value && !(await openConversation(Number(chatId)))) router.replace(chatLink(null))
  },
  { immediate: true },
)
// A new chat gets its address with the first reply.
watch(conversationId, (id) => {
  if (id && route.name === 'coach' && !route.params.chatId) router.replace(chatLink(id))
})

function chatLink(id) {
  return { name: 'coach', params: { chatId: id ?? '' } }
}

// Writing a flow takes much longer than a chat reply; say so instead of only showing dots.
const slowReply = ref(false)
let slowTimer = null
watch(isLoading, (active) => {
  clearTimeout(slowTimer)
  slowReply.value = false
  if (active) slowTimer = setTimeout(() => { slowReply.value = true }, 6000)
}, { immediate: true })
onBeforeUnmount(() => clearTimeout(slowTimer))

watch(
  [() => chatMessages.value.length, isLoading, errorMessage, slowReply, showHistory],
  async () => {
    await nextTick()
    feedEnd.value?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  },
  { flush: 'post' },
)

// The box grows with the text; CSS sets the smallest and largest height.
watch([input, inputBox], () => {
  const box = inputBox.value
  if (!box) return
  box.style.height = 'auto'
  box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`
}, { flush: 'post' })

async function send(text) {
  const message = text.trim()
  if (!message || busy.value) return
  input.value = ''
  const sent = await sendMessage(message)
  if (!sent && !input.value) input.value = message
}

function onKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    send(input.value)
  }
}

function startNew() {
  newConversation()
  showHistory.value = false
  router.push(chatLink(null))
}

function open(id) {
  showHistory.value = false
  router.push(chatLink(id))
}

async function toggleHistory() {
  showHistory.value = !showHistory.value
  if (!showHistory.value) return
  historyError.value = ''
  historyLoading.value = true
  try {
    await fetchConversations()
  } catch (err) {
    historyError.value = err.message || 'Could not load your chats.'
  } finally {
    historyLoading.value = false
  }
}

async function remove(chat) {
  if (deletingId.value || !window.confirm(`Delete the chat “${chat.title}”? Flows created in it stay in My Flows.`)) return
  deletingId.value = chat.id
  historyError.value = ''
  const isOpen = chat.id === conversationId.value
  try {
    await deleteConversation(chat.id)
    if (isOpen) {
      await router.replace(chatLink(null))
      showHistory.value = true
    }
  } catch (err) {
    historyError.value = err.message || 'Could not delete this chat.'
  } finally {
    deletingId.value = null
  }
}

function dateLabel(value) {
  const date = new Date(value)
  const now = new Date()
  if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return date.toLocaleDateString([], {
    day: 'numeric', month: 'short', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  })
}
</script>

<template>
  <div class="coach-page">
    <header class="coach-header">
      <div>
        <h1 class="page-title">AI Coach</h1>
        <p class="page-sub">Ask about training, muscles, mobility or how your body feels.</p>
      </div>
      <div class="header-actions">
        <button class="btn-ghost" :aria-expanded="showHistory" @click="toggleHistory">{{ showHistory ? 'Close' : 'Chats' }}</button>
        <button v-if="chatMessages.length || showHistory" class="btn-ghost" @click="startNew">New chat</button>
      </div>
    </header>

    <section v-if="showHistory" class="history" aria-label="Previous chats">
      <div v-if="historyError" class="error" role="alert">{{ historyError }}</div>
      <p v-if="!conversations.length && !historyError" class="page-sub">
        {{ historyLoading ? 'Loading your chats…' : 'No chats yet. Everything you discuss with the coach will be kept here.' }}
      </p>
      <div v-for="chat in conversations" :key="chat.id" class="history-row" :class="{ current: chat.id === conversationId }">
        <button class="history-open" @click="open(chat.id)">
          <span class="history-title">{{ chat.title }}</span>
          <span class="history-date">{{ dateLabel(chat.updated_at) }}</span>
        </button>
        <button class="history-delete" :disabled="deletingId !== null" :aria-label="`Delete chat ${chat.title}`" @click="remove(chat)">×</button>
      </div>
    </section>

    <template v-else>
      <div class="feed">
        <p v-if="conversationLoading" class="slow-hint" role="status">Opening chat…</p>
        <div v-else-if="!chatMessages.length" class="empty">
          <h2 class="empty-title">What are we working on today?</h2>
          <div class="starters">
            <button v-for="s in STARTERS" :key="s" class="chip" @click="send(s)">{{ s }}</button>
          </div>
        </div>

        <template v-for="msg in chatMessages" :key="msg.id">
          <div class="bubble" :class="msg.role === 'user' ? 'user' : 'coach'">{{ msg.content }}</div>
          <div v-if="msg.flow" class="inline-card">
            <FlowCardPreview :flow="msg.flow" variant="inline" />
          </div>
        </template>

        <div v-if="isLoading" class="bubble coach typing" aria-label="Coach is typing">
          <span /><span /><span />
        </div>
        <p v-if="slowReply" class="slow-hint" role="status">Working out the details. A full routine can take around 20 seconds.</p>

        <div v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</div>
        <div ref="feedEnd" />
      </div>

      <form class="composer" @submit.prevent="send(input)">
        <textarea
          ref="inputBox"
          v-model="input"
          rows="1"
          aria-label="Message to the coach"
          placeholder="How do you feel, or what do you want to train?"
          maxlength="2000"
          @keydown="onKeydown"
        />
        <button type="submit" class="btn-send" :disabled="busy || !input.trim()">Send</button>
      </form>
    </template>
  </div>
</template>

<style scoped>
.coach-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh; /* keep the composer above mobile browser toolbars */
  max-width: 680px;
  margin: 0 auto;
  padding: 1.5rem 1rem 1rem;
  gap: 1rem;
}

@media (max-width: 768px) {
  .coach-page {
    height: calc(100vh - 56px);
    height: calc(100dvh - 56px);
  }
}

.coach-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.page-title {
  font-size: 1.35rem;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.page-sub {
  font-size: 0.88rem;
  color: var(--text-secondary);
}

.btn-ghost {
  padding: 0.4rem 0.9rem;
  background: none;
  border: 1px solid var(--border);
  border-radius: 10px;
  color: var(--text-secondary);
  font-family: inherit;
  font-size: 0.82rem;
  cursor: pointer;
}

.btn-ghost:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent-hover);
}

.feed {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.25rem;
}

.empty {
  margin: auto;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.slow-hint {
  font-size: 0.82rem;
  color: var(--text-secondary);
}

.header-actions {
  display: flex;
  flex-shrink: 0;
  gap: 0.5rem;
}

.history {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.25rem;
}

.history-row {
  display: flex;
  align-items: stretch;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
}

.history-row.current {
  border-color: var(--accent);
}

.history-open {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.8rem 0 0.8rem 1rem;
  background: none;
  border: none;
  color: var(--text-primary);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.history-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.93rem;
  font-weight: 600;
}

.history-date {
  flex-shrink: 0;
  font-size: 0.78rem;
  color: var(--text-secondary);
}

.history-delete {
  padding: 0 1rem;
  background: none;
  border: none;
  color: var(--text-secondary);
  font-size: 1.2rem;
  cursor: pointer;
}

.history-delete:hover {
  color: #b91c1c;
}

.empty-title {
  font-size: 1.1rem;
  font-weight: 700;
}

.starters {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
}

.bubble {
  max-width: 85%;
  padding: 0.7rem 1rem;
  border-radius: 18px;
  font-size: 0.93rem;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.bubble.user {
  align-self: flex-end;
  background: var(--accent);
  color: white;
  border-bottom-right-radius: 6px;
}

.bubble.coach {
  align-self: flex-start;
  background: var(--surface);
  border: 1px solid var(--border);
  border-bottom-left-radius: 6px;
}

.typing {
  display: flex;
  gap: 4px;
  padding: 0.9rem 1rem;
}

.typing span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--text-secondary);
  animation: blink 1.2s infinite ease-in-out;
}

.typing span:nth-child(2) { animation-delay: 0.15s; }
.typing span:nth-child(3) { animation-delay: 0.3s; }

@keyframes blink {
  0%, 80%, 100% { opacity: 0.3; }
  40% { opacity: 1; }
}

.chip {
  padding: 0.45rem 1rem;
  background: var(--surface);
  border: 1px solid var(--accent);
  border-radius: 20px;
  color: var(--accent-hover);
  font-family: inherit;
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.chip:hover {
  background: var(--accent);
  color: white;
}

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.error {
  padding: 0.6rem 0.9rem;
  background: rgba(220, 38, 38, 0.08);
  border: 1px solid rgba(220, 38, 38, 0.3);
  border-radius: 12px;
  color: #b91c1c;
  font-size: 0.85rem;
}

.composer {
  display: flex;
  gap: 0.5rem;
  align-items: flex-end;
}

.composer textarea {
  flex: 1;
  min-width: 0;
  box-sizing: border-box;
  resize: none;
  padding: 0.85rem 1rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 16px;
  font-family: inherit;
  font-size: 1.05rem; /* below 16px, iOS zooms the page on focus */
  line-height: 1.45;
  color: var(--text-primary);
  min-height: 6.5rem;
  max-height: 35vh;
  max-height: 35dvh;
}

.composer textarea:focus {
  outline: none;
  border-color: var(--accent);
}

.btn-send {
  min-height: 3rem;
  padding: 0.7rem 1.2rem;
  font-size: 1rem;
  background: var(--accent);
  color: white;
  border: none;
  border-radius: 14px;
  font-family: inherit;
  font-weight: 700;
  cursor: pointer;
}

.btn-send:hover:not(:disabled) {
  background: var(--accent-hover);
}
</style>
