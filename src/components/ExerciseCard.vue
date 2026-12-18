<script setup>
import { computed } from 'vue'
import { getExercise } from '@/utils/exerciseRegistry.js'

const props = defineProps({
  exerciseName: {
    type: String,
    required: true,
  },
  reps: {
    type: Number,
    default: null,
  },
  variant: {
    type: String,
    enum: ['default', 'compact', 'inline'],
    default: 'default',
  },
  showFormCues: {
    type: Boolean,
    default: false,
  },
})

const exercise = computed(() => getExercise(props.exerciseName))
</script>

<template>
  <div class="exercise-card" :class="`variant-${variant}`">
    <div class="exercise-visual">
      <div class="stickman-wrapper" v-html="exercise.svg" />
      <div class="exercise-icon">{{ exercise.icon }}</div>
    </div>

    <div class="exercise-info">
      <div class="exercise-name">{{ exercise.name }}</div>
      
      <div v-if="reps" class="exercise-reps">
        {{ reps }} reps
      </div>

      <div v-if="exercise.muscleGroups.length" class="muscle-groups">
        <span v-for="muscle in exercise.muscleGroups" :key="muscle" class="muscle-tag">
          {{ muscle }}
        </span>
      </div>

      <div v-if="showFormCues && exercise.formCues" class="form-cues">
        <div class="form-cues-title">Form Tips:</div>
        <ul class="form-cues-list">
          <li v-for="(cue, idx) in exercise.formCues" :key="idx">{{ cue }}</li>
        </ul>
      </div>
    </div>
  </div>
</template>

<style scoped>
.exercise-card {
  display: flex;
  gap: 1rem;
  align-items: flex-start;
  padding: 1rem;
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: 12px;
}

.variant-compact {
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 0.75rem;
  gap: 0.5rem;
}

.variant-inline {
  flex-direction: row;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  border-radius: 10px;
}

.exercise-visual {
  position: relative;
  flex-shrink: 0;
  width: 80px;
  height: 80px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.variant-compact .exercise-visual,
.variant-inline .exercise-visual {
  width: 60px;
  height: 60px;
}

.stickman-wrapper {
  width: 100%;
  height: 100%;
  color: var(--accent);
  opacity: 0.9;
}

.exercise-icon {
  position: absolute;
  bottom: -4px;
  right: -4px;
  font-size: 1.75rem;
  line-height: 1;
  background: var(--bg);
  border-radius: 50%;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
}

.variant-compact .exercise-icon,
.variant-inline .exercise-icon {
  font-size: 1.3rem;
  width: 32px;
  height: 32px;
}

.exercise-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.variant-inline .exercise-info {
  gap: 0.25rem;
}

.exercise-name {
  font-size: 1rem;
  font-weight: 700;
  color: var(--text);
}

.variant-compact .exercise-name,
.variant-inline .exercise-name {
  font-size: 0.95rem;
}

.exercise-reps {
  font-size: 0.9rem;
  color: var(--text-muted);
  font-weight: 500;
}

.variant-inline .exercise-reps {
  font-size: 0.85rem;
}

.muscle-groups {
  display: flex;
  gap: 0.4rem;
  flex-wrap: wrap;
}

.variant-compact .muscle-groups {
  justify-content: center;
}

.muscle-tag {
  display: inline-block;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--accent-strong);
  background: var(--bg-soft);
  padding: 0.3rem 0.6rem;
  border-radius: 8px;
  text-transform: capitalize;
}

.form-cues {
  margin-top: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--border);
}

.form-cues-title {
  font-size: 0.8rem;
  font-weight: 700;
  color: var(--text-muted);
  margin-bottom: 0.4rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.form-cues-list {
  margin: 0;
  padding-left: 1.2rem;
  font-size: 0.8rem;
  color: var(--text-muted);
  line-height: 1.4;
}

.form-cues-list li {
  margin-bottom: 0.3rem;
}

.form-cues-list li:last-child {
  margin-bottom: 0;
}

/* Stickman animation on hover */
.exercise-visual:hover .stickman-wrapper {
  opacity: 1;
  animation: pulse-stickman 0.6s ease;
}

@keyframes pulse-stickman {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.05); }
}
</style>
