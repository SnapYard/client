// The Windhover in the real game: how it looks from every side, what its pilot sees, and that it goes up, turns and lands by the keys.
// WINDHOVER=stand,hop,fly,pieces picks what is played. Left out, it is the first three. ONLY=wing,tail picks pieces by their names.
import { readFileSync } from 'node:fs'
import { colorIndex } from '../../src/core/catalog.ts'
import { frames, travel, wait } from './help.mjs'

const PIECES = JSON.parse(readFileSync(new URL('../fixtures/windhover.json', import.meta.url), 'utf8')).pieces.map(
    ([id, color, ...rest]) => [id, colorIndex(color), ...rest],
  ),
  parts = (process.env.WINDHOVER ?? 'stand,hop,fly').split(',')

/**
 * Stands it on its skids, nose to the north, with the jack already taken away: where the land is most level within so many meters of a
 * place, `[x, z, meters]`, with nothing standing nearer than `room` on either side.
 */
export const deliver = (page, spot, room) =>
  page.evaluate(
    ([pieces, spot, room]) => {
      const { sim } = game,
        { terrain, build } = sim,
        c = sim.character,
        near = c.pos.clone()
      near.set(spot[0], 0, spot[1])
      // Where there is most room: nothing stands within its wings, nor under its way up to the north.
      const { Ray } = build.rapier,
        down = { x: 0, y: -1, z: 0 },
        clear = (x, z, y) => {
          const hit = sim.physics.castRay(new Ray({ x, y: y + 40, z }, down), 60, true)
          return !hit || y + 40 - hit.timeOfImpact < y + 0.4
        }
      // What grows there is felt only near somebody, so it is all put there first.
      terrain.ensure(near.x, near.z, 300)
      sim.step()
      let best = null
      for (let x = near.x - spot[2]; x <= near.x + spot[2]; x += 8)
        for (let z = near.z - spot[2]; z <= near.z + spot[2]; z += 8) {
          let low = Infinity,
            high = -Infinity,
            full = 0
          for (let a = -room; a <= room; a += 4)
            for (let b = -78; b <= 18; b += 4) {
              const h = terrain.heightAt(x + a, z + b)
              if (!clear(x + a, z + b, h)) full += b > -26 ? 1 : 0.3
              if (Math.abs(a) > 10 || b < -24 || b > 10) continue
              low = Math.min(low, h)
              high = Math.max(high, h)
            }
          if (low < 1) continue
          const cost = (high - low) * 4 + full
          if (!best || cost < best[3]) best = [x, z, high, cost]
        }
      const [x, z, y] = best
      terrain.ensure(x, z, 60)
      c.teleport(near.clone().set(x + 4, y + 0.5, z - 6))
      let seat = null,
        jack = null
      for (const [id, color, sx, py, sz, turn = 0, channel, up] of pieces) {
        const p = build.place(
          id,
          color,
          {
            pos: near.clone().set(x + sx * 0.35, y + py * 0.14, z + sz * 0.35),
            quat: game.stage.camera.quaternion
              .clone()
              .set(0, Math.sin((turn * Math.PI) / 8), 0, Math.cos((turn * Math.PI) / 8)),
          },
          null,
          id === 'jack' ? 'ground' : null,
          false,
        )
        if (!p) return { why: `${id} at ${sx}, ${py}, ${sz}` }
        if (channel) build.setChannel(p, channel)
        if (up) p.up = true
        if (p.def.jack) jack = p
        if (p.def.seat) seat = p
      }
      build.release(seat.links[0])
      build.remove(jack, false)
      window.seat = seat
      window.craft = () => sim.vehicles.machineOf(seat)
      return { x, y, z, cost: best[3], pieces: [...window.craft().parts].length }
    },
    [PIECES, spot, room],
  )

/**
 * Looks from a place to another, both in meters from the middle of the hull at its keel, turned as the aircraft is. The eye flies along
 * with it, so that its fire trails behind it as it does for a player. With `origin` it looks at a place on the ground instead.
 */
async function from(page, eye, at, wide = 58, origin = null) {
  await page.evaluate(
    ([eye, at, wide, origin]) => {
      const { stage } = game
      window.fov = (Math.atan(Math.tan((wide * Math.PI) / 360) / stage.camera.aspect) * 360) / Math.PI
      window.hold = () => {
        const s = origin ? null : game.sim.build.worldPose(window.seat.links[0]),
          to = ([x, y, z]) => {
            const v = game.eye.clone()
            return origin
              ? v.set(origin[0] + x, origin[1] + y, origin[2] + z)
              : v
                  .set(x, y - 0.42, z + 1.75)
                  .applyQuaternion(s.quat)
                  .add(s.pos)
          },
          e = to(eye),
          t = to(at)
        game.fly = e
        game.yaw = Math.atan2(e.x - t.x, e.z - t.z)
        game.pitch = Math.atan2(t.y - e.y, Math.hypot(t.x - e.x, t.z - e.z))
        game.view.looked = 1e9
      }
      window.hold()
      if (window.lens) return
      const draw = stage.render
      window.lens = true
      stage.render = dt => {
        window.hold?.()
        if (window.fov && Math.abs(stage.camera.fov - window.fov) > 0.01) {
          stage.camera.fov = window.fov
          stage.camera.updateProjectionMatrix()
          stage.csm.updateFrustums()
        }
        draw.call(stage, dt)
      }
    },
    [eye, at, wide, origin],
  )
  await wait(420)
  await frames(page, 3)
}
const plainly = (page, on = true) =>
  page.evaluate(on => {
    document.querySelector('#plainly')?.remove()
    if (!on) return
    const s = document.createElement('style')
    s.id = 'plainly'
    s.textContent = 'body > :not(#view) { visibility: hidden !important }'
    document.head.append(s)
  }, on)
/** The game's own camera again. */
const own = page =>
  page.evaluate(() => {
    window.hold = null
    game.fly = null
    window.fov = 0
    game.view.looked = -9
  })
const state = page =>
  page.evaluate(() => {
    const m = window.craft(),
      s = game.sim.build.worldPose(window.seat.links[0]),
      nose = s.pos.clone().set(0, 0, -1).applyQuaternion(s.quat)
    return {
      speed: +m.speed.toFixed(1),
      high: +(s.pos.y - Math.max(0, game.sim.terrain.heightAt(s.pos.x, s.pos.z))).toFixed(1),
      yaw: +((Math.atan2(-nose.x, -nose.z) * 180) / Math.PI).toFixed(0),
      parts: [...m.parts].length,
    }
  })

const STANDING = {
    'stand-eye': [[-8.6, 1.4, -11.4], [0, 0.75, -0.8], 52],
    'stand-side': [[17, 0.9, 0], [0, 0.9, 0], 48],
    'stand-front': [[0.6, 0.9, -15.5], [0, 0.75, 0], 60],
    'stand-rear': [[9, 4.2, 12], [0, 0.7, 0.6], 54],
    'stand-above': [[0.01, 29, 0.3], [0, 0, 0.3], 50],
    'stand-below': [[-3.4, -0.55, -5.4], [0.9, 0.6, 0.4], 84],
    'close-head': [[-2.9, 1.6, -7.7], [0, 0.75, -4.6], 50],
    'close-cockpit': [[-1.5, 2.7, -0.2], [0, 0.95, -2.5], 58],
    'close-engine': [[4.9, 1.9, -4.8], [3.2, 0.8, -0.6], 56],
    'close-wing': [[8.4, 3.3, 4.6], [4.8, 1, 0.6], 60],
    'close-tail': [[3.6, 2.9, 8.6], [0, 1.5, 5], 54],
    'close-talon': [[3.6, -0.3, -3.4], [1.4, -0.2, 0], 56],
    'stand-30m': [[-17, 6, -24], [0, 0.6, 0], 34],
  },
  FLYING = {
    'fly-side': [[-13, 1.5, -7.5], [0, 0.7, 0], 62],
    'fly-rear': [[4.5, 2.6, 13], [0, 0.8, -1], 64],
    'fly-below': [[-4, -10, -8], [0, 0.4, 0], 74],
    'fly-above': [[7, 11, -7], [0, 0.3, 0.2], 64],
  }
const pictures = async (page, shot, views) => {
  await plainly(page)
  for (const [name, view] of Object.entries(views)) {
    await from(page, ...view)
    await shot(name)
  }
  await plainly(page, false)
}
const held = async (page, keys, ms) => {
  for (const k of keys) await page.keyboard.down(k)
  await wait(ms)
}
const loose = async (page, keys) => {
  for (const k of keys) await page.keyboard.up(k)
}

/** Waits until it stands, however high it was. */
async function down(page) {
  for (let i = 0; i < 60 && (await state(page)).high > 1.6; i++) await wait(700)
  await wait(1500)
}
/** Walks up to it, by the shortest way there is in a test, and gets in. */
async function board(page, say) {
  await own(page)
  await page.evaluate(() => {
    const s = game.sim.build.worldPose(window.seat.links[0]).pos,
      c = game.sim.character
    c.teleport(c.pos.clone().set(s.x - 1.6, s.y - 0.9, s.z - 0.5))
  })
  await wait(700)
  say(await page.evaluate(() => game.driver.nearSeat() === window.seat), 'the seat is offered from beside it')
  await page.keyboard.press('KeyF')
  await wait(2200)
  say(await page.evaluate(() => game.driver.machine?.seat === window.seat), 'F takes the controls')
}
/** Up and down again on one spot, and then away from level ground. */
async function hop({ page, shot }, say) {
  await board(page, say)
  await shot('pilot-own-view')
  await pictures(page, shot, {
    'pilot-close': [[-1.7, 1.9, -4.3], [0, 1.15, -2], 56],
    'pilot-over-shoulder': [[-0.75, 2.45, -0.5], [0.1, 0.95, -5.5], 62],
  })
  await own(page)
  const was = await state(page)
  // A short hop, straight up and down again.
  await page.keyboard.press('Digit2')
  await wait(2600)
  await pictures(page, shot, { hover: [[-8.2, -1.6, -9.5], [0, 0.6, 0], 62] })
  await page.keyboard.press('Digit2')
  const hop = await state(page)
  await down(page)
  let s = await state(page)
  say(
    hop.high > 4 && s.high < 1.6 && s.parts === was.parts && s.speed < 0.3,
    '2 lifts it, and 2 again sets it down whole',
    [hop, s],
  )
  await pictures(page, shot, { landed: [[9.5, 1.7, -10.5], [0, 0.6, -0.4], 56] })
  await own(page)
  await page.keyboard.press('Digit2')
  await held(page, ['KeyW'], 700)
  await pictures(page, shot, { 'take-off': [[-8.5, -0.4, -9.5], [0, 0.7, 0], 62] })
  await wait(2500)
  s = await state(page)
  say(s.speed > 18 && s.high > was.high + 5 && Math.abs(s.yaw - was.yaw) < 4, 'W and 2 take it off straight ahead', s)
  await loose(page, ['KeyW'])
}
/** Over the woods and the sea, from every side, and round to the left and the right. */
async function fly({ page, shot }, say) {
  await board(page, say)
  const was = await state(page)
  await page.keyboard.press('Digit2')
  // Clear of the trees first.
  await wait(3200)
  await held(page, ['KeyW'], 700)
  await own(page)
  await wait(5000)
  await shot('flight-own-view')
  let s = await state(page)
  say(s.speed > 18 && s.high > was.high + 10 && Math.abs(s.yaw - was.yaw) < 4, 'it climbs straight ahead', s)
  await pictures(page, shot, FLYING)
  for (const [key, way] of [
    ['KeyA', 1],
    ['KeyD', -1],
  ]) {
    const { yaw } = await state(page)
    await held(page, [key], 1500)
    if (way > 0) await pictures(page, shot, { 'turn-left': [[-8, 6.5, 12], [0, 0.8, -1], 60] })
    else await wait(600)
    s = await state(page)
    const turned = ((s.yaw - yaw + 540) % 360) - 180
    say(turned * way > 20, `${key} turns it`, turned)
    await loose(page, [key])
    await wait(1200)
  }
  await loose(page, ['KeyW'])
  s = await state(page)
  say(s.parts === was.parts, 'nothing came off it', s)
}

/** Every piece by itself, from ahead and from behind. */
async function pieces({ page, shot }) {
  const only = process.env.ONLY?.split(','),
    seen = new Map(PIECES.filter(p => p[0] !== 'jack').map(p => [p[0], p[1]])),
    spot = await page.evaluate(() => {
      const { pos } = game.sim.build.worldPose(window.seat.links[0])
      game.sim.character.teleport(game.sim.character.pos.clone().setX(pos.x + 40))
      return [pos.x, game.sim.terrain.heightAt(pos.x, pos.z), pos.z]
    })
  // In the window that they are chosen from, found by the bird's name.
  await own(page)
  await page.keyboard.press('Tab')
  await wait(300)
  await page.fill('.find input', 'kestrel')
  await wait(1500)
  await shot('pieces-window')
  await page.keyboard.press('Escape')
  await plainly(page)
  for (const [id, color] of seen) {
    if (only && !only.some(o => id.includes(o))) continue
    const size = await page.evaluate(
      ([id, color, [x, y, z]]) => {
        const { build } = game.sim
        for (const p of [...build.parts.values()]) build.remove(p, false)
        const pos = game.eye.clone().set(x, y + 0.02, z),
          quat = game.stage.camera.quaternion.clone().set(0, 0, 0, 1),
          { def } = build.place(id, color, { pos, quat }, null, 'ground', false)
        return [def.w * 0.35, def.h * 0.14, def.d * 0.35]
      },
      [id, color, spot],
    )
    const r = Math.max(Math.hypot(size[0], size[2]) * 0.62, size[1]) * 2.1
    for (const [i, v] of [
      [-0.62, 0.42, -0.75],
      [0.72, 0.5, 0.62],
    ].entries()) {
      const at = [0, size[1] * 0.48, 0]
      await from(
        page,
        v.map(k => k * r),
        at,
        44,
        spot,
      )
      await shot(`piece-${id.slice(10)}-${i}`)
    }
  }
}

/** Loads an island and puts the aircraft on it. */
async function arrive(page, island, spot, room, say) {
  await travel(page, island)
  await page.click('.go')
  await wait(500)
  await page.evaluate(() => game.setBuilding(false))
  const put = await deliver(page, spot, room)
  say(put.pieces === PIECES.length - 1, 'it stands on its skids in one piece', put)
  await wait(2500)
}
export async function windhover({ page, shot, log }) {
  const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
  // By itself on open sand, where nothing hides it, and then in the air over the woods and the sea.
  if (['stand', 'hop', 'pieces'].some(p => parts.includes(p))) {
    await arrive(page, 'desert', [0, 0, 200], 24, say)
    if (parts.includes('stand')) await pictures(page, shot, STANDING)
    if (parts.includes('hop')) await hop({ page, shot }, say)
    if (parts.includes('pieces')) await pieces({ page, shot })
  }
  if (parts.includes('fly')) {
    await arrive(page, 'island', [-85, 4, 4], 12, say)
    await fly({ page, shot }, say)
  }
}

export const SCENES = { windhover }
windhover.startsItself = true
