// The three rigs of the Skyworks as they look: at rest, with pieces on, through each of the four things that a lever can do, and raised.
// `ONLY=spar,shutter-up` takes those whose names begin so. The keys and the rules are tried by `skyworksHoist` and the unit tests.
import { cost } from './forge.mjs'
import { begin, frames, rush, wait } from './help.mjs'
import { phone, TALL } from './phone-help.mjs'

/** Where Kestrel Rock stands, and the floor of its hall. */
const AT = [469, -357],
  FLOOR = 5.74
const BIG = ['balloon', 2, 0],
  SMALL = ['balloon-small', 1, 0],
  STONE = ['windhover-core-small', 2, 3]
/**
 * Each rig: its puzzle, where it is looked at from and at what, the same for its instruments, from farther off, and once it is up; what is
 * put on its rail for each outcome, as a piece and the stud under its middle; and the seconds of each outcome that are drawn.
 */
const RIGS = {
  crate: {
    key: 'kestrel-rock/test-crate',
    // From eight meters back, as somebody sees it who stands there.
    far: [
      [6.6, FLOOR + 1.75, -40.4],
      [-1.9, FLOOR + 1.5, -40.2],
    ],
    near: [
      [2.9, FLOOR + 2.3, -39.2],
      [-1.5, FLOOR + 0.95, -40.2],
    ],
    dial: [
      [1.5, FLOOR + 2.0, -40.9],
      [-0.7, FLOOR + 1.35, -41.0],
    ],
    wide: [
      [5.4, FLOOR + 2.9, -39.6],
      [-1.9, FLOOR + 2.1, -40.6],
    ],
    tries: {
      short: [[SMALL, 2]],
      over: [
        [SMALL, 1],
        [SMALL, 4],
        [STONE, 2.5],
      ],
      up: [
        [SMALL, 2],
        [SMALL, 3],
      ],
    },
  },
  spar: {
    key: 'kestrel-rock/long-plank',
    // From eight meters back, as somebody sees it who stands there.
    far: [
      [6.6, FLOOR + 1.75, -43.0],
      [-1.9, FLOOR + 1.5, -43.2],
    ],
    near: [
      [3.3, FLOOR + 2.4, -42.6],
      [-1.2, FLOOR + 1.0, -43.6],
    ],
    dial: [
      [2.0, FLOOR + 2.1, -43.4],
      [-0.7, FLOOR + 1.35, -43.7],
    ],
    wide: [
      [5.6, FLOOR + 2.9, -42.4],
      [-1.9, FLOOR + 2.0, -43.2],
    ],
    tries: {
      short: [[SMALL, 3]],
      over: [
        [STONE, 1.5],
        [SMALL, 3],
        [SMALL, 6],
      ],
      tilt: [
        [SMALL, 8],
        [STONE, 6.5],
      ],
      up: [
        [SMALL, 6],
        [STONE, 1.5],
      ],
    },
  },
  shutter: {
    key: 'kestrel-rock/great-shutter',
    // From eight meters back, as somebody sees it who stands there.
    far: [
      [10.7, FLOOR + 1.75, -51.4],
      [10.7, FLOOR + 1.6, -61.6],
    ],
    near: [
      [12.4, FLOOR + 2.6, -55.6],
      [10.7, FLOOR + 1.1, -60.6],
    ],
    dial: [
      [11.7, FLOOR + 2.2, -57.4],
      [11.2, FLOOR + 1.3, -60.2],
    ],
    wide: [
      [10.5, FLOOR + 3.4, -44.5],
      [10.5, FLOOR + 4.6, -61.6],
    ],
    // Up at what hangs there, from the hall's floor, and from its own height.
    floor: [
      [12.6, FLOOR + 1.75, -47.5],
      [11.2, FLOOR + 8.4, -60.2],
    ],
    high: [
      [14.0, FLOOR + 7.2, -53.6],
      [10.8, FLOOR + 10.0, -60.4],
    ],
    tries: {
      short: [
        [BIG, 1.5],
        [STONE, 3.5],
      ],
      over: [
        [BIG, 1.5],
        [BIG, 3.5],
        [STONE, 7.5],
      ],
      tilt: [
        [BIG, 1.5],
        [STONE, 3.5],
        [STONE, 7.5],
      ],
      up: [
        [STONE, 1.5],
        [BIG, 3.5],
        [STONE, 7.5],
      ],
    },
  },
}
/** The seconds after the lever at which each is worth a picture: on the way, at its most, thrown back or held, and let down. */
const MOMENTS = { short: [0.4, 0.75, 1.2, 1.95], over: [0.13, 0.28, 0.7, 1.7], tilt: [0.5, 0.95, 1.4, 2.3] }
const only = name => !process.env.ONLY || process.env.ONLY.split(',').some(o => name.startsWith(o))

/** Puts the camera somewhere, and holds what the lever did at so many seconds for the picture. */
async function view(page, shot, name, [eye, to], key, held) {
  const look = () =>
    page.evaluate(
      ([[x, y, z], [tx, ty, tz], [ax, az], key, held]) => {
        game.fly = game.eye.clone().set(ax + x, y, az + z)
        game.yaw = Math.atan2(x - tx, z - tz)
        game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
        game.view.looked = 1e9
        const { play } = game.sim.puzzles.hoists.of(key).rig
        if (play && held !== undefined) play.at = game.sim.time - held
      },
      [eye, to, AT, key, held],
    )
  // The instruments and the chains take a moment to come to rest.
  for (let i = 0; i < 24; i++) {
    await look()
    await frames(page, 1)
  }
  await look()
  await shot(name)
}
/** Stands the figure by a rig, on its builder's side and out of the picture. */
const stand = (page, key) =>
  page.evaluate(key => {
    const { rig, at } = game.sim.puzzles.hoists.of(key),
      c = game.sim.character
    game.fly = null
    game.sim.terrain.ensure(at.x, at.z, 60)
    c.teleport(rig.lever.clone().addScaledVector(rig.out, 1.2).addScaledVector(rig.right, 0.5).setY(5.85))
  }, key)
/** Takes all off a rail and puts these on, by what a builder's click asks for. Why not, for each. */
const put = (page, key, on) =>
  page.evaluate(
    async ([key, on]) => {
      const { rig } = game.sim.puzzles.hoists.of(key),
        whys = []
      for (const { part } of [...rig.on]) game.together.do({ do: 'remove', id: part.id })
      for (const [[def, wide, under], at] of on) {
        const pos = rig.studs[0]
          .clone()
          .addScaledVector(rig.right, (at - 1) * 0.35)
          .addScaledVector(rig.out, ((wide - 1) / 2) * 0.35)
        pos.y -= under * 0.14
        const act = {
            do: 'place',
            def,
            color: under ? 26 : def === 'balloon' ? 4 : 3,
            pos: pos.toArray(),
            quat: rig.quat.toArray(),
            group: 0,
            clip: null,
          },
          why = await new Promise(done => game.together.do(act, done))
        if (why) whys.push(why)
      }
      return whys
    },
    [key, on],
  )
const state = (page, key) =>
  page.evaluate(key => {
    const { rig, solved } = game.sim.puzzles.hoists.of(key)
    return {
      on: rig.on.map(o => `${o.id}@${o.at}`),
      lift: rig.lift,
      off: +rig.off.toFixed(2),
      did: rig.play?.outcome,
      solved,
    }
  }, key)

async function pictures(page, shot, log) {
  const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
  for (const [name, r] of Object.entries(RIGS)) {
    const { key } = r
    if (!only(name)) continue
    await stand(page, key)
    await rush(page, 800)
    await view(page, shot, `${name}-rest`, r.near, key)
    log('drawn', name, JSON.stringify(await cost(page)))
    await view(page, shot, `${name}-wide`, r.wide, key)
    await view(page, shot, `${name}-dial-empty`, r.dial, key)
    for (const [did, on] of Object.entries(r.tries)) {
      const why = await put(page, key, on)
      await rush(page, 900)
      say(!why.length, `${name}: what does "${did}" goes on its rail`, { why, ...(await state(page, key)) })
      if (did !== 'over' || name === 'crate') await view(page, shot, `${name}-dial-${did}`, r.dial, key)
      if (did === 'up') await view(page, shot, `${name}-loaded`, r.near, key)
      if (did !== 'up') await view(page, shot, `${name}-${did}-0`, r.far, key)
      await page.evaluate(key => game.together.do({ do: 'pull', rig: key }), key)
      await frames(page, 2)
      const now = await state(page, key)
      say(now.did === did, `${name}: the lever does "${did}"`, now)
      if (did !== 'up') {
        for (const [n, t] of MOMENTS[did].entries()) await view(page, shot, `${name}-${did}-${n + 1}`, r.far, key, t)
        await rush(page, 3500)
        if (did === 'short') {
          // Once more without holding it: dust rises where the thing comes down again.
          const specks = () => page.evaluate(() => game.effects.list.length),
            was = await specks()
          await page.evaluate(key => game.together.do({ do: 'pull', rig: key }), key)
          await rush(page, 2250)
          const now = await specks()
          say(now > was, `${name}: dust rises where it is let down`, { was, now })
          await shot(`${name}-dust`)
          await rush(page, 1500)
        }
        continue
      }
      const seconds = await page.evaluate(key => game.sim.puzzles.hoists.of(key).rig.door.seconds, key)
      const at = async t => {
        const left = await page.evaluate(
          ([key, t]) => t - game.sim.time + game.sim.puzzles.hoists.of(key).rig.play.at,
          [key, t],
        )
        if (left > 0) await rush(page, left * 1000)
      }
      const until = [seconds * 0.35, seconds * 0.75, seconds + 1.2, seconds + 4]
      for (const [n, t] of until.entries()) {
        await at(t)
        await view(page, shot, `${name}-up-${n + 1}`, n > 1 && r.high ? r.high : r.wide, key)
      }
      await view(page, shot, `${name}-raised`, r.wide, key)
      if (r.floor) await view(page, shot, `${name}-floor`, r.floor, key)
    }
  }
}

export async function skyworksRigs({ page, shot, log }) {
  await page.setViewportSize({ width: 1280, height: 720 })
  await begin(page)
  await page.evaluate(() => game.setBuilding(false))
  const plain = await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
  await stand(page, RIGS.crate.key)
  await wait(1500)
  await pictures(page, shot, log)
  if (only('bay')) {
    const eye = [7.2, FLOOR + 1.75, -41.6],
      to = [-1.9, FLOOR + 3.1, -41.6]
    await stand(page, RIGS.spar.key)
    await rush(page, 600)
    await view(page, shot, 'bay-both-up', [eye, to], RIGS.spar.key)
  }
  await plain.evaluate(e => e.remove())
  if (!only('phone')) return
  const t = await phone(page, log, 'island', TALL)
  await t.p.tap('.go')
  await wait(400)
  await stand(t.p, RIGS.spar.key)
  await put(t.p, RIGS.spar.key, RIGS.spar.tries.tilt)
  await t.p.evaluate(() => {
    const c = game.sim.character
    c.teleport(c.pos.clone().set(469 + 2.6, 5.85, -357 - 43.6))
    c.yaw = game.yaw = Math.PI / 2
    game.pitch = -0.12
  })
  await wait(1500)
  await t.shot('rig')
}
