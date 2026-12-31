import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

// Before iOS and iPadOS 18.5, Safari could lose the graphics for good over a shader that passes something on `flat`, above all on an A14
// (an iPad of the 10th generation, an iPhone 12): once such a page was reloaded, no page could draw until the browser was started again.
// See https://bugs.webkit.org/show_bug.cgi?id=286297. What is the same at every corner comes through the same without it, and a whole
// number can go as a float: `int(vSlot + 0.5)`.
test('no shader passes anything on flat', () => {
  const folder = new URL('../src/', import.meta.url),
    files = (readdirSync(folder, { recursive: true }) as string[]).filter(f => f.endsWith('.ts')),
    those = files.filter(f =>
      /\bflat\s+(varying|in|out)\s+(highp |mediump |lowp )?(u?int|float|[ui]?vec[234]|mat)/.test(
        readFileSync(new URL(f, folder), 'utf8'),
      ),
    )
  assert.ok(files.length > 100)
  assert.deepEqual(those, [])
})
