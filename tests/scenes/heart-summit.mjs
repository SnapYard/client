// Somebody flies to the mountain, lands on top, follows the arrow to the gate there, goes in and comes out beside their plane again.
import assert from 'node:assert/strict'
import { atSummitGate, onTop } from '../../src/core/sanctuary.ts'
import { begin, frames } from './help.mjs'
import { inside, returnTogether } from './lost-heart.mjs'
import { phone } from './phone-help.mjs'

/** In the seat of the island's plane with its lift on, over the sea west of the mountain, with its nose toward it. */
const aloft = (page, back, high) =>
  page.evaluate(
    async ([back, high]) => {
      const { sim, driver } = game,
        [X, Z] = sim.terrain.island.sanctuary.at,
        { seat } = sim.vehicles.machines.find(m => m.seat && m.thrusters.length)
      window.seat = seat
      if (game.building) game.setBuilding(false, false)
      sim.build.release(seat.links[0])
      driver.enter(seat)
      for (const n of [2, 4]) driver.lift(driver.machine, n)
      const from = sim.build.worldPose(seat.links[0]),
        nose = from.pos.clone().set(0, 0, -1).applyQuaternion(from.quat),
        turn = from.quat.clone().setFromUnitVectors(nose.setY(0).normalize(), from.pos.clone().set(1, 0, 0)),
        to = from.pos.clone().set(X - back, high, Z)
      sim.terrain.ensure(to.x, to.z, 40)
      for (const body of new Set([...sim.build.mechanism(seat.links[0])].map(l => l.group.body))) {
        const p = from.pos.clone().copy(body.translation()).sub(from.pos).applyQuaternion(turn).add(to),
          q = turn.clone().multiply(from.quat.clone().copy(body.rotation()))
        body.setTranslation(p, true)
        body.setRotation(q, true)
      }
      game.yaw = -Math.PI / 2
      game.pitch = -0.3
    },
    [back, high],
  )
const ready = page =>
  page.waitForFunction(() => game.sanctuary.mountain.ready && !game.sanctuary.mountain.far, null, { timeout: 40000 })
/** Until the plane is down on something and has stopped there. */
const settled = page =>
  page.waitForFunction(
    () => {
      const { x, y, z } = seat.links[0].group.body.linvel()
      return Math.hypot(x, y, z) < 0.4 && game.sim.homeward.down(game.driver.machine)
    },
    null,
    { timeout: 45000 },
  )
const plane = page =>
  page.evaluate(() => {
    const { pos } = game.sim.build.worldPose(seat.links[0]),
      v = seat.links[0].group.body.linvel()
    return { x: pos.x, y: pos.y, z: pos.z, speed: Math.hypot(v.x, v.y, v.z), on: Math.hypot(v.x, v.z), id: seat.id }
  })
/** Until the plane is no longer in the way of somebody who got out behind it. */
const apart = page =>
  page.waitForFunction(
    () => {
      const { pos } = game.sim.build.worldPose(seat.links[0]),
        c = game.sim.character.pos
      return Math.hypot(pos.x - c.x, pos.z - c.z) > 7
    },
    null,
    { timeout: 9000 },
  )
const me = page =>
  page.evaluate(() => {
    const { pos, grounded } = game.sim.character
    return { x: pos.x, y: pos.y, z: pos.z, grounded }
  })
const compass = page =>
  page.evaluate(() => {
    const e = document.querySelector('.sailing')
    return e.checkVisibility() ? e.querySelector('strong').textContent : ''
  })
const site = page => page.evaluate(() => game.sim.terrain.island.sanctuary)
const toast = (page, text) =>
  page.waitForFunction(t => document.querySelector('.toast:not([hidden])')?.textContent.includes(t), text, {
    timeout: 6000,
  })
/** Looks where the arrow points and walks there, as a player does, until the gate can be opened. */
async function follow(page, walk, stop) {
  await walk()
  try {
    await page.evaluate(() => {
      const needle = document.querySelector('.sailing i')
      window.follow = setInterval(() => {
        const a = Number(/rotate\((.+)rad/.exec(needle.style.transform)?.[1])
        if (needle.checkVisibility() && Number.isFinite(a)) game.yaw -= Math.atan2(Math.sin(a), Math.cos(a)) * 0.5
      }, 50)
    })
    await page.waitForFunction(() => game.sanctuary.hint().startsWith('Enter'), null, { timeout: 25000 })
  } finally {
    await page.evaluate(() => clearInterval(window.follow))
    await stop()
  }
}

async function heartSummit({ page, log, shot }) {
  await begin(page)
  await page.waitForFunction(() => game.playing)
  const here = await site(page)
  await aloft(page, 165, 64)
  await ready(page)
  // Flown by its keys: ahead until the mountain is near, and then down, as it glides a long way.
  await page.keyboard.down('w')
  await page.waitForFunction(x => game.sim.build.worldPose(seat.links[0]).pos.x > x, here.at[0] - 104, {
    timeout: 30000,
  })
  await shot('arriving')
  assert.equal(await compass(page), 'Way in', 'shown from the air')
  await page.keyboard.up('w')
  await page.keyboard.down('Space')
  await settled(page)
  const down = await plane(page)
  log('note', 'down at', here.at[0] - down.x, down.y, down.z - here.at[1])
  await toast(page, 'Press F to get out')
  assert.ok(onTop(here, down), `landed on top: ${JSON.stringify(down)}`)
  await shot('landed')
  await page.keyboard.up('Space')
  await page.keyboard.press('2')
  await page.keyboard.press('f')
  await page.waitForFunction(() => !game.driver.machine && game.sim.character.grounded, null, { timeout: 9000 })
  await toast(page, 'press F')
  assert.equal(await compass(page), 'Way in')
  await frames(page, 20)
  await shot('standing')
  log('ok', 'landed on top, and is told where to go')
  // Away from behind the plane first, which is in the way.
  await page.keyboard.down('s')
  await page.keyboard.down('d')
  await apart(page)
  await page.keyboard.up('s')
  await page.keyboard.up('d')
  await follow(
    page,
    () => page.keyboard.down('w'),
    () => page.keyboard.up('w'),
  )
  await frames(page, 6)
  assert.match(await page.locator('.prompts').innerText(), /Enter The Lost Heart/)
  await shot('gate')
  const parked = await plane(page)
  await page.keyboard.press('f')
  await page.waitForFunction(() => game.sanctuary.since > 0.5)
  await shot('opening')
  await returnTogether(await inside(page, 0), [page])
  await frames(page, 10)
  const back = await me(page),
    still = await plane(page)
  assert.ok(onTop(here, back) && !atSummitGate(here, back), `out again on top: ${JSON.stringify(back)}`)
  assert.ok(Math.hypot(still.x - parked.x, still.y - parked.y, still.z - parked.z) < 1, 'with the plane where it was')
  assert.equal(still.id, parked.id)
  assert.equal(await compass(page), '', 'and nothing points back at it')
  await shot('out')
  log('ok', 'in by the gate on top and out again, with the plane still there')
  await page.evaluate(() => {
    const { pos } = game.sim.build.worldPose(seat.links[0]),
      c = game.sim.character
    c.teleport(pos.clone().setX(pos.x + 2.6))
  })
  await frames(page, 10)
  await page.keyboard.press('f')
  await page.waitForFunction(() => game.driver.machine?.seat.id === seat.id, null, { timeout: 4000 })
  log('ok', 'and back in its seat')
}
heartSummit.long = 4

async function heartSummitPhone({ page, log }) {
  const { p, finger, shot, done } = await phone(page, log, 'island')
  await p.tap('.go')
  await p.waitForFunction(() => game.playing)
  await aloft(p, 12, 33)
  await ready(p)
  const downward = await finger.at('.pad.side.down')
  await finger.down(1, ...downward)
  await settled(p)
  await toast(p, 'Tap Get out')
  await shot('heart-landed')
  await finger.up(1)
  await p.evaluate(() => game.driver.leave())
  await p.waitForFunction(() => game.sim.character.grounded, null, { timeout: 9000 })
  await toast(p, 'tap Enter')
  assert.equal(await compass(p), 'Way in')
  await frames(p, 20)
  await shot('heart-standing')
  await p.setViewportSize({ width: 390, height: 844 })
  await frames(p, 8)
  await shot('heart-standing-tall')
  await p.setViewportSize({ width: 844, height: 390 })
  const stick = [82, 308]
  await finger.down(1, ...stick)
  await finger.to(1, stick[0] + 42, stick[1] + 42)
  await apart(p)
  await finger.up(1)
  await follow(
    p,
    async () => {
      await finger.down(1, ...stick)
      await finger.to(1, stick[0], stick[1] - 60)
    },
    () => finger.up(1),
  )
  await frames(p, 8)
  await shot('heart-gate')
  const enter = p.locator('.pads .pad, .prompts *').filter({ hasText: 'Enter The Lost Heart' }).last()
  const b = await enter.boundingBox()
  await finger.tap(b.x + b.width / 2, b.y + b.height / 2)
  await returnTogether(await inside(p, 0), [p])
  const back = await me(p),
    here = await site(p)
  assert.ok(onTop(here, back) && !atSummitGate(here, back))
  log('ok', 'by touch: landed, told, led to the gate, in and out')
  await done()
}
heartSummitPhone.long = 4
export const SCENES = { heartSummit, heartSummitPhone }
