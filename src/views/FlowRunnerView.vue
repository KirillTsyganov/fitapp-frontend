<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { useCoach } from '@/composables/useCoach.js'
import { buildTimeline, formatClock } from '@/utils/flowSteps.js'
import { effectiveRoutine } from '@/utils/flowCustomization.js'
import TimerRing from '@/components/TimerRing.vue'
import StickmanPlayer from '@/components/StickmanPlayer.vue'
import { getWorkoutPose } from '@/utils/poseLookup.js'
import { setupCue } from '@/utils/poseResolver.js'
import { immersiveWorkout } from '@/composables/useWorkoutPresentation.js'
import { createWakeLock } from '@/utils/wakeLock.js'
import { completedSets, isSetDone } from '@/utils/workoutResult.js'
import { recordWorkout } from '@/composables/useWorkoutLog.js'

const TICK_MS = 200
const COUNTDOWN_SECONDS = 3
const emit = defineEmits(['exit'])

// Lives inside the flow page, which loads the flow and calls start().
const { activeFlow } = useCoach()

const index = ref(0)
const timeLeft = ref(0)
const elapsed = ref(0)
const isRunning = ref(false)
const isPaused = ref(false)
const isComplete = ref(false)
const muted = ref(false)
const saveState = ref('') // '' | 'saving' | 'saved' | 'pending' | 'failed'

watch(isRunning, (running) => { immersiveWorkout.value = running }, { flush: 'sync' })

const wakeLock = createWakeLock()
watch(() => isRunning.value && !isPaused.value, (active) => { active ? wakeLock.enable() : wakeLock.disable() })

// One wall-clock timeline: step and time-left are derived from elapsed time, so throttled tabs catch up.
let timerId = null
let startedAt = 0
let pausedAt = 0
let audioCtx = null
// Skipping moves the clock forward, so skipped time is kept apart from time really spent.
let skippedSeconds = 0
let skippedSets = new Set()

const routine = computed(() => effectiveRoutine(activeFlow.value))
const timeline = computed(() => buildTimeline(routine.value?.blocks))
const steps = computed(() => timeline.value.steps)
const totalSeconds = computed(() => timeline.value.totalSeconds)
const step = computed(() => steps.value[index.value] ?? null)
const isRest = computed(() => step.value?.kind === 'rest')
const nextWork = computed(() => steps.value.slice(index.value + 1).find((s) => s.kind === 'work') ?? null)
const poseMatch = computed(() => {
  const ex = step.value?.exercise
  return ex ? getWorkoutPose(ex.animation_slug, ex.name, ex.notes) : null
})
const overallPct = computed(() => (totalSeconds.value ? Math.min(100, (elapsed.value / totalSeconds.value) * 100) : 0))
const isCountingDown = computed(
  () => isRunning.value && !isPaused.value && timeLeft.value >= 1 && timeLeft.value <= COUNTDOWN_SECONDS,
)

const ringProgress = computed(() => {
  if (!isRunning.value || !step.value) return 0
  return Math.min(1, Math.max(0, (elapsed.value - step.value.startAt) / step.value.seconds))
})

const setLabel = computed(() => {
  const s = step.value
  if (!s || s.kind !== 'work') return ''
  return s.circuit
    ? `Round ${s.set} of ${s.totalSets} · Station ${s.station}/${s.stations}`
    : `Set ${s.set} of ${s.totalSets}`
})

watch(() => activeFlow.value?.id, stop)

function beforeUnload(event) {
  if (isRunning.value) {
    event.preventDefault()
    event.returnValue = ''
  }
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeRouteLeave(confirmStop)
onBeforeRouteUpdate(confirmStop)

onUnmounted(() => {
  window.removeEventListener('beforeunload', beforeUnload)
  immersiveWorkout.value = false
  wakeLock.disable()
  clearTimer()
  audioCtx?.close()
})

function unlockAudio() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  if (!AudioCtx) return
  audioCtx ??= new AudioCtx()
  audioCtx.resume?.()?.catch(() => {}) // rejects if the page is left first
}

function beep(frequency, ms = 110) {
  if (muted.value || !audioCtx) return
  const osc = audioCtx.createOscillator()
  const gain = audioCtx.createGain()
  const t = audioCtx.currentTime
  osc.frequency.value = frequency
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.06, t + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000)
  osc.connect(gain).connect(audioCtx.destination)
  osc.start(t)
  osc.stop(t + ms / 1000 + 0.02)
}

function clearTimer() {
  clearInterval(timerId)
  timerId = null
}

function onTick() {
  const now = (Date.now() - startedAt) / 1000
  if (now >= totalSeconds.value) {
    finish()
    return
  }
  elapsed.value = now

  let i = index.value
  while (i < steps.value.length - 1 && now >= steps.value[i + 1].startAt) i++
  const changed = i !== index.value
  index.value = i

  const s = steps.value[i]
  const left = Math.ceil(s.startAt + s.seconds - now)
  if (changed && s.kind === 'work') beep(880, 180)
  else if (left !== timeLeft.value && left >= 1 && left <= COUNTDOWN_SECONDS) beep(660)
  timeLeft.value = left
}

function start() {
  if (!steps.value.length) return
  unlockAudio()
  index.value = 0
  elapsed.value = 0
  timeLeft.value = steps.value[0].seconds
  isComplete.value = false
  isPaused.value = false
  isRunning.value = true
  skippedSeconds = 0
  skippedSets = new Set()
  saveState.value = ''
  startedAt = Date.now()
  beep(880, 180)
  clearTimer()
  timerId = setInterval(onTick, TICK_MS)
}

function pause() {
  isPaused.value = true
  pausedAt = Date.now()
  clearTimer()
}

function resume() {
  isPaused.value = false
  startedAt += Date.now() - pausedAt
  timerId = setInterval(onTick, TICK_MS)
}

// Pulls the clock forward to the start of the next interval.
function skip() {
  if (!step.value) return
  if (step.value.kind === 'work' && !isSetDone(step.value, elapsed.value)) skippedSets.add(index.value)
  const remaining = step.value.startAt + step.value.seconds - elapsed.value
  skippedSeconds += remaining
  startedAt -= remaining * 1000
  onTick()
}

function finish() {
  clearTimer()
  elapsed.value = totalSeconds.value
  isRunning.value = false
  isComplete.value = true
  beep(880, 400)
  save()
}

// Finished or stopped early, whatever was done counts towards the user's training history.
async function save() {
  const setsCompleted = completedSets(steps.value, elapsed.value, skippedSets)
  if (!activeFlow.value || !Object.keys(setsCompleted).length) return
  saveState.value = 'saving'
  saveState.value = await recordWorkout({
    flowId: activeFlow.value.id,
    elapsedSeconds: elapsed.value - skippedSeconds,
    setsCompleted,
  }).catch(() => 'failed')
}

// Returns false to stay in the workout. The clock stops while the question is open.
function confirmStop() {
  if (!isRunning.value) return true
  const wasPaused = isPaused.value
  if (!wasPaused) pause()
  if (!window.confirm('End this workout? The sets you have done will be saved.')) {
    if (!wasPaused) resume()
    return false
  }
  save()
  stop()
  return true
}

function stop() {
  clearTimer()
  isRunning.value = false
  isPaused.value = false
  isComplete.value = false
  index.value = 0
  elapsed.value = 0
}

function exit() {
  if (!confirmStop()) return
  stop()
  emit('exit')
}

defineExpose({ start })
</script>

<template>
  <div class="runner-page" :class="{ 'runner-page-active': isRunning }">
    <div v-if="isComplete" class="runner-state">
      <svg class="complete-icon" viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="m7.5 12.5 3 3 6-6.5" />
      </svg>
      <h2 class="complete-title">Workout complete</h2>
      <p class="state-msg">{{ activeFlow.name }} · {{ formatClock(totalSeconds) }}</p>
      <p v-if="saveState" class="state-msg" role="status">{{ { saving: 'Saving to your training history…', saved: 'Saved to your training history.', pending: 'Saved on this device. It will sync when you are back online.', failed: 'This workout could not be saved.' }[saveState] }}</p>
      <div class="controls">
        <button class="btn-primary" @click="exit">Back to Flow</button>
        <button class="btn-ghost" @click="start">Run again</button>
      </div>
    </div>

    <div v-else-if="isRunning && step" class="runner-content runner-content-active" :class="{ 'runner-content-rest': isRest }">
      <div class="runner-header">
        <button class="btn-exit" aria-label="Exit workout" @click="exit">✕</button>
        <details class="runner-details">
          <summary>Exercise details</summary>
          <div class="details-panel">
            <h2>{{ isRest ? 'Rest' : step.exercise.name }}</h2>
            <p v-if="isRest">Up next: {{ step.upNext }}</p>
            <template v-else>
              <p>{{ setLabel }} · {{ step.exercise.reps_or_duration }}</p>
              <p>{{ step.blockName }}<template v-if="step.exercise.rpe"> · RPE {{ step.exercise.rpe }}</template></p>
              <p v-if="step.unilateral" class="cue strong">Work both sides within this interval.</p>
              <p v-if="step.exercise.notes" class="cue">{{ step.exercise.notes }}</p>
              <p v-if="poseMatch && !poseMatch.fallback" class="details-note">{{ poseMatch.pose.guidance || 'Movement illustration; follow the form cues for this variation.' }}</p>
              <p v-if="nextWork">Next: {{ nextWork.exercise.name }}</p>
              <p v-else>Last interval</p>
            </template>
            <p v-if="isRest && step.transitionNotes" class="cue transition">{{ step.transitionNotes }}</p>
            <p>Session: {{ formatClock(elapsed) }} / {{ formatClock(totalSeconds) }}</p>
          </div>
        </details>
        <button class="btn-mute" :aria-label="muted ? 'Unmute cues' : 'Mute cues'" :aria-pressed="muted" :title="muted ? 'Unmute cues' : 'Mute cues'" @click="muted = !muted">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10.3 21a1.9 1.9 0 0 0 3.4 0" />
            <path v-if="muted" d="M3 3l18 18" />
          </svg>
        </button>
      </div>

      <div class="sr-only" aria-live="polite">{{ isRest ? `Rest. Up next: ${step.upNext}` : `${step.exercise.name}. ${setLabel}. ${step.exercise.reps_or_duration}` }}</div>
      <div class="overall-bar" role="progressbar" aria-label="Session progress" :aria-valuenow="Math.round(overallPct)" aria-valuemin="0" aria-valuemax="100">
        <div class="overall-fill" :style="{ width: overallPct + '%' }" />
      </div>
      <h1 class="exercise-title">{{ isRest ? 'Rest' : step.exercise.name }}</h1>

      <div class="visual-stage">
        <div v-if="!isRest && poseMatch" class="animation-stage">
          <StickmanPlayer class="runner-anim" :pose-data="poseMatch.pose" :playing="!isPaused" size="var(--visual-size)" :aria-label="`Movement illustration for ${step.exercise.name}`" />
        </div>
        <p v-else-if="!isRest" class="setup-cue">{{ setupCue(step.exercise.notes) || 'No illustration for this exercise yet.' }}</p>
        <TimerRing :progress="ringProgress" :color="isRest ? 'var(--timer-rest)' : 'var(--highlight)'" :active="!isPaused" size="var(--visual-size)">
          <div :key="timeLeft" class="ring-time" :class="{ rest: isRest, pulse: isCountingDown }">{{ formatClock(timeLeft) }}</div>
          <div class="ring-sub" :class="{ rest: isRest }">{{ isPaused ? 'paused' : isRest ? 'rest' : 'work' }}</div>
        </TimerRing>
      </div>

      <div class="controls">
        <button class="btn-primary" @click="isPaused ? resume() : pause()">{{ isPaused ? 'Resume' : 'Pause' }}</button>
        <button class="btn-secondary" :disabled="isPaused" @click="skip">Skip</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.runner-page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 1.5rem 1rem;
  background: var(--bg-page);
}

.runner-page-active {
  height: 100dvh;
  min-height: 0;
  justify-content: flex-start;
  padding: max(0.5rem, env(safe-area-inset-top)) max(0.75rem, env(safe-area-inset-right)) max(0.5rem, env(safe-area-inset-bottom)) max(0.75rem, env(safe-area-inset-left));
  overflow-y: auto;
}

.runner-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  text-align: center;
}

.state-msg {
  color: var(--text-secondary);
  font-size: 0.95rem;
}

.complete-icon { color: var(--accent); }

.complete-title {
  font-size: 1.6rem;
  font-weight: 700;
}

.runner-content {
  width: 100%;
  max-width: 400px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.1rem;
}

.runner-content-active {
  --visual-size: min(78vw, max(110px, calc((100dvh - 220px) / 2)), 380px);
  max-width: none;
  height: 100%;
  min-height: 360px;
  gap: 0.4rem;
}

.runner-content-rest {
  --visual-size: min(80vw, 55dvh, 480px);
}

.runner-header {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
}

.btn-exit,
.btn-mute {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--surface-soft);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 0.35rem 0.6rem;
  cursor: pointer;
  color: var(--text-secondary);
  font-size: 0.8rem;
  line-height: 1;
  flex-shrink: 0;
  margin-top: 2px;
}

.btn-exit:hover,
.btn-mute:hover { background: var(--border); }

.exercise-title {
  width: 100%;
  max-width: 720px;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
  margin-top: 0.3rem;
  color: var(--text-primary);
  text-align: center;
  font-size: clamp(1rem, 3vw, 1.3rem);
  font-weight: 700;
  line-height: 1.25;
}

.runner-details {
  flex: 1;
  min-width: 0;
  position: relative;
  text-align: center;
}

.runner-details summary {
  display: inline-block;
  padding: 0.4rem 0.8rem;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--surface);
  color: var(--text-secondary);
  cursor: pointer;
  font-size: 0.85rem;
  list-style: none;
}

.runner-details summary::-webkit-details-marker { display: none; }
.runner-details summary::after { content: ' ▾'; }
.runner-details[open] summary::after { content: ' ▴'; }
.runner-details summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.details-panel {
  position: absolute;
  z-index: 20;
  top: calc(100% + 0.5rem);
  left: 50%;
  transform: translateX(-50%);
  width: min(90vw, 420px);
  max-height: min(65dvh, 500px);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.18);
  text-align: left;
  font-size: 0.9rem;
}

.details-panel h2 { font-size: 1.05rem; font-weight: 700; }
.details-note { color: var(--text-secondary); }

.overall-bar {
  width: 100%;
  height: 6px;
  background: var(--border);
  border-radius: 6px;
  overflow: hidden;
}

.overall-fill {
  height: 100%;
  background: var(--accent);
}

.visual-stage {
  flex: 1;
  min-height: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
}

.animation-stage {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.setup-cue {
  max-width: min(90vw, 360px);
  color: var(--text-secondary);
  text-align: center;
  font-size: 1rem;
  line-height: 1.4;
}

@media (min-width: 600px) and (min-aspect-ratio: 6/5) {
  .runner-content-active {
    --visual-size: min(40vw, max(110px, calc(100dvh - 180px)), 460px);
  }
  .runner-content-rest { --visual-size: min(70vw, 65dvh, 480px); }
  .visual-stage { flex-direction: row; gap: min(4vw, 3rem); }
}

.ring-time {
  font-size: 3.5rem;
  font-weight: 700;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.runner-content-active .ring-time {
  font-size: clamp(3rem, calc(var(--visual-size) * 0.23), 6.5rem);
}

.ring-time.rest {
  color: var(--timer-rest);
}

/* Re-triggers every second because the element is keyed on timeLeft. */
.ring-time.pulse {
  color: var(--highlight);
  animation: pulse 0.9s ease-out;
}

@keyframes pulse {
  0% { transform: scale(1.25); }
  100% { transform: scale(1); }
}

.ring-sub {
  font-size: 0.72rem;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.ring-sub.rest { color: var(--timer-rest); }

.cue {
  font-size: 0.87rem;
  line-height: 1.5;
  color: var(--text-secondary);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 0.7rem 1rem;
}

.cue.strong {
  color: var(--accent-hover);
  font-weight: 600;
}

.cue.transition {
  color: var(--text-primary);
  border-left: 3px solid var(--timer-rest);
}

.controls {
  display: flex;
  gap: 0.75rem;
  justify-content: center;
  flex-wrap: wrap;
}

.btn-primary,
.btn-secondary,
.btn-ghost {
  padding: 0.8rem 1.75rem;
  border-radius: 12px;
  font-family: inherit;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  transition: background 0.15s, color 0.15s;
}

.btn-primary {
  background: var(--accent);
  color: white;
  border: none;
  font-weight: 700;
}

.btn-primary:hover:not(:disabled) { background: var(--accent-hover); }

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-secondary {
  background: var(--surface-soft);
  color: var(--text-primary);
  border: 1px solid var(--border);
  padding: 0.8rem 1.25rem;
}

.btn-secondary:hover:not(:disabled) { background: var(--border); }

.btn-ghost {
  background: none;
  color: var(--text-secondary);
  border: 1px solid var(--border);
  padding: 0.8rem 1.25rem;
}

.btn-ghost:hover {
  background: var(--surface-soft);
  color: var(--text-primary);
}
</style>
