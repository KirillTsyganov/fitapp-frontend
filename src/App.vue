<script setup>
import { computed } from 'vue'
import { useRoute, RouterView } from 'vue-router'
import NavBar from '@/components/NavBar.vue'
import { immersiveWorkout } from '@/composables/useWorkoutPresentation.js'

const route = useRoute()
const showShell = computed(() => !!route.meta?.requiresAuth)
const isImmersive = computed(() => route.name === 'coach-flow-run' && immersiveWorkout.value)
</script>

<template>
  <div v-if="showShell" class="app-shell">
    <NavBar v-if="!isImmersive" />
    <div class="app-content" :class="{ immersive: isImmersive }">
      <RouterView />
    </div>
  </div>
  <RouterView v-else />
</template>

<style>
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
