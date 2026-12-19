// Pointer-only gesture: taps remain links; scrolling or cancellation stops the timer.
export function createHoldGesture(onHold, { delay = 600, tolerance = 12, schedule = setTimeout, cancel = clearTimeout } = {}) {
  let pointer = null
  let timer = null
  let fired = false

  function stopTimer() {
    if (timer !== null) cancel(timer)
    timer = null
  }

  function start(event) {
    stopTimer()
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY }
    fired = false
    timer = schedule(() => {
      timer = null
      if (!pointer) return
      fired = true
      onHold()
    }, delay)
  }

  function move(event) {
    if (!pointer || event.pointerId !== pointer.id) return
    if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > tolerance) stopTimer()
  }

  function end(event) {
    if (!pointer || event.pointerId !== pointer.id) return false
    stopTimer()
    pointer = null
    const result = fired
    fired = false
    return result
  }

  function reset() {
    stopTimer()
    pointer = null
    fired = false
  }

  return { start, move, end, reset }
}
