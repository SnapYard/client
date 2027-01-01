// Play the entire round trip from a new Green Isle by following the chart
// and steering with keys. No moving the character or replacing the boat.
import assert from 'node:assert/strict'
import { quay } from '../../src/core/sanctuary.ts'
import { slip } from '../../src/core/terrain/offshore.ts'
import { begin, frames } from './help.mjs'
import { aboard } from './voyage-help.mjs'
import { inside, returnTogether } from './lost-heart.mjs'

async function steer({ page, log, shot }, target, name) {
  const keys = new Set()
  const start = await page.evaluate(() => game.sim.time)
  let near = Infinity,
    fastest = 0,
    approaching = false
  try {
    for (;;) {
      const { range, angle, speed, time } = await page.evaluate(goal => {
        const machine = game.driver.machine,
          link = machine.seat.links[0]
        const { pos, quat } = game.sim.build.worldPose(link)
        const h = pos.clone().set(0, 0, -1).applyQuaternion(quat)
        const x = goal.x - pos.x,
          z = goal.z - pos.z
        const delta = Math.atan2(z, x) - Math.atan2(h.z, h.x)
        return {
          range: Math.hypot(x, z),
          angle: Math.atan2(Math.sin(delta), Math.cos(delta)) + 0.345 * link.group.body.angvel().y,
          speed: machine.speed,
          time: game.sim.time,
        }
      }, target)
      near = Math.min(near, range)
      fastest = Math.max(fastest, speed)
      if (time - start > 36 || (range < 4 && Math.abs(speed) < 0.68)) break
      const turn = range > 3 && Math.abs(angle) > 0.025 ? (angle > 0 ? 'd' : 'a') : null
      const brake = range < (speed * speed) / 18 + 1.51
      const want = [turn, brake ? 'Space' : range > 2.56 && Math.abs(angle) < 0.68 ? 'w' : null].filter(Boolean)
      for (const key of keys)
        if (!want.includes(key)) {
          await page.keyboard.up(key)
          keys.delete(key)
        }
      for (const key of want)
        if (!keys.has(key)) {
          await page.keyboard.down(key)
          keys.add(key)
        }
      if (!approaching && range < 115) {
        approaching = true
        await shot(name)
      }
      await page.waitForFunction(t => game.sim.time >= t, time + 0.069, { timeout: 4500 })
    }
  } finally {
    for (const key of keys) await page.keyboard.up(key)
  }
  log('ok', name, 'nearest berth', near, 'top speed', fastest)
  assert.ok(near < 5 && fastest > 12)
  await frames(page, 8)
  await page.locator('.prompts').getByText('Step ashore').first().waitFor({ timeout: 3000 })
  await page.keyboard.press('f')
  await page.waitForFunction(() => !game.driver.machine)
  assert.equal(await page.evaluate(() => game.sim === window.sea), true)
}
async function heartSail(scene) {
  const { page, shot, log } = scene
  await page.setViewportSize({ width: 1440, height: 823 })
  await begin(page)
  await page.waitForFunction(() => game.playing)
  await page.waitForSelector('.steps:visible', { timeout: 4500 })
  const { site, pier } = await page.evaluate(() => {
    window.sea = game.sim
    const coast = game.sim.terrain,
      dock = coast.piers.find(p => !p.land)
    return { site: coast.island.sanctuary, pier: { x: dock.x, z: dock.z, out: dock.out } }
  })
  const q = quay(site)
  await page.keyboard.press('m')
  // Somebody new is still at their first steps, so it points there only once they ask.
  await page.click('.heart-course[aria-pressed=false]')
  await page.waitForSelector('.heart-course[aria-pressed=true]')
  await shot('chart')
  await page.click('.map-pier')
  await frames(page, 12)
  assert.equal(await page.isVisible('.steps'), false)
  assert.match(await page.locator('.prompts').innerText(), /Sail now/)
  await page.keyboard.press('f')
  await aboard(page)
  await frames(page, 28)
  const boat = await page.evaluate(() => game.driver.machine.seat.id)
  await steer(scene, { x: q.x + 4.48, z: q.z + q.width / 2 + 3.73 }, 'mountain')
  await frames(page, 8)
  await shot('pier')
  await page.keyboard.down('w')
  try {
    await page.waitForFunction(() => game.sanctuary.hint().startsWith('Enter'), null, { timeout: 6800 })
  } finally {
    await page.keyboard.up('w')
  }
  await frames(page, 6)
  await page.keyboard.press('f')
  const room = await inside(page, 0)
  await room.waitForFunction(() => window.lab.view.harbor?.faces.length > 12, null, { timeout: 7000 })
  if (await room.evaluate(() => window.lab.input.look?.active)) await page.keyboard.press('Tab')
  await shot('court')
  await returnTogether(room, [page])
  await frames(page, 10)
  await page.keyboard.down('w')
  try {
    await page.waitForFunction(() => game.sanctuary.hint() === 'Board boat', null, { timeout: 5500 })
  } finally {
    await page.keyboard.up('w')
  }
  await frames(page, 8)
  await page.keyboard.press('f')
  await aboard(page)
  assert.equal(await page.evaluate(() => game.driver.machine.seat.id), boat)
  await frames(page, 24)
  assert.match(await page.locator('.sailing').innerText(), /Lighthouse Pier/i)
  await steer(scene, slip(pier, true), 'home')
  await frames(page, 16)
  await shot('ashore')
  log('ok', 'Back at Lighthouse Pier in the same boat and the same world')
}
heartSail.newcomer = true
heartSail.long = 5
export const SCENES = { heartSail }
