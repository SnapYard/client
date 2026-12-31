// The forged flagship in the Cinder Forge: put there and sailed out, and taken from her berth as a player takes her.
import { frames, goOn, wait } from './help.mjs'
import { build, from, plainly } from './ironclad-view.mjs'

// ---- in the Cinder Forge
/** The forge's own origin in the world, as in blender/forge_plan.py: x east, y up from the sea, z south. */
const FORGE = [515.2 + 60.9, 0, 336 + 3.5],
  QUAY = 1.54
export const cave = ([x, y, z]) => [FORGE[0] + x, y, FORGE[2] + z]
/** The camera at a place in the forge, looking at another, as wide as in `from`. */
export const inside = (page, eye, at, wide) => from(page, eye, at, wide, cave([0, 0, 0]))
/** Steers down the middle to where the bow is at `to`, by the keys a player has, and measures the room on both sides as it goes. */
const pilot = (page, to, pace) =>
  page.evaluate(
    ([to, pace, [ax, , az]]) => {
      const { stage, input, sim } = game,
        way = []
      window.room ??= { sluice: 99, stairs: 99, pool: 99, quay: 99, south: 99, arch: 99, crown: 99 }
      window.hits ??= []
      const room = window.room,
        ship = game.driver.machine,
        size = ship.parts.size
      if (!window.heard) {
        window.heard = true
        sim.build.listeners.push(e => {
          if (e.type === 'break') window.hits.push('broke ' + e.part.def.id)
          if (e.type === 'impact' && e.impulse > 1) window.hits.push('knock ' + Math.round(e.impulse))
        })
        // Every corner of every solid of the ship.
        const v = game.eye.clone()
        window.corners = [...ship.parts].flatMap(p =>
          p.def.shapes.flatMap(s => {
            const out = []
            if (s.kind === 'hull')
              for (let i = 0; i < s.points.length; i += 3) out.push(v.clone().fromArray(s.points, i))
            else if (s.kind === 'box')
              for (const a of [-1, 1])
                for (const b of [-1, 1])
                  for (const c of [-1, 1])
                    out.push(
                      v.clone().set(s.pos[0] + a * s.half[0], s.pos[1] + b * s.half[1], s.pos[2] + c * s.half[2]),
                    )
            return out.map(q => [p.links[0], q])
          }),
        )
      }
      const own = Object.getOwnPropertyDescriptor(stage, 'render')
      stage.render = () => stage.camera.updateMatrixWorld()
      const hold = (key, on) => (on ? input.keys.add(key) : input.keys.delete(key)),
        q = game.eye.clone()
      let n = 0,
        bow = -99
      for (; n < 60 * 90; n++) {
        const seat = ship.seat.links[0],
          { pos, quat } = sim.build.worldPose(seat),
          f = pos.clone().set(0, 0, -1).applyQuaternion(quat),
          x = pos.x - ax,
          z = pos.z - az
        bow = x + f.x * 8.6
        if (n % 60 === 0) way.push([bow, z, ship.speed].map(v => +v.toFixed(2)))
        if (bow > to) break
        // Looking a boat's length ahead, for the middle of the fairway.
        const want = Math.atan2(0.2 - (z + f.z * 4), 14),
          a = want - Math.atan2(f.z, f.x),
          off = Math.atan2(Math.sin(a), Math.cos(a)) + 1.1 * seat.group.body.angvel().y
        hold('KeyW', ship.speed < pace)
        hold('Space', ship.speed > pace + 1)
        hold('KeyD', off > 0.03)
        hold('KeyA', off < -0.03)
        game.frame(1 / 60)
        if (n % 4) continue
        for (const [link, c] of window.corners) {
          const p = sim.build.worldPose(link)
          q.copy(c).applyQuaternion(p.quat).add(p.pos)
          const X = q.x - ax,
            Z = q.z - az,
            least = (k, v) => (room[k] = Math.min(room[k], v))
          if (X > -1.4 && X < 0) least('sluice', Math.min(Z + 10.5, 6.3 - Z))
          if (X > 0 && X < 25.2) {
            if (q.y < 1.54) least('quay', Z + 6.3)
            least('south', 6.3 - Z)
          }
          if (X > 6.95 && X < 11.95) least('pool', 5.35 - Z)
          if (X > 20.5 && X < 25 && q.y < 1.54) least('stairs', Z + 4.8)
          if (X > 25.2 && X < 30.8) {
            if (q.y < 5.76) least('arch', 6.3 - Math.abs(Z))
            else {
              least('arch', 6.3 - Math.hypot(Z, q.y - 5.76))
              least('crown', 12.06 - q.y)
            }
          }
        }
      }
      for (const k of ['KeyW', 'KeyA', 'KeyD', 'Space']) input.keys.delete(k)
      if (own) Object.defineProperty(stage, 'render', own)
      else delete stage.render
      return {
        secs: +(n / 60).toFixed(1),
        bow: +bow.toFixed(1),
        whole: ship.parts.size === size,
        hits: window.hits,
        room: Object.fromEntries(Object.entries(room).map(([k, v]) => [k, +v.toFixed(2)])),
        way,
      }
    },
    [to, pace, FORGE],
  )
/** How heavy she looks at full speed: from the helm and from the quay, in the hall, off the arch and out at sea. */
/** Milliseconds for a picture of the hall and of the open sea, with the water as it is and with a part of its shader left out. */
async function seaCost(page, log, change = [/float calm=[^;]*;/, 'float calm=0.;', 'vertexShader']) {
  for (const [name, eye, at] of [
    ['hall', [24, 6, 0], [-5, 0, 0]],
    ['sea', [60, 6, 0], [120, 0, 0]],
  ]) {
    await inside(page, eye, at, 70)
    const all = { calm: [], plain: [] }
    for (let i = 0; i < 8; i++)
      all[i % 2 ? 'plain' : 'calm'].push(
        await page.evaluate(
          async ([plain, [find, put, where]]) => {
            const { stage, world } = game,
              m = world.water.material,
              gl = stage.renderer.getContext(),
              ms = []
            if (!window.wasSea) {
              const [make, key] = (window.wasSea = [m.onBeforeCompile, m.customProgramCacheKey()])
              m.onBeforeCompile = (s, r) => {
                make.call(m, s, r)
                if (window.plainSea) s[where] = s[where].replace(new RegExp(find), put)
              }
              m.customProgramCacheKey = () => key + !!window.plainSea
            }
            window.plainSea = plain
            m.needsUpdate = true
            for (let k = 0; k < 12; k++) await new Promise(requestAnimationFrame)
            for (let k = 0; k < 40; k++) {
              const t = performance.now()
              stage.render(1 / 60)
              gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
              ms.push(performance.now() - t)
            }
            return ms.sort((a, b) => a - b)[20]
          },
          [i % 2 === 1, [change[0].source, ...change.slice(1)]],
        ),
      )
    log(
      'note cost of',
      name,
      JSON.stringify(all, (_, v) => (typeof v === 'number' ? +v.toFixed(2) : v)),
    )
  }
  await page.evaluate(() => {
    window.plainSea = false
    game.world.water.material.needsUpdate = true
  })
}

/** The water of the hall and of the dock: what it mirrors, from where a player sees it, and what that costs to draw. */
export async function pool({ page, shot, log }) {
  await page.evaluate(([x, , z]) => {
    const c = game.sim.character
    window.main = game.sim.build.parts.values().next().value
    game.sim.terrain.ensure(x, z, 60)
    c.teleport(c.pos.clone().set(x + 14, 1.7, z - 12))
  }, FORGE)
  await wait(500)
  await plainly(page)
  await inside(page, [20, QUAY + 1.9, -8.6], [3, 1.2, 2], 86)
  await shot('pool-hall')
  await pour(page)
  await gateDown(page)
  await inside(page, [24, 3.4, 0.4], [-4, 1.4, 0], 82)
  await shot('pool-fairway')
  await inside(page, [1.8, QUAY + 1.8, -7.4], [14, 0.6, 3], 86)
  await shot('pool-out')
  await inside(page, [-3, QUAY + 1.8, -8.4], [-14, 0.6, 1], 90)
  await shot('pool-dock')
  await inside(page, [-2.6, 2.2, 3.6], [-14, 0.8, 0.6], 80)
  await shot('pool-ship')
  await inside(page, [33, 2.6, 0], [10, 2.4, 0], 80)
  await shot('pool-arch')
  if (process.env.COST) await seaCost(page, log, [/if\s*\(under\s*>\s*0\.\)/, 'if(under>9.)', 'fragmentShader'])
}

export async function weight({ page, shot, log }, PIECES) {
  await page.evaluate(([x, , z]) => {
    const c = game.sim.character
    game.voyage.taken.add('volcano-island/emberkeel')
    game.sim.terrain.ensure(x, z, 60)
    c.teleport(c.pos.clone().set(x + 14, 1.7, z - 12))
  }, FORGE)
  await wait(500)
  await pour(page)
  await gateDown(page)
  log(await build(page, PIECES, cave([48.18 - 60.9, 0.06 - 1.47 - 9 * 0.14, 0]), true, true))
  await wait(2500)
  await page.evaluate(() => game.driver.enter(window.main))
  await wait(500)
  await seaCost(page, log)
  const helm = () =>
    page.evaluate(() => {
      Object.assign(game, { fly: null, yaw: -Math.PI / 2, pitch: -0.32 })
      window.fov = 0
      game.view.looked = -9
    })
  // Each leg goes on at full speed, seen the whole time as it is to be drawn at its end.
  for (const [name, to, view] of [
    ['hall-helm', 16, null],
    ['hall-quay', 21, [[25, QUAY + 1.9, -7.2], [13, 1.8, 0.5], 84]],
    ['arch-quay', 38, [[50, 2.2, 7.5], [36, 2.6, 0], 66]],
    ['sea-helm', 90, null],
    ['sea-bow', 102, [[116, 2.6, 9], [96, 2.6, 0], 58]],
    ['sea-side', 116, [[108, 1.9, 17], [105, 2.2, 0], 74]],
    ['sea-quarter', 130, [[98, 6.5, 15], [118, 1.5, 0], 62]],
  ]) {
    if (view) await inside(page, ...view)
    else await helm()
    const { secs, bow, hits, way } = await pilot(page, to, 14)
    await frames(page, 2)
    await shot(`weight-${name}`)
    log(hits.length || bow < to ? 'WRONG' : 'ok', name, JSON.stringify({ secs, bow, hits, speed: way.at(-1)?.[2] }))
  }
}

/** Plays on until the sluice gate is all the way down, and nothing solid is left of it. */
export const gateDown = page =>
  page.waitForFunction(() => game.sim.terrain.doors.find(d => d.model === 'forgeGate').open === 1, null, {
    timeout: 30_000,
  })
/** Pours the casting floor as a player's clicks do, and gives what was refused. */
export const pour = page =>
  page.evaluate(() => {
    const { sim } = game,
      { spec, pairs } = sim.puzzles.list.find(p => p.spec.kind === 'molds'),
      { group } = game.world.molds.floors[0],
      [w, h] = spec.field.cells,
      side = 0.35 * spec.field.cell,
      keys = Object.keys(spec.key),
      why = [],
      quat = group.quaternion.clone().multiply(group.quaternion.clone().set(Math.SQRT1_2, 0, 0, Math.SQRT1_2))
    ;[...spec.stones.join('')].forEach((c, n) => {
      if (c !== '.') return
      const x = spec.field.at[0] * 0.35 + ((n % w) + 0.5) * side,
        y = spec.field.at[1] * 0.35 + (h - Math.floor(n / w) - 0.5) * side,
        pos = group.localToWorld(group.position.clone().set(x, y, 0.14)).toArray(),
        { color } = pairs[keys.indexOf(spec.solution.join('')[n])]
      game.together.do(
        { do: 'place', def: spec.tile, color, pos, quat: quat.toArray(), group: 0, clip: null },
        no => no && why.push(no),
      )
    })
    return why
  })
/** The ship that comes for a friend who has still to take one, before their eyes. Our own figure stands for them. */
async function next({ page, shot, log }) {
  await page.evaluate(
    ([x, y, z]) => {
      const { sim, voyage, driver } = game
      driver.use()
      voyage.taken.delete('volcano-island/emberkeel')
      sim.terrain.ensure(x, z, 60)
      sim.character.teleport(sim.character.pos.clone().set(x, y + 0.1, z))
    },
    cave([-4.4, QUAY, -10.4]),
  )
  await inside(page, [-3.2, QUAY + 1.9, -10.6], [-12, 2.6, 0], 86)
  const from = Date.now()
  await page.waitForFunction(() => game.sim.berths.list[0].ship, null, { timeout: 40_000 })
  log('note', 'the next one comes after', ((Date.now() - from) / 1000).toFixed(1), 's')
  for (const n of [1, 2, 3]) {
    await wait(n === 1 ? 350 : 450)
    await shot(`berth-next-${n}`)
  }
  await wait(1800)
  await shot('berth-next-4')
  await page.evaluate(() => {
    game.voyage.taken.add('volcano-island/emberkeel')
    game.fly = null
    window.fov = 0
  })
}
/** The reward as a player lives through it, from the last mold to the open sea, with the keys that a player has. */
export async function berth({ page, shot, log }) {
  /** Stands our figure somewhere in the forge, facing a place, with the player's own camera behind it. */
  const stand = (spot, to, pitch = -0.12) =>
    page.evaluate(
      ([[x, y, z], [tx, , tz], pitch]) => {
        const c = game.sim.character
        game.fly = null
        window.fov = 0
        game.sim.terrain.ensure(x, z, 60)
        c.teleport(c.pos.clone().set(x, y + 0.1, z))
        c.yaw = game.yaw = Math.atan2(x - tx, z - tz)
        game.pitch = pitch
        game.view.looked = 1e9
      },
      [cave(spot), cave(to), pitch],
    )
  const reads = () =>
    page.evaluate(() => ({
      prompts: [...document.querySelectorAll('.prompts > *')].map(e => e.textContent),
      compass: document.querySelector('.sailing:not([hidden])')?.textContent ?? '',
      toast: document.querySelector('.toast:not([hidden])')?.textContent ?? '',
      gear: document.querySelector('.drive')?.textContent ?? '',
      berthed: [...game.sim.terrain.berthed],
      parts: game.sim.build.parts.size,
      seat: game.driver.machine?.parts.size,
    }))
  const HELM = [-11, QUAY, -9.7]
  await stand([19, QUAY, -8.4], [-8, 0, 0])
  await wait(1500)
  await shot('berth-shut')
  const why = await pour(page)
  if (why.length) log('WRONG', why.join())
  await wait(4500)
  await shot('berth-opens')
  log('note', 'poured', JSON.stringify(await reads()))
  await gateDown(page)
  await stand([12.5, QUAY, -7.6], [-9, 0, -0.5])
  await wait(1200)
  await shot('berth-hall')
  log('note', 'on the casting floor', JSON.stringify(await reads()))
  await stand([12.6, QUAY, -4.9 - 3.6], [12.6, 0, -8.4])
  await stand([12.6, QUAY, -9.6], [12.6, 0, -8.4])
  await wait(400)
  await page.keyboard.press('KeyF')
  await wait(900)
  await shot('berth-odell')
  await page.click('dialog[open] .go, dialog[open] button.primary, dialog[open] button').catch(() => {})
  await wait(900)
  log('note', 'after Odell', JSON.stringify(await reads()))
  await stand([1.5, QUAY, -9.4], [-12, 0, -3])
  await page.keyboard.down('KeyW')
  await wait(900)
  await shot('berth-ledge')
  await page.keyboard.up('KeyW')
  await stand(HELM, [-11, 0, 0], -0.05)
  await wait(900)
  await shot('berth-prompt')
  log('note', 'at the gangway', JSON.stringify(await reads()))
  // The same picture twice with the world standing still, and she is taken in between.
  await page.evaluate(() => {
    window.main = game.sim.berths.list[0].ship.find(p => p.def.seat)
    game.sim.step = () => {}
  })
  await inside(page, [-3.2, QUAY + 1.9, -10.6], [-12, 2.6, 0], 86)
  await wait(300)
  await shot('berth-before')
  // One step of the world, in which her engine is found to be there.
  await page.evaluate(() => {
    const { sim } = game
    game.fly = null
    game.voyage.use('F')
    Object.getPrototypeOf(sim).step.call(sim)
  })
  await frames(page, 3)
  // How the game itself leaves the camera.
  const [yaw, pitch] = await page.evaluate(() => {
    window.main = game.driver.machine.seat
    return [game.yaw, game.pitch]
  })
  // She was there already, so none of her pieces is put down again for the eye.
  const hops = await page.evaluate(
    () => [...game.sim.build.parts.keys()].filter(id => game.parts.tweens.has(id)).length,
  )
  log(hops ? 'WRONG' : 'ok', 'pieces that hop when she is taken', hops)
  await inside(page, [-3.2, QUAY + 1.9, -10.6], [-12, 2.6, 0], 86)
  await wait(100)
  await shot('berth-after')
  await goOn(page)
  await page.evaluate(
    ([yaw, pitch]) => {
      Object.assign(game, { fly: null, yaw, pitch })
      window.fov = 0
      game.view.looked = -9
    },
    [yaw, pitch],
  )
  await wait(700)
  await shot('berth-taken')
  log('note', 'at the wheel', JSON.stringify(await reads()))
  await wait(1000)
  await shot('berth-wheel')
  // Sailed at the pace of the clock, the message is long gone before the hall. The pilot is quicker, so it waits for that.
  const from = Date.now()
  await page.waitForFunction(
    () => !/Emberkeel/.test(document.querySelector('.toast:not([hidden])')?.textContent ?? ''),
    null,
    { timeout: 9000 },
  )
  log('note', 'the message was up for about', ((Date.now() - from) / 1000 + 2.5).toFixed(1), 's in all')
  const hall = await pilot(page, 14, 3)
  log(hall.whole && !hall.hits.length && hall.bow > 13.9 ? 'ok' : 'WRONG', 'to the hall', JSON.stringify(hall))
  await frames(page, 3)
  await shot('berth-way')
  await inside(page, [21, QUAY + 2.4, -9.6], [4, 3.4, 0], 82)
  await shot('berth-fairway')
  // The player's own camera again, which has the way through the arch to find.
  await page.evaluate(() => {
    Object.assign(game, { fly: null, yaw: -Math.PI / 2, pitch: -0.32 })
    window.fov = 0
    game.view.looked = -9
  })
  await wait(600)
  const out = await pilot(page, 40, 3)
  log(out.whole && !out.hits.length && out.bow > 39.9 ? 'ok' : 'WRONG', 'through the arch', JSON.stringify(out))
  await inside(page, [54, 2.6, 9], [30, 4.6, -0.5], 60)
  await shot('berth-arch')
  await page.evaluate(() => {
    game.fly = null
    window.fov = 0
  })
  await wait(400)
  log('note', 'at sea', JSON.stringify(await reads()))
  await next({ page, shot, log })
  // From the island's own pier, for one who has the plans from the wreck as well.
  await page.evaluate(() => {
    const { sim, voyage, driver } = game,
      [p] = sim.terrain.piers
    driver.use()
    voyage.taken.add('volcano-island/plans')
    sim.terrain.ensure(p.x, p.z, 40)
    sim.character.teleport(sim.character.pos.clone().set(p.x - 1.2 * p.out, p.y + 0.1, p.z))
    game.yaw = -Math.PI / 2
    game.pitch = -0.2
  })
  await wait(1200)
  await shot('berth-pier')
  log('note', 'at the pier', JSON.stringify(await reads()))
  await page.keyboard.press('KeyU')
  await wait(1500)
  await shot('berth-launched')
  log('note', 'launched there', JSON.stringify(await reads()))
  // A reload: the page is asked to save, and comes back.
  await page.evaluate(() => game.save())
  await page.reload()
  await page.waitForFunction(() => window.game && !document.querySelector('.go')?.disabled, null, { timeout: 30_000 })
  await page.click('.go')
  await page.evaluate(([x, y, z]) => {
    const c = game.sim.character
    if (game.driver.machine) game.driver.use()
    game.sim.terrain.ensure(x, z, 40)
    c.teleport(c.pos.clone().set(x, y + 0.1, z))
  }, cave(HELM))
  await wait(1500)
  log('note', 'after a reload, at the gangway', JSON.stringify(await reads()))
  log(
    'note',
    'there',
    await page.evaluate(([x, , z]) => {
      const { sim, voyage } = game,
        p = sim.character.pos
      return JSON.stringify({
        off: +Math.hypot(p.x - x, p.z - z).toFixed(1),
        solved: [...sim.terrain.solved],
        taken: [...voyage.taken],
        ships: [...sim.build.parts.values()].filter(q => q.def.id === 'ironclad-helm').length,
      })
    }, cave(HELM)),
  )
}
