// Keeps the screen on during hands-free workouts. Browsers drop the lock whenever the page is
// hidden, so it is requested again when the page returns. Unsupported or refused: do nothing.
export function createWakeLock(nav = globalThis.navigator, doc = globalThis.document) {
  let wanted = false
  let pending = false
  let sentinel = null

  async function acquire() {
    if (!wanted || pending || !nav?.wakeLock || doc.visibilityState !== 'visible') return
    if (sentinel && !sentinel.released) return
    pending = true
    try {
      sentinel = await nav.wakeLock.request('screen')
      if (!wanted) await drop() // disabled while the request was in flight
    } catch {
      // Low battery or browser policy; the workout still runs.
    } finally {
      pending = false
    }
  }

  async function drop() {
    const current = sentinel
    sentinel = null
    await current?.release().catch(() => {})
  }

  function enable() {
    if (wanted) return
    wanted = true
    doc?.addEventListener('visibilitychange', acquire)
    return acquire()
  }

  function disable() {
    if (!wanted) return
    wanted = false
    doc?.removeEventListener('visibilitychange', acquire)
    return drop()
  }

  return { enable, disable }
}
