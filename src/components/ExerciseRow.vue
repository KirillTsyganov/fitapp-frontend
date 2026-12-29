<script setup>
import { computed, nextTick, ref, useId } from 'vue'
import StickmanPlayer from '@/components/StickmanPlayer.vue'
import { getWorkoutPose } from '@/utils/poseLookup.js'

const props = defineProps({
  exercise: { type: Object, required: true },
  blockName: { type: String, default: '' },
  blockStructure: { type: String, default: null },
  originalPosition: { type: Number, default: null },
  currentPosition: { type: Number, default: null },
  canClose: { type: Function, default: () => true },
})
const emit = defineEmits(['close'])
const popId = useId()
const dialog = ref(null)
const isOpen = ref(false)
const modalityClass = computed(() => `modality-${props.exercise.modality}`)
const pattern = computed(() => (props.exercise.target_pattern ?? '').replace(/_/g, ' '))
const poseMatch = computed(() => getWorkoutPose(
  props.exercise.animation_slug, props.exercise.name, props.exercise.notes,
))
async function open() {
  isOpen.value = true
  await nextTick()
  dialog.value?.showModal()
}
function close() {
  if (!props.canClose()) return
  dialog.value?.close()
  isOpen.value = false
  emit('close')
}
</script>

<template>
  <div class="exercise-row">
    <button type="button" class="row-main" :aria-label="`Movement details: ${exercise.name}`" @click="open">
      <span class="ex-name">{{ exercise.name }}</span>
      <span class="dose">{{ exercise.sets }} × {{ exercise.reps_or_duration }}</span>
    </button>
    <div v-if="$slots.actions" class="row-actions"><slot name="actions" /></div>
    <dialog ref="dialog" class="preview" :aria-labelledby="`${popId}-title`" @cancel.prevent="close">
      <div v-if="isOpen" class="preview-content">
        <button type="button" class="close-btn" aria-label="Close exercise details" @click="close">✕</button>
          <div class="preview-head">
            <h2 :id="`${popId}-title`" class="preview-name">{{ exercise.name }}</h2>
            <span class="tag" :class="modalityClass">{{ exercise.modality }}</span>
            <span v-if="exercise.rpe" class="badge">RPE {{ exercise.rpe }}</span>
          </div>

          <div v-if="poseMatch" class="preview-anim">
            <StickmanPlayer :pose-data="poseMatch.pose" :size="120" />
            <small>{{ poseMatch.pose.guidance || 'Movement illustration; follow the form cues for this variation.' }}</small>
          </div>
          <p v-else class="no-anim">No illustration for this exercise yet.{{ exercise.notes ? ' Follow the form cues below.' : '' }}</p>

          <div class="preview-meta">
            <span class="dose">{{ exercise.sets }} × {{ exercise.reps_or_duration }}</span>
            <span v-if="exercise.allocated_seconds" class="badge muted">~{{ exercise.allocated_seconds }}s / set</span>
            <span v-if="exercise.rest_seconds" class="badge muted">Rest {{ exercise.rest_seconds }}s</span>
          </div>

          <dl class="preview-sections">
            <div v-if="blockName" class="section">
              <dt>Flow section</dt>
              <dd>{{ blockName }}<template v-if="blockStructure === 'circuit'"> · Circuit</template></dd>
            </div>
            <div v-if="exercise.original" class="section">
              <dt>Original plan</dt>
              <dd>{{ exercise.original.sets }} × {{ exercise.original.reps_or_duration }} · {{ exercise.original.allocated_seconds }}s per set</dd>
              <dd>Original position: {{ originalPosition }}<template v-if="currentPosition !== originalPosition"> · now {{ currentPosition }}</template></dd>
              <dd v-if="exercise.originalBlockName !== blockName">Originally in {{ exercise.originalBlockName }}</dd>
            </div>
            <div v-if="pattern" class="section">
              <dt>Movement pattern</dt>
              <dd class="pattern">{{ pattern }}</dd>
            </div>
            <div v-if="exercise.notes" class="section">
              <dt>Form cues</dt>
              <dd>{{ exercise.notes }}</dd>
            </div>
            <div v-if="exercise.transition_notes" class="section transition">
              <dt>Transition</dt>
              <dd>{{ exercise.transition_notes }}</dd>
            </div>
          </dl>
        <slot name="details-actions" />
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.exercise-row { display:flex; align-items:center; gap:.75rem; padding:.3rem .45rem .3rem 1rem; border:1px solid var(--border); border-radius:12px; background:var(--surface); }
.exercise-row:hover { border-color:var(--accent); }
.row-main { display:flex; align-items:center; justify-content:space-between; text-align:left; gap:1rem; flex:1; min-width:0; padding:.65rem 0; border:0; background:none; color:var(--text-primary); font:inherit; cursor:pointer; }
.ex-name { font-weight:700; font-size:.95rem; }
.dose { font-size:.85rem; color:var(--text-secondary); }
.row-main .dose { flex-shrink:0; }
@media (max-width: 420px) { .row-main { flex-wrap:wrap; gap:.25rem .75rem; } }
.row-actions { display:flex; align-items:center; gap:.3rem; }
.preview { position:fixed; inset:0; width:100%; height:100%; max-width:none; max-height:none; margin:0; padding:0; border:0; background:var(--bg-page); color:var(--text-primary); overflow-y:auto; }
.preview::backdrop { background:rgba(0,0,0,.55); }
.preview-content { max-width:640px; margin:auto; padding: max(1.5rem, env(safe-area-inset-top)) 1.25rem 2rem; display:flex; flex-direction:column; gap:1rem; }
.close-btn { align-self:flex-end; border:1px solid var(--border); border-radius:9px; background:var(--surface); color:var(--text-primary); padding:.6rem .8rem; cursor:pointer; }
.preview-head, .preview-meta { display:flex; align-items:center; gap:.5rem; flex-wrap:wrap; }
.preview-name { font-size:1.5rem; margin-right:auto; }
.tag, .badge { padding:.15rem .55rem; border-radius:20px; font-size:.75rem; font-weight:600; background:var(--accent-soft); color:var(--accent); }
.badge.muted { background:var(--border); color:var(--text-secondary); }
.preview-anim { display:flex; flex-direction:column; align-items:center; gap:.4rem; padding:1rem; background:var(--surface-soft); border-radius:12px; text-align:center; color:var(--text-secondary); }
.no-anim { padding:.8rem; background:var(--surface-soft); border-radius:12px; text-align:center; font-size:.85rem; color:var(--text-secondary); }
.preview-sections { display:flex; flex-direction:column; gap:.6rem; }
.section { padding:.8rem; background:var(--surface-soft); border-radius:10px; }
.section.transition { border-left:3px solid var(--timer-rest); }
.section dt { font-size:.7rem; font-weight:700; text-transform:uppercase; letter-spacing:.06em; color:var(--text-secondary); margin-bottom:.25rem; }
.section dd { font-size:.9rem; line-height:1.5; }
.section dd.pattern { text-transform:capitalize; }
</style>
