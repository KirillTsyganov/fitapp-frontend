<script setup>
import { BODY_AREAS } from '@/utils/bodyAreas.js'

const areas = defineModel({ type: Array, required: true })
defineProps({ label: { type: String, default: 'Body areas' } })

function toggle(value) {
  areas.value = areas.value.includes(value) ? areas.value.filter((a) => a !== value) : [...areas.value, value]
}
</script>

<template>
  <div role="group" :aria-label="label">
    <span class="picker-label">{{ label }}</span>
    <div class="picker">
      <button v-for="area in BODY_AREAS" :key="area.value" type="button" class="area" :class="{ active: areas.includes(area.value) }" :aria-pressed="areas.includes(area.value)" @click="toggle(area.value)">{{ area.label }}</button>
    </div>
  </div>
</template>

<style scoped>
.picker-label { display: block; margin-bottom: 0.4rem; font-size: 0.85rem; font-weight: 600; }
.picker { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.area {
  padding: 0.35rem 0.8rem;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: var(--surface);
  color: var(--text-primary);
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
}
.area.active { background: var(--accent); border-color: var(--accent); color: white; }
.area:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
</style>
