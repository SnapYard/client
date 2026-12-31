// The desert island and its worms.
import { existsSync } from 'node:fs'
import { travel, wait } from './help.mjs'

const recordings = existsSync(new URL('../../public/assets/sounds/worm-rumble-ride.mp3', import.meta.url))

export const SCENES = {
  async desert({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      ready = () => page.waitForFunction(() => window.game && !document.querySelector('.go').disabled),
      at = f => page.evaluate(f)
    const before = await at(() => {
      const c = game.sim.build
      return c.parts.size
    })
    await page.click('.place:has-text("Amber Reach")')
    say(
      await at(
        () =>
          game.sim.terrain.island.id === 'island' &&
          document.querySelector('.island-copy h1').textContent === 'Amber Reach' &&
          !game.playing,
      ),
      'a card only changes the preview',
    )
    await wait(400)
    await shot('menu')
    await Promise.all([page.waitForNavigation(), page.click('.go')])
    await ready()
    say(
      await at(() => game.sim.terrain.island.id === 'desert' && game.sim.build.parts.size > 20),
      'the button goes to the desert',
    )
    await wait(600)
    await shot('arrive')
    say(await at(() => game.playing), 'Start travels once and begins play')
    await wait(700)
    await shot('start')
    const fly = (x, y, z, tx, ty, tz) =>
      page.evaluate(
        ([x, y, z, tx, ty, tz]) => {
          const v = game.eye.clone().set(x, y, z)
          game.fly = v
          const dx = tx - x,
            dz = tz - z
          game.yaw = Math.atan2(-dx, -dz)
          game.pitch = Math.atan2(ty - y, Math.hypot(dx, dz))
        },
        [x, y, z, tx, ty, tz],
      )
    await fly(38, 20, 40, -14, 4, -18)
    await wait(700)
    await shot('outpost')
    await fly(-44, 9, -2, -76, 3, -16)
    await wait(700)
    await shot('oasis')
    await fly(0, 40, 60, 30, 0, 230)
    await wait(700)
    await shot('dunes')
    // Stand a figure on the sand beside a worm on the move.
    await at(() => {
      game.fly = null
      const s = game.sim,
        c = s.character
      let n = 0
      while (s.worms.list[0].out < 25 && n++ < 9000) s.worms.step(1 / 120, [], c)
      const w = s.worms.list[0],
        fx = -Math.sin(w.yaw),
        fz = -Math.cos(w.yaw),
        p = w.head.clone()
      p.x += fx * 58 - fz * 20
      p.z += fz * 58 + fx * 20
      p.y = s.terrain.heightAt(p.x, p.z) + 0.1
      s.terrain.ensure(p.x, p.z, 26)
      c.teleport(p)
      game.setBuilding(false)
      const t = w.head.clone()
      t.x += fx * 14
      t.z += fz * 14
      game.yaw = Math.atan2(p.x - t.x, p.z - t.z)
      game.pitch = 0.08
    })
    for (let i = 0; i < 6; i++) {
      await wait(900)
      await shot(`worm${i}`)
    }
    const s = await at(() => ({
      calls: game.stage.renderer.info.render.calls,
      triangles: game.stage.renderer.info.render.triangles,
      ms: 0,
    }))
    log('drawing', JSON.stringify(s))
    await page.keyboard.press('o')
    await wait(1500)
    await shot('suits')
    await page.keyboard.press('Escape')
    await wait(300)
    await page.keyboard.press('Escape')
    await wait(400)
    await page.click('.main-menu')
    await page.click('.place:has-text("Green Isle")')
    await Promise.all([page.waitForNavigation(), page.click('.go')])
    await ready()
    say(
      (await at(n => game.sim.terrain.island.id === 'island' && game.sim.build.parts.size === n, before)) ||
        (await page.evaluate(n => game.sim.build.parts.size === n, before)),
      'the island is as you left it',
    )
  },
  async pace({ page, log }) {
    await travel(page, 'desert')
    await page.click('.go')
    await wait(600)
    const r = await page.evaluate(async () => {
      const s = game.sim,
        w = s.worms.list[0],
        c = s.character
      let n = 0
      while (w.out < 60 && n++ < 9000) s.worms.step(1 / 120, [], c)
      const fx = -Math.sin(w.yaw),
        fz = -Math.cos(w.yaw),
        p = w.head.clone()
      p.x += -fz * 45
      p.z += fx * 45
      p.y = s.terrain.heightAt(p.x, p.z) + 0.1
      s.terrain.ensure(p.x, p.z, 26)
      c.teleport(p)
      game.yaw = Math.atan2(-(fz * 1 + fx * 0.6), -(-fx * 1 + fz * 0.6))
      game.pitch = 0.15
      const a = [],
        f = game.frame.bind(game)
      let cpu = 0,
        last = performance.now()
      game.frame = d => {
        const t = performance.now()
        f(d)
        cpu += performance.now() - t
      }
      for (let i = 0; i < 300; i++) {
        await new Promise(requestAnimationFrame)
        const t = performance.now()
        a.push(t - last)
        last = t
      }
      a.sort((x, y) => x - y)
      return {
        median: a[150].toFixed(1),
        p95: a[285].toFixed(1),
        cpuMs: (cpu / 300).toFixed(1),
        calls: game.stage.renderer.info.render.calls,
        triangles: game.stage.renderer.info.render.triangles,
      }
    })
    log(JSON.stringify(r))
  },
  async ride({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      at = f => page.evaluate(f),
      hints = () => at(() => document.querySelector('.prompts')?.textContent ?? '')
    if (recordings)
      await page.addInitScript(() => {
        // What a ride sounds like: the harpoons are the only sounds that go straight from their level to one side, and the rumble the only one that repeats from half a second in.
        const { connect } = AudioNode.prototype,
          { start } = AudioBufferSourceNode.prototype
        window.heard = { thuds: 0, rolls: [] }
        AudioNode.prototype.connect = function (to, ...rest) {
          if (this instanceof AudioBufferSourceNode) this.level = to.gain
          if (this instanceof GainNode && to instanceof StereoPannerNode) window.heard.thuds++
          return connect.call(this, to, ...rest)
        }
        AudioBufferSourceNode.prototype.start = function (...a) {
          if (this.loop && this.loopStart === 0.5) {
            window.heard.rolls.push(this)
            this.onended = () => (this.over = true)
          }
          return start.apply(this, a)
        }
      })
    const sounds = () =>
      at(() => ({
        thuds: window.heard.thuds,
        rolls: window.heard.rolls.length,
        level: Math.max(0, ...window.heard.rolls.filter(r => !r.over).map(r => +r.level.value.toFixed(3))),
      }))
    await travel(page, 'desert')
    await page.click('.go')
    await wait(500)
    // Above a worm on open sand, falling, with the glider out.
    await at(() => {
      const s = game.sim,
        c = s.character,
        open = w =>
          [-0.9, -0.45, 0, 0.45, 0.9].every(a =>
            [15, 30, 45].every(d =>
              s.terrain.isSoft(w.head.x - Math.sin(w.yaw + a) * d, w.head.z - Math.cos(w.yaw + a) * d),
            ),
          ),
        find = () => s.worms.list.find(w => w.out > 40 && open(w))
      let n = 0
      while (!find() && n++ < 90000) s.worms.step(1 / 120, [], c)
      const w = (window.w = find()),
        p = w.at(w.s + 0, w.head.clone())
      p.y += 17
      game.setBuilding(false)
      s.terrain.ensure(p.x, p.z, 26)
      c.teleport(p)
      c.yaw = game.yaw = w.yaw
      game.pitch = -0.4
    })
    await wait(250)
    await page.keyboard.press('Space')
    await wait(350)
    await shot('over')
    say(await at(() => game.sim.character.gliding), 'gliding over it')
    await page.keyboard.press('Space')
    await page.waitForFunction(() => game.sim.character.perch, null, { timeout: 4000 })
    await wait(250)
    await shot('stand')
    say(
      (await hints()).includes('Ride the worm') || (await hints()).includes('Walk to the front'),
      'landed on its back',
      await at(() => +game.sim.character.perch.back.toFixed(1)),
    )
    if (!(await hints()).includes('Ride the worm')) {
      await page.keyboard.down('KeyW')
      await page.waitForFunction(() => game.sim.character.perch?.back < 20, null, { timeout: 9000 })
      await page.keyboard.up('KeyW')
    }
    const spot = () => at(() => +game.sim.character.perch.back.toFixed(2)),
      stood = await spot()
    if (recordings) {
      const s = await sounds()
      say(!s.thuds && !s.rolls, 'standing on it is quiet', s)
    }
    await page.keyboard.press('KeyF')
    await page.waitForFunction(() => game.sim.character.perch?.since > 0.12, null, { timeout: 4000 })
    await shot('fire')
    await wait(1300)
    await shot('ride')
    say((await spot()) === stood, 'rides from where it stood', stood)
    if (recordings) {
      const s = await sounds()
      say(s.thuds === 2 && s.rolls === 1 && s.level > 0.15 && s.level <= 0.5, 'two harpoons, and a soft rumble', s)
    }
    const yaw = () => at(() => w.yaw),
      a = await yaw()
    await page.keyboard.down('KeyA')
    await wait(1100)
    await shot('left')
    await page.keyboard.up('KeyA')
    const b = await yaw()
    say(b > a + 0.3, 'pulls left', b - a)
    await page.keyboard.down('KeyD')
    await wait(1300)
    await shot('right')
    await at(() => {
      game.view.looked = 1e9
      game.yaw += 2.5
      game.pitch = -0.15
    })
    await wait(250)
    await shot('front')
    await page.keyboard.up('KeyD')
    const d = await yaw()
    say(d < b - 0.3, 'pulls right', d - b)
    log(
      'pace',
      await at(async () => {
        const a = []
        let last = performance.now()
        for (let i = 0; i < 150; i++) {
          await new Promise(requestAnimationFrame)
          const t = performance.now()
          a.push(t - last)
          last = t
        }
        a.sort((x, y) => x - y)
        return `median ${a[75].toFixed(1)} ms, slowest 5% ${a[142].toFixed(1)} ms, ${game.stage.renderer.info.render.calls} draw calls`
      }),
    )
    await page.keyboard.press('Space')
    await wait(500)
    say(await at(() => !game.sim.character.perch), 'jumps off')
    if (recordings) {
      await page.waitForFunction(() => window.heard.rolls.every(r => r.over), null, { timeout: 4000 })
      const s = await sounds()
      say(s.thuds === 2 && s.rolls === 1 && !s.level, 'the rumble ends with the ride', s)
    }
    await page.keyboard.press('Space')
    await wait(500)
    say(await at(() => game.sim.character.gliding), 'straight into the glider')
    await shot('off')
  },
}

SCENES.pace.startsItself = true
SCENES.ride.startsItself = true
