<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter, RouterView } from 'vue-router'
import NavBar from '@/components/NavBar.vue'
import { hasAuthToken } from '@/composables/useAuth.js'
import { syncWorkouts } from '@/composables/useWorkoutLog.js'
import { immersiveWorkout } from '@/composables/useWorkoutPresentation.js'

const route = useRoute()
const router = useRouter()
const navigationReady = ref(false)
const startupError = ref(false)

onMounted(() => {
  router.isReady().then(() => {
    navigationReady.value = true
    if (hasAuthToken()) syncWorkouts()
  }).catch(() => { startupError.value = true })
})

function retryStartup() {
  window.location.reload()
}

function syncWhenOnline() {
  if (hasAuthToken()) syncWorkouts()
}
onMounted(() => window.addEventListener('online', syncWhenOnline))
onBeforeUnmount(() => window.removeEventListener('online', syncWhenOnline))

const showShell = computed(() => !!route.meta?.requiresAuth)
const isImmersive = computed(() => route.name === 'coach-flow-detail' && immersiveWorkout.value)
</script>

<template>
  <main v-if="!navigationReady" class="startup" aria-live="polite">
    <span class="startup-mark" aria-hidden="true">◒</span>
    <strong>{{ startupError ? 'Could not open Quokka' : 'Opening Quokka…' }}</strong>
    <button v-if="startupError" class="startup-retry" @click="retryStartup">Try again</button>
  </main>
  <div v-else-if="showShell" class="app-shell">
    <NavBar v-if="!isImmersive" />
    <div class="app-content" :class="{ immersive: isImmersive }">
      <RouterView />
    </div>
  </div>
  <RouterView v-else />
</template>

<style>
.startup {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  background: var(--bg-page);
  color: var(--text-secondary);
}
.startup strong { font-weight: 600; }
.startup-mark { color: var(--accent); font-size: 2rem; line-height: 1; }
.startup-retry {
  padding: 0.6rem 1rem;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text-primary);
  font: inherit;
  cursor: pointer;
}

.app-shell {
  display: flex;
  min-height: 100vh;
}

.app-content {
  flex: 1;
  min-width: 0;
  margin-left: 220px;
}

.app-content.immersive {
  margin-left: 0;
  padding-top: 0;
}

@media (max-width: 768px) {
  .app-content:not(.immersive) {
    margin-left: 0;
    padding-top: 56px;
  }
}
</style>
