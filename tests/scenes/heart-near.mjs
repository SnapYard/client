// What is seen of the mountain before its model has come and while it comes, who is told of it and when, and the moment at its doors.
import assert from 'node:assert/strict'
import { begin, frames, isReady, open, wait } from './help.mjs'
import { dock, inside, returnTogether } from './lost-heart.mjs'
import { phone } from './phone-help.mjs'

const MODEL = /\/crown[^/]*\.binz/
/** How the mountain is shown: whether from afar, whether the real one, and how far one has turned into the other. */
const shown = page =>
  page.evaluate(() => {
    const { mountain: m } = game.sanctuary
    return { far: !!m.far?.visible, real: m.ready, left: m.far?.material.opacity ?? 0 }
  })
/** Puts the camera at `eye`, looking at the mountain. */
const look = (page, eye) =>
  page.evaluate(([x, y, z]) => {
    const [X, Z] = game.sim.terrain.island.sanctuary.at
    game.sim.terrain.ensure(x, z, 50)
    game.fly = game.eye.clone().set(x, y, z)
    game.yaw = Math.atan2(x - X, z - Z)
    game.pitch = Math.atan2(22 - y, Math.hypot(X - x, Z - z))
  }, eye)

/** It costs nobody anything until they come near, a download that fails leaves it where it is, and the real one takes its place slowly. */
async function heartFar({ page, log, shot }) {
  const cdp = await page.context().newCDPSession(page),
    asked = []
  let bytes = 0
  await cdp.send('Network.enable')
  cdp.on('Network.loadingFinished', e => (bytes += e.encodedDataLength))
  page.on('request', r => MODEL.test(r.url()) && asked.push(r.url()))
  // The game's own pace: other scenes fetch at once what comes later.
  await page.addInitScript(() => (window.late = true))
  await open(page)
  const menu = bytes
  await begin(page)
  await page.waitForFunction(() => game.playing)
  await wait(8000)
  log(
    'ok',
    'megabytes',
    `${(menu / 1e6).toFixed(2)} until Start, ${((bytes - menu) / 1e6).toFixed(2)} in the 8 s after it`,
  )
  assert.deepEqual(asked, [], 'nobody at the yard fetches it')
  assert.deepEqual(await shown(page), { far: true, real: false, left: 1 })
  // It is as solid as ever, though it has not come.
  const stone = await page.evaluate(() => {
    const { sim } = game,
      [x, z] = sim.terrain.island.sanctuary.at,
      Ray = sim.build.rapier.Ray
    return sim.physics.castRay(new Ray({ x: x - 80, y: 10, z: z - 20 }, { x: 1, y: 0, z: 0 }), 60, true)?.timeOfImpact
  })
  assert.ok(stone < 50, `a boat meets it after ${stone} m`)
  let fails = 0
  await page.route(MODEL, r => (fails++, r.abort()))
  await look(page, [205, 6, -48])
  await page.waitForFunction(() => game.sanctuary.mountain.retry > 0, null, { timeout: 12000 })
  assert.ok(fails > 0)
  await frames(page, 10)
  assert.deepEqual(await shown(page), { far: true, real: false, left: 1 }, 'it stays up when the download fails')
  await shot('failed')
  await page.unroute(MODEL)
  await page.waitForFunction(() => game.sanctuary.mountain.ready, null, { timeout: 25000 })
  const turning = []
  for (let i = 0; i < 40; i++) {
    const { left } = await shown(page)
    turning.push(left)
    if (left < 0.6 && left > 0.3 && !turning.shot) {
      turning.shot = true
      await shot('turning')
    }
    if (!left) break
    await frames(page, 2)
  }
  assert.equal(turning.at(-1), 0)
  assert.ok(turning.filter(o => o > 0 && o < 1).length > 1, `it turns slowly: ${turning}`)
  await shot('real')
  log('ok', 'it came by itself after the line was back')
}
heartFar.startsItself = true
heartFar.long = 2

/** What has been said on the page since it was loaded. */
const listen = page =>
  page.addInitScript(() => {
    window.told = []
    new MutationObserver(() => {
      const text = document.querySelector('.toast:not([hidden])')?.textContent
      if (text && text !== window.told.at(-1)) window.told.push(text)
    }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true })
  })
const pointer = told => told.filter(t => /Lost Heart|set sail|waterfalls/.test(t))
const told = page => page.evaluate(() => window.told)
const start = async page => {
  await begin(page)
  await page.waitForFunction(() => game.playing)
}
const course = async (page, on) => {
  await page.keyboard.press('m')
  await page.waitForSelector(`.heart-course[aria-pressed=${on}]`, { timeout: 3000 })
  await page.keyboard.press('m')
  await page.waitForSelector('.heart-course', { state: 'hidden' })
}
/** One thing to follow at a time: first the box of first steps, and then the mountain. */
async function heartFirst({ page, log, shot }) {
  await listen(page)
  await open(page)
  await start(page)
  await page.waitForSelector('.steps:visible')
  await page.waitForFunction(() => game.clock > 9)
  await course(page, false)
  assert.deepEqual(pointer(await told(page)), [], 'nothing of the mountain')
  assert.ok(
    (await told(page)).some(t => /^Sail to Volcano Island/.test(t)),
    'where to sail is said as it always was',
  )
  assert.equal(await page.locator('.sailing').isVisible(), false)
  await shot('new')
  log('ok', 'somebody new is told their first steps, and nothing of the mountain')
  await page.waitForSelector('.steps:visible')
  await frames(page, 6)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.told.some(t => /set sail/.test(t)), null, { timeout: 8000 })
  await page.waitForFunction(() => !document.querySelector('.steps'))
  await course(page, true)
  await shot('skipped')
  log('ok', 'once they skip that, they hear of the mountain')
  await page.reload()
  await isReady(page)
  await start(page)
  await page.waitForFunction(() => game.clock > 4)
  assert.equal(await page.locator('.steps').count(), 0, 'and it stays skipped')
  await course(page, true)
  // Somebody who had their first steps before there was a mountain.
  const context = await page
      .context()
      .browser()
      .newContext({ viewport: { width: 1280, height: 720 } }),
    old = await context.newPage()
  await old.addInitScript(() => localStorage.setItem('snapyard-found-first-steps', 'yes'))
  await listen(old)
  await open(old)
  await start(old)
  await old.waitForFunction(() => window.told.some(t => /set sail/.test(t)), null, { timeout: 8000 })
  assert.equal(await old.locator('.steps').count(), 0)
  await course(old, true)
  await context.close()
  log('ok', 'and whoever had finished before hears of it at once')
}
heartFirst.startsItself = heartFirst.newcomer = true
heartFirst.long = 2

const moment = page =>
  page.evaluate(() => ({
    entering: game.sanctuary.entering,
    playing: game.playing,
    building: game.building,
    map: !!document.querySelector('.map')?.checkVisibility(),
    menu: !!document.querySelector('dialog[open]'),
    trips: game.sim.homeward.trips.size,
    busy: game.homeward.busy,
    enter: /Enter The Lost Heart/.test(document.querySelector('.prompts, .pads')?.innerText ?? ''),
  }))
const CALM = {
  entering: true,
  playing: true,
  building: false,
  map: false,
  menu: false,
  trips: 0,
  busy: false,
  enter: false,
}
/** While the doors open nothing else can be begun, and nothing is said that has no place there. */
async function heartDoors({ page, log, shot }) {
  await listen(page)
  await open(page)
  await start(page)
  for (const keys of [['Home', 'Home'], ['m'], ['Escape'], ['b'], ['.', 'Tab', 'f', 'Enter', 'v', 'g']]) {
    await page.evaluate(() => game.setBuilding(false, false))
    await dock(page)
    await page.evaluate(() => {
      game.setBuilding(true, false)
      window.told.length = 0
    })
    await page.keyboard.press('f')
    await page.waitForFunction(() => game.sanctuary.entering)
    for (const key of keys) await page.keyboard.press(key)
    await frames(page, 3)
    assert.deepEqual(await moment(page), CALM, keys.join())
    if (keys[0] === 'm') await shot('opening')
    const room = await inside(page, 0)
    assert.deepEqual(await told(page), [], `nothing is said: ${keys}`)
    await returnTogether(room, [page])
    await frames(page, 4)
    assert.deepEqual(
      { ...(await moment(page)), enter: false },
      { ...CALM, entering: false },
      `and nothing is left of it: ${keys}`,
    )
  }
  // The game answers again.
  await page.keyboard.press('m')
  await page.waitForSelector('.heart-course')
  await page.keyboard.press('m')
  log('ok', 'by keyboard: Home, map, menu and Build do nothing while the doors open')
  const { p, finger, done } = await phone(page, log, 'island')
  await listen(p)
  await p.tap('.go')
  await p.waitForFunction(() => document.querySelector('.pads .pad'))
  for (const name of ['.go-home', '.tools .chart', '.tools .out', '.tools .build, .pads .build']) {
    await dock(p)
    await frames(p, 6)
    const at = await p.evaluate(q => {
      const e = [...document.querySelectorAll(q)].find(e => e.checkVisibility())
      const b = e?.getBoundingClientRect()
      return b && [b.x + b.width / 2, b.y + b.height / 2]
    }, name)
    if (!at) {
      log('ok', 'not on the screen of a phone', name)
      continue
    }
    await p.evaluate(() => game.sanctuary.use())
    assert.equal(await p.evaluate(() => game.sanctuary.entering), true)
    for (let n = 0; n < 2; n++) await finger.tap(...at)
    assert.deepEqual(await moment(p), CALM, name)
    await returnTogether(await inside(p, 0), [p])
  }
  await p.tap('.tools .chart')
  await p.waitForSelector('.heart-course')
  log('ok', 'by touch as well')
  await done()
}
heartDoors.startsItself = true
heartDoors.long = 4
export const SCENES = { heartFar, heartFirst, heartDoors }
