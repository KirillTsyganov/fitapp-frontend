<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AreaPicker from '@/components/AreaPicker.vue'
import { useBody } from '@/composables/useBody.js'
import { syncWorkouts } from '@/composables/useWorkoutLog.js'
import { ACTIVITIES, areaLabel, areaList, daysAgo, localDate, performedAt } from '@/utils/bodyAreas.js'

const { body, load, logActivity, deleteWorkout } = useBody()
const loadError = ref('')
const days = ref(28)
const formOpen = ref(false)
const saving = ref(false)
const formError = ref('')
const status = ref('')
const deletingId = ref(null)
const form = reactive({ activity: '', name: '', minutes: 30, day: localDate(), areas: [], secondary: [], clientId: '' })

const sets = (area) => (days.value === 7 ? area.sets_7d : area.sets_28d)
const highest = computed(() => Math.max(1, ...(body.value?.areas ?? []).map(sets)))
const summary = computed(() => (days.value === 7
  ? { workouts: body.value.workouts_7d, minutes: body.value.minutes_7d }
  : { workouts: body.value.workouts_28d, minutes: body.value.minutes_28d }))
const suggestion = computed(() => (body.value?.low_attention ?? []).slice(0, 3))
const askCoach = computed(() => ({
  name: 'coach', query: { ask: `Suggest a routine for my ${areaList(suggestion.value).toLowerCase()}.` },
}))

async function refresh() {
  loadError.value = ''
  try {
    await load()
  } catch (error) {
    loadError.value = error.message
  }
}

onMounted(async () => {
  await syncWorkouts() // include workouts still waiting on this device
  await refresh()
})

function openForm() {
  Object.assign(form, { minutes: 30, day: localDate(), clientId: crypto.randomUUID() })
  pickActivity(ACTIVITIES[0])
  formError.value = ''
  status.value = ''
  formOpen.value = true
}

function pickActivity(activity) {
  form.activity = activity.name
  form.name = activity.name === 'Other' ? '' : activity.name
  form.areas = [...activity.primary]
  form.secondary = activity.secondary
}

async function submit() {
  if (saving.value) return
  if (!form.areas.length) {
    formError.value = 'Pick at least one body area.'
    return
  }
  saving.value = true
  formError.value = ''
  try {
    await logActivity({
      client_id: form.clientId, // the same id on a retry, so nothing is saved twice
      name: form.name.trim(),
      modality: ACTIVITIES.find((a) => a.name === form.activity).modality,
      minutes: form.minutes,
      primary_areas: form.areas,
      secondary_areas: form.secondary.filter((a) => !form.areas.includes(a)),
      performed_at: performedAt(form.day),
    })
    formOpen.value = false
    status.value = `${form.name.trim()} added.`
    await refresh()
  } catch (error) {
    formError.value = error.message
  } finally {
    saving.value = false
  }
}

async function remove(entry) {
  if (deletingId.value || !window.confirm(`Delete “${entry.name}” from your training history?`)) return
  deletingId.value = entry.id
  status.value = ''
  try {
    await deleteWorkout(entry.id)
    await refresh()
  } catch (error) {
    status.value = error.message
  } finally {
    deletingId.value = null
  }
}

const entryDate = (entry) => new Date(entry.performed_at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
const entryMinutes = (entry) => Math.max(1, Math.round(entry.elapsed_seconds / 60))
</script>

<template>
  <div class="page">
    <main class="page-main">
      <div class="head">
        <h1>Body</h1>
        <button v-if="!formOpen" type="button" class="btn primary" @click="openForm">+ Log training</button>
      </div>
      <p v-if="status" role="status" class="muted">{{ status }}</p>

      <form v-if="formOpen" class="card" @submit.prevent="submit">
        <h2>Training done outside the app</h2>
        <label class="field">Activity
          <select :value="form.activity" @change="pickActivity(ACTIVITIES.find((a) => a.name === $event.target.value))">
            <option v-for="a in ACTIVITIES" :key="a.name">{{ a.name }}</option>
          </select>
        </label>
        <label v-if="form.activity === 'Other'" class="field">What did you do?
          <input v-model="form.name" type="text" maxlength="120" required placeholder="e.g. Tennis" />
        </label>
        <div class="field-row">
          <label class="field">Minutes <input v-model.number="form.minutes" type="number" min="1" max="600" step="1" required /></label>
          <label class="field">Day <input v-model="form.day" type="date" :max="localDate()" required /></label>
        </div>
        <AreaPicker v-model="form.areas" label="Areas that worked hardest" />
        <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
        <div class="actions">
          <button type="submit" class="btn primary" :disabled="saving">{{ saving ? 'Saving…' : 'Save' }}</button>
          <button type="button" class="btn" :disabled="saving" @click="formOpen = false">Cancel</button>
        </div>
      </form>

      <div v-if="loadError" class="card">
        <p class="form-error" role="alert">{{ loadError }}</p>
        <div><button type="button" class="btn" @click="refresh">Try again</button></div>
      </div>
      <p v-else-if="!body" class="muted">Loading your training…</p>

      <template v-if="body">
        <section v-if="!body.recent.length" class="card" aria-label="Get started">
          <h2>Let’s get moving</h2>
          <p>Do a routine, or log training you did elsewhere, and your body balance builds up here.</p>
          <div class="actions">
            <RouterLink to="/coach" class="btn primary">Talk to the coach</RouterLink>
            <RouterLink to="/flows" class="btn">My flows</RouterLink>
          </div>
        </section>

        <section v-if="suggestion.length" class="card" aria-label="Suggestion">
          <p>{{ areaList(suggestion) }} {{ suggestion.length > 1 ? 'have' : 'has' }} had little attention in the last 28 days.</p>
          <div><RouterLink :to="askCoach" class="btn">Ask the coach for a routine</RouterLink></div>
        </section>

        <section class="card" aria-label="Body balance">
          <div class="head">
            <h2>Balance</h2>
            <div class="actions" role="group" aria-label="Period">
              <button v-for="d in [7, 28]" :key="d" type="button" class="btn period" :class="{ primary: days === d }" :aria-pressed="days === d" @click="days = d">{{ d }} days</button>
            </div>
          </div>
          <p>{{ summary.workouts }} {{ summary.workouts === 1 ? 'session' : 'sessions' }} · {{ summary.minutes }} min</p>
          <ul class="areas">
            <li v-for="area in body.areas" :key="area.area">
              <span>{{ areaLabel(area.area) }}</span>
              <span class="track" aria-hidden="true"><span class="fill" :style="{ width: `${(sets(area) / highest) * 100}%` }" /></span>
              <span class="value">{{ sets(area) }} {{ sets(area) === 1 ? 'set' : 'sets' }}</span>
              <span class="muted last">{{ area.days_since === null && area.sets_28d ? 'Assisted only' : daysAgo(area.days_since) }}</span>
            </li>
          </ul>
          <p class="muted">Areas that only assist count as half a set. Training outside the app is estimated from its minutes.</p>
          <p v-if="!body.balance_known" class="muted">After three sessions in 28 days, areas that need attention are pointed out here.</p>
        </section>

        <section v-if="body.recent.length" class="card" aria-label="Recent training">
          <h2>Recent training</h2>
          <ul class="recent">
            <li v-for="entry in body.recent" :key="entry.id">
              <div class="entry">
                <strong>{{ entry.name }}</strong>
                <span class="muted">{{ entryDate(entry) }} · {{ entryMinutes(entry) }} min<template v-if="!entry.completed"> · stopped early</template></span>
                <span v-if="entry.areas.length" class="muted">{{ areaList(entry.areas) }}</span>
              </div>
              <button type="button" class="btn period" :aria-label="`Delete ${entry.name}, ${entryDate(entry)}`" :disabled="deletingId !== null" @click="remove(entry)">Delete</button>
            </li>
          </ul>
        </section>
      </template>
    </main>
  </div>
</template>

<style scoped src="@/assets/forms.css"></style>
<style scoped>
.head { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; }
.period { padding: 0.3rem 0.7rem; font-size: 0.8rem; }
.areas, .recent { display: flex; flex-direction: column; gap: 0.6rem; padding: 0; list-style: none; }
.areas li { display: grid; grid-template-columns: 6rem 1fr 4.5rem 5.5rem; align-items: center; gap: 0.6rem; font-size: 0.9rem; }
.track { height: 8px; border-radius: 6px; background: var(--surface-soft); overflow: hidden; }
.fill { display: block; height: 100%; border-radius: 6px; background: var(--accent); }
.value, .last { text-align: right; font-variant-numeric: tabular-nums; }
.recent li { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; padding-top: 0.6rem; border-top: 1px solid var(--border); }
.entry { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
.entry strong { font-weight: 600; }
@media (max-width: 480px) {
  .areas li { grid-template-columns: 5.5rem 1fr 4rem; }
  .last { display: none; }
}
</style>
