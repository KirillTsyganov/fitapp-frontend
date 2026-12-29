<script setup>
import { reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import AreaPicker from '@/components/AreaPicker.vue'
import { useCoach } from '@/composables/useCoach.js'
import { singleExerciseRoutine } from '@/utils/bodyAreas.js'

const TYPES = [
  { value: 'calisthenics', label: 'Bodyweight' },
  { value: 'weights', label: 'Weights' },
  { value: 'mobility', label: 'Mobility or stretch' },
  { value: 'yoga', label: 'Yoga' },
  { value: 'cardio', label: 'Cardio' },
]
const router = useRouter()
const { saveRoutine, errorMessage } = useCoach()
const form = reactive({ name: '', modality: 'calisthenics', unit: 'reps', amount: 10, sets: 3, rest: 60, areas: [] })
const saving = ref(false)
const error = ref('')

async function submit() {
  if (saving.value) return
  if (!form.name.trim() || !form.areas.length) {
    error.value = 'Give the exercise a name and pick at least one body area.'
    return
  }
  saving.value = true
  error.value = ''
  try {
    const flow = await saveRoutine(singleExerciseRoutine(form))
    await router.replace(`/flows/${flow.id}`)
  } catch (err) {
    error.value = err.message
    errorMessage.value = null // shown here, not on the coach page
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="page">
    <main class="page-main">
      <h1>Single exercise</h1>
      <form class="card" @submit.prevent="submit">
        <label class="field">Exercise <input v-model="form.name" type="text" maxlength="100" required placeholder="e.g. Pull-ups" /></label>
        <label class="field">Type
          <select v-model="form.modality"><option v-for="t in TYPES" :key="t.value" :value="t.value">{{ t.label }}</option></select>
        </label>
        <div class="field-row">
          <label class="field">Count in
            <select v-model="form.unit"><option value="reps">Reps</option><option value="seconds">Seconds</option></select>
          </label>
          <label class="field">{{ form.unit === 'reps' ? 'Reps per set' : 'Seconds per set' }}
            <input v-model.number="form.amount" type="number" min="1" :max="form.unit === 'reps' ? 200 : 1800" step="1" required />
          </label>
          <label class="field">Sets <input v-model.number="form.sets" type="number" min="1" max="20" step="1" required /></label>
          <label class="field">Rest (seconds) <input v-model.number="form.rest" type="number" min="5" max="600" step="1" required /></label>
        </div>
        <AreaPicker v-model="form.areas" label="Areas it trains most" />
        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
        <div class="actions">
          <button type="submit" class="btn primary" :disabled="saving">{{ saving ? 'Saving…' : 'Save and open' }}</button>
          <RouterLink to="/flows" class="btn">Cancel</RouterLink>
        </div>
        <p class="muted">It is kept in My Flows, so you can start it again any time.</p>
      </form>
    </main>
  </div>
</template>

<style scoped src="@/assets/forms.css"></style>
