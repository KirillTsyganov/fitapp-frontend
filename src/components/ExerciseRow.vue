<script>
import { ref } from 'vue'

// Only one row stays pinned open at a time.
const pinnedId = ref(null)
</script>

<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, useId, watch } from 'vue'
import StickmanPlayer from '@/components/StickmanPlayer.vue'
import { getWorkoutPose } from '@/utils/poseLookup.js'
import { copyText } from '@/utils/copyText.js'
import { workSecondsFor } from '@/utils/flowSteps.js'

const HOVER_DELAY_MS = 120
const HOVER_CLOSE_DELAY_MS = 80
const POPOVER_WIDTH = 340
const GAP = 8
const MARGIN = 8

const props = defineProps({
  exercise: { type: Object, required: true },
  blockName: { type: String, default: '' },
  blockStructure: { type: String, default: null },
  originalPosition: { type: Number, default: null },
  currentPosition: { type: Number, default: null },
})

const popId = useId()
const rootEl = ref(null)
const popEl = ref(null)
const hovering = ref(false)
const copyStatus = ref('')
const pos = reactive({ top: 0, left: 0, width: POPOVER_WIDTH, placement: 'below' })
let hoverTimer = null
let copyTimer = null
let mounted = true

async function copyName() {
  clearTimeout(copyTimer)
  try {
    await copyText(props.exercise.name)
    if (!mounted) return
    copyStatus.value = 'Copied'
  } catch {
    if (!mounted) return
    copyStatus.value = 'Could not copy'
  }
  copyTimer = setTimeout(() => { copyStatus.value = '' }, 2500)
}

const modalityClass = computed(() => `modality-${props.exercise.modality}`)
const pinned = computed(() => pinnedId.value === popId)
const open = computed(() => hovering.value || pinned.value)
const pattern = computed(() => (props.exercise.target_pattern ?? '').replace(/_/g, ' '))
const poseMatch = computed(() => getWorkoutPose(
  props.exercise.animation_slug, props.exercise.target_pattern, props.exercise.name, props.exercise.notes,
))

function onEnter(e) {
  if (e.pointerType !== 'mouse') return
  clearTimeout(hoverTimer)
  hoverTimer = setTimeout(() => {
    if (pinnedId.value !== popId) pinnedId.value = null
    hovering.value = true
  }, HOVER_DELAY_MS)
}

function onLeave(e) {
  if (e.pointerType !== 'mouse') return
  clearTimeout(hoverTimer)
  hoverTimer = setTimeout(() => (hovering.value = false), HOVER_CLOSE_DELAY_MS)
}

// Click pins the preview on every device; this is also the touch and keyboard path.
function togglePinned() {
  pinnedId.value = pinned.value ? null : popId
}

function close() {
  clearTimeout(hoverTimer)
  hovering.value = false
  if (pinned.value) pinnedId.value = null
}

function place() {
  const rect = rootEl.value?.getBoundingClientRect()
  if (!rect) return
  const vw = window.innerWidth
  const vh = window.innerHeight
  const height = popEl.value?.offsetHeight ?? 220
  const width = Math.min(POPOVER_WIDTH, vw - MARGIN * 2)
  const spaceBelow = vh - rect.bottom
  const below = spaceBelow >= height + GAP + MARGIN || spaceBelow >= rect.top

  const top = below ? rect.bottom + GAP : rect.top - GAP - height
  pos.placement = below ? 'below' : 'above'
  pos.top = Math.min(Math.max(top, MARGIN), Math.max(MARGIN, vh - height - MARGIN))
  pos.left = Math.min(Math.max(rect.left, MARGIN), Math.max(MARGIN, vw - width - MARGIN))
  pos.width = width
}

function onDocPointerDown(e) {
  if (pinned.value && !rootEl.value?.contains(e.target) && !popEl.value?.contains(e.target)) pinnedId.value = null
}

function listen(active) {
  const method = active ? 'addEventListener' : 'removeEventListener'
  window[method]('scroll', place, true)
  window[method]('resize', place)
  document[method]('pointerdown', onDocPointerDown)
}

watch(open, async (isOpen) => {
  listen(isOpen)
  if (isOpen) {
    await nextTick()
    place()
  }
})

watch(() => [props.currentPosition, props.blockName], async () => {
  if (open.value) {
    await nextTick()
    place()
  }
})

onBeforeUnmount(() => {
  mounted = false
  clearTimeout(copyTimer)
  clearTimeout(hoverTimer)
  listen(false)
  if (pinned.value) pinnedId.value = null
})
</script>

<template>
  <div
    ref="rootEl"
    class="exercise-row"
    :class="{ active: open }"
    @pointerenter="onEnter"
    @pointerleave="onLeave"
    @click="togglePinned"
    @keydown.esc="close"
  >
    <div class="row-main">
      <div class="row-title">
        <span class="ex-name">{{ exercise.name }}</span>
        <button type="button" class="copy-btn" :aria-label="`Copy exercise name: ${exercise.name}`" @click.stop="copyName">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="8" y="8" width="11" height="11" rx="2" />
            <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
          </svg>
          Copy
        </button>
        <span class="copy-status" role="status">{{ copyStatus }}</span>
        <span class="tag" :class="modalityClass">{{ exercise.modality }}</span>
        <span v-if="exercise.rpe" class="badge">RPE {{ exercise.rpe }}</span>
      </div>
      <span class="dose">{{ exercise.sets }} × {{ exercise.reps_or_duration }}</span>
    </div>

    <button
      type="button"
      class="info-btn"
      :aria-expanded="open"
      :aria-controls="popId"
      :aria-label="`Movement details: ${exercise.name}`"
    >
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </svg>
    </button>

    <div v-if="$slots.actions" class="row-actions" @click.stop>
      <slot name="actions" />
    </div>

    <Teleport to="body">
      <Transition name="preview">
        <div
          v-if="open"
          :id="popId"
          ref="popEl"
          class="preview"
          :class="[pos.placement, { pinned }]"
          :tabindex="pinned ? 0 : undefined"
          @keydown.esc="close"
          role="region"
          :aria-label="`${exercise.name} details`"
          :style="{ top: pos.top + 'px', left: pos.left + 'px', width: pos.width + 'px' }"
        >
          <div class="preview-head">
            <span class="preview-name">{{ exercise.name }}</span>
            <span class="tag" :class="modalityClass">{{ exercise.modality }}</span>
            <span v-if="exercise.rpe" class="badge">RPE {{ exercise.rpe }}</span>
          </div>

          <div v-if="poseMatch?.pose" class="preview-anim">
            <StickmanPlayer :pose-data="poseMatch.pose" :size="120" />
            <small>{{ poseMatch.fallback ? 'No matching animation yet; follow the form cues.' : (poseMatch.pose.guidance || 'Movement illustration; follow the form cues for this variation.') }}</small>
          </div>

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
              <dt>Coach's original suggestion</dt>
              <dd>{{ exercise.original.sets }} × {{ exercise.original.reps_or_duration }} · {{ workSecondsFor(exercise.original) }}s per set</dd>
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
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.exercise-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  padding: 0.85rem 1rem;
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}

.exercise-row:hover,
.exercise-row.active {
  border-color: var(--accent);
  background: var(--bg-soft);
}

.row-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.row-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.ex-name {
  font-weight: 700;
  font-size: 0.98rem;
  color: var(--text);
}

.copy-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  min-height: 36px;
  padding: 0.3rem 0.55rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg-surface);
  color: var(--accent-strong);
  font: inherit;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

.copy-btn:hover { border-color: var(--accent); }
.copy-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.copy-status { color: var(--text-muted); font-size: 0.78rem; }
.copy-status:empty { display: none; }

.dose {
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--text);
}

.tag {
  padding: 0.1rem 0.5rem;
  border-radius: 20px;
  font-size: 0.7rem;
  font-weight: 600;
  text-transform: capitalize;
  background: var(--accent-soft);
  color: var(--accent);
}

.badge {
  padding: 0.1rem 0.5rem;
  border-radius: 20px;
  font-size: 0.72rem;
  font-weight: 600;
  background: color-mix(in srgb, var(--highlight) 12%, transparent);
  color: color-mix(in srgb, var(--highlight) 80%, #000);
}

.badge.muted {
  background: var(--bg-muted);
  color: var(--text-muted);
}

.row-actions {
  flex-basis: 100%;
  display: flex;
  justify-content: flex-end;
  gap: 0.4rem;
}

.info-btn {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1px solid var(--border);
  background: none;
  color: var(--text-muted);
  font-size: 0.85rem;
  line-height: 1;
  cursor: pointer;
  opacity: 0.7;
  transition: opacity 0.15s, color 0.15s, border-color 0.15s;
}

.exercise-row:hover .info-btn,
.exercise-row.active .info-btn,
.info-btn:focus-visible {
  opacity: 1;
  color: var(--accent-strong);
  border-color: var(--accent);
}

.preview {
  position: fixed;
  z-index: 400;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  padding: 0.9rem 1rem;
  background: var(--surface);
  border: 1px solid var(--accent);
  border-radius: 14px;
  box-shadow: 0 10px 30px rgba(28, 31, 29, 0.14);
  max-height: calc(100dvh - 16px);
  overflow-y: auto;
  /* Hover previews must not steal the pointer; pinned previews can be scrolled. */
  pointer-events: none;
}

.preview.pinned { pointer-events: auto; }

.preview-head,
.preview-meta {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.preview-name {
  font-weight: 700;
  font-size: 1rem;
  color: var(--text);
}

.preview-anim {
  display: flex;
  justify-content: center;
  padding: 0.25rem 0;
  background: var(--bg-soft);
  border-radius: 10px;
}

.preview-sections {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.section {
  padding: 0.55rem 0.7rem;
  background: var(--bg-soft);
  border-radius: 10px;
}

.section.transition {
  border-left: 3px solid var(--timer-rest);
}

.section dt {
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-muted);
  margin-bottom: 0.15rem;
}

.section dd {
  font-size: 0.86rem;
  line-height: 1.5;
  color: var(--text);
}

.section dd.pattern {
  text-transform: capitalize;
  font-weight: 600;
}

.preview-enter-active,
.preview-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}

.preview-enter-from,
.preview-leave-to {
  opacity: 0;
}

.preview.below.preview-enter-from,
.preview.below.preview-leave-to {
  transform: translateY(-4px);
}

.preview.above.preview-enter-from,
.preview.above.preview-leave-to {
  transform: translateY(4px);
}

@media (prefers-reduced-motion: reduce) {
  .preview-enter-active,
  .preview-leave-active {
    transition: opacity 0.01s;
  }

  .preview.below.preview-enter-from,
  .preview.below.preview-leave-to,
  .preview.above.preview-enter-from,
  .preview.above.preview-leave-to {
    transform: none;
  }
}
</style>
