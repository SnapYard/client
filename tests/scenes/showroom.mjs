import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { travel, wait } from './help.mjs'
import { phone, TALL, WIDE } from './phone-help.mjs'

export async function showroom({ page, shot, log }) {
  const check = (ok, m) => log(ok ? 'ok' : 'WRONG', m)
  const name = () => page.textContent('.showroom h1')
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('snapyard-builds') ?? '[]').map(k => k.name))
  const open = async () => {
    await page.click('.garage-link')
    await page.waitForSelector('.build-strip canvas')
    await wait(350)
  }
  const press = key => page.keyboard.press(key)
  const click = selector => page.locator('.showroom ' + selector).click({ timeout: 3000 })
  const edit = async (action, n) => {
    await click('.organize [title="' + action + '"]')
    await page.fill('.garage-card input', n)
    await press('Enter')
  }
  const count = () => page.evaluate(() => game.sim.build.parts.size)
  await shot('home')
  const before = await count()
  await open()
  for (const [i, room] of ['Workshop', 'Service bay', 'Aircraft hangar', 'Construction yard'].entries()) {
    if (i) await click('.next')
    await wait(180)
    check((await page.textContent('.room-name span:first-child')) === room, room)
    await shot(['car', 'buggy', 'plane', 'skiff'][i])
  }
  check(!(await saved()).length && (await count()) === before, 'browsing starters changes neither island nor saves')
  await press('ArrowRight')
  await edit('Save a copy', 'Trail racer')
  check((await saved()).join() === 'Trail racer', 'saved a starter')
  await edit('Duplicate', 'Red racer')
  await edit('Rename', 'Night shift')
  check((await saved()).join() === 'Night shift,Trail racer', 'managed a second copy')
  await page.waitForSelector('.build-strip button:nth-child(2) canvas')
  await page.waitForSelector('.show-message', { state: 'hidden' })
  await shot('saved')
  await click('.organize [title=Delete]')
  await click('.garage-card .remove')
  check((await saved()).join() === 'Trail racer' && (await name()) === 'Trail racer', 'deleted only the selected build')
  await click('.photo-mode')
  await wait(180)
  await shot('photo')
  await click('.lens:nth-child(3)')
  await wait(160)
  await shot('detail')
  await press('1')
  await page.mouse.move(645, 432)
  await page.mouse.down()
  await page.mouse.move(758, 493, { steps: 6 })
  await page.mouse.up()
  await press('h')
  await wait(180)
  await shot('hidden')
  check(!(await page.isVisible('.save-photo')), 'clean photo mode')
  await page.mouse.click(680, 510)
  const file = page.waitForEvent('download', { timeout: 7000 })
  await click('.save-photo')
  const download = await file,
    png = await readFile(await download.path())
  check(png.readUInt32BE(16) === 2560 && png.readUInt32BE(20) === 1440 && png.length > 95000, 'high resolution PNG')
  await download.saveAs(fileURLToPath(new URL('../../shots/showroom-print.png', import.meta.url)))
  await press('Escape')
  await press('Escape')
  await open()
  check((await name()) === 'Trail racer', 'reopened the player’s collection')
  await click('.bring-build')
  await page.waitForFunction(() => game.kits.spot && !game.kits.spot.why, null, { timeout: 4000 })
  await shot('preview')
  check((await count()) === before, 'preview is only a ghost')
  await page.mouse.click(720, 398)
  await wait(240)
  check((await count()) > before, 'placed on the island with a second click')
  await shot('placed')
}

export async function smallGarage({ page, shot, log }) {
  const snap = async (w, h, n) => {
    await page.setViewportSize({ width: w, height: h })
    await wait(280)
    await shot(n)
  }
  await snap(390, 844, 'home')
  await page.click('.garage-link')
  await page.waitForSelector('.build-strip canvas')
  await snap(390, 844, 'starter')
  await page.click('.showroom .next')
  await page.click('.showroom .next')
  await page.click('.showroom .organize button')
  await page.click('.garage-card .confirm')
  await snap(390, 844, 'phone')
  await snap(320, 568, 'small')
  await snap(768, 1024, 'portrait')
  await snap(844, 390, 'wide')
  await snap(568, 320, 'compact')
  await snap(1024, 768, 'tablet')
  await page.click('.photo-mode')
  await snap(390, 844, 'photo')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.click('.go')
  await page.keyboard.press('Tab')
  await page.click('.tabs button:text-is("My builds")')
  await snap(390, 844, 'shelf')
  await page.click('.open-garage')
  await page.keyboard.press('Escape')
  log((await page.isVisible('.part.mine')) ? 'ok' : 'WRONG', 'back to the shelf')
}

/** A one-finger swipe on the shelf, then choose a build too wide for the physical shutter. */
export async function oversize({ page, shot, log }) {
  const check = (ok, label) => log(ok ? 'ok' : 'WRONG', label)
  await page.click('.go')
  await wait(350)
  await page.keyboard.down('w')
  await page.waitForFunction(() => game.sim.character.pos.z > 8.24, null, { timeout: 7000 })
  await page.keyboard.up('w')
  await wait(980)
  const at = await page.evaluate(() => {
    const bay = game.sim.garage.at(game.sim.character.pos)
    return game.sim.garage.spot(bay).pos.toArray()
  })
  await page.keyboard.press('p')
  await page.waitForSelector('.build-strip canvas')
  const c = await page.locator('.build-strip button').nth(2).boundingBox()
  await page.mouse.move(c.x + 0.6 * c.width, c.y + c.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(c.x - 0.35 * c.width, c.y + c.height * 0.5, { steps: 7 })
  await page.mouse.up()
  check(
    (await page.textContent('.showroom h1')) === 'Dune buggy',
    'swipe changes build even with room for the whole strip',
  )
  await page.keyboard.press('ArrowRight')
  check((await page.textContent('.showroom h1')) === 'Jetwing', 'right arrow picks the plane')
  await shot('hangar')
  const before = await page.evaluate(() => game.sim.build.parts.size)
  await page.click('.showroom .bring-build:has-text("Build outside")')
  await page.waitForFunction(() => game.kits.spot && !game.kits.spot.why, null, { timeout: 4000 })
  await wait(420)
  await shot('outside')
  const preview = await page.evaluate(() => ({ pos: game.kits.spot.at.toArray(), count: game.sim.build.parts.size }))
  check(
    preview.pos[2] < at[2] - 4 && preview.count === before,
    'outdoor placement is only a preview clear of the doorway',
  )
  await page.mouse.click(652, 426)
  await wait(400)
  check(await page.evaluate(before => game.sim.build.parts.size > before, before), 'placed the aircraft outdoors')
  await shot('plane')
  await page.keyboard.press('z')
  await wait(240)
  check(await page.evaluate(before => game.sim.build.parts.size === before, before), 'one undo removes the aircraft')
}

/** Exercise the touch workbench as well as the responsive layout. */
export async function fingerGarage({ page, log }) {
  const { p, finger, say, press, shot, done } = await phone(page, log, 'island', TALL)
  const get = fn => p.evaluate(fn)
  await press('.garage-link')
  await p.waitForSelector('.build-strip canvas')
  const [x, y] = await finger.at('.build-strip button:nth-child(2)')
  await finger.down(2, x, y)
  await finger.to(2, x - 91, y)
  await finger.up(2)
  await wait(340)
  say((await p.textContent('.showroom h1')) === 'Dune buggy', 'a swipe selects a build on touch')
  await shot('garage-open')
  await press('.photo-mode')
  await finger.down(1, 123, 375)
  await finger.down(2, 260, 375)
  await finger.to(2, 332, 375)
  await finger.up(2)
  await finger.up(1)
  say((await p.getAttribute('.lens', 'aria-pressed')) === 'false', 'pinch adjusts the camera')
  await finger.tap(162, 370)
  say(!(await p.isVisible('.save-photo')), 'tap hides photo controls')
  await shot('garage-hidden')
  await finger.tap(162, 370)
  await press('.shoot button')
  await press('.next')
  await p.setViewportSize(WIDE)
  await wait(300)
  await shot('garage-wide')
  await p.setViewportSize(TALL)
  await wait(220)
  const parts = () => get(() => game.sim.build.parts.size)
  const before = await parts()
  await press('.bring-build')
  await p.waitForFunction(() => game.board.on)
  await wait(630)
  await shot('garage-ghost')
  const state = await get(() => {
    const s = game.kits.spot,
      p = game.kits.kitPin
    return { why: s?.why, at: s?.at.toArray(), pinned: p && [p.x, p.z], slot: game.toolbox.kit?.name }
  })
  say(
    state.slot === 'Jetwing' && state.why === '' && !!state.pinned,
    'phone frames a clear preview of the plane',
    state,
  )
  say((await parts()) === before, 'touching the red button does not place anything yet')
  await press('.board .plot')
  await wait(350)
  await shot('garage-placed')
  say((await parts()) > before, 'tap the preview to place it')
  const same = await p.evaluate(point => {
    const { build } = game.sim
    return [...build.parts.values()].some(
      p => p.def.jack && build.worldPose(p.links[0]).pos.distanceTo(game.eye.clone().fromArray(point)) < 0.6,
    )
  }, state.at)
  say(same, 'the jack lands where the preview was')
  await done()
}

/** A very high tower, a long bridge, and a one-piece model. Each must fit without a clipped silhouette. */
export async function gallerySizes({ page, shot, log }) {
  const check = (ok, m) => log(ok ? 'ok' : 'WRONG', m)
  const resize = async (width, height) => {
    await page.setViewportSize({ width, height })
    await wait(150)
  }
  for (const width of [1440, 1371, 1310, 1280, 1251, 1220, 1100, 1050, 1024, 980, 910, 850, 740, 654, 568]) {
    await resize(width, Math.round(width * 0.5625))
    const fits = await page.evaluate(() => {
      const a = document.querySelector('.opening .title').getBoundingClientRect()
      return [...document.querySelectorAll('.nav-button, .navigation .round')].every(el => {
        const b = el.getBoundingClientRect()
        return !b.width || !b.height || a.right <= b.left || a.bottom <= b.top || b.bottom <= a.top
      })
    })
    if ([1440, 1310, 1280, 1100, 1024, 740, 654].includes(width) || !fits) await shot('menu-' + width)
    check(fits, 'navigation clears logo at ' + width)
  }
  await page.evaluate(() => {
    const make = (x, y, c) => ({ def: 'brick-2x4', color: c, pos: [x, y, 0], quat: [0, 0, 0, 1] })
    const tower = [],
      span = []
    for (let i = 0; i < 61; i++) {
      tower.push(make(0, 1.26 + i * 0.42, Math.floor(i / 4) % 2 ? 6 : 2))
      span.push(make((i - 30) * 0.7, 1.26, Math.floor(i / 4) % 2 ? 3 : 4))
    }
    const keep = (id, name, parts) => ({
      id,
      name,
      at: 1,
      parts: [{ def: 'jack', color: 1, pos: [0, 0, 0], quat: [0, 0, 0, 1] }, ...parts],
      edges: [],
    })
    localStorage.setItem(
      'snapyard-builds',
      JSON.stringify([
        keep('tower', 'W'.repeat(28), tower),
        keep('span', 'Sundown sky bridge', span),
        keep('brick', 'Brick', [make(0, 1.26, 1)]),
      ]),
    )
  })
  await resize(1366, 768)
  await page.click('.garage-link')
  await page.waitForSelector('.build-strip canvas')
  for (const [w, h] of [
    [1366, 768],
    [1024, 768],
    [568, 320],
    [390, 844],
    [320, 568],
    [768, 1024],
  ]) {
    await resize(w, h)
    await shot('tower-' + w)
    const ok = await page.evaluate(() => {
      const info = document.querySelector('.showroom .exhibit-info').getBoundingClientRect()
      const tools = document.querySelector('.showroom .organize').getBoundingClientRect()
      const lens = document.querySelector('.showroom .lenses').getBoundingClientRect()
      return info.bottom <= tools.top && (info.top >= lens.bottom || info.right <= lens.left)
    })
    check(ok, '28 letter title leaves tools clear at ' + w)
  }
  await resize(1440, 810)
  const solid = await page.locator('.build-strip canvas').evaluateAll(cards =>
    cards.map(c => {
      const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      let pixels = 0
      for (let n = 3; n < a.length; n += 4) if (a[n] > 0) pixels++
      return pixels
    }),
  )
  check(solid.length === 3 && solid.every(n => n > 100), 'all three thumbnails contain a visible model')
  for (const name of ['span', 'brick']) {
    await page.click('.next')
    await wait(170)
    await shot(name)
  }
  await page.keyboard.press('Escape')
}

/** On a battle island the pieces are fetched when the garage first opens. A failed one must not shut it for good. */
export async function garageRetry({ page, shot, log }) {
  const check = (ok, label) => log(ok ? 'ok' : 'WRONG', label),
    note = () => page.evaluate(() => [...document.querySelectorAll('.toast')].find(t => !t.hidden)?.textContent ?? '')
  await travel(page, 'beacon-keep')
  let asked = 0
  await page.route('**/parts/*.glb', async route => {
    asked++
    await wait(900)
    if (route.request().url().includes('brick-2x4')) await route.fulfill({ body: 'cut short' })
    else await route.continue()
  })
  await page.click('.garage-link')
  await wait(500)
  check((await note()) === 'Loading your garage', 'says that it is loading')
  await shot('loading')
  await page.waitForFunction(() => /could not load/.test(document.querySelector('.toast')?.textContent))
  check(!(await page.isVisible('.showroom')), 'stays shut without its pieces')
  await shot('failed')
  const first = asked
  await page.unroute('**/parts/*.glb')
  await page.route('**/parts/*.glb', async route => {
    asked++
    await wait(900)
    await route.continue()
  })
  await page.click('.garage-link')
  await page.waitForSelector('.build-strip canvas')
  await wait(350)
  check(asked > first && asked - first < 5, `fetched only what was missing: ${asked - first} of ${first}`)
  check(!(await note()), 'the message is gone')
  await shot('open')
  await page.keyboard.press('Escape')
}

export const SCENES = { gallerySizes, fingerGarage, garageRetry, showroom, smallGarage, oversize }
fingerGarage.startsItself = true
garageRetry.startsItself = true
