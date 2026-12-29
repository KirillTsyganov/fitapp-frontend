<script setup>
import { ref, computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { useCoach } from '@/composables/useCoach.js'
import FlowLibraryCard from '@/components/FlowLibraryCard.vue'
import { flowDisplayMinutes } from '@/utils/flowCustomization.js'

const DURATION_FILTERS = [
  { label: 'All', test: () => true },
  { label: '≤ 15 min', test: (m) => m <= 15 },
  { label: '15–25 min', test: (m) => m > 15 && m <= 25 },
  { label: '25–40 min', test: (m) => m > 25 && m <= 40 },
  { label: '40+ min', test: (m) => m > 40 },
]

const { savedFlows, flowsLoading, errorMessage, fetchSavedFlows, deleteFlow } = useCoach()

const query = ref('')
const durationIdx = ref(0)
const deletingId = ref(null)
const deleteError = ref('')

async function confirmDelete(flow) {
  if (deletingId.value !== null || !window.confirm(`Delete “${flow.name}”? This cannot be undone.`)) return
  deletingId.value = flow.id
  deleteError.value = ''
  try {
    await deleteFlow(flow.id)
  } catch (error) {
    deleteError.value = error.message || 'Could not delete flow. Please try again.'
  } finally {
    deletingId.value = null
  }
}

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  const test = DURATION_FILTERS[durationIdx.value].test
  return savedFlows.value.filter(
    (f) =>
      test(flowDisplayMinutes(f)) &&
      (!q || f.name.toLowerCase().includes(q) || f.target_focus.toLowerCase().includes(q)),
  )
})

onMounted(() => {
  fetchSavedFlows().catch(() => {})
})
</script>

<template>
  <div class="library-page">
    <main class="library-main">
      <div class="page-header">
        <h1 class="page-title">My Flows</h1>
        <div class="header-actions">
          <RouterLink to="/exercise" class="btn-single">+ Exercise</RouterLink>
          <RouterLink to="/coach" class="btn-new">+ New Flow</RouterLink>
        </div>
      </div>

      <div v-if="savedFlows.length" class="filters">
        <p class="hold-hint">Press and hold a flow to delete it. You can also delete it from its details.</p>
        <input v-model="query" type="search" class="search" placeholder="Search by name or focus (e.g. hamstrings)" />
        <div class="chips">
          <button
            v-for="(f, i) in DURATION_FILTERS"
            :key="f.label"
            class="chip"
            :class="{ active: durationIdx === i }"
            @click="durationIdx = i"
          >
            {{ f.label }}
          </button>
        </div>
      </div>

      <div v-if="deleteError" class="error" role="alert">{{ deleteError }}</div>
      <div v-if="errorMessage && !savedFlows.length" class="error" role="alert">{{ errorMessage }}</div>

      <div v-if="flowsLoading && !savedFlows.length" class="grid">
        <div class="skeleton" />
        <div class="skeleton" />
        <div class="skeleton" />
      </div>

      <div v-else-if="!savedFlows.length && !errorMessage" class="empty-state">
        <h2 class="empty-title">No flows yet</h2>
        <p class="empty-sub">Chat with the coach to generate your first routine.</p>
        <RouterLink to="/coach" class="btn-new">Talk to the Coach</RouterLink>
      </div>

      <p v-else-if="savedFlows.length && !filtered.length" class="empty-sub">No flows match your filters.</p>

      <div v-else class="grid">
        <FlowLibraryCard
          v-for="flow in filtered"
          :key="flow.id"
          :flow="flow"
          :busy="deletingId !== null"
          :deleting="deletingId === flow.id"
          @delete="confirmDelete"
        />
      </div>
    </main>
  </div>
</template>

<style scoped>
.library-page {
  min-height: 100vh;
  background: var(--bg-page);
  padding: 2rem 1rem;
}

.library-main {
  max-width: 860px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.page-title {
  font-size: 1.35rem;
  font-weight: 600;
  letter-spacing: 0;
}

.header-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }

.btn-single {
  padding: 0.5rem 1rem;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text-primary);
  font-size: 0.88rem;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}

.btn-new {
  padding: 0.5rem 1rem;
  background: var(--accent);
  color: white;
  border-radius: 10px;
  text-decoration: none;
  font-size: 0.88rem;
  font-weight: 600;
  white-space: nowrap;
}

.btn-new:hover {
  background: var(--accent-hover);
}

.filters {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.search {
  padding: 0.6rem 1rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  font-family: inherit;
  font-size: 0.9rem;
  color: var(--text-primary);
}

.search:focus {
  outline: none;
  border-color: var(--accent);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.chip {
  padding: 0.3rem 0.85rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 20px;
  color: var(--text-secondary);
  font-family: inherit;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
}

.chip.active {
  background: var(--accent);
  border-color: var(--accent);
  color: white;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 0.9rem;
}

.hold-hint {
  color: var(--text-secondary);
  font-size: 0.82rem;
}

.skeleton {
  height: 130px;
  background: var(--border);
  border-radius: 18px;
  animation: shimmer 1.4s ease-in-out infinite;
}

@keyframes shimmer {
  0%, 100% { opacity: 0.7; }
  50% { opacity: 0.4; }
}

.empty-state {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 24px;
  padding: 3rem 2rem;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.empty-title {
  font-size: 1.15rem;
  font-weight: 700;
}

.empty-sub {
  font-size: 0.9rem;
  color: var(--text-secondary);
}

.error {
  padding: 0.6rem 0.9rem;
  background: rgba(220, 38, 38, 0.08);
  border: 1px solid rgba(220, 38, 38, 0.3);
  border-radius: 12px;
  color: #b91c1c;
  font-size: 0.85rem;
}
</style>
