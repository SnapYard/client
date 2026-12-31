// At the pier: building a boat, fitting it out and boarding it, with a mouse and on a phone.
import assert from 'node:assert/strict'
import { PARTS } from '../../src/core/catalog.ts'
import { begin, frames, wait } from './help.mjs'
import { phone } from './phone-help.mjs'
import { aboard, pier, press } from './voyage-help.mjs'

export const SCENES = {
  async voyageBuild({ page, log, shot }) {
    await begin(page)
    await pier(page)
    await press(page, 'h')
    await wait(480)
    await shot('base')
    await press(page, 'Tab')
    await page.click('.pieces .tabs button:text-is("Boats")', { timeout: 3000 })
    await wait(780)
    await shot('parts')
    // Every piece for boats that is for sale, however many ships have been added since.
    assert.equal(
      await page.locator('.pieces .parts button').count(),
      PARTS.filter(d => d.category === 'Boats' && !d.game).length,
    )
    await press(page, 'Escape')
    await press(page, 'p')
    await wait(270)
    await shot('pack')
    assert.equal(await page.evaluate(() => document.activeElement.value), 'Boat')
    await page.keyboard.type('Seabird')
    await press(page, 'Enter')
    await wait(350)
    await press(page, 'f')
    await aboard(page)
    await wait(460)
    await shot('ready')
    await press(page, 'f')
    await wait(320)
    await press(page, 'p')
    await wait(1250)
    await shot('garage')
    await page.getByText('Put at pier', { exact: true }).click({ timeout: 2700 })
    await wait(380)
    await shot('place')
    const why = await page.evaluate(() => game.kits.spot?.why)
    log('preview', why)
    assert.equal(why, '')
    await page.mouse.click(630, 384)
    await frames(page, 9)
    assert.equal(await page.evaluate(() => game.sim.vehicles.machines.filter(m => m.marine.length).length), 2)
    await press(page, 'f')
    await aboard(page)
    await wait(470)
    await shot('twin')
  },
  /** F is for what is within reach. A car parked on the pier is not passed over for a new boat. */
  async voyagePierSeats({ page, shot, log }) {
    await begin(page)
    await pier(page)
    const boats = () => page.evaluate(() => game.sim.vehicles.machines.filter(m => m.marine.length).length)
    const stand = back =>
      page.evaluate(back => {
        const c = game.sim.character,
          p = game.sim.terrain.piers[0]
        c.teleport(c.pos.clone().set(p.x - back * p.out, window.deck, p.z + 1.1))
      }, back)
    // Park the starter car along the pier, well inland of where the map puts us.
    const far = await page.evaluate(() => {
      const { sim } = game,
        p = sim.terrain.piers[0],
        seat = [...sim.build.parts.values()].find(q => q.def.seat && sim.vehicles.machineOf(q)?.wheels.length),
        l = seat.links[0],
        body = l.group.body,
        { pos, quat } = sim.build.worldPose(l)
      window.deck = sim.character.pos.y
      window.car = seat
      const fore = pos.clone().set(0, 0, -1).applyQuaternion(quat),
        up = pos.clone().set(0, 1, 0),
        turn = quat.clone().setFromAxisAngle(up, Math.atan2(-p.out, 0) - Math.atan2(fore.x, fore.z)),
        t = body.translation(),
        r = body.rotation()
      const arm = pos.clone().set(t.x, t.y, t.z).sub(pos).applyQuaternion(turn)
      const at = pos
        .clone()
        .set(p.x - 10.4 * p.out, window.deck + 0.55, p.z - 0.5)
        .add(arm)
      body.setRotation(turn.multiply(quat.clone().set(r.x, r.y, r.z, r.w)), true)
      body.setTranslation(at, true)
      body.setLinvel({ x: 0, y: 0, z: 0 }, true)
      body.setAngvel({ x: 0, y: 0, z: 0 }, true)
      return sim.character.pos.distanceTo(at)
    })
    await wait(1300)
    const parked = await page.evaluate(() => {
      const { pos } = game.sim.build.worldPose(window.car.links[0])
      return [pos.y - window.deck, !!game.voyage.pier(), game.driver.nearSeat() === null]
    })
    log('car on the pier', far.toFixed(1), 'm away, seat above the deck by', parked[0].toFixed(2))
    assert(parked[0] > 0.1 && parked[0] < 1.6, 'the car stands on the deck')
    assert(parked[1] && parked[2], 'on the pier, with no seat in reach')
    assert.match(await page.locator('.prompts').innerText(), /Sail now/)
    await stand(8.6)
    await frames(page, 12)
    assert(await page.evaluate(() => game.voyage.pier() && game.driver.nearSeat() === window.car), 'beside the car')
    assert.doesNotMatch(await page.locator('.prompts').innerText(), /Sail now|Build a boat/)
    await shot('beside')
    await press(page, 'f')
    await frames(page, 10)
    assert(await page.evaluate(() => game.driver.machine?.seat === window.car), 'F gets into the car')
    assert.equal(await boats(), 0, 'and puts no boat in the berth')
    await shot('driving')
    await press(page, 'f')
    await stand(3.85)
    await frames(page, 12)
    assert.match(await page.locator('.prompts').innerText(), /Sail now/)
    await press(page, 'f')
    await aboard(page)
    assert.equal(await boats(), 1)
    log('away from the car, F still sails')
  },
  async voyageWorkbench({ page, log }) {
    const { p, press, both, done, shot, finger } = await phone(page, log, 'island')
    await press('.go')
    await wait(470)
    await press('.tools .chart')
    await press('.map-pier')
    await wait(230)
    await press('.pad.KeyH')
    await wait(810)
    await both('dock-bench', 'floating workbench')
    assert(await p.locator('.board .jacked').isVisible())
    // Pick a real part from the drawer, then touch the studs toward the bow.
    await press('.more')
    await p.locator('.pieces .tabs button:text-is("Boats")').tap({ timeout: 2400 })
    await p.locator('.pieces .parts button', { hasText: 'Spray Screen' }).tap({ timeout: 2400 })
    await wait(370)
    const at = await p.evaluate(() => {
      const s = game.sim,
        boat = game.voyage.berthed(),
        deck = [...boat.parts].find(p => p.def.id === 'boat-deck')
      const { pos, quat } = s.build.worldPose(deck.links[0])
      const v = pos.clone().set(0.012, 0.14, -0.93).applyQuaternion(quat).add(pos).project(game.stage.camera)
      return [((v.x + 1) * innerWidth) / 2, ((1 - v.y) * innerHeight) / 2]
    })
    await finger.tap(...at)
    await wait(410)
    await shot('dock-fitted')
    assert(await p.evaluate(() => [...game.voyage.berthed().parts].some(p => p.def.id === 'boat-screen')))
    await p.locator('.board button:text-is("Launch boat")').tap({ timeout: 2100 })
    await aboard(p)
    await wait(760)
    assert(await p.evaluate(() => [...game.driver.machine.parts].some(p => p.def.id === 'boat-screen')))
    await shot('dock-out')
    await done()
  },
  async voyagePhone({ page, log }) {
    const { p, press, both, done, finger } = await phone(page, log, 'island')
    await press('.go')
    await wait(490)
    await press('.tools .chart')
    await both('island-map', 'seamless chart')
    await press('.map-pier')
    await wait(550)
    await both('island-dock', 'boat options')
    await p.getByText('Sail now', { exact: true }).first().tap({ timeout: 2400 })
    await aboard(p)
    await wait(750)
    await both('island-boat', 'boat controls')
    const gas = await finger.at('.pad.main.gas')
    await finger.down(1, ...gas)
    await wait(2400)
    await finger.up(1)
    assert(await p.evaluate(() => game.driver.machine.speed > 3))
    await done()
  },
}
