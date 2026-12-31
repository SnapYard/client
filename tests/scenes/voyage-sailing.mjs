// Under way in a boat: the crossing, the view from behind it, the dolphins, and two friends in two boats.
import assert from 'node:assert/strict'
import { BERTH } from '../../src/core/terrain/offshore.ts'
import { begin, frames, wait, share, closePages } from './help.mjs'
import { ready, photo } from './together-help.mjs'
import { aboard, pier, press } from './voyage-help.mjs'

// The first trip is entirely by player controls. No resetting the camera or moving the boat.
async function cross(page, shot, log) {
  const start = await page.evaluate(() => game.sim.time)
  const keys = new Set()
  const visits = [
    ['offshore', 225],
    ['crossing', 158],
    ['approach', 71],
    ['harbor', 29],
  ]
  let next = 0,
    best = Infinity,
    speed = 0
  for (let n = 0; n < 470; n++) {
    const [d, turn, v, time, upright] = await page.evaluate(berth => {
      const m = game.driver.machine,
        l = m.seat.links[0],
        { pos, quat } = game.sim.build.worldPose(l),
        p = game.sim.terrain.offshore[0].pier
      const x = p.x - pos.x,
        z = p.z - berth - pos.z,
        dir = pos.clone().set(0, 0, -1).applyQuaternion(quat)
      const error = Math.atan2(z, x) - Math.atan2(dir.z, dir.x)
      return [
        Math.hypot(x, z),
        Math.atan2(Math.sin(error), Math.cos(error)) + 0.345 * l.group.body.angvel().y,
        m.speed,
        game.sim.time,
        pos.clone().set(0, 1, 0).applyQuaternion(quat).y,
      ]
    }, BERTH)
    speed = Math.max(speed, v)
    best = Math.min(best, d)
    assert(upright > 0.7, 'stayed upright through the waves')
    if (d < 4 && Math.abs(v) < 0.7) break
    const brake = d < (v * v) / 18 + 1.6
    const turnKey = d > 3 && Math.abs(turn) > 0.026 ? (turn > 0 ? 'd' : 'a') : null
    const inputs = [turnKey, brake ? 'Space' : d > 2.6 ? 'w' : null].filter(Boolean)
    for (const key of keys)
      if (!inputs.includes(key)) {
        await page.keyboard.up(key)
        keys.delete(key)
      }
    for (const key of inputs)
      if (!keys.has(key)) {
        await page.keyboard.down(key)
        keys.add(key)
      }
    if (next < visits.length && d < visits[next][1]) await shot(visits[next++][0])
    if (time - start > 28) break
    await wait(65)
  }
  for (const key of keys) await page.keyboard.up(key)
  log('Closest approach in meters', best.toFixed(2), 'top speed', Math.round(speed * 3.6), 'km/h')
  assert(best < 5 && speed > 13)
}

export const SCENES = {
  async voyageSail({ page, shot, log }) {
    await begin(page)
    await frames(page, 12)
    await page.evaluate(() => {
      window.startWorld = game.sim
    })
    await press(page, 'm')
    await shot('map')
    await press(page, 'v')
    await wait(510)
    await shot('pier')
    await press(page, 'f')
    await aboard(page)
    await wait(1040)
    await shot('launch')
    await cross(page, shot, log)
    assert.match(await page.locator('.prompts').innerText(), /Step ashore/)
    await press(page, 'f')
    await wait(530)
    await shot('arrival')
    assert(
      await page.evaluate(
        () =>
          game.sim === window.startWorld &&
          !game.driver.machine &&
          game.voyage.pier() === game.sim.terrain.offshore[0].pier,
      ),
      'same world on the other pier',
    )
    await page.keyboard.down('w')
    await page.keyboard.down('Shift')
    await page.waitForFunction(() => game.sim.character.pos.x >= 432, undefined, { timeout: 5900 })
    await page.keyboard.up('w')
    await page.keyboard.up('Shift')
    await shot('land')
    log('walked ashore', await page.evaluate(() => game.sim.character.pos.toArray()))
  },
  // The view keeps behind a boat whatever the mouse does. It used to stop for 1.4 s after any movement of it,
  // so a turning boat went far off its own bow, and the view came back with a jerk.
  async voyageCamera({ page, log }) {
    await begin(page)
    await frames(page, 12)
    await pier(page)
    await press(page, 'f')
    await aboard(page)
    await wait(900)
    /** One turn under power. Gives, in degrees: the furthest the view got from the bow in the turn, where it was a second in, and where it ended. */
    const sail = async (key, first, { stray = false, look = 0 } = {}) => {
      await page.evaluate(stray => {
        const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
        const cam = (window.cam = { rows: [], on: true, turn: 0 })
        let nudged = game.clock
        const tick = () => {
          if (!cam.on) return
          const m = game.driver.machine
          if (m) {
            const { pos, quat } = game.sim.build.worldPose(m.seat.links[0]),
              f = pos.clone().set(0, 0, -1).applyQuaternion(quat)
            cam.rows.push([game.clock, wrap(game.yaw - Math.atan2(-f.x, -f.z))])
            // A hand resting on the mouse.
            if (stray && game.clock - nudged > 0.4) {
              nudged = game.clock
              dispatchEvent(new MouseEvent('mousemove', { movementX: 1 }))
            }
          }
          requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      }, stray)
      await page.keyboard.down('w')
      await wait(first)
      await page.evaluate(look => {
        window.cam.turn = game.clock
        if (look) dispatchEvent(new MouseEvent('mousemove', { movementX: look }))
      }, look)
      await page.keyboard.down(key)
      await wait(1200)
      await page.keyboard.up(key)
      await wait(2600)
      await page.keyboard.up('w')
      return page.evaluate(() => {
        const { rows, turn } = window.cam
        window.cam.on = false
        const during = rows.filter(r => r[0] >= turn && r[0] <= turn + 1.2)
        const at = t => rows.reduce((a, r) => (Math.abs(r[0] - t) < Math.abs(a[0] - t) ? r : a))[1]
        return [Math.max(...during.map(r => Math.abs(r[1]))), at(turn + 1), rows.at(-1)[1]].map(
          a => Math.round((a * 1800) / Math.PI) / 10,
        )
      })
    }
    const alone = await sail('d', 2000)
    log('keys only: furthest from the bow, a second in, at the end', alone)
    assert(alone[0] > 5 && alone[0] < 20 && Math.abs(alone[2]) < 3)
    const resting = await sail('a', 800, { stray: true })
    log('with a stray pixel every 0.4 s', resting)
    assert(resting[0] < 20 && Math.abs(resting[2]) < 3, 'a resting hand does not stop the view following')
    // 300 pixels is 38 degrees to the left.
    const looking = await sail('d', 800, { look: -300 })
    log('looking 38 degrees to the side as the turn begins', looking)
    assert(looking[1] > 40 && looking[1] < 60, 'the look is kept while the boat turns')
    assert(Math.abs(looking[2]) < 4, 'and given up afterwards')
  },
  // Dolphins come up near a boat now and then and go their own way. They used to be drawn beside the boat every
  // frame, so they were there the whole crossing and shook whenever the boat did.
  async voyageDolphins({ page, shot, log }) {
    await begin(page)
    await frames(page, 12)
    await pier(page)
    await press(page, 'f')
    await aboard(page)
    await wait(900)
    await page.keyboard.down('w')
    await wait(5000)
    const up = () => page.evaluate(() => game.world.wildlife.pod.filter(a => a.root.visible).length)
    assert.equal(await up(), 0, 'none as a matter of course')
    // Not to wait a minute for them.
    await page.evaluate(() => {
      const w = game.world.wildlife
      w.dolphins.wait = 0
      const tracks = (window.tracks = { dolphins: [[], [], []], bow: [] })
      const tick = () => {
        const m = game.driver.machine
        if (m && w.dolphins.out) {
          w.pod.forEach(
            (a, i) => a.root.visible && tracks.dolphins[i].push([game.sim.time, a.root.position.x, a.root.position.z]),
          )
          const f = game.eye.clone().set(0, 0, -1).applyQuaternion(game.sim.build.worldPose(m.seat.links[0]).quat)
          tracks.bow.push(Math.atan2(-f.x, -f.z))
        }
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    await wait(250)
    assert(await page.evaluate(() => game.world.wildlife.dolphins.out), 'a pod has come up')
    // Throw the boat about while they are up.
    let pictured = false
    for (let n = 0; n < 40 && (await page.evaluate(() => game.world.wildlife.dolphins.out)); n++) {
      const key = n % 4 < 2 ? 'd' : 'a'
      await page.keyboard.down(key)
      await wait(300)
      await page.keyboard.up(key)
      if (!pictured && (await up())) pictured = (await shot('dolphins')) || true
    }
    const [bends, swung, seen] = await page.evaluate(() => {
      const { dolphins, bow } = window.tracks
      // Each dolphin's whole visit lies on one straight run at one speed, however the boat was thrown about.
      const bend = t => {
        const [t0, x0, z0] = t[0],
          [t1, x1, z1] = t.at(-1)
        return Math.max(
          ...t.map(([u, x, z]) =>
            Math.hypot(x - x0 - ((x1 - x0) * (u - t0)) / (t1 - t0), z - z0 - ((z1 - z0) * (u - t0)) / (t1 - t0)),
          ),
        )
      }
      const made = dolphins.filter(t => t.length > 20)
      return [made.map(bend), Math.max(...bow) - Math.min(...bow), made.length]
    })
    log('dolphins seen', seen, 'furthest off a straight run, m', bends, 'the bow swung, rad', swung)
    assert(seen >= 1 && pictured)
    assert(swung > 0.4, 'the boat was thrown about')
    for (const b of bends) assert(b < 0.02, 'no dolphin moved with the boat')
    // And then the sea is empty again for a good while.
    for (let n = 0; n < 12; n++) {
      await wait(500)
      assert.equal(await up(), 0)
    }
    await page.keyboard.up('w')
  },
  async voyageFriends({ page, shot, log }) {
    await share(page)
    await page.click('text=Open my island')
    const link = await page.inputValue('.invite input')
    await closePages(page)
    await begin(page)
    const guest = await page.context().newPage()
    await guest.goto(link)
    await ready(guest)
    await begin(guest)
    const both = [page, guest]
    await Promise.all(both.map(p => p.waitForFunction(() => game.sim.others.size === 1)))
    await pier(guest)
    await wait(370)
    await press(guest, 'f')
    await aboard(guest)
    await wait(540)
    await pier(page)
    await wait(300)
    await shot('guest')
    await press(page, 'f')
    await aboard(page)
    await wait(700)
    const state = async () =>
      Promise.all(
        both.map(p =>
          p.evaluate(() => [
            game.driver.machine?.seat?.id,
            [...game.sim.others.values()][0]?.seat?.id,
            game.sim.vehicles.machines.filter(m => m.marine.length).length,
            game.sim.character.pos.x,
          ]),
        ),
      )
    const [[a, b, c], [d, e, f]] = await state()
    log('crews', a, b, c, d, e, f)
    assert(a && b && a !== b && a === e && b === d && c === 2 && f === 2)
    await shot('boats')
    await photo(guest, 'voyageFriends-away')
    await Promise.all(both.map(p => p.keyboard.down('w')))
    await wait(3800)
    await Promise.all(both.map(p => p.keyboard.up('w')))
    log('after launch', await state())
    assert((await state()).every(x => x[3] > 184))
    await shot('sailing')
    await guest.close()
  },
}
