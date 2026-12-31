// The open sand south of Amber Reach, and the ride over it on a worm to the temple.
import { rush, wait } from './help.mjs'
import { begin, drawing, from, landing, over, stand, tell } from './temple-help.mjs'

/** Hauls a worm to a place with A and D, as a player would, and keeps every place the camera has been. */
const haul = (page, to, near) =>
  page.evaluate(
    ([to, near]) => {
      const { stage, input, sim } = game,
        c = sim.character,
        eyes = [],
        draw = stage.render
      stage.render = () => stage.camera.updateMatrixWorld()
      let n = 0
      for (; n < 60 * 60 && c.perch; n++) {
        const { head, yaw } = c.perch.worm
        if (Math.hypot(head.x - to.x, head.z - to.z) < near) break
        const want = Math.atan2(head.x - to.x, head.z - to.z) - yaw,
          off = Math.atan2(Math.sin(want), Math.cos(want))
        input.keys.delete('KeyA')
        input.keys.delete('KeyD')
        if (Math.abs(off) > 0.04) input.keys.add(off > 0 ? 'KeyA' : 'KeyD')
        game.frame(1 / 60)
        const { position: p, quaternion: q } = stage.camera
        eyes.push([p.x, p.y, p.z, q.x, q.y, q.z, q.w])
      }
      input.keys.delete('KeyA')
      input.keys.delete('KeyD')
      delete stage.render
      if (stage.render !== draw) stage.render = draw
      // How much the camera's speed changes from one frame to the next, in meters: a shake is a big one.
      let shake = 0
      for (let i = 2; i < eyes.length; i++)
        shake = Math.max(shake, Math.hypot(...[0, 1, 2].map(k => eyes[i][k] - 2 * eyes[i - 1][k] + eyes[i - 2][k])))
      return { secs: n / 60, aboard: !!c.perch, shake: +shake.toFixed(4) }
    },
    [to, near],
  )
/** Lands the figure on the front of a worm that is up, and takes the ropes. */
async function mount(page) {
  await page.evaluate(() => {
    const s = game.sim,
      c = s.character
    let n = 0
    const find = () => s.worms.list.find(w => w.out > 40 && s.terrain.isSoft(w.head.x, w.head.z))
    while (!find() && n++ < 90000) s.worms.step(1 / 120, [], c)
    const w = (window.w = find()),
      p = w.at(w.s - 8, w.head.clone())
    p.y += 9
    game.setBuilding(false)
    s.terrain.ensure(p.x, p.z, 26)
    c.teleport(p)
    c.vel.set(-Math.sin(w.yaw) * 13, 0, -Math.cos(w.yaw) * 13)
    c.yaw = game.yaw = w.yaw
  })
  await page.waitForFunction(() => game.sim.character.perch, null, { timeout: 4000 })
  await page.keyboard.press('KeyF')
  await page.waitForFunction(() => game.sim.character.perch?.riding, null, { timeout: 4000 })
}
const compass = page =>
  page.evaluate(() => {
    const e = document.querySelector('.sailing')
    return e.hidden ? '' : e.textContent
  })

export const SCENES = {
  async templeSand({ page, shot, log }) {
    const say = tell(log)
    await begin(page)
    say(
      await page.evaluate(() => {
        const w = game.world
        return !w.wildlife && !w.channel && !w.wake && !!w.sand && !!w.coast && !!w.finds
      }),
      'the sand is drawn, and nothing that belongs to a sea',
    )
    const { from: gate, to } = await landing(page)
    // What is drawn beside the camera is what is stood on.
    await from(page, await over(page, gate.x, 1.7, 262), [gate.x, 6, 420])
    await shot('edge')
    say(
      await page.evaluate(() => {
        const { sand } = game.world
        let worst = 0
        for (let n = 0; n < 200; n++) {
          const x = game.eye.x + ((n * 37) % 160) - 80,
            z = 270 + ((n * 53) % 90),
            c = sand.chunks.get(sand.key(Math.floor(x / 44.8), Math.floor(z / 44.8)))
          if (c.at?.step !== 1) worst = 9
        }
        return worst < 1
      }),
      'at full detail nearby',
    )
    log('drawn', JSON.stringify(await drawing(page)))
    await from(page, await over(page, gate.x - 14, 2.4, 268), [gate.x + 60, 3, 269.5])
    await shot('border')
    await from(page, await over(page, 262, 6, -190), [274, 6, -262])
    await shot('northeast')
    await from(page, [20, 190, 130], [100, 0, 560])
    await shot('high')
    log('drawn from above', JSON.stringify(await drawing(page)))
    await from(page, await over(page, gate.x, 7, 262), [116, 18, 590])
    await shot('toward')
    await from(page, [190, 42, 470], [112, 12, 592])
    await shot('temple')
    await from(page, await over(page, 226, 3, 520), [222, 5, 640])
    await shot('land-edge')
    await from(page, await over(page, 1040, 4, 420), [1200, 8, 500])
    await shot('far-edge')
    // What a chunk costs, and what a fast flight does to a frame.
    log(
      'cost',
      JSON.stringify(
        await page.evaluate(() => {
          const { sand } = game.world,
            time = step => {
              const all = []
              for (let i = -20; i < 20; i++) {
                const t = performance.now()
                sand.make(i, -14, step)?.g.dispose()
                all.push(performance.now() - t)
              }
              all.sort((a, b) => a - b)
              return [+all[20].toFixed(3), +all[39].toFixed(3)]
            },
            steps = [time(1), time(2), time(4)],
            p = game.eye.clone(),
            moves = []
          p.set(-600, 30, 500)
          for (let n = 0; n < 600; n++) {
            p.x += 45 / 60
            const t = performance.now()
            sand.update(p)
            moves.push(performance.now() - t)
          }
          moves.sort((a, b) => a - b)
          return { steps, moving: [moves[300], moves[570], moves[599]].map(v => +v.toFixed(3)) }
        }),
      ),
    )
    await page.evaluate(() => (game.fly = null))
    await stand(page, to.x + 14, to.z - 2, Math.PI)
    const took = await page.evaluate(() => {
      const t = performance.now()
      game.showMap(true)
      game.frame(1 / 60)
      return Math.round(performance.now() - t)
    })
    await wait(400)
    await shot('map')
    const key = await page.evaluate(() => document.querySelector('.map .key').textContent)
    say(key.includes('Worm trail') && !/[Ss]ail|pier/.test(key), 'the key of the map', [key, took + ' ms'])
  },
  async templeRide({ page, shot, log }) {
    const say = tell(log)
    await begin(page)
    const { x, y, z, name, from: gate, to } = await landing(page)
    await mount(page)
    await wait(500)
    await shot('start')
    say((await compass(page)).startsWith('Sunstone Temple'), 'the compass gives the way', await compass(page))
    const a = await haul(page, gate, 14)
    say(a.aboard, 'to the edge of the island', a)
    await wait(400)
    await shot('leaving')
    const b = await haul(page, { x: gate.x, z: 400 }, 14)
    say(b.aboard && b.shake < Math.max(0.05, a.shake * 1.5), 'out over the sand, no rougher than the island', b)
    await wait(400)
    await shot('crossing')
    // Toward the landing itself: aimed at a place far beyond it, the worm can pass too far out for the leap.
    const c = await haul(page, to, 32)
    say(c.aboard, 'to the lane', [c, await compass(page)])
    await wait(200)
    await shot('arriving')
    // Leaps for the shelf when the hint says so. Heading south it is on the left.
    await page.waitForFunction(
      () => document.querySelector('.prompts')?.textContent.includes('Jump to the landing'),
      null,
      {
        timeout: 6000,
      },
    )
    await shot('hint')
    await page.keyboard.down('KeyA')
    await page.keyboard.press('Space')
    await wait(500)
    await shot('leap')
    await wait(900)
    await page.keyboard.up('KeyA')
    // The leap is as long as the pictures were that were drawn meanwhile: where they stand counts once they stand.
    await page.waitForFunction(() => game.sim.character.grounded, null, { timeout: 3000 }).catch(() => {})
    const at = await page.evaluate(() => game.sim.character.pos.toArray().map(v => +v.toFixed(1)))
    say(at[0] > x && Math.abs(at[1] - y) < 0.4, 'onto the shelf', at)
    say(
      await page.evaluate(() =>
        [...document.querySelectorAll('.toast')].some(e => e.textContent.includes('Sunstone Temple')),
      ),
      'told where this is',
    )
    await rush(page, 45000)
    const lies = await page.evaluate(() => ({ speed: w.speed, up: w.out >= 0, x: w.head.x, z: w.head.z }))
    say(lies.speed === 0 && lies.up && Math.hypot(lies.x - to.x, lies.z - to.z) < 1, `the worm waits at ${name}`, lies)
    await stand(page, x + 5, z - 14, 2.45, -0.24, y + 0.1)
    await shot('rests')
    await from(page, [x - 34, y + 9, z - 34], [x - 6, y - 5, z + 14])
    await shot('lying')
  },
}

SCENES.templeSand.startsItself = true
SCENES.templeRide.startsItself = true
