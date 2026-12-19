<script setup>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter, RouterLink, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { useCoach } from '@/composables/useCoach.js'
import ExerciseRow from '@/components/ExerciseRow.vue'
import { buildTimeline, formatClock, orderBlocks, workSecondsFor } from '@/utils/flowSteps.js'
import { createFlowDraft, effectiveRoutine, isCoachPlan, swapFlowExercises, updateExerciseDraft } from '@/utils/flowCustomization.js'

const route = useRoute()
const router = useRouter()
const { activeFlow, getFlowById, deleteFlow, updateFlowCustomization, fetchSavedFlows } = useCoach()

const loading = ref(true)
const loadError = ref('')
const deleting = ref(false)
const deleteError = ref('')
const draft = ref(null)
const savedSnapshot = ref('')
const saving = ref(false)
const saveError = ref('')
const saveMessage = ref('')
const editingId = ref(null)
const editorBaseline = ref('')
const editor = reactive({ sets: 1, reps_or_duration: '', allocated_seconds: 30 })
const editorReps = computed(() => {
  const match = editor.reps_or_duration.match(/\b(\d+)\s*reps?\b/i)
  return match ? Number(match[1]) : null
})
const dirty = computed(() => !!draft.value && JSON.stringify(draft.value) !== savedSnapshot.value)
const editorDirty = computed(() => !!editingId.value && JSON.stringify(editor) !== editorBaseline.value)
const hasUnsaved = computed(() => dirty.value || editorDirty.value)

watch(activeFlow, (flow) => {
  if (!flow || Number(route.params.id) !== flow.id) return
  draft.value = createFlowDraft(flow)
  savedSnapshot.value = JSON.stringify(draft.value)
  editingId.value = null
}, { immediate: true })

function guardUnsaved() {
  if (saving.value) return false
  return deleting.value || !hasUnsaved.value || window.confirm('Discard your unsaved flow changes?')
}
onBeforeRouteLeave(guardUnsaved)
onBeforeRouteUpdate(guardUnsaved)
function beforeUnload(event) {
  if (hasUnsaved.value && !deleting.value) {
    event.preventDefault()
    event.returnValue = ''
  }
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))

function openEditor(exercise) {
  editingId.value = exercise.sourceId
  editor.sets = exercise.sets
  editor.reps_or_duration = exercise.reps_or_duration
  editor.allocated_seconds = workSecondsFor(exercise)
  editorBaseline.value = JSON.stringify(editor)
  saveError.value = ''
}

function changeReps(event) {
  const value = event.target.value
  if (/^\d+$/.test(value)) {
    editor.reps_or_duration = editor.reps_or_duration.replace(/\b\d+(?=\s*reps?\b)/i, value)
  }
}

function useSuggestion(exercise) {
  editor.sets = exercise.original.sets
  editor.reps_or_duration = exercise.original.reps_or_duration
  editor.allocated_seconds = workSecondsFor(exercise.original)
}

function applyEditor(exercise) {
  const values = { sets: Number(editor.sets), reps_or_duration: editor.reps_or_duration.trim(), allocated_seconds: Number(editor.allocated_seconds) }
  if (!Number.isInteger(values.sets) || values.sets < 1 || values.sets > 50 ||
      !Number.isInteger(values.allocated_seconds) || values.allocated_seconds < 1 || values.allocated_seconds > 1800 ||
      !/\d/.test(values.reps_or_duration) || values.reps_or_duration.length > 100 ||
      (editorReps.value !== null && (editorReps.value < 1 || editorReps.value > 500))) {
    saveError.value = 'Use 1–50 sets, 1–500 reps, 1–1800 seconds, and a description containing a number.'
    return
  }
  draft.value = updateExerciseDraft(activeFlow.value, draft.value, exercise.sourceId, values)
  editingId.value = null
  saveError.value = ''
  saveMessage.value = ''
}

function moveExercise(index, direction) {
  const current = exercises.value[index]
  const other = exercises.value[index + direction]
  if (!current || !other || editingId.value) return
  if (current.block.sourceBlockIndex !== other.block.sourceBlockIndex &&
      !window.confirm('Swap exercises across sections? Each exercise will follow its new section’s circuit or linear structure.')) return
  draft.value = swapFlowExercises(activeFlow.value, draft.value, current.exercise.sourceId, direction)
  saveError.value = ''
  saveMessage.value = ''
}

async function saveChanges() {
  if (!dirty.value || saving.value || editingId.value) return
  saving.value = true
  saveError.value = ''
  saveMessage.value = ''
  try {
    await updateFlowCustomization(activeFlow.value.id, draft.value, activeFlow.value.customization_version ?? 0)
    saveMessage.value = 'Changes saved.'
  } catch (error) {
    saveError.value = error.message || 'Could not save your changes.'
  } finally {
    saving.value = false
  }
}

async function reloadSaved() {
  if (hasUnsaved.value && !window.confirm('Discard your unsaved changes and reload the saved flow?')) return
  saving.value = true
  saveError.value = ''
  try {
    await fetchSavedFlows(true)
    await getFlowById(route.params.id)
    if (!activeFlow.value) loadError.value = 'Flow not found.'
  } catch (error) {
    saveError.value = error.message || 'Could not reload the flow.'
  } finally {
    saving.value = false
  }
}

function resetToCoach() {
  if (!window.confirm('Restore the coach’s original order and suggestions? Save to keep the reset.')) return
  draft.value = createFlowDraft({ ...activeFlow.value, customization: null })
  editingId.value = null
  saveError.value = ''
  saveMessage.value = ''
}

async function confirmDelete() {
  const flow = activeFlow.value
  if (!flow || deleting.value || !window.confirm(`Delete “${flow.name}”? This cannot be undone.`)) return
  deleting.value = true
  deleteError.value = ''
  try {
    await deleteFlow(flow.id)
    await router.replace({ name: 'coach-flows' })
  } catch (error) {
    deleteError.value = error.message || 'Could not delete flow. Please try again.'
  } finally {
    deleting.value = false
  }
}

const routine = computed(() => effectiveRoutine(activeFlow.value, draft.value))
const blocks = computed(() => orderBlocks(routine.value?.blocks))
const exercises = computed(() => blocks.value.flatMap((block) => block.exercises.map((exercise) => ({ block, exercise }))))
const originalPositions = computed(() => {
  const originalBlocks = (activeFlow.value?.routine_data?.blocks ?? []).map((block, index) => ({ ...block, sourceBlockIndex: index }))
  const ids = orderBlocks(originalBlocks).flatMap((block) => block.exercises.map((_, index) => `${block.sourceBlockIndex}:${index}`))
  return Object.fromEntries(ids.map((id, index) => [id, index + 1]))
})
const estimatedSeconds = computed(() => buildTimeline(routine.value?.blocks).totalSeconds)

const createdLabel = computed(() =>
  activeFlow.value
    ? new Date(activeFlow.value.created_at).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : '',
)

watch(
  () => route.params.id,
  async (id) => {
    loading.value = true
    loadError.value = ''
    saveError.value = ''
    saveMessage.value = ''
    try {
      await getFlowById(id)
    } catch {
      loadError.value = 'Could not load this flow.'
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="detail-page">
    <main class="detail-main">
      <div v-if="loading || deleting" class="state-card">{{ deleting ? 'Deleting flow…' : 'Loading flow...' }}</div>

      <div v-else-if="loadError || !activeFlow" class="state-card">
        <p>{{ loadError || 'Flow not found.' }}</p>
        <RouterLink to="/flows" class="btn-secondary">← Back to Library</RouterLink>
      </div>

      <template v-else>
        <header class="header">
          <div class="header-row">
            <h1 class="title">{{ activeFlow.name }}</h1>
            <button type="button" class="btn-delete" :disabled="deleting" @click="confirmDelete">Delete</button>
          </div>
          <p v-if="deleteError" class="delete-error" role="alert">{{ deleteError }}</p>
          <div class="badges">
            <span class="badge">{{ activeFlow.duration_minutes }} min target</span>
            <span class="badge focus">{{ activeFlow.target_focus }}</span>
            <span class="badge muted">{{ createdLabel }}</span>
          </div>
          <p v-if="routine?.workout_summary" class="summary"><strong>Coach's original plan:</strong> {{ routine.workout_summary }}</p>
          <p v-if="exercises.length" class="plan-time">Estimated workout: {{ formatClock(estimatedSeconds) }} · Original target: {{ activeFlow.duration_minutes }} min</p>
        </header>

        <p v-if="exercises.length" class="edit-hint">Use the arrows to swap exercises. Swapping across sections changes their circuit or linear grouping.</p>
        <p v-if="saveError" class="delete-error" role="alert">{{ saveError }}</p>
        <p v-if="saveMessage" class="save-message" role="status">{{ saveMessage }}</p>

        <div class="exercises">
          <div v-for="({ block, exercise }, index) in exercises" :key="exercise.sourceId" class="exercise-item">
            <ExerciseRow :exercise="exercise" :block-name="block.block_name" :block-structure="block.structure" :original-position="originalPositions[exercise.sourceId]" :current-position="index + 1">
              <template #actions>
                <span v-if="draft?.edits[exercise.sourceId] || exercise.originalBlockName !== block.block_name || originalPositions[exercise.sourceId] !== index + 1" class="edited-badge">Changed</span>
                <button type="button" class="action-btn" :aria-label="`Move ${exercise.name} up`" :disabled="index === 0 || saving || !!editingId" @click="moveExercise(index, -1)">↑</button>
                <button type="button" class="action-btn" :aria-label="`Move ${exercise.name} down`" :disabled="index === exercises.length - 1 || saving || !!editingId" @click="moveExercise(index, 1)">↓</button>
                <button type="button" class="action-btn" :aria-label="`Edit ${exercise.name}`" :disabled="saving || !!editingId" @click="openEditor(exercise)">Edit</button>
              </template>
            </ExerciseRow>
            <form v-if="editingId === exercise.sourceId" class="edit-panel" @submit.prevent="applyEditor(exercise)">
              <h2>Edit {{ exercise.name }}</h2>
              <p>Coach suggested: {{ exercise.original.sets }} × {{ exercise.original.reps_or_duration }} · {{ workSecondsFor(exercise.original) }}s per set</p>
              <p v-if="block.structure === 'circuit'">Sets determine how many circuit rounds include this exercise.</p>
              <label>Sets / rounds <input v-model.number="editor.sets" type="number" min="1" max="50" step="1" required /></label>
              <label v-if="editorReps !== null">Repetitions per set <input :value="editorReps" type="number" min="1" max="500" step="1" required @input="changeReps" /></label>
              <label>Reps or duration description <input v-model="editor.reps_or_duration" type="text" maxlength="100" required placeholder="e.g. 10 reps or 30s per side" /></label>
              <label>Active seconds per set <input v-model.number="editor.allocated_seconds" type="number" min="1" max="1800" step="1" required /></label>
              <div class="edit-actions">
                <button type="submit" class="btn-primary">Apply</button>
                <button type="button" class="btn-secondary" @click="useSuggestion(exercise)">Use coach suggestion</button>
                <button type="button" class="btn-secondary" @click="editingId = null; saveError = ''">Cancel</button>
              </div>
            </form>
          </div>
        </div>

        <p v-if="!exercises.length" class="state-card">This flow has no exercises.</p>
        <div v-if="exercises.length" class="save-bar">
          <span v-if="dirty" class="edit-hint">Unsaved changes</span>
          <button v-if="dirty" type="button" class="btn-primary" :disabled="saving || !!editingId" @click="saveChanges">{{ saving ? 'Saving…' : 'Save changes' }}</button>
          <button v-if="dirty || (activeFlow.customization && !isCoachPlan(activeFlow))" type="button" class="btn-secondary" :disabled="saving" @click="resetToCoach">Restore coach's plan</button>
          <button v-if="saveError" type="button" class="btn-secondary" :disabled="saving" @click="reloadSaved">Reload saved flow</button>
        </div>
        <p v-if="hasUnsaved || editingId" class="edit-hint">Apply or cancel the editor and save changes before starting.</p>
        <div class="toolbar">
          <RouterLink to="/flows" class="btn-secondary">← Back to Library</RouterLink>
          <button v-if="exercises.length" type="button" class="btn-primary" :disabled="hasUnsaved || !!editingId || saving" @click="router.push(`/flows/${activeFlow.id}/run`)">Start Workout</button>
        </div>
      </template>
    </main>
  </div>
</template>

<style scoped>
.detail-page {
  min-height: 100vh;
  background: var(--bg);
  padding: 2rem 1rem;
}

.detail-main {
  max-width: 640px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.state-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  padding: 2rem;
  text-align: center;
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: 20px;
  color: var(--text-muted);
}

.header {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.header-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.btn-delete {
  flex-shrink: 0;
  padding: 0.5rem 0.8rem;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg-surface);
  color: #a52b2b;
  font: inherit;
  cursor: pointer;
}

.btn-delete:hover:not(:disabled) { border-color: #a52b2b; }
.btn-delete:focus-visible { outline: 2px solid #a52b2b; outline-offset: 2px; }
.btn-delete:disabled { opacity: 0.6; cursor: wait; }
.delete-error { color: #a52b2b; font-size: 0.9rem; }

.title {
  font-size: 1.5rem;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.badge {
  padding: 0.15rem 0.65rem;
  border-radius: 20px;
  font-size: 0.78rem;
  font-weight: 600;
  background: var(--accent-glow);
  color: var(--accent-strong);
}

.badge.focus {
  text-transform: capitalize;
}

.badge.muted {
  background: var(--bg-muted);
  color: var(--text-muted);
  font-weight: 500;
}

.summary {
  font-size: 0.92rem;
  color: var(--text);
}

.plan-time, .edit-hint { color: var(--text-muted); font-size: 0.85rem; }
.save-message { color: var(--success); font-size: 0.9rem; }
.summary strong { font-weight: 700; }

.exercises {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.exercise-item { display: flex; flex-direction: column; gap: 0.4rem; }
.action-btn {
  min-width: 38px;
  min-height: 36px;
  padding: 0.3rem 0.65rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-surface);
  color: var(--text);
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
}
.action-btn:hover:not(:disabled) { border-color: var(--accent); }
button:disabled { opacity: 0.5; cursor: not-allowed; }
.edited-badge { align-self: center; margin-right: auto; font-size: 0.75rem; color: var(--accent); font-weight: 700; }
.edit-panel {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--bg-surface);
  color: var(--text-muted);
  font-size: 0.85rem;
}
.edit-panel h2 { color: var(--text); font-size: 1rem; font-weight: 700; }
.edit-panel label { display: flex; flex-direction: column; gap: 0.2rem; color: var(--text); font-weight: 600; }
.edit-panel input {
  width: 100%;
  padding: 0.55rem 0.65rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
  color: var(--text);
  font: inherit;
}
.edit-actions, .save-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }

.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.btn-secondary {
  cursor: pointer;
  font: inherit;
  padding: 0.6rem 1.1rem;
  border: 1px solid var(--border);
  border-radius: 12px;
  color: var(--text);
  text-decoration: none;
  font-size: 0.9rem;
  font-weight: 600;
  background: var(--bg-surface);
}

.btn-secondary:hover {
  border-color: var(--accent);
}

.btn-primary {
  display: inline-block;
  cursor: pointer;
  text-decoration: none;
  padding: 0.65rem 1.25rem;
  background: var(--accent);
  color: white;
  border: none;
  border-radius: 12px;
  font-family: inherit;
  font-size: 0.9rem;
  font-weight: 700;
}

.btn-primary:hover {
  background: var(--accent-strong);
}
</style>
