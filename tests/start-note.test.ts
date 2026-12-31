import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Report } from '../src/net/report.ts'
import { find, fresh, settle } from './page.ts'

// A start that had trouble with the graphics tells of it in the next bug report, even one from another visit.
const kept = new Map<string, string>(),
  sent: Report[] = []
let answers = false
Object.assign(globalThis, {
  __BUILD__: 'test',
  devicePixelRatio: 2,
  localStorage: {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  },
  fetch: async (_: string, { body }: { body: string }) => {
    sent.push(JSON.parse(body) as Report)
    return { ok: answers, status: 500 }
  },
})
const { keepNote } = await import('../src/game/start-note.ts'),
  { reporting } = await import('../src/game/reporting.ts')

test('trouble with the graphics at a start goes with the next report, until one has arrived', async () => {
  keepNote('Graphics at the start: full lost')
  const { window: w, open } = reporting(
    'ws://relay.test',
    'island',
    () => null,
    () => {},
  )!
  fresh(w)
  Object.assign(w, { showModal() {} })
  const send = async () => {
    open()
    const words = w.querySelector('textarea')!
    words.value = 'It did not start'
    words.oninput!(new Event('input') as InputEvent)
    find(w, 'button', 'Send').click()
    for (let i = 0; i < 10; i++) await settle()
  }
  await send()
  assert.match(sent[0].errors[0], /^\d{4}-\d\d-\d\dT\d\d:\d\dZ Graphics at the start: full lost$/)
  answers = true
  await send()
  assert.equal(sent[1].errors.length, 1, 'it was dropped before it had arrived')
  await send()
  assert.deepEqual(sent[2].errors, [])
})
