import assert from 'node:assert/strict'
import { BERTH } from '../../src/core/terrain/offshore.ts'
import { begin, frames, wait, share, closePages } from './help.mjs'
import { ready, photo } from './together-help.mjs'
import { phone } from './phone-help.mjs'

async function press(p, key) {
  await p.keyboard.press(key)
  await frames(p, 6)
}

// A host shows a guest a moment behind, and it is where the host has them that says whether they stand on the pier.
async function seen(host, guest) {
  const at = await guest.evaluate(() => game.sim.character.pos.toArray())
  await host.waitForFunction(
    ([x, , z]) => {
      const { pos } = [...game.sim.others.values()][0]
      return Math.hypot(pos.x - x, pos.z - z) < 1
    },
    at,
    { timeout: 3000 },
  )
}

// Start at the far jetty. voyageSail covers the crossing to get here.
async function cinder(p) {
  await frames(p, 10)
  await p.evaluate(() => {
    const c = game.sim.character,
      { x, z } = game.sim.terrain.offshore[0].pier
    game.sim.terrain.ensure(x, z, 32)
    c.teleport(c.pos.clone().set(x + 1.2, 1.67, z))
    game.yaw = c.yaw = -Math.PI / 2
    game.pitch = -0.16
    game.view.looked = game.clock
  })
  await wait(450)
}

async function meet(p) {
  await p.keyboard.down('w')
  await p.keyboard.down('Shift')
  await p.waitForFunction(() => game.voyage.folk[0].close, null, { timeout: 5900 })
  await p.keyboard.up('Shift')
  await p.keyboard.up('w')
  await wait(320)
  assert.match(await p.locator('.prompts').innerText(), /Talk to Finn|Claim reward/)
}

// A helm test using only the controls, including the tight turn back to the pier.
async function runChannel(page, shot, log) {
  const keys = new Set()
  let count = 0,
    landed = false
  const start = await page.evaluate(() => game.sim.time)
  for (let i = 0; i < 390; ++i) {
    const [at, t, d, err, turn, v, up] = await page.evaluate(berth => {
      const { sim, driver, voyage } = game,
        m = driver.machine,
        l = m.seat.links[0]
      const { pos, quat } = sim.build.worldPose(l),
        dock = sim.terrain.offshore[0].pier
      const goal = voyage.folk[0].quest.nearest(pos) ?? { x: dock.x, z: dock.z + berth }
      const f = pos.clone().set(0, 0, -1).applyQuaternion(quat)
      const a = Math.atan2(goal.z - pos.z, goal.x - pos.x) - Math.atan2(f.z, f.x)
      const error = Math.atan2(Math.sin(a), Math.cos(a))
      return [
        voyage.folk[0].quest.count,
        sim.time,
        Math.hypot(pos.x - goal.x, pos.z - goal.z),
        error,
        error + 0.285 * l.group.body.angvel().y,
        Math.abs(m.speed),
        pos.clone().set(0, 1, 0).applyQuaternion(quat).y,
      ]
    }, BERTH)
    assert(up > 0.79, 'the boat stayed upright')
    if (at > count) {
      count = at
      log('Light', at, 'after', (t - start).toFixed(2), 'seconds')
      await shot('lit' + at)
    }
    if (at === 3 && d < 4.7 && v < 1) {
      landed = true
      break
    }
    const hard = Math.abs(err) > 1.4 || (Math.abs(err) > 0.9 && v > 8)
    const brake = (v > 7 && Math.abs(err) > 1.14) || (at === 3 && d < (v * v) / 17 + 1.8)
    const request = [
      Math.abs(turn) > 0.052 ? (turn > 0 ? 'd' : 'a') : null,
      brake ? 'Space' : hard ? null : 'w',
    ].filter(Boolean)
    for (const k of keys)
      if (!request.includes(k)) {
        await page.keyboard.up(k)
        keys.delete(k)
      }
    for (const k of request)
      if (!keys.has(k)) {
        await page.keyboard.down(k)
        keys.add(k)
      }
    if (t - start > 32) break
    await wait(83)
  }
  for (const k of keys) await page.keyboard.up(k)
  assert(landed, 'lit the three lights and returned to Cinder Pier without reverse')
}

export const SCENES = {
  async harborQuest({ page: p, shot, log }) {
    await begin(p)
    await cinder(p)
    await shot('jetty')
    await meet(p)
    await shot('greeting')
    await press(p, 'f')
    await wait(365)
    await shot('offer')
    await press(p, 'Escape')
    assert.equal(await p.evaluate(() => game.voyage.folk[0].quest.state), 'offer')
    await press(p, 'f')
    await press(p, 'f')
    assert.equal(await p.evaluate(() => game.voyage.folk[0].quest.state), 'helping')
    await press(p, 'm')
    await shot('chart')
    await press(p, 'v')
    await press(p, 'f')
    await p.waitForFunction(() => game.driver.machine?.marine.length, null, { timeout: 3700 })
    await wait(960)
    await shot('launch')
    await runChannel(p, shot, log)
    await press(p, 'f')
    await meet(p)
    await press(p, 'f')
    await wait(365)
    await shot('reward')
    await press(p, 'f')
    await wait(480)
    assert.equal(await p.evaluate(() => game.voyage.folk[0].quest.state), 'done')
    await p.reload()
    await begin(p)
    await frames(p, 12)
    assert.equal(await p.evaluate(() => game.voyage.folk[0].quest.state), 'done')
  },
  async harborPhone({ page, log }) {
    const { p, press, shot, both, done, finger } = await phone(page, log, 'island')
    await press('.go')
    await cinder(p)
    // Run down the pier with the thumbstick and speak to a moving character.
    const [x, y] = await finger.at('.stick')
    await finger.down(1, x, y)
    await finger.to(1, x, y - 61)
    await p.waitForFunction(() => game.voyage.folk[0].close, null, { timeout: 6100 })
    await finger.up(1)
    await wait(280)
    await press('.pad.KeyF')
    await wait(280)
    await shot('finn-wide')
    await p.setViewportSize({ width: 390, height: 844 })
    await wait(410)
    await shot('finn-tall')
    await press('.harbor-yes')
    assert.equal(await p.evaluate(() => game.voyage.folk[0].quest.state), 'helping')
    await press('.tools .chart')
    await wait(450)
    await shot('finn-map')
    await press('.map-pier')
    await wait(400)
    await press('.pad.KeyF')
    await wait(1050)
    const helm = () =>
      p.evaluate(() => {
        const m = game.driver.machine,
          l = m.seat.links[0]
        const { pos, quat } = game.sim.build.worldPose(l)
        const a = pos.clone().set(0, 0, -1).applyQuaternion(quat)
        const yaw = Math.atan2(-a.x, -a.z),
          e = yaw - game.yaw
        return { x: pos.x, z: pos.z, yaw, v: m.speed, err: Math.atan2(Math.sin(e), Math.cos(e)) }
      })
    const from = await helm()
    await finger.down(1, ...(await finger.at('.pad.steer-right')))
    await wait(1330)
    await finger.up(1)
    await wait(880)
    const end = await helm()
    const turned = from.yaw - end.yaw
    log('pivot', from, end)
    assert(
      Math.hypot(from.x - end.x, from.z - end.z) < 2 && Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned))) > 0.64,
    )
    assert(Math.abs(end.err) < 0.12, 'camera follows the bow through a pivot')
    // Turn back out of the harbor before testing the two uses of the brake.
    await finger.down(2, ...(await finger.at('.pad.steer-left')))
    await wait(1320)
    await finger.up(2)
    await wait(680)
    await finger.down(3, ...(await finger.at('.pad.gas')))
    await wait(1780)
    await finger.up(3)
    assert((await helm()).v > 4)
    await finger.down(4, ...(await finger.at('.pad.brake')))
    await wait(3250)
    assert(Math.abs((await helm()).v) < 0.6, 'braking does not go into reverse')
    await finger.up(4)
    await wait(360)
    await finger.down(5, ...(await finger.at('.pad.brake')))
    await wait(1250)
    await finger.up(5)
    assert((await helm()).v < -0.7, 'press again for reverse')
    await press('.pad.KeyF')
    await p.waitForFunction(() => game.sim.character.swimming, null, { timeout: 3100 })
    await wait(820)
    await p.setViewportSize({ width: 844, height: 390 })
    await wait(460)
    assert(
      await p.evaluate(() => game.figure.root.visible && game.view.distance > 1.1),
      'swimmer visible next to the boat',
    )
    await both('treading', 'in the water')
    const [a, b] = await finger.at('.stick')
    await finger.down(1, a, b)
    await finger.to(1, a, b - 60)
    await finger.down(2, ...(await finger.at('.pad.Space')))
    await wait(650)
    assert(
      await p.evaluate(() => game.sim.character.swimming && game.sim.character.vel.length() > 4.4),
      'Faster works while swimming',
    )
    await shot('swimming')
    await finger.up(2)
    await finger.up(1)
    await done()
  },
  async harborVisitors({ page, shot, log }) {
    await share(page)
    await page.click('text=Open my island')
    const link = await page.inputValue('.invite input')
    await closePages(page)
    await begin(page)
    const guest = await page.context().newPage()
    await guest.goto(link)
    await ready(guest)
    await begin(guest)
    const pair = [page, guest]
    await Promise.all(pair.map(p => p.waitForFunction(() => game.sim.others.size === 1)))
    await cinder(guest)
    await meet(guest)
    await press(guest, 'f')
    await press(guest, 'f')
    await press(guest, 'm')
    await press(guest, 'v')
    await cinder(page)
    await page.evaluate(() => {
      const c = game.sim.character,
        dock = game.sim.terrain.offshore[0].pier
      // Watch from the edge rather than blocking someone running down the jetty.
      c.teleport(c.pos.clone().set(dock.x - 2.85, 1.57, dock.z - 1.02))
      c.yaw = game.yaw = Math.PI / 2 + 0.144
      game.pitch = -0.31
    })
    await guest.evaluate(() => {
      game.yaw = Math.PI / 2
      game.pitch = -0.175
    })
    await guest.keyboard.down('w')
    await guest.keyboard.down('Shift')
    await page.waitForFunction(() => [...game.sim.others.values()][0]?.swimming, null, { timeout: 5500 })
    await wait(410)
    await shot('visitor')
    await photo(guest, 'harborVisitors-faster')
    await guest.waitForFunction(() => game.voyage.folk[0].quest.count === 1, null, { timeout: 12500 })
    await guest.keyboard.up('w')
    await guest.keyboard.up('Shift')
    await shot('first-light')
    const states = await Promise.all(pair.map(p => p.evaluate(() => game.voyage.folk[0].quest.state)))
    log('Host and guest channel states', states)
    assert.deepEqual(states, ['offer', 'helping'])
    await press(guest, 'm')
    await press(guest, 'v')
    await seen(page, guest)
    await press(guest, 'f')
    await guest.waitForFunction(() => game.driver.machine?.marine.length, null, { timeout: 5000 })
    await wait(1250)
    await guest.keyboard.down('a')
    await wait(1730)
    await guest.keyboard.up('a')
    await wait(970)
    const headings = await Promise.all(
      pair.map(p =>
        p.evaluate(() => {
          const m = game.sim.vehicles.machines.find(m => m.marine.length)
          const { pos, quat } = game.sim.build.worldPose(m.seat.links[0])
          return pos.clone().set(0, 0, -1).applyQuaternion(quat).z
        }),
      ),
    )
    log('Host and guest bow heading Z', headings)
    assert(Math.abs(headings[0]) > 0.68 && Math.abs(headings[0] - headings[1]) < 0.17, 'the host sees the guest pivot')
    await page.evaluate(() => {
      const m = game.sim.vehicles.machines.find(m => m.marine.length)
      const { pos } = game.sim.build.worldPose(m.seat.links[0])
      const c = game.sim.character
      game.yaw = c.yaw = Math.atan2(c.pos.x - pos.x, c.pos.z - pos.z)
      game.pitch = -0.42
    })
    await frames(page, 15)
    await shot('pivot')
    await guest.close()
  },
}
