<script setup>
import { nextTick, onBeforeUnmount, ref } from 'vue'
import FlowCardPreview from '@/components/FlowCardPreview.vue'
import { createHoldGesture } from '@/utils/holdGesture.js'

defineProps({
  flow: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  deleting: { type: Boolean, default: false },
})
const emit = defineEmits(['delete'])
const actionsVisible = ref(false)
const deleteButton = ref(null)
const cardElement = ref(null)
let suppressClick = false
let clearClickTimer = null
let lastPointerType = ''

const hold = createHoldGesture(() => {
  actionsVisible.value = true
  suppressClick = true
})

function pointerDown(event) {
  lastPointerType = event.pointerType
  if (!event.isPrimary || event.button !== 0 || event.target.closest('button')) return
  clearTimeout(clearClickTimer)
  suppressClick = false
  hold.start(event)
}

function pointerUp(event) {
  if (hold.end(event)) {
    // Touch browsers can synthesize a click after pointerup; don't follow the card link.
    clearClickTimer = setTimeout(() => { suppressClick = false }, 800)
  }
}

function clickCapture(event) {
  if (suppressClick && event.detail !== 0 && event.target.closest('a')) {
    event.preventDefault()
    event.stopPropagation()
    suppressClick = false
  }
}

function contextMenu(event) {
  if (lastPointerType === 'touch' || lastPointerType === 'pen') event.preventDefault()
}

async function showActions() {
  actionsVisible.value = true
  await nextTick()
  deleteButton.value?.focus()
}

async function closeActions() {
  actionsVisible.value = false
  await nextTick()
  cardElement.value?.querySelector('a')?.focus()
}

onBeforeUnmount(() => {
  hold.reset()
  clearTimeout(clearClickTimer)
})
</script>

<template>
  <div
    ref="cardElement"
    class="flow-item"
    @pointerdown="pointerDown"
    @pointermove="hold.move"
    @pointerup="pointerUp"
    @pointercancel="hold.reset"
    @pointerleave="hold.reset"
    @click.capture="clickCapture"
    @contextmenu="contextMenu"
    @keydown.esc="closeActions"
  >
    <FlowCardPreview :flow="flow" />
    <!-- Focusable alternative for keyboard users; touch and mouse users can press and hold. -->
    <button v-if="!actionsVisible" type="button" class="keyboard-actions" :aria-label="`Show actions for ${flow.name}`" @click="showActions">
      Show actions
    </button>
    <div v-if="actionsVisible" class="actions">
      <button ref="deleteButton" type="button" class="btn-delete" :aria-label="`Delete ${flow.name}`" :disabled="busy" @click="emit('delete', flow)">
        {{ deleting ? 'Deleting…' : 'Delete' }}
      </button>
      <button type="button" class="btn-close" :aria-label="`Close actions for ${flow.name}`" :disabled="busy" @click="closeActions">×</button>
    </div>
  </div>
</template>

<style scoped>
.flow-item {
  position: relative;
  min-width: 0;
  height: 100%;
  touch-action: pan-y;
  user-select: none;
  -webkit-touch-callout: none;
}
.flow-item > a { height: 100%; }
.keyboard-actions {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.keyboard-actions:focus-visible {
  z-index: 2;
  top: 0.4rem;
  right: 0.4rem;
  width: auto;
  height: auto;
  padding: 0.4rem;
  clip-path: none;
}
.actions {
  position: absolute;
  z-index: 1;
  inset: 0;
  border-radius: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  background: color-mix(in srgb, var(--surface) 94%, transparent);
  border: 1px solid var(--border);
}
.btn-delete, .btn-close {
  padding: 0.6rem 0.9rem;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--surface);
  color: #a52b2b;
  font: inherit;
  cursor: pointer;
}
.btn-close { color: var(--text-primary); font-size: 1.15rem; line-height: 1; }
.btn-delete:hover:not(:disabled) { border-color: #a52b2b; }
.btn-delete:focus-visible, .btn-close:focus-visible { outline: 2px solid #a52b2b; outline-offset: 2px; }
button:disabled { opacity: 0.6; cursor: wait; }
</style>
