// Drives the real game in Chrome and saves screenshots. Usage: node tests/play.mjs <scene> [url]
import { existsSync, globSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { chromium } from '@playwright/test'
import { hamper, patient } from './patient.mjs'
import { LONG, SCENES, SKIPPED, STARTS_ITSELF } from './scenes.mjs'
import { open, picture, playIn } from './scenes/help.mjs'

const [name, url = 'http://localhost:5189/'] = process.argv.slice(2)
mkdirSync(new URL('../shots', import.meta.url), { recursive: true })
// A machine without a graphics card, such as GitHub's, draws with its processor. That takes far longer.
const slow = !!process.env.NO_GPU,
  // SLOW=4 makes the page four times slower, as on a busy computer. A scene must pass all the same.
  times = Number(process.env.SLOW) || 1
const errors = []
const stop = setTimeout(
  () => {
    console.log(name, 'TIMED OUT', errors.slice(0, 4))
    process.exit(1)
  },
  (LONG[name] ?? 1) * (slow ? 240_000 : 50_000 * times),
)
// Use the matching browser if installed, otherwise the newest one already on this machine.
const cached = globSync(homedir() + '/Library/Caches/ms-playwright/chromium-*/**/MacOS/Google Chrome for Testing')
  .sort()
  .at(-1)
const own = existsSync(chromium.executablePath())
const browser = await chromium.launch({
  ...(own || !cached ? { channel: 'chromium' } : { executablePath: cached, args: [] }),
  headless: true,
  args: [
    '--headless=new',
    '--mute-audio',
    ...(slow
      ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      : [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist']),
  ],
})
playIn(browser, url)
// Pretend to capture the mouse. The real thing grabs the pointer of whoever is using this Mac, even with no window open.
const pretend = () => {
  // The browser can initialize a newly opened tab twice, first for its empty document.
  if (Object.hasOwn(document, 'pointerLockElement')) return
  let held = null
  const change = to =>
    new Promise(done =>
      setTimeout(() => {
        const was = held
        held = to
        if (was !== to) document.dispatchEvent(new Event('pointerlockchange'))
        done()
      }, 8),
    )
  Object.defineProperty(document, 'pointerLockElement', { get: () => held })
  Element.prototype.requestPointerLock = function () {
    return change(this)
  }
  Document.prototype.exitPointerLock = () => {
    change(null)
  }
}
// A scene is at a destination within a second of pressing Start, where a player sails there for minutes. So on the pages of a scene
// what comes later is fetched as soon as the game is there, as it is for somebody who has been in the world for a while. A scene about
// just that keeps the game's own pace, with nothing fetched while the main menu shows: it sets `window.late`, as scenes/arrivals.mjs does.
const eager = () => {
  let game
  // The page says `window.game = …` as soon as there is one: before its first picture, so nothing is asked for later than it used to be.
  Object.defineProperty(window, 'game', {
    configurable: true,
    get: () => game,
    set(made) {
      game = made
      const arrivals = made?.arrivals
      if (!arrivals || window.late) return
      if (!('home' in arrivals && 'calm' in arrivals))
        throw new Error('tests/play.mjs no longer knows how the game holds back what a destination needs')
      arrivals.home = false
      arrivals.calm = 0
    },
  })
}
// Whoever plays a scene has seen the box of first steps and has been told where there is to sail or ride and how a Heart opens, so none of it is in a picture
// or covers anything: `newcomer` in scenes.mjs asks for both.
const settled = () => {
  if (!location.protocol.startsWith('http')) return
  for (const what of ['first-steps', 'voyage', 'trek', 'pip-heart'])
    localStorage.setItem(`snapyard-found-${what}`, 'yes')
}
// Every page of every player gets them: scenes open more browsers for those who join.
{
  const make = browser.newContext.bind(browser)
  browser.newContext = async options => {
    const c = await make(options)
    await c.addInitScript(pretend)
    await c.addInitScript(eager)
    if (!SCENES[name]?.newcomer) await c.addInitScript(settled)
    return c
  }
}
if (slow) await patient(browser)
if (times > 1) hamper(browser, times)
const context = await browser.newContext({
    viewport: { width: 1440, height: 810 },
  }),
  page = await context.newPage()
context.on('page', p => p.on('pageerror', e => errors.push(`second player: ${e.message}`)))
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => {
  // These cut the line on purpose.
  if (
    ['online', 'duel', 'leaving', 'heartOnline'].includes(name) &&
    (m.text().startsWith('WebSocket connection to') || m.location().url === 'http://localhost:5192/list')
  )
    return
  // These two are refused a page on purpose, or have a download stop halfway, and the browser and the page say so.
  if (
    ['heartRefused', 'heartStall'].includes(name) &&
    /^(Framing 'http:\/\/localhost:\d+\/' violates|Error: Nothing more came of (builder|portico) scenery)/.test(
      m.text(),
    )
  )
    return
  // This one cuts off a download on purpose.
  if (name === 'heartFar' && m.text() === 'Failed to load resource: net::ERR_FAILED' && /crown/.test(m.location().url))
    return
  // These two scenes take the graphics away on purpose, and the renderer says so.
  if (
    (name === 'lostContext' || name === 'footballRecovery') &&
    /THREE\.WebGLRenderer: Context (Lost|Restored)/.test(m.text())
  )
    return
  // The report scene stops its test relay and verifies the failed POST and the unsent draft. The menu goes on asking for the list.
  if (
    name === 'report' &&
    /^http:\/\/localhost:5192\/(report|list)$/.test(m.location().url) &&
    m.text() === 'Failed to load resource: net::ERR_CONNECTION_REFUSED'
  )
    return
  if (m.type() === 'error' || m.text().includes('THREE'))
    errors.push(
      m
        .text()
        .split('\n')
        .filter((l, i) => !i || /ERROR|Name|^>/.test(l))
        .join(' | ')
        .slice(0, 500),
    )
})
const crashed = new Promise((_, no) => page.once('pageerror', e => no(e)))
crashed.catch(() => {})
if (!STARTS_ITSELF.has(name))
  await Promise.race([open(page), crashed]).catch(e => {
    console.log(name, 'did not start:', e.message.slice(0, 300))
  })
// A scene that reports something WRONG or NOT PLACED has failed, even if it plays to the end. One that says SKIPPED did not check anything.
const log = (...a) => {
  console.log(`[${name}]`, ...a)
  if (a.some(v => /^(WRONG|NOT PLACED)/.test(v))) process.exitCode = 1
  else if (a.some(v => /^SKIPPED/.test(v))) process.exitCode ??= SKIPPED
}
const shot = n => picture(page, `${name}-${n}`)
try {
  await SCENES[name]({ page, shot, log })
} catch (e) {
  console.log(name, 'FAILED', e.message.slice(0, 900))
  process.exitCode = 1
}
if (errors.length) {
  console.log(name, 'errors:', [...new Set(errors)].slice(0, 5))
  process.exitCode = 1
}
clearTimeout(stop)
await browser.close()
