import assert from 'node:assert/strict'
import { travel, wait, picture, frames, share, begin, closePages } from './help.mjs'
import { ready } from './together-help.mjs'
import { phone, TALL, WIDE, notched } from './phone-help.mjs'

/** Project a point on the starter deck. All subsequent actions go through
 * the normal tools, just like a builder tapping a stud on Green Isle. */
async function at(p, x, z, y = 1) {
  return p.evaluate(
    ([x, z, y]) => {
      const pos = game.workshop.jig.origin.clone()
      pos.x += x * 0.175
      pos.z += z * 0.175
      pos.y += y * 0.14
      pos.project(game.stage.camera)
      return [((pos.x + 1) * innerWidth) / 2, ((1 - pos.y) * innerHeight) / 2]
    },
    [x, z, y],
  )
}
const load = p => p.evaluate(() => game.sim.engineering.at('delivery').design)
const action = (p, name) => p.getByRole('button', { name, exact: true })
async function snap(p, x, z, hand, y = 1) {
  const pt = await at(p, x, z, y)
  if (hand) await hand.tap(...pt)
  else {
    await p.mouse.move(...pt)
    await frames(p, 3)
    await p.mouse.click(...pt)
  }
  await frames(p, 6)
}
export async function loadGoldCart(p) {
  await p.waitForSelector('.rw-loading')
  await frames(p, 6)
  for (const z of [-6, 6, 10]) await snap(p, 0, z)
  await p.keyboard.press('3')
  await snap(p, 0, 10, null, 4)
  assert.equal((await load(p)).length, 20)
}
async function complete(p, log) {
  await p.waitForSelector('.rw-live', { timeout: 5000 })
  await wait(630)
  await picture(p, 'delivery-running')
  await p.waitForSelector('.rw-result', { timeout: 14000 })
  await frames(p, 5)
  const [stars, t, score, grant] = await p.evaluate(() => {
    const lab = game.sim.engineering
    return [lab.at('delivery').stars, lab.at('delivery').run.time, lab.score, lab.prizes]
  })
  log('First delivery', stars, t)
  assert.equal(stars, 2)
  assert.equal(score, stars)
  assert.equal(grant, 0)
  await picture(p, 'delivery-receipt')
}
export async function openWorkshopPair(page) {
  await travel(page, 'rivet-works')
  await share(page)
  await page.click('text=Open my game')
  const link = await page.inputValue('.invite input')
  await closePages(page)
  await begin(page)
  const guest = await page.context().newPage()
  await guest.goto(link)
  await ready(guest)
  await begin(guest)
  return guest
}
export const DELIVERY = {
  async worksCartPair({ page, log }) {
    const guest = await openWorkshopPair(page)
    const both = [page, guest]
    for (const p of both) {
      await action(p, 'Learn to build').click()
      await action(p, 'Start building').click()
      await p.waitForSelector('.rw-loading')
    }
    const synced = async (parts, slot, guestSlot = slot) => {
      for (const p of both)
        await p.waitForFunction(
          ([count, hand]) =>
            game.workshop.jig &&
            game.sim.engineering.at('delivery').design.length === count * 5 &&
            game.toolbox.slot === hand,
          [parts, p === page ? slot : guestSlot],
          { timeout: 5000 },
        )
    }
    await synced(0, 0, 1)
    // A guest can place cargo while the host is still dragging the motor.
    const pt = await at(page, 0, -6)
    await page.mouse.move(...pt)
    await page.mouse.down()
    await snap(guest, 0, 6)
    await synced(1, 0, 1)
    await page.mouse.up()
    await synced(2, 1)
    assert.deepEqual(await load(page), [1, 0, 1, 6, 0, 0, 0, 1, -6, 0])
    await action(page, 'Remove').click()
    await snap(guest, 0, 10)
    await synced(3, -1)
    assert.equal(await page.evaluate(() => game.board.removing), true, 'Remove mode survives a friend fitting a parcel')
    await snap(page, 0, -6)
    await synced(2, -1, 0)
    await action(page, 'Remove').click()
    await synced(2, 0)
    // If another player did take the last engine, releasing must not fit a different piece.
    await page.mouse.move(...pt)
    await page.mouse.down()
    await snap(guest, 0, -6)
    await synced(3, -1)
    await page.mouse.up()
    await frames(page, 4)
    assert.deepEqual(await load(page), [1, 0, 1, 6, 0, 1, 0, 1, 10, 0, 0, 0, 1, -6, 0])
    assert.deepEqual(await load(page), await load(guest))
    await action(guest, 'Test cart').click()
    for (const p of both) await p.waitForSelector('.rw-result', { timeout: 16000 })
    const outcome = p =>
      p.evaluate(() => {
        const lab = game.sim.engineering
        const { stars, run } = lab.at('delivery')
        return [stars, run.pass, run.time, run.measure, game.sim.build.parts.size]
      })
    const [stars, passed, t, speed, loose] = await outcome(guest)
    assert.deepEqual(await outcome(page), [stars, true, t, speed, 0])
    assert.ok(stars >= 2 && passed && speed > 0 && loose === 0)
    await picture(guest, 'delivery-together')
    await guest.close()
    log('Shared cart', stars, t, speed)
  },
  async worksGuestReload({ page, log }) {
    const guest = await openWorkshopPair(page)
    // Miss the last result completely. The fresh page must recover from the host snapshot.
    await guest.evaluate(() => {
      game.pause()
      game.sim.engineering.receive = () => true
    })
    await page.evaluate(() => {
      const lab = game.sim.engineering
      for (const bench of lab.benches.values()) {
        bench.stars = 3
        bench.version++
      }
      lab.revision++
    })
    await frames(page, 10)
    assert.equal(await guest.evaluate(() => game.sim.engineering.prizes), 0)
    // Ignore this browser's shared local storage to observe the guest's own writes.
    await guest.addInitScript(() => {
      const read = Storage.prototype.getItem,
        save = Storage.prototype.setItem
      window.credit = []
      Storage.prototype.getItem = function (k) {
        if (k.startsWith('snapyard-found-works/')) return null
        return read.call(this, k)
      }
      Storage.prototype.setItem = function (k, v) {
        if (k.startsWith('snapyard-found-works/') && v === 'yes') window.credit.push(k)
        return save.call(this, k, v)
      }
    })
    await guest.reload()
    await ready(guest)
    const credits = () =>
      guest.evaluate(() => [game.sim.engineering.priorPrizes, game.sim.engineering.prizes, ...window.credit])
    assert.deepEqual(await credits(), [0, 2, 'snapyard-found-works/master', 'snapyard-found-works/clock'])
    const join = guest.url()
    await guest.goto('about:blank')
    await guest.goto(join)
    await ready(guest)
    assert.deepEqual(await credits(), [2, 2], 'a fresh visit to a finished island cannot copy its prizes')
    await guest.close()
    log('A reload caught up both rewards. New visit excluded.')
  },
  async worksLegacy({ page: p }) {
    await travel(p, 'rivet-works')
    const old = await p.evaluate(() => {
      const book = game.sim.engineering.book()
      for (const job of game.sim.engineering.benches.keys()) if (job !== 'delivery') book[job].stars = 2
      delete book.carried
      return book
    })
    await p.addInitScript(engineering => {
      localStorage.setItem('snapyard-found-works/master', 'yes')
      localStorage.setItem(
        'snapyard-3',
        JSON.stringify({ world: 'rivet-works', places: { 'rivet-works': { engineering } } }),
      )
    }, old)
    await p.reload()
    await ready(p)
    await begin(p)
    await p.locator('.rw-hq').click()
    await action(p, 'See outfits').waitFor()
    await picture(p, 'rivet-kept-award')
    const hall = () =>
      p.evaluate(() => {
        const fair = game.works.fair
        return [fair.trophy.visible, game.sim.engineering.score, ...fair.lenses.map(([, on]) => on.visible)]
      })
    await frames(p, 5)
    assert.deepEqual(await hall(), [true, 16, ...Array(8).fill(true), false])
    await p.keyboard.press('Enter')
    await p.waitForSelector('.wardrobe:not([hidden])')
    await p.keyboard.press('Escape')
    await frames(p, 5)
    await p.evaluate(() => {
      const lab = game.sim.engineering
      lab.at('delivery').stars = 1
      lab.revision++
      game.workshop.explore()
      game.fly = game.eye.clone().set(0, 6.6, 14.7)
      game.yaw = 0
      game.pitch = 0.09
    })
    await frames(p, 7)
    assert.deepEqual(await hall(), [true, 17, ...Array(9).fill(true)])
    await picture(p, 'rivet-nine-lamps')
  },
  async worksAfterparty({ page: p }) {
    await travel(p, 'rivet-works')
    await p.evaluate(() => {
      game.start()
      const lab = game.sim.engineering
      for (const b of lab.benches.values()) b.stars = 3
      lab.priorPrizes = lab.prizes
      game.workshop.welcome()
    })
    await action(p, 'Explore the island').waitFor()
    await p.keyboard.press('Enter')
    await frames(p, 3)
    assert.equal(await p.evaluate(() => game.workshop.scene), 'roam')
    assert.equal(await p.locator('.wardrobe:visible').count(), 0)
  },
  async worksDelivery({ page: p, log }) {
    await p.setViewportSize({ width: 1360, height: 809 })
    await travel(p, 'rivet-works')
    await p.evaluate(() => {
      game.stage.setQuality('high')
      game.start()
    })
    await wait(450)
    await picture(p, 'first-welcome')
    await action(p, 'Learn to build').click()
    await wait(450)
    await picture(p, 'first-pitch')
    await action(p, 'Start building').click()
    await frames(p, 6)
    await picture(p, 'first-tray')
    assert.equal(await p.locator('.slot:visible').count(), 5)
    assert.equal(await p.locator('.board .jacked:visible').count(), 0)
    await snap(p, 0, -6)
    await picture(p, 'cart-engine')
    assert.deepEqual(await load(p), [0, 0, 1, -6, 0])
    await action(p, 'Undo').click()
    await frames(p, 4)
    assert.deepEqual(await load(p), [])
    await action(p, 'Redo').click()
    await frames(p, 4)
    assert.equal((await load(p)).length, 5)
    await snap(p, 0, 6)
    await snap(p, 0, 10)
    log('Loaded', await load(p))
    assert.equal((await load(p)).length, 15)
    await action(p, 'Remove').click()
    await frames(p, 3)
    await snap(p, 0, 10)
    assert.equal((await load(p)).length, 10)
    await action(p, 'Undo').click()
    await frames(p, 4)
    assert.equal((await load(p)).length, 15)
    await picture(p, 'cart-loaded')
    await action(p, 'Turn').click()
    await p.keyboard.press('Enter')
    await complete(p, log)
    const slots = await p.evaluate(() => {
      game.save()
      return JSON.parse(localStorage.getItem('snapyard-3')).slots
    })
    assert.equal(slots.length, 9, 'the teaching tray must never replace the free-build hotbar')
    assert.equal(slots[0].id, 'brick-2x4')
    await p.locator('.rw-watch').click()
    const slider = p.locator('.rw-seek')
    await slider.press('Home')
    await frames(p, 4)
    await slider.press('ArrowRight')
    await frames(p, 5)
    assert.ok(Math.abs(Number(await slider.inputValue()) - Number(await slider.getAttribute('min')) - 0.1) < 0.002)
    await slider.press('End')
    await frames(p, 4)
    assert.ok(Number(await slider.inputValue()) > 3.5)
    await slider.press('ArrowLeft')
    await frames(p, 4)
    assert.ok(Math.abs(Number(await slider.inputValue()) - Number(await slider.getAttribute('max')) + 0.1) < 0.002)
    await p.keyboard.press('Escape')
    await action(p, 'Next job').click()
    await p.waitForSelector('.rw-pitch')
    assert.equal(await p.evaluate(() => game.workshop.job), 'jump')
    assert.equal(await p.locator('.slot:visible').count(), 0)
  },
  async worksHill({ page: p, log }) {
    await travel(p, 'rivet-works')
    await begin(p)
    await p.keyboard.press('m')
    const pin = action(p, 'Go to First Delivery')
    await pin.hover()
    assert.equal(await p.locator('.rw-lesson.on').count(), 1)
    await pin.click()
    await action(p, 'Start building').click()
    await frames(p, 8)
    const light = () => p.evaluate(() => game.stage.csm.lights[0].shadow.intensity)
    assert.ok((await light()) < 0.5)
    for (const z of [-10, -6, -2]) await snap(p, 0, z)
    await action(p, 'Test cart').click()
    await p.waitForSelector('.rw-live')
    assert.equal(await light(), 1)
    await p.waitForSelector('.rw-result', { timeout: 17000 })
    assert.match(await p.locator('.rw-result').textContent(), /grip|Time ran out/)
    await picture(p, 'cart-stalled')
    await action(p, 'Adjust build').click()
    await action(p, 'Clear the cart').click()
    await frames(p, 6)
    await loadGoldCart(p)
    await picture(p, 'cart-with-spare')
    await p.keyboard.press('Enter')
    await p.waitForSelector('.rw-live')
    await wait(2360)
    await picture(p, 'cart-climbing')
    await p.waitForSelector('.rw-result', { timeout: 17000 })
    assert.equal(await p.evaluate(() => game.sim.engineering.at('delivery').stars), 3)
    await picture(p, 'cart-gold')
    log('Map to the hill, failure, rebuild, spare delivered and three stars.')
  },
  async worksDeliveryTouch({ page, log }) {
    const { p, finger, shot, press, done, wrong, say } = await phone(page, log, 'rivet-works', TALL)
    await press('.go')
    await press('.rw-pitch .rw-primary')
    await press('.rw-pitch .rw-primary')
    await p.waitForSelector('.board .plot')
    await frames(p, 6)
    await shot('empty-tray')
    const fits = () =>
      p.evaluate(() => {
        const guide = document.querySelector('.rw-loading').getBoundingClientRect()
        const plot = document.querySelector('.board .plot').getBoundingClientRect()
        return guide.bottom <= plot.top + 1 && guide.left >= -1 && guide.right <= innerWidth + 1
      })
    assert.ok(await fits(), 'step banner clear of studs')
    assert.ok(await action(p, 'Test cart').isDisabled())
    await snap(p, 0, -6, finger)
    assert.equal((await load(p)).length, 5)
    await action(p, 'Turn').tap()
    await frames(p, 4)
    await snap(p, -2, 8, finger)
    log('Turned', await load(p))
    assert.equal((await load(p)).length, 10)
    assert.equal((await load(p))[9] % 2, 1)
    await shot('delivery-tall')
    await p.setViewportSize(WIDE)
    await frames(p, 12)
    await snap(p, 2, 8, finger)
    log('Packed', await load(p))
    assert.equal((await load(p)).length, 15)
    assert.ok(await fits(), 'landscape banner clear of studs')
    assert.ok(await action(p, 'Test cart').isEnabled())
    await shot('delivery-wide')
    await notched(p, say, shot)('delivery')
    await action(p, 'Test cart').tap()
    await complete(p, log)
    assert.deepEqual(wrong, [])
    await done()
  },
}
