// The browser takes away what the game draws on: before it starts, for good, and again while it gives it back. A tablet short of memory
// does all three. What went wrong here used to end the game with "null is not an object (evaluating 'gl.getShaderPrecisionFormat…".
import { begin, isReady, wait } from './help.mjs'

/** Runs in the page. The first `lost` surfaces are gone as soon as they are there, and come back after `back` milliseconds, if that is
 * said. With `draws` the first one goes after it has drawn that many things. */
const taking = ({ lost, back, draws }) => {
  const get = HTMLCanvasElement.prototype.getContext,
    known = new Set()
  window.surfaces = known
  HTMLCanvasElement.prototype.getContext = function (kind, how) {
    const gl = get.call(this, kind, how)
    if (kind !== 'webgl2' || !gl || known.has(gl)) return gl
    known.add(gl)
    const card = gl.getExtension('WEBGL_lose_context')
    if (draws && known.size === 1) {
      let left = draws
      const draw = gl.drawElements
      gl.drawElements = function (...a) {
        if (!--left) card.loseContext()
        return draw.apply(gl, a)
      }
    }
    if (known.size > lost) return gl
    card.loseContext()
    if (back) setTimeout(() => card.restoreContext(), back)
    return gl
  }
}
/** A page of its own, where some surfaces are taken away, and what went wrong in it. */
async function without(page, plan) {
  const p = await page.context().newPage(),
    wrong = []
  p.on('pageerror', e => wrong.push(e.message))
  p.on('console', m => m.type() === 'error' && wrong.push(m.text().slice(0, 300)))
  await p.addInitScript(taking, plan)
  await p.goto('http://localhost:5189/')
  return { p, wrong }
}
/** How light the picture is, from 0 to 255. */
const light = p =>
  p.evaluate(() => {
    const { stage } = game,
      small = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }),
      to = small.getContext('2d', { willReadFrequently: true })
    stage.render(1 / 60)
    to.drawImage(stage.canvas, 0, 0, 64, 36)
    const all = to.getImageData(0, 0, 64, 36).data
    return Math.round(all.reduce((s, v, i) => s + (i % 4 === 3 ? 0 : v), 0) / (all.length * 0.75))
  })
const checks = log => (ok, what, more) => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(more ?? ''))

/** Lost before the start, and given back on the same canvas or found on another. */
async function lostAtStart({ page, log }) {
  const check = checks(log)
  for (const [name, plan, surfaces] of [
    ['given back', { lost: 1, back: 700 }, 1],
    ['replaced', { lost: 2 }, 3],
  ]) {
    const { p, wrong } = await without(page, plan)
    await isReady(p).catch(() => {})
    const why = await p.locator('.joining').allInnerTexts()
    check(!why.length && (await p.evaluate(() => !!window.game)), `${name}: the game starts`, why)
    if (why.length) continue
    await begin(p)
    await wait(800)
    const now = await p.evaluate(() => ({
      surfaces: window.surfaces.size,
      canvases: document.querySelectorAll('canvas#view').length,
      own: document.getElementById('view') === game.stage.canvas,
      depth: game.stage.renderer.capabilities.reversedDepthBuffer,
    }))
    check(now.surfaces === surfaces && now.canvases === 1 && now.own && now.depth, `${name}: on one canvas`, now)
    const l = await light(p)
    check(l > 40, `${name}: there is a picture`, l)
    check(!wrong.length, `${name}: nothing went wrong`, wrong)
    await p.close()
  }
}
lostAtStart.startsItself = true
lostAtStart.long = 2

/** Never given back: the game says so in a player's words. */
async function lostForGood({ page, log }) {
  const check = checks(log),
    { p } = await without(page, { lost: 99 }),
    from = Date.now()
  await p.waitForFunction(() => window.surfaces?.size, null, { timeout: 30_000 })
  await wait(1000)
  check(!(await p.locator('.joining').count()), 'it does not give up at once')
  await p.waitForSelector('.joining', { timeout: 30_000 })
  const said = await p.locator('.joining').innerText()
  check(
    /no room to draw the game/.test(said) && !/null|precision|THREE|WebGL/i.test(said),
    `it says so after ${((Date.now() - from) / 1000).toFixed(1)} s`,
    said,
  )
  check(await p.locator('.joining a:text-is("Try again")').isVisible(), 'with a way to try again')
  const kept = await p.evaluate(() => localStorage.getItem('snapyard-start-note'))
  check(
    /: full lost, full lost, full lost, light lost, light lost; lost now: true; .* memory /.test(kept) &&
      kept.length < 300,
    'with the facts kept for a report',
    kept,
  )
  await p.bringToFront()
  await p.screenshot({ path: 'shots/lostForGood-notice.jpg', type: 'jpeg', quality: 85 })
}
lostForGood.startsItself = true

/** Only the lighter kind is to be had: the game starts all the same, drawn straight on the canvas. */
async function lighterStart({ page, log }) {
  const check = checks(log),
    { p, wrong } = await without(page, { lost: 3 })
  await isReady(p)
  await begin(p)
  await wait(1500)
  const now = await p.evaluate(() => ({
    detail: game.stage.detail,
    surfaces: window.surfaces.size,
    note: localStorage['snapyard-start-note'],
  }))
  check(now.detail === 'lighter graphics' && now.surfaces === 4 && /then light came/.test(now.note), 'it starts', now)
  const l = await light(p)
  check(l > 40, 'there is a picture', l)
  await p.screenshot({ path: 'shots/lighterStart-green-isle.jpg', type: 'jpeg', quality: 88 })
  await p.evaluate(() => game.pause())
  await wait(600)
  await p.screenshot({ path: 'shots/lighterStart-menu.jpg', type: 'jpeg', quality: 88 })
  check(!wrong.length, 'nothing went wrong', wrong)
}
lighterStart.startsItself = true
lighterStart.long = 2

/** Lost while playing, given back, and lost again while the renderer begins anew. */
async function lostAgain({ page, log }) {
  const check = checks(log),
    { p, wrong } = await without(page, { lost: 0 })
  await isReady(p)
  await begin(p)
  await wait(1000)
  const before = await light(p)
  await p.evaluate(() => {
    const gl = game.stage.renderer.getContext(),
      ask = gl.getShaderPrecisionFormat
    window.card = gl.getExtension('WEBGL_lose_context')
    window.again = 0
    gl.getShaderPrecisionFormat = function (...a) {
      window.again++
      delete gl.getShaderPrecisionFormat
      window.card.loseContext()
      return ask.apply(gl, a)
    }
    window.card.loseContext()
  })
  await p.waitForFunction(() => game.stage.interrupted)
  await p.evaluate(() => window.card.restoreContext())
  await p.waitForFunction(() => window.again)
  await wait(500)
  check(!wrong.length, 'nothing is thrown', wrong)
  check(await p.evaluate(() => game.stage.interrupted), 'the game waits for the next time')
  await p.evaluate(() => window.card.restoreContext())
  await p.waitForFunction(() => !game.stage.interrupted, null, { timeout: 5000 }).catch(() => {})
  await wait(800)
  const after = await light(p)
  check(Math.abs(after / before - 1) < 0.1, 'and then the picture is back as it was', [before, after])
  check(!wrong.length, 'nothing went wrong', wrong)
}
lostAgain.startsItself = true

/** Lost for good while the game is made or draws its first pictures: it goes on with its backup picture. */
async function lostInTheMiddle({ page, log }) {
  const check = checks(log)
  for (const draws of [10, 100]) {
    const { p, wrong } = await without(page, { lost: 0, draws })
    await isReady(p).catch(() => {})
    const why = await p.locator('.joining').allInnerTexts()
    check(!why.length, `after ${draws} things: the game starts`, why.length ? [why, wrong] : '')
    if (why.length) continue
    const kept = await p.evaluate(() => [game.stage.interrupted, localStorage['snapyard-start-note']])
    check(kept[0] && /lost in the first pictures/.test(kept[1]), `after ${draws} things: without a picture`, kept)
    await begin(p)
    await p.waitForSelector('.backup-view', { timeout: 15_000 })
    await wait(800)
    const l = await light(p)
    check(l > 40, `after ${draws} things: the backup picture is there`, l)
    await p.screenshot({ path: 'shots/lostInTheMiddle-backup.jpg', type: 'jpeg', quality: 88 })
    check(!wrong.length, `after ${draws} things: nothing went wrong`, wrong)
    await p.close()
  }
}
lostInTheMiddle.startsItself = true
lostInTheMiddle.long = 2

export const SCENES = { lostAtStart, lostForGood, lighterStart, lostInTheMiddle, lostAgain }
