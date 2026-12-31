// The Cinder Forge on Volcano Island: pictures from places that stay the same, so that one stage of it can be laid beside the next.
import { begin, frames, rush, wait } from './help.mjs'

/** The model's own origin in the world, as in blender/forge_plan.py: x east, y up from the sea, z south. */
export const AT = [515.2 + 60.9, 0, 336 + 3.5]
export const QUAY = 1.54
export const world = ([x, y, z]) => [AT[0] + x, AT[1] + y, AT[2] + z]

/** Stands the figure somewhere, facing a point. */
export const stand = (page, spot, to) =>
  page.evaluate(
    ([[x, y, z], [tx, , tz]]) => {
      const c = game.sim.character
      game.fly = null
      game.sim.terrain.ensure(x, z, 50)
      c.teleport(c.pos.clone().set(x, y + 0.1, z))
      c.yaw = game.yaw = Math.atan2(x - tx, z - tz)
    },
    [world(spot), world(to)],
  )
/** Puts the camera somewhere, looking at a point. */
export async function from(page, eye, to) {
  await page.evaluate(
    ([[x, y, z], [tx, ty, tz]]) => {
      game.fly = game.eye.clone().set(x, y, z)
      game.yaw = Math.atan2(x - tx, z - tz)
      game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
      game.view.looked = 1e9
    },
    [world(eye), world(to)],
  )
  await rush(page, 700)
  await wait(300)
}
/** Draws the sluice gate, or leaves it out. It is a door, and the game puts it where it is and says when it is seen: so its size is all that is left to change. */
const showGate = (page, on) =>
  page.evaluate(on => {
    for (const { door, slab } of game.world.doors.slabs)
      if (door.model === 'forgeGate') slab.scale.setScalar(on ? 1 : 1e-6)
  }, on)
/** Puts the Firecrest on the fairway, heading in, and somebody at its helm. */
async function boat(page) {
  const why = await page.evaluate(() => {
    const { sim } = game,
      { x, y, z } = sim.terrain.offshore[0].pier
    game.fly = null
    sim.terrain.ensure(x, z, 32)
    sim.character.teleport(sim.character.pos.clone().set(x + 1.2, y + 0.07, z))
    return new Promise(done => {
      game.together.do({ do: 'launch', boat: 'volcano-island/plans', port: false }, no => done(no ?? ''))
      setTimeout(() => done('no answer'), 1500)
    })
  })
  await wait(500)
  await page.keyboard.press('KeyF')
  await page.waitForFunction(() => game.driver.machine?.marine.length, null, { timeout: 4000 })
  await page.evaluate(
    ([x, , z]) => {
      const { sim } = game,
        m = game.driver.machine,
        seat = m.seat.links[0],
        { pos, quat } = sim.build.worldPose(seat),
        fore = pos.clone().set(0, 0, -1).applyQuaternion(quat),
        turn = quat.clone().setFromAxisAngle(pos.clone().set(0, 1, 0), Math.PI / 2 - Math.atan2(-fore.x, -fore.z)),
        bodies = new Set()
      for (const p of sim.build.parts.values())
        if (sim.vehicles.machineOf(p) === m) for (const l of p.links) bodies.add(l.group.body)
      sim.terrain.ensure(x, z, 60)
      for (const b of bodies) {
        const t = b.translation(),
          r = b.rotation(),
          arm = pos.clone().set(t.x, t.y, t.z).sub(pos).applyQuaternion(turn)
        b.setTranslation({ x: x + arm.x, y: t.y, z: z + arm.z }, true)
        b.setRotation(turn.clone().multiply(quat.clone().set(r.x, r.y, r.z, r.w)), true)
        b.setLinvel({ x: 0, y: 0, z: 0 }, true)
        b.setAngvel({ x: 0, y: 0, z: 0 }, true)
      }
    },
    world([62, 0, 0]),
  )
  return why
}
/** Steers along the middle of the fairway until its seat is at `to`, by the same keys as a player. */
const steer = (page, to, slow) =>
  page.evaluate(
    ([to, slow, [ax, , az]]) => {
      const { stage, input, sim } = game,
        way = [],
        own = Object.getOwnPropertyDescriptor(stage, 'render')
      stage.render = () => stage.camera.updateMatrixWorld()
      let n = 0,
        stuck = 0
      const hold = (key, on) => (on ? input.keys.add(key) : input.keys.delete(key))
      for (; n < 60 * 40 && game.driver.machine; n++) {
        const m = game.driver.machine,
          { pos, quat } = sim.build.worldPose(m.seat.links[0]),
          f = pos.clone().set(0, 0, -1).applyQuaternion(quat),
          up = pos.clone().set(0, 1, 0).applyQuaternion(quat).y,
          x = pos.x - ax,
          z = pos.z - az
        if (n % 30 === 0) way.push([x, z, m.speed, up].map(v => +v.toFixed(2)))
        if (x < to) break
        stuck = n > 120 && Math.abs(m.speed) < 0.15 ? stuck + 1 : 0
        if (stuck > 90) break
        // Which way it should point: west, and back to the middle.
        const want = Math.atan2(-z - 0.6, -9),
          a = want - Math.atan2(f.z, f.x),
          off = Math.atan2(Math.sin(a), Math.cos(a)) + 0.3 * m.seat.links[0].group.body.angvel().y
        hold('KeyW', m.speed < slow)
        hold('Space', m.speed > slow + 1.5)
        hold('KeyD', off > 0.03)
        hold('KeyA', off < -0.03)
        game.frame(1 / 60)
      }
      for (const k of ['KeyW', 'KeyA', 'KeyD', 'Space']) input.keys.delete(k)
      if (own) Object.defineProperty(stage, 'render', own)
      else delete stage.render
      return { secs: +(n / 60).toFixed(1), stuck: stuck > 90, way }
    },
    [to, slow, AT],
  )

/** How long the graphics card takes over a picture, in milliseconds, and how much it draws. Each picture is waited for. */
export const cost = page =>
  page.evaluate(() => {
    const { stage } = game,
      gl = stage.renderer.getContext(),
      dot = new Uint8Array(4),
      all = []
    for (let n = 0; n < 24; n++) {
      const t = performance.now()
      stage.render(1 / 60)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot)
      all.push(performance.now() - t)
    }
    all.sort((a, b) => a - b)
    const { calls, triangles } = stage.renderer.info.render
    return { ms: +all[12].toFixed(2), calls, triangles }
  })
/** Where the pictures of the hall are taken from and what they look at, with where the figure stands if it is in them. */
const HALL_VIEWS = E => [
  ['sail', [31, 2.6, 0.4], [0, 6.4, -2.4]],
  ['quay', [22.6, E, -8.2], [6, 5, -14.5], [20, QUAY, -9.2]],
  ['floor', [12.6, E, -8.3], [12.6, 5.2, -24], [14.6, QUAY, -9.1]],
  ['corner', [18.8, E, -8.8], [8.4, 4.6, -22]],
  ['north', [12.6, E, -14.7], [12.6, 6, -24]],
  ['west', [12.6, E, -14.7], [0, 6.2, -9.5]],
  ['south', [12.6, E, -14.7], [11.2, 5.4, 6]],
  ['east', [12.6, E, -14.7], [26, 5.8, -9.5]],
  ['roof', [12.6, E, -10], [11.4, 24, -5]],
  ['up', [20.4, E, -19], [7, 17, -1]],
  ['fall', [10.6, E, -7.2], [9, 5.2, 7.5]],
  ['gate', [12.4, E, -7.8], [-1, 6.8, -2.6]],
  ['odell', [9.9, E, -10.1], [15.4, 2.8, -7.2]],
  ['stoves', [8.4, E, -10.4], [1.6, 6.4, -18.5]],
  ['close-mouth', [10.6, 3.4, -18.2], [12.9, 3.6, -22]],
  ['close-gate', [4.6, 4.6, -7.6], [-0.4, 6.6, -3.4]],
  ['close-stove', [5.8, 3.4, -12], [1.6, 3.6, -14.8]],
  ['close-engine', [8.3, 3.2, -18], [5, 4, -21.6]],
  ['close-desk', [13.2, 3.1, -9.3], [16, 2.5, -7]],
  ['close-bench', [20.9, 3.2, -11.4], [25, 3, -9.4]],
  ['close-curb', [6, 3.3, -8.6], [9.4, 1.5, -10.6]],
  ['close-stairs', [17.4, 2.1, 0.2], [22.4, 1.4, -7]],
]

export const SCENES = {
  async forgeGray({ page, shot, log }) {
    await page.setViewportSize({ width: 1280, height: 720 })
    await begin(page)
    await page.evaluate(() => game.setBuilding(false))
    await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
    const view = async (name, eye, to, figure) => {
      if (figure) {
        await stand(page, figure[0], figure[1])
        await rush(page, 500)
        const at = await page.evaluate(() => game.sim.character.pos.toArray())
        log(
          'note',
          name,
          'the figure stands at',
          at.map((v, i) => +(v - AT[i]).toFixed(2)),
        )
      }
      await from(page, eye, to)
      await shot(name)
    }
    await view('sea', [91.6, 2.5, 0], [26, 15, -4])
    await view('facade', [63.5, 6, -9], [30, 13.5, -4])
    await view('air', [92, 64, -74], [14, 13, -6])
    await view('over', [-31, 90, -44], [-2, 14, -7])
    await view(
      'shore',
      [21.6, 4.1, -42],
      [21.8, 8.5, -28],
      [
        [20.7, 2.7, -34.6],
        [21.9, 0, -10],
      ],
    )
    await view('gate', [29.5, 2.5, 0], [0, 6.2, -1.2])
    await view(
      'hall',
      [24.6, QUAY + 2.5, -16.4],
      [2, 5.4, -4],
      [
        [21.2, QUAY, -13.6],
        [4, 0, -5],
      ],
    )
    await view(
      'south',
      [14, QUAY + 2.5, -19.2],
      [11, 6.4, 6],
      [
        [12.6, QUAY, -8.4],
        [10, 0, 6],
      ],
    )
    await view(
      'floor',
      [15.6, QUAY + 2.3, -15.4],
      [-1, 6.2, -3.4],
      [
        [11.6, QUAY, -13.6],
        [-1, 0, -4],
      ],
    )
    await showGate(page, false)
    await view('reveal', [15.6, QUAY + 2.3, -15.4], [-1, 6.2, -3.4])
    await view(
      'dock',
      [-19, QUAY + 3.6, -20.8],
      [-8.4, 4.4, 0],
      [
        [-15.4, QUAY, -15.4],
        [-9, 0, 0],
      ],
    )
    await view(
      'shipside',
      [-12.2, QUAY + 2.6, -18.6],
      [-12.7, 5.2, 0],
      [
        [-15.8, QUAY, -10.4],
        [-14.6, 0, 0],
      ],
    )
    await view(
      'out',
      [-13.1, 8.5, -2.9],
      [12, 0.5, -1.1],
      [
        [-7.2, 2.9, -1.1],
        [30, 0, 0],
      ],
    )
    await showGate(page, true)
    log('drawn', JSON.stringify(await page.evaluate(() => game.stage.renderer.info.render)))
  },
  /** The forge hall inside: every wall, the roof and the floor from where a player stands, then things close by. `ONLY=gate,roof` takes some of them. */
  async forgeHall({ page, shot, log }) {
    await page.setViewportSize({ width: 1280, height: 720 })
    await begin(page)
    await page.evaluate(() => game.setBuilding(false))
    await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
    const only = process.env.ONLY?.split(','),
      E = QUAY + 2.1
    const see = async ([name, eye, to, spot]) => {
      if (only && !only.includes(name)) return
      await stand(page, spot ?? [23.4, QUAY, -9.4], to)
      await rush(page, 400)
      // The gate shuts itself while the floor is unsolved, so it is held down for its pictures.
      if (name.startsWith('down'))
        await page.evaluate(() => {
          for (const d of game.sim.terrain.doors)
            if (d.model === 'forgeGate') Object.defineProperty(d, 'open', { get: () => 1, set() {} })
        })
      await from(page, eye, to)
      log('drawn', name, JSON.stringify(await cost(page)))
      await shot(name)
    }
    for (const view of HALL_VIEWS(E)) await see(view)
    if (!only || only.includes('down')) {
      await see(['down', [15.6, E, -9.2], [-1, 5.4, -3], [9.4, QUAY, -8.3]])
      await see(['down-low', [9.5, 2.2, -0.5], [-10, 5, 0]])
    }
  },
  /** The faces of it that the twelve pictures leave out. */
  async forgeLook({ page, shot }) {
    await page.setViewportSize({ width: 1280, height: 720 })
    await begin(page)
    await page.evaluate(() => game.setBuilding(false))
    await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
    for (const [name, eye, to] of [
      ['north', [13, 4.5, -6.5], [14.5, 6.5, -24]],
      ['east', [4.5, 4.5, -10], [26, 8, -9]],
      ['behind', [6, 14, 34], [12, 12, 0]],
      ['beach', [1.5, 3, -62], [22, 8, -26]],
      ['cap', [-14, 34, -26], [-10, 18, -6]],
      ['stern', [-24.2, 3.6, 4], [-6, 5, -1]],
      ['bow', [-3.2, 3.6, -11], [-9, 4, 0]],
    ]) {
      await stand(page, [21.2, QUAY, -13.6], to)
      await from(page, eye, to)
      await shot(name)
    }
  },
  /** The Firecrest goes in from the sea as far as the sluice gate. */
  async forgeBoat({ page, shot, log }) {
    await page.setViewportSize({ width: 1280, height: 720 })
    await begin(page)
    await frames(page, 10)
    await page.evaluate(() => game.setBuilding(false))
    await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
    log('launched', (await boat(page)) || 'yes')
    await rush(page, 1500)
    log('to the water gate', JSON.stringify(await steer(page, 33, 7)))
    await wait(100)
    await shot('boat-helm')
    await from(page, [47, 5.5, -5], [28, 5, 0])
    await shot('boat')
    await page.evaluate(() => (game.fly = null))
    log('to the sluice gate', JSON.stringify(await steer(page, 6, 4)))
    await wait(100)
    await shot('boat-in')
    log('against it', JSON.stringify(await steer(page, -20, 3)))
    await shot('boat-end')
  },
  /** On foot from the beach through the people's door, across the hall and up to the sluice gate, which is shut; then around the dock. */
  async forgeWalk({ page, log }) {
    await begin(page)
    await page.evaluate(() => game.setBuilding(false))
    const go = (spot, way) =>
      page.evaluate(
        ([[x, y, z], way]) => {
          const { stage, input, sim } = game,
            c = sim.character,
            own = Object.getOwnPropertyDescriptor(stage, 'render')
          sim.terrain.ensure(x, z, 60)
          c.teleport(c.pos.clone().set(x, y, z))
          stage.render = () => stage.camera.updateMatrixWorld()
          input.keys.add('KeyW')
          const at = []
          for (const [tx, , tz] of way) {
            for (let n = 0; n < 60 * 12 && Math.hypot(tx - c.pos.x, tz - c.pos.z) > 0.6; n++) {
              game.yaw = Math.atan2(c.pos.x - tx, c.pos.z - tz)
              game.view.looked = 1e9
              game.frame(1 / 60)
            }
            at.push(c.pos.toArray())
          }
          input.keys.delete('KeyW')
          if (own) Object.defineProperty(stage, 'render', own)
          else delete stage.render
          return at
        },
        [world(spot), way.map(world)],
      )
    const local = all => JSON.stringify(all.map(p => p.map((v, i) => +(v - AT[i]).toFixed(2))))
    const flat = list => list.map(([x, z]) => [x, 0, z])
    const hall = await go(
      [29.4, 1.8, -31],
      flat([
        [29.8, -24],
        [29.6, -15],
        [23, -15],
        [12.6, -14.7],
        [3.5, -8.2],
        [-4, -9.4],
      ]),
    )
    log('beach, apron, door, casting floor, and the shut gate', local(hall))
    if (hall.at(-1)[0] - AT[0] < 0.1 || hall[4][0] - AT[0] > 4.5) log('WRONG', 'the way in, or the gate')
    const dock = await go(
      [-4, QUAY + 0.2, -10.4],
      flat([
        [-13, -14],
        [-24.2, -13.4],
        [-24.2, 5],
      ]),
    )
    log('around the dock', local(dock))
    // The gate shuts itself while the casting floor is unsolved, so it is held down for this.
    await page.evaluate(() => {
      for (const d of game.sim.terrain.doors)
        if (d.model === 'forgeGate') Object.defineProperty(d, 'open', { get: () => 1, set() {}, configurable: true })
    })
    const aboard = await go(
      [5, QUAY + 0.2, -9.4],
      flat([
        [-3, -9.5],
        [-6, -12.5],
        [-11, -12.5],
        [-11, -9.7],
        [-11, -4],
      ]),
    )
    log('from the hall by the sluice to the stage, and out on the gangway', local(aboard))
    if (Math.hypot(aboard[3][0] - AT[0] + 11, aboard[3][2] - AT[2] + 9.7) > 0.7) log('WRONG', 'the way to the stage')
    if (aboard.at(-1)[2] - AT[2] < -4.8 || aboard.at(-1)[1] < QUAY) log('WRONG', 'the gangway')
    const beach = await go(
      [21.4, 3.2, -36.5],
      flat([
        [21.9, -31.4],
        [21.9, -27],
        [21.9, -21.6],
        [20, -15],
      ]),
    )
    log('from the beach by the north door', local(beach))
    if (beach.at(-1)[2] - AT[2] < -16 || beach.at(-1)[1] > 2.6) log('WRONG', 'the north door')
  },
}
