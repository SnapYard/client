// The windows of The Lost Heart on a small laptop and on a phone held sideways: whatever closes one or says why a body fails is in view,
// and all that does not fit can be scrolled to. The same for the companion's panel on Green Isle, on a phone held either way.
import assert from 'node:assert/strict'
import { frames, isReady } from './help.mjs'
import { dock, inside } from './lost-heart.mjs'

const SIZES = [
  [1280, 720],
  [844, 390],
]
const PHONES = [
  [844, 390],
  [360, 640],
]
/** Those of these that are not wholly on the screen, or that lie under something else. */
const missing = (room, names) =>
  room.evaluate(names => {
    const shown = e => {
      const a = e.getBoundingClientRect()
      if (!a.width || a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) return false
      for (let p = e.parentElement; p; p = p.parentElement) {
        const b = p.getBoundingClientRect()
        if (getComputedStyle(p).overflowY !== 'visible' && (a.top < b.top - 1 || a.bottom > b.bottom + 1)) return false
      }
      const at = document.elementFromPoint((a.left + a.right) / 2, (a.top + a.bottom) / 2)
      return e.contains(at) || at.contains(e)
    }
    return names.filter(name => !shown(document.querySelector(name)))
  }, names)
/** Whether the arrow that says there is more agrees with what there is, and leads to the end of it. The empty rim at the end counts only if it is not given. */
const scrolls = async (room, name, rim = 0) => {
  const more = () =>
    room.evaluate(
      ([name, rim]) => {
        const e = document.querySelector(name)
        return { left: e.scrollHeight - e.clientHeight - e.scrollTop > 4 + rim, told: !e.nextElementSibling.hidden }
      },
      [name, rim],
    )
  const settle = () => room.waitForTimeout(150)
  await settle()
  const first = await more()
  assert.equal(first.told, first.left, `${name}: the arrow at the top`)
  await room.evaluate(name => (document.querySelector(name).scrollTop = 1e4), name)
  await settle()
  assert.deepEqual(await more(), { left: false, told: false }, `${name}: at the end`)
  await room.evaluate(name => (document.querySelector(name).scrollTop = 0), name)
}

async function heartWindows({ page, log, shot }) {
  const { creature } = await import('../../heart/tests/builders.mjs')
  const save = { progress: 3, identity: { name: 'Mochi', seed: 713 }, active: creature({ legs: 4 }) }
  await page.evaluate(s => localStorage.setItem('snapyard.lost-heart.1', JSON.stringify(s)), save)
  await page.reload()
  await isReady(page)
  await page.click('.go')
  await page.waitForFunction(() => game.playing)
  await dock(page)
  await page.keyboard.press('KeyF')
  const room = await inside(page, 0)
  const each = async (name, check) => {
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      await frames(page, 6)
      await check()
      await shot(`${name}-${width}`)
      log('ok', name, width, height)
    }
  }
  await room.evaluate(() => document.querySelector('#help').click())
  await each('help', async () => {
    assert.deepEqual(await missing(room, ['#dialogTitle', '#close', '#closeTop']), [])
    await scrolls(room, '#dialogContent')
  })
  await page.keyboard.press('Escape')
  await room.waitForFunction(() => !document.querySelector('#modal').open)
  await room.evaluate(() => document.querySelector('#help').click())
  await room.click('#closeTop')
  await room.waitForFunction(() => !document.querySelector('#modal').open)
  // The gate with the most kinds of parts, and a body without an Eye: the hint must say so.
  await room.evaluate(
    design => {
      window.lab.book.draft = design
      document.querySelector('#jack').click()
    },
    creature({ legs: 4, scale: 2, wing: 5.6, seat: 1, eye: false }),
  )
  await room.waitForSelector('#parts [data-part="seat"]')
  await room.evaluate(() => document.querySelector('[data-part="wing"]').click())
  await each('build', async () => {
    assert.match(await room.locator('#editHint').innerText(), /No Eye yet/)
    const names = ['#undo', '#new', '#save', '#fit', '#cancel', '#numbers', '#editHint']
    assert.deepEqual(await missing(room, names), [])
    await scrolls(room, '#panel .body')
  })
}
heartWindows.long = 2

async function heartPanel({ page, log, shot }) {
  const { creature } = await import('../../heart/tests/builders.mjs')
  const active = creature({ legs: 4, scale: 2, wing: 5.6 })
  const forms = { 0: creature({ legs: 4 }), 1: creature({ legs: 4, scale: 1, weight: 1, tail: 1 }), 3: active }
  const save = { progress: 5, inStep: true, identity: { name: 'Mochi', seed: 713 }, active, forms }
  await page.evaluate(s => localStorage.setItem('snapyard.lost-heart.1', JSON.stringify(s)), save)
  await page.reload()
  await isReady(page)
  await page.click('.go')
  await page.waitForFunction(() => game.playing && game.sanctuary.traveler.book?.who?.name === 'Mochi')
  const press = name => page.getByRole('button', { name, exact: true }).click({ timeout: 3300 })
  /** Opens a page of the panel afresh at each size, and looks at what must be pressed there. */
  const each = async (name, open, names, scroller) => {
    for (const [width, height] of PHONES) {
      await page.setViewportSize({ width, height })
      await page.keyboard.press('i')
      await page.waitForSelector('.pip-sheet[open]')
      await open()
      await page.waitForTimeout(400)
      await shot(`${name}-${width}`)
      assert.deepEqual(await missing(page, names), [], `${name} at ${width}x${height}`)
      const small = await page.evaluate(() =>
        [...document.querySelectorAll('.pip-sheet[open] button')]
          .filter(b => b.checkVisibility() && Math.min(b.offsetWidth, b.offsetHeight) < 44)
          .map(b => b.textContent || b.ariaLabel),
      )
      assert.deepEqual(small, [], `${name} at ${width}x${height}: too small for a finger`)
      const rim = await page.locator(scroller).evaluate(e => parseFloat(getComputedStyle(e).paddingBottom))
      await scrolls(page, scroller, rim + 3)
      log('ok', name, width, height)
      for (let n = 0; n < 3 && (await page.locator('.pip-sheet[open]').count()); n++) {
        await page.keyboard.press('Escape')
        await page.waitForTimeout(200)
      }
      await page.waitForSelector('.pip-sheet[open]', { state: 'hidden' })
    }
  }
  const close = '.pip-sheet header .pip-small:last-child'
  const row = [1, 2, 3].map(n => `.pip-bottom button:nth-child(${n})`)
  await each('panel', async () => {}, [close, '.pip-brain-button', '.pip-advice', ...row], '.pip-scroll')
  const choices = [1, 2].map(n => `.pip-examples button:nth-of-type(${n})`)
  await each('teach', () => press('Teach Mochi'), [close, ...choices], '.pip-scroll')
  await each('homes', () => press('Starter homes'), [close, '.pip-foot .pip-call'], '.pip-scroll')
  const bench = [1, 2, 3].flatMap(n => [`.pip-sizes button:nth-child(${n})`, `.pip-confirm button:nth-child(${n})`])
  await each('bench', () => press('Rebuild'), [...bench, '.pip-specs'], '.pip-stock')
  const wing = async () => {
    await press('Rebuild')
    await press('Wing')
  }
  await each('length', wing, ['.pip-length input', '.pip-confirm .pip-call'], '.pip-stock')
}
heartPanel.long = 2
export const SCENES = { heartWindows, heartPanel }
