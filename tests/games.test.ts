// The open games on the menu: how often the page asks for them, and what it says when there are none to be had.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerHooks } from 'node:module'
import { fullToday } from '../src/net/full.ts'
import { find, fresh, settle } from './page.ts'

// Vite fills this in when the game is built.
registerHooks({
  load(url, context, next) {
    const got = next(url, context)
    if (!url.includes('/src/ui/')) return got
    const source = String(got.source).replaceAll('import.meta.env.BASE_URL', "'/'")
    // The pictures of the islands: here there are none.
    return { ...got, source: source.replace(/import\.meta\.glob(<string>)?\s*\(/, 'Object.assign({}, ') }
  },
})
Object.assign(globalThis, { requestAnimationFrame: (f: () => void) => setTimeout(f, 0) })
const { OpenGames } = await import('../src/ui/games.ts'),
  { farewell } = await import('../src/ui/notice.ts')

test('the list is asked for at once and then every 30 seconds, and only while it can be seen', async t => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  let now = 1000,
    asked = 0
  t.mock.method(performance, 'now', () => now)
  const games = new OpenGames(
      { look: async () => (asked++, { rooms: [], counts: new Map() }), join() {}, host() {} },
      false,
    ),
    menu = { offsetParent: {} as object | null },
    seconds = (n: number) => {
      for (let i = 0; i < n; i++) {
        now += 1000
        t.mock.timers.tick(1000)
      }
      const n0 = asked
      asked = 0
      return n0
    }
  Object.defineProperty(games.strip, 'parentElement', { value: menu })
  t.mock.timers.tick(1)
  assert.equal(asked, 1, 'at once')
  asked = 0
  assert.equal(seconds(29), 0)
  assert.equal(seconds(1), 1)
  assert.equal(seconds(300), 10)
  menu.offsetParent = null // the menu has gone: somebody plays
  assert.equal(seconds(600), 0)
  games.open()
  assert.equal(asked, 1, 'at once when the window opens')
  asked = 0
  assert.equal(seconds(60), 2)
  Object.assign(document, { hidden: true })
  assert.equal(seconds(600), 0, 'nobody looks at a hidden tab')
  Object.assign(document, { hidden: false })
  assert.equal(seconds(1), 1, 'and at once when they come back')
  games.window.close()
  assert.equal(seconds(600), 0)
})
test('when the day is full the list says so, and nobody who was cut off is offered to rejoin', async () => {
  let why = fullToday('day 7')
  const games = new OpenGames({ look: () => Promise.reject(new Error(why)), join() {}, host() {} }, true),
    text = () => find(games.window, '.none')?.textContent
  fresh(games.window)
  games.open()
  await settle()
  assert.equal(text(), 'Snapyard is full for today. Playing alone still works; shared play returns in about 7 hours.')
  assert.equal(games.strip.title, text())
  why = 'fetch failed'
  Object.assign(games, { looked: -1e9 })
  games.open()
  await settle()
  assert.equal(text(), 'The list can’t be reached right now. Trying again in a moment.')

  const ui = fresh()
  farewell('day 1', true)
  assert.match(
    ui.textContent,
    /Snapyard is full for today\. .* returns in about an hour\. What you built is saved with their island\./,
  )
  assert.deepEqual(
    [...ui.querySelectorAll('a')].map(a => a.textContent),
    ['Return to main menu'],
  )
  farewell('lost', false)
  assert.ok(find(ui, 'a', 'Rejoin'))
})
