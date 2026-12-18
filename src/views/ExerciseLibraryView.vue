<script setup>
import { ref, computed } from 'vue'
import { getAllExercises } from '@/utils/exerciseRegistry.js'
import ExerciseCard from '@/components/ExerciseCard.vue'

const exercises = ref(getAllExercises())
const selectedExercise = ref(null)
const expandedExercise = ref(null)

const sortedExercises = computed(() => exercises.value.sort((a, b) => a.name.localeCompare(b.name)))

function toggleExpanded(exercise) {
  if (expandedExercise.value?.name === exercise.name) {
    expandedExercise.value = null
  } else {
    expandedExercise.value = exercise
  }
}
</script>

<template>
  <div class="page">
    <header class="page-header">
      <div>
        <h1 class="page-title">Exercise Library</h1>
        <p class="page-sub">Master proper form for every exercise in your flows.</p>
      </div>
    </header>

    <main class="exercises-grid">
      <div v-for="exercise in sortedExercises" :key="exercise.name" class="exercise-item">
        <div class="exercise-container" @click="toggleExpanded(exercise)">
          <ExerciseCard
            :exercise-name="exercise.name"
            :variant="expandedExercise?.name === exercise.name ? 'default' : 'compact'"
            :show-form-cues="expandedExercise?.name === exercise.name"
          />
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.page {
  min-height: 100vh;
  background: var(--bg);
  padding: 2rem 1rem 3rem;
}

.page-header {
  max-width: 1200px;
  margin: 0 auto 2rem;
}

.page-title {
  font-size: 2rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  margin: 0 0 0.5rem;
}

.page-sub {
  color: var(--text-muted);
  font-size: 1rem;
  margin: 0;
}

.exercises-grid {
  max-width: 1200px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 1rem;
}

.exercise-item {
  transition: transform 0.2s ease;
}

.exercise-container {
  cursor: pointer;
  border-radius: 12px;
  overflow: hidden;
  transition: box-shadow 0.2s ease;
}

.exercise-item:hover .exercise-container {
  box-shadow: 0 8px 24px rgba(46, 90, 72, 0.15);
}

.exercise-item:hover {
  transform: translateY(-2px);
}

@media (max-width: 768px) {
  .exercises-grid {
    grid-template-columns: 1fr;
  }

  .page-title {
    font-size: 1.5rem;
  }
}
</style>
