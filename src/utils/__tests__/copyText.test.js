import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copyText } from '../copyText.js'

function fakeDocument(result = true) {
  const state = { selected: false, removed: false, focused: false, copied: null }
  const textarea = {
    style: {},
    setAttribute() {},
    select() { state.selected = true },
    remove() { state.removed = true },
  }
  return {
    state,
    doc: {
      activeElement: { focus() { state.focused = true } },
      body: { appendChild() {} },
      createElement: () => textarea,
      execCommand(command) { state.copied = { command, value: textarea.value }; return result },
    },
  }
}

test('copies the exact exercise name using Clipboard API', async () => {
  let value
  await copyText('Quadruped Hip CARs', { writeText: async (text) => { value = text } }, null)
  assert.equal(value, 'Quadruped Hip CARs')
})

test('falls back if the Clipboard API is missing or denied', async () => {
  for (const clipboard of [null, { writeText: async () => { throw new Error('denied') } }]) {
    const { state, doc } = fakeDocument()
    await copyText('Single-Leg RDL', clipboard, doc)
    assert.deepEqual(state.copied, { command: 'copy', value: 'Single-Leg RDL' })
    assert.equal(state.selected, true)
    assert.equal(state.removed, true)
    assert.equal(state.focused, true)
  }
})

test('reports failure and cleans up when copying is unavailable', async () => {
  const { state, doc } = fakeDocument(false)
  await assert.rejects(copyText('Exercise', null, doc), /Copy failed/)
  assert.equal(state.removed, true)
  assert.equal(state.focused, true)
  await assert.rejects(copyText('Exercise', null, null), /Clipboard unavailable/)
})
