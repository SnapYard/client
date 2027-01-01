// The way into the mountain as the live site serves it, with the headers that relay/aws/stack.yaml puts on every page, in a browser that
// obeys them. And what a player sees where the page behind the gate is refused, never comes, or stops coming.
import assert from 'node:assert/strict'
import { createServer, request } from 'node:http'
import { siteHeaders } from '../site-headers.ts'
import { frames, isReady } from './help.mjs'
import { dock, inside, returnTogether } from './lost-heart.mjs'
import { TALL, phone } from './phone-help.mjs'

const GAME = 5189
/** The site as others see it. `rule` may change what is sent for a path, or say 'never' for one that gets no answer. */
async function site() {
  const s = { headers: siteHeaders(), rule: () => null, held: 0 },
    waiting = new Set(),
    front = createServer((q, r) => {
      const path = new URL(q.url, 'http://x').pathname,
        rule = s.rule(path)
      if (rule === 'never') {
        s.held++
        waiting.add(r)
        return
      }
      const up = request({ host: 'localhost', port: GAME, path: q.url, method: q.method, headers: q.headers }, a => {
        r.writeHead(a.statusCode, { ...a.headers, ...s.headers, ...rule })
        a.pipe(r)
      })
      up.on('error', () => r.destroy())
      q.pipe(up)
    })
  await new Promise(done => front.listen(0, 'localhost', done))
  s.url = `http://localhost:${front.address().port}/`
  s.stop = () => {
    front.closeAllConnections()
    return new Promise(done => front.close(done))
  }
  return s
}
async function play(page, url) {
  await page.goto(url)
  await isReady(page)
  await page.click('.go')
  await page.waitForFunction(() => game.playing)
}
async function enter(page) {
  await dock(page)
  await page.keyboard.press('f')
}
const notice = page => page.getByRole('status').filter({ hasText: /^The mountain/ })
/** The game goes on: it is not paused, and the player walks. */
async function back(page) {
  await page.waitForFunction(() => game.playing && !game.sanctuary.glass && !game.sanctuary.temple.inside)
  assert.equal(await page.locator('iframe').count(), 0)
  assert.equal(await notice(page).count(), 0)
  const from = await page.evaluate(() => ({ t: game.sim.time, ...game.sim.character.pos }))
  await page.keyboard.down('w')
  try {
    await page.waitForFunction(
      p => {
        const { pos } = game.sim.character
        return game.sim.time > p.t && Math.hypot(pos.x - p.x, pos.z - p.z) > 1
      },
      from,
      { timeout: 6000 },
    )
  } finally {
    await page.keyboard.up('w')
  }
}
/** What of the game's own page can be pressed where it is, though the mountain is in front of it. */
const reached = page =>
  page.evaluate(() => {
    const { glass } = game.sanctuary
    return [...document.querySelectorAll('#ui *, body > *:not(iframe)')]
      .filter(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      .flatMap(e => {
        const b = e.getBoundingClientRect(),
          x = b.x + b.width / 2,
          y = b.y + b.height / 2
        if (!b.width || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return []
        return document.elementFromPoint(x, y) === glass ? [] : [e.className || e.tagName]
      })
  })
/** Every button of the game's page, pressed by the keyboard or a program, as nobody can by hand. */
const pressAll = page =>
  page.evaluate(() => {
    for (let n = 0; n < 2; n++)
      for (const s of ['.go-home', '.tools .out', '.tools .chart']) document.querySelector(s)?.click()
    for (const code of ['Home', 'Home', 'KeyM', 'Escape', 'Period'])
      dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true }))
    return {
      playing: game.playing,
      menu: !!document.querySelector('dialog[open]'),
      trips: game.sim.homeward.trips.size,
    }
  })

async function heartSite({ page, log, shot }) {
  const s = await site()
  try {
    const answer = await page.request.get(s.url)
    assert.equal(answer.headers()['content-security-policy'], s.headers['content-security-policy'])
    log('ok', 'served with', s.headers['content-security-policy'])
    await play(page, s.url)
    await enter(page)
    const room = await inside(page, 0)
    await frames(page, 20)
    await shot('court')
    assert.deepEqual(await reached(page), [], 'nothing of the game lies over the mountain')
    const did = await pressAll(page)
    assert.deepEqual(did, { playing: false, menu: false, trips: 0 }, 'and nothing of it answers')
    await returnTogether(room, [page])
    await back(page)
    log('ok', 'in and out again under the live policy')
    // The game's own buttons work as before.
    await page.keyboard.press('m')
    await page.waitForSelector('.heart-course')
    await page.keyboard.press('m')
    await page.waitForSelector('.heart-course', { state: 'hidden' })
    await page.keyboard.press('Escape')
    await page.waitForSelector('.pausing .menu-pages[open]')
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => game.playing)
    const home = () => page.evaluate(() => document.querySelector('.go-home').click())
    await home()
    await home()
    await page.waitForFunction(() => Math.hypot(game.sim.character.pos.x + 5, game.sim.character.pos.z + 3.8) < 8)
    log('ok', 'map, menu and Home work after the return')
  } finally {
    await s.stop()
  }
}
heartSite.startsItself = true
heartSite.long = 3

async function heartRefused({ page, log, shot }) {
  const s = await site(),
    isHeart = path => path === '/heart.html'
  try {
    // As the live site was, and as Discord may be.
    s.rule = path => (isHeart(path) ? { 'content-security-policy': "frame-ancestors 'none'" } : null)
    await play(page, s.url)
    const pieces = await page.evaluate(() => game.sim.build.parts.size)
    await enter(page)
    await notice(page).filter({ hasText: 'could not be opened' }).waitFor({ timeout: 6000 })
    await frames(page, 40)
    await shot('refused')
    await page.getByRole('button', { name: 'Back to the pier' }).click()
    await back(page)
    log('ok', 'refused: it says so, and the pier is one press away')
    // The page never comes. The words are for a slow line as well.
    s.rule = path => (isHeart(path) ? 'never' : null)
    await enter(page)
    await page.waitForFunction(() => game.sanctuary.inside)
    assert.equal(await notice(page).isVisible(), false)
    await notice(page).filter({ hasText: 'taking a long time' }).waitFor({ timeout: 14000 })
    await shot('silent')
    await page.getByRole('button', { name: 'Back to the pier' }).click()
    await back(page)
    assert.equal(await page.evaluate(() => game.sim.build.parts.size), pieces)
    log('ok', 'no answer: it says so, and the pier is one press away')
    s.rule = () => null
    await enter(page)
    await returnTogether(await inside(page, 0), [page])
    log('ok', 'the next try opens')
  } finally {
    await s.stop()
  }
}
heartRefused.startsItself = true
heartRefused.long = 3

async function heartStall({ page, log, shot }) {
  const { creature } = await import('../../heart/tests/builders.mjs')
  const { freshPersonality } = await import('../../heart/sim/personality.mjs')
  const s = await site(),
    identity = { name: 'Mochi', seed: 713 },
    forms = { 0: creature({ legs: 4 }), 1: creature({ legs: 4, scale: 1, weight: 1, tail: 1 }) },
    book = {
      progress: 5,
      active: forms[0],
      inStep: true,
      identity,
      forms,
      who: identity,
      personality: freshPersonality(identity.seed),
      story: { lessons: [], events: [] },
    },
    never = name => path => (path.includes(`/${name}-`) && path.endsWith('.binz') ? 'never' : null)
  // The seconds of silence that a download is given pass faster here.
  await page.addInitScript(() => {
    if (!location.pathname.endsWith('/heart.html')) return
    const every = window.setInterval
    window.setInterval = (does, ms, ...more) => every(does, ms === 1000 ? 80 : ms, ...more)
  })
  await page.addInitScript(b => {
    // A page that was refused has no storage.
    if (location.protocol !== 'http:' || window.origin === 'null') return
    if (!localStorage.getItem('snapyard.lost-heart.1')) localStorage.setItem('snapyard.lost-heart.1', JSON.stringify(b))
  }, book)
  const heart = page.frameLocator('iframe[title="The Lost Heart"]'),
    card = heart.locator('#loading.exitCard')
  try {
    s.rule = never('builder')
    await play(page, s.url)
    await enter(page)
    await card.getByText('The room didn’t open').waitFor({ timeout: 15000 })
    assert.equal(s.held, 3, 'three tries')
    await shot('figure')
    s.rule = () => null
    await card.getByRole('button', { name: 'Try again' }).click()
    let room = await inside(page, 0)
    log('ok', 'a figure that stalls ends in the card, and Try again opens the room')
    s.rule = never('portico')
    assert.equal(await room.evaluate(() => window.lab.link.act('visit', { stage: 0 })), true)
    await card.getByText('The room didn’t open').waitFor({ timeout: 15000 })
    await shot('later')
    await card.getByRole('button', { name: 'Back to the pier' }).click()
    await back(page)
    log('ok', 'a later room that stalls ends in the card, and the way back works')
    s.rule = () => null
    await enter(page)
    room = await inside(page, 0)
    // The connection is gone when the page itself is loaded again.
    s.rule = path => (path === '/heart.html' ? { 'content-security-policy': "frame-ancestors 'none'" } : null)
    await room.evaluate(() => location.reload()).catch(() => {})
    await notice(page).filter({ hasText: 'could not be opened' }).waitFor({ timeout: 6000 })
    await page.getByRole('button', { name: 'Back to the pier' }).click()
    await back(page)
    log('ok', 'a try again that is refused has a way back too')
  } finally {
    await s.stop()
  }
}
heartStall.startsItself = true
heartStall.long = 3

/** The buttons for the thumbs lie under the mountain, and are back at the pier. */
async function heartPhone({ page, log }) {
  const { p, shot, done } = await phone(page, log, 'island', TALL),
    pads = () => p.locator('.pads .pad:visible').count()
  await p.tap('.go')
  await p.waitForFunction(() => document.querySelector('.pads .pad'))
  const before = await pads()
  await enter(p)
  const room = await inside(p, 0)
  await frames(p, 20)
  await shot('heart')
  assert.deepEqual(await reached(p), [], 'nothing of the game lies over the mountain')
  assert.deepEqual(await pressAll(p), { playing: false, menu: false, trips: 0 })
  await returnTogether(room, [p])
  await back(p)
  await p.waitForFunction(() => document.querySelector('.pads .pad')?.checkVisibility())
  assert.equal(await p.evaluate(() => document.querySelector('.go-home').checkVisibility()), true)
  log('ok', 'the pads are there again', `${before} before, ${await pads()} at the pier`)
  await done()
}
heartPhone.long = 2
export const SCENES = { heartSite, heartRefused, heartStall, heartPhone }
