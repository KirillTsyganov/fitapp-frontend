<script setup>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRoute, useRouter, RouterLink, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { useCoach } from '@/composables/useCoach.js'
import { reportAnimationGaps } from '@/composables/useAnimationGaps.js'
import ExerciseRow from '@/components/ExerciseRow.vue'
import TimerRing from '@/components/TimerRing.vue'
import FlowRunnerView from '@/views/FlowRunnerView.vue'
import { buildTimeline, formatClock, orderBlocks } from '@/utils/flowSteps.js'
import { createFlowDraft, effectiveRoutine, isCoachOrder, isCoachPlan, moveFlowExercise, resetFlowOrder, updateExerciseDraft } from '@/utils/flowCustomization.js'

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
const runner = ref(null)
const workoutActive = ref(false)
const draggingId = ref(null)
const dropTargetId = ref(null)
const reorderStatus = ref('')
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
  reportAnimationGaps(flow)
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
  editor.allocated_seconds = exercise.allocated_seconds
  editorBaseline.value = JSON.stringify(editor)
  saveError.value = ''
}

function closeEditor() {
  editingId.value = null
  saveError.value = ''
}

function canCloseExercise() {
  return !editorDirty.value || window.confirm('Discard your unsaved exercise edits?')
}

function beginWorkout() {
  if (hasUnsaved.value || saving.value) return
  workoutActive.value = true
  runner.value?.start()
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
  editor.allocated_seconds = exercise.original.allocated_seconds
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
  closeEditor()
  saveMessage.value = ''
}

function moveExercise(sourceId, targetId) {
  const from = exercises.value.findIndex(({ exercise }) => exercise.sourceId === sourceId)
  const to = exercises.value.findIndex(({ exercise }) => exercise.sourceId === targetId)
  if (from < 0 || to < 0 || from === to || editingId.value || saving.value) return
  const affected = exercises.value.slice(Math.min(from, to), Math.max(from, to) + 1)
  if (affected.some(({ block }) => block.sourceBlockIndex !== affected[0].block.sourceBlockIndex) &&
      !window.confirm('Move exercises across sections? Exercises will follow their new section’s circuit or linear structure.')) return
  const name = exercises.value[from].exercise.name
  draft.value = moveFlowExercise(activeFlow.value, draft.value, sourceId, targetId)
  reorderStatus.value = `${name} moved to position ${to + 1} of ${exercises.value.length}.`
  saveError.value = ''
  saveMessage.value = ''
}

function startDrag(event, id) {
  if (event.button !== 0 || saving.value || editingId.value) return
  draggingId.value = id
  dropTargetId.value = id
  event.currentTarget.setPointerCapture(event.pointerId)
}

function dragOver(event) {
  if (!draggingId.value) return
  const item = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-exercise-id]')
  dropTargetId.value = item?.dataset.exerciseId ?? null
  if (event.clientY < 70) window.scrollBy(0, -15)
  else if (event.clientY > window.innerHeight - 70) window.scrollBy(0, 15)
}

function endDrag(event, cancelled = false) {
  if (!draggingId.value) return
  const source = draggingId.value, target = dropTargetId.value
  draggingId.value = null
  dropTargetId.value = null
  if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  if (!cancelled && target) moveExercise(source, target)
}

async function keyboardMove(index, direction, event) {
  const target = exercises.value[index + direction]
  const handle = event.currentTarget
  if (target) moveExercise(exercises.value[index].exercise.sourceId, target.exercise.sourceId)
  await nextTick()
  handle.focus()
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

function resetOrder() {
  if (!draft.value || saving.value || editingId.value || isCoachOrder(activeFlow.value, draft.value)) return
  if (!window.confirm('Restore the original exercise order and sections? Your exercise settings will stay unchanged.')) return
  draft.value = resetFlowOrder(activeFlow.value, draft.value)
  saveError.value = ''
  saveMessage.value = dirty.value
    ? 'Original order restored. Save changes to keep it.'
    : 'Original order restored.'
}

function resetToCoach() {
  if (!window.confirm('Restore the original order and exercise settings? Save to keep the reset.')) return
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
const editingEntry = computed(() => exercises.value.find(({ exercise }) => exercise.sourceId === editingId.value))
const originalPositions = computed(() => {
  const originalBlocks = (activeFlow.value?.routine_data?.blocks ?? []).map((block, index) => ({ ...block, sourceBlockIndex: index }))
  const ids = orderBlocks(originalBlocks).flatMap((block) => block.exercises.map((_, index) => `${block.sourceBlockIndex}:${index}`))
  return Object.fromEntries(ids.map((id, index) => [id, index + 1]))
})
const estimatedSeconds = computed(() => buildTimeline(routine.value?.blocks).totalSeconds)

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
  <div v-show="!workoutActive" class="detail-page">
    <main class="detail-main">
      <div v-if="loading || deleting" class="state-card">{{ deleting ? 'Deleting flow…' : 'Loading flow...' }}</div>

      <div v-else-if="loadError || !activeFlow" class="state-card">
        <p>{{ loadError || 'Flow not found.' }}</p>
        <RouterLink to="/flows" class="btn-secondary">← Back to Library</RouterLink>
      </div>

      <template v-else>
        <header class="header">
          <details class="routine-details">
            <summary><h1 class="title">{{ activeFlow.name }}</h1><span aria-hidden="true" class="chevron">⌄</span></summary>
            <div class="routine-description">
              <p v-if="routine?.workout_summary">{{ routine.workout_summary }}</p>
              <p v-if="activeFlow.target_focus"><strong>Focus:</strong> {{ activeFlow.target_focus }}</p>
              <p>Original target: {{ activeFlow.duration_minutes }} min</p>
            </div>
          </details>
          <p v-if="deleteError" class="delete-error" role="alert">{{ deleteError }}</p>
        </header>
        <div class="clock">
          <TimerRing :progress="0" color="var(--highlight)" size="240px">
            <div class="ring-time">{{ formatClock(estimatedSeconds) }}</div>
            <div class="ring-sub">total time</div>
          </TimerRing>
          <button v-if="exercises.length" type="button" class="btn-primary begin" :disabled="hasUnsaved || !!editingId || saving" @click="beginWorkout">Begin Workout</button>
          <p v-if="hasUnsaved || editingId" class="edit-hint">Apply or cancel the editor and save changes before starting.</p>
        </div>
        <h2 v-if="exercises.length" class="exercises-title">Exercises</h2>
        <p class="sr-only" role="status" aria-live="polite">{{ reorderStatus }}</p>
        <p v-if="saveError && !editingId" class="delete-error" role="alert">{{ saveError }}</p>
        <p v-if="saveMessage" class="save-message" role="status">{{ saveMessage }}</p>

        <div class="exercises">
          <div v-for="({ block, exercise }, index) in exercises" :key="exercise.sourceId" class="exercise-item" :data-exercise-id="exercise.sourceId" :class="{ dragging: draggingId === exercise.sourceId, 'drop-target': draggingId && dropTargetId === exercise.sourceId && draggingId !== exercise.sourceId }">
            <ExerciseRow :exercise="exercise" :block-name="block.block_name" :block-structure="block.structure" :original-position="originalPositions[exercise.sourceId]" :current-position="index + 1" :can-close="canCloseExercise" @close="closeEditor">
              <template #actions>
                <span v-if="draft?.edits[exercise.sourceId] || exercise.originalBlockName !== block.block_name || originalPositions[exercise.sourceId] !== index + 1" class="edited-badge">Changed</span>
                <button type="button" class="action-btn drag-handle" :aria-label="`Reorder ${exercise.name}, position ${index + 1} of ${exercises.length}. Use up and down arrow keys.`" :disabled="saving || !!editingId || exercises.length < 2" @pointerdown.stop.prevent="startDrag($event, exercise.sourceId)" @pointermove="dragOver" @pointerup="endDrag" @pointercancel="endDrag($event, true)" @lostpointercapture="endDrag($event, true)" @keydown.up.prevent="keyboardMove(index, -1, $event)" @keydown.down.prevent="keyboardMove(index, 1, $event)"><span aria-hidden="true">⠿</span></button>
              </template>
              <template #details-actions>
                <button v-if="editingId !== exercise.sourceId" type="button" class="btn-secondary" :disabled="saving" @click="openEditor(exercise)">Edit exercise</button>
                <form v-if="editingId === exercise.sourceId && editingEntry" class="edit-panel" @submit.prevent="applyEditor(editingEntry.exercise)">
                  <h2 id="edit-title">Edit {{ editingEntry.exercise.name }}</h2>
                  <p>Original: {{ editingEntry.exercise.original.sets }} × {{ editingEntry.exercise.original.reps_or_duration }} · {{ editingEntry.exercise.original.allocated_seconds }}s per set</p>
                  <p v-if="editingEntry.block.structure === 'circuit'">Sets determine how many circuit rounds include this exercise.</p>
                  <p v-if="saveError" class="delete-error" role="alert">{{ saveError }}</p>
                  <label>Sets / rounds <input v-model.number="editor.sets" type="number" min="1" max="50" step="1" required /></label>
                  <label v-if="editorReps !== null">Repetitions per set <input :value="editorReps" type="number" min="1" max="500" step="1" required @input="changeReps" /></label>
                  <label>Reps or duration description <input v-model="editor.reps_or_duration" type="text" maxlength="100" required placeholder="e.g. 10 reps or 30s per side" /></label>
                  <label>Active seconds per set <input v-model.number="editor.allocated_seconds" type="number" min="1" max="1800" step="1" required /></label>
                  <div class="edit-actions">
                    <button type="submit" class="btn-primary">Apply</button>
                    <button type="button" class="btn-secondary" @click="useSuggestion(editingEntry.exercise)">Use original</button>
                    <button type="button" class="btn-secondary" @click="closeEditor">Cancel</button>
                  </div>
                </form>
              </template>
            </ExerciseRow>
          </div>
        </div>

        <div v-if="exercises.length > 1" class="order-controls">
          <p class="edit-hint">Press and drag the grip to reorder exercises. Moving across sections changes their circuit or linear grouping. Keyboard: focus the grip and use the up or down arrow key.</p>
          <button type="button" class="btn-secondary" :disabled="saving || !!editingId || isCoachOrder(activeFlow, draft)" @click="resetOrder">Reset to original order</button>
        </div>

        <p v-if="!exercises.length" class="state-card">This flow has no exercises.</p>
        <div v-if="exercises.length" class="save-bar">
          <span v-if="dirty" class="edit-hint">Unsaved changes</span>
          <button v-if="dirty" type="button" class="btn-primary" :disabled="saving || !!editingId" @click="saveChanges">{{ saving ? 'Saving…' : 'Save changes' }}</button>
          <button v-if="dirty || (activeFlow.customization && !isCoachPlan(activeFlow))" type="button" class="btn-secondary" :disabled="saving" @click="resetToCoach">Restore original plan</button>
          <button v-if="saveError" type="button" class="btn-secondary" :disabled="saving" @click="reloadSaved">Reload saved flow</button>
        </div>
        <div class="toolbar">
          <RouterLink to="/flows" class="btn-secondary">← Back to Library</RouterLink>
          <button type="button" class="btn-delete" :disabled="deleting" @click="confirmDelete">Delete flow</button>
        </div>
      </template>
    </main>
  </div>
  <FlowRunnerView v-if="!loading && activeFlow" v-show="workoutActive" ref="runner" @exit="workoutActive = false" />
</template>

<style scoped>
.routine-details summary { display:flex; align-items:center; gap:.5rem; padding:.6rem 0; cursor:pointer; list-style:none; }
.routine-details summary::-webkit-details-marker { display:none; }
.chevron { color:var(--text-secondary); font-size:1.2rem; }
.routine-details[open] .chevron { transform:rotate(180deg); }
.routine-description { display:flex; flex-direction:column; gap:.5rem; color:var(--text-secondary); line-height:1.5; padding:.5rem 0; }
.clock { display:flex; flex-direction:column; align-items:center; gap:1.1rem; text-align:center; }
.ring-time { font-size:3.5rem; font-weight:700; letter-spacing:-.03em; line-height:1; font-variant-numeric:tabular-nums; }
.ring-sub { font-size:.72rem; color:var(--text-secondary); text-transform:uppercase; letter-spacing:.08em; }
.begin { padding:.8rem 1.75rem !important; font-size:.95rem !important; }
.exercises-title { font-size:1rem; margin-bottom:-1rem; }

.detail-page {
  min-height: 100vh;
  background: var(--bg-page);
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
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 20px;
  color: var(--text-secondary);
}

.header {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.btn-delete {
  flex-shrink: 0;
  padding: 0.5rem 0.8rem;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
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

.edit-hint { color: var(--text-secondary); font-size: 0.85rem; }
.order-controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; }
.order-controls .edit-hint { flex: 1 1 300px; }
.save-message { color: var(--success); font-size: 0.9rem; }

.exercises {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.exercise-item { display: flex; flex-direction: column; gap: 0.4rem; border-radius: 14px; }
.exercise-item.dragging { opacity: 0.5; }
.exercise-item.drop-target { outline: 2px solid var(--accent); outline-offset: 2px; }
.drag-handle { touch-action: none; cursor: grab; font-size: 1.35rem; line-height: 1; }
.drag-handle:active { cursor: grabbing; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.action-btn {
  min-width: 38px;
  min-height: 36px;
  padding: 0.3rem 0.65rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text-primary);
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
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 0.85rem;
}
.edit-panel h2 { color: var(--text-primary); font-size: 1rem; font-weight: 700; }
.edit-panel label { display: flex; flex-direction: column; gap: 0.2rem; color: var(--text-primary); font-weight: 600; }
.edit-panel input {
  width: 100%;
  padding: 0.55rem 0.65rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-page);
  color: var(--text-primary);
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
  color: var(--text-primary);
  text-decoration: none;
  font-size: 0.9rem;
  font-weight: 600;
  background: var(--surface);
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
  background: var(--accent-hover);
}
</style>
