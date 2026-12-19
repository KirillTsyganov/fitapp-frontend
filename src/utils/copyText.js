// Prefer the modern Clipboard API; older browsers can still copy via a temporary textarea.
export async function copyText(text, clipboard = globalThis.navigator?.clipboard, doc = globalThis.document) {
  if (clipboard?.writeText) {
    try {
      await clipboard.writeText(text)
      return
    } catch {
      // A browser may expose the API but reject it; try the legacy path if available.
    }
  }
  if (!doc?.body || typeof doc.execCommand !== 'function') throw new Error('Clipboard unavailable')

  const previousFocus = doc.activeElement
  const textarea = doc.createElement('textarea')
  textarea.value = text
  textarea.readOnly = true
  textarea.setAttribute('aria-hidden', 'true')
  Object.assign(textarea.style, { position: 'fixed', top: '0', left: '-9999px', opacity: '0' })
  doc.body.appendChild(textarea)
  try {
    textarea.select()
    if (!doc.execCommand('copy')) throw new Error('Copy failed')
  } finally {
    textarea.remove()
    previousFocus?.focus?.({ preventScroll: true })
  }
}
