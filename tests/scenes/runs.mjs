// Timed runs through gates, on an eagle and on a worm.
import { travel, wait } from './help.mjs'

export const SCENES = {
  async course({ page, shot, log }) {
    const check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what),
      at = (f, a) => page.evaluate(f, a)
    await page.click('.go')
    await wait(600)
    await at(() => {
      game.fly = game.eye.clone().set(-9, 5, -8)
      game.yaw = 0.24
      game.pitch = -0.08
    })
    await wait(400)
    check(await at(() => !game.gates.list[0].gates.some(g => g.group.visible)), 'no rings on foot')
    await shot('board')
    // Onto the eagle, short of the start, with the reins. Then an autopilot holds the same keys a player would.
    const mount = () =>
      at(() => {
        game.fly = null
        const s = game.sim,
          e = s.eagles.list[0],
          c = s.character,
          g = s.courses.list[0].gates[0]
        e.pos.copy(g.at).addScaledVector(g.way, -48)
        e.yaw = g.yaw
        e.pos0.copy(e.pos)
        c.teleport(e.pos.clone().set(0, 4, -1).applyQuaternion(e.quat).add(e.pos))
        c.vel.copy(e.vel)
      })
    await mount()
    await page.waitForFunction(() => game.sim.character.roost)
    await page.keyboard.press('f')
    await wait(700)
    check(await at(() => game.gates.list[0].gates[0].group.visible), 'the start shows once riding')
    await shot('start')
    await wait(400)
    await page.waitForFunction(() => game.sim.courses.run, null, { timeout: 9000 })
    check(true, 'the ring starts the clock')
    const pilot = () =>
        at(() => {
          const s = game.sim,
            r = s.courses.run
          if (!r) return -1
          const e = s.eagles.list[0],
            g = r.course.gates[r.next],
            d = g.at.clone().sub(e.pos),
            off = Math.atan2(-d.x, -d.z) - e.yaw,
            turn = Math.atan2(Math.sin(off), Math.cos(off)),
            rise = d.y / Math.max(12, Math.hypot(d.x, d.z))
          const k = game.input.keys,
            set = (c, on) => (on ? k.add(c) : k.delete(c))
          set('KeyA', turn > 0.05)
          set('KeyD', turn < -0.05)
          set('KeyS', rise > 0.06)
          set('KeyW', rise < -0.06)
          return r.next
        }),
      hop = stop =>
        at(stop => {
          const s = game.sim,
            k = s.courses,
            e = s.eagles.list[0],
            cl = v => Math.max(-1, Math.min(1, v))
          for (let i = 0; i < 12000 && k.run && k.run.next < stop; i++) {
            const g = k.run.course.gates[k.run.next],
              d = g.at.clone().sub(e.pos),
              off = Math.atan2(-d.x, -d.z) - e.yaw
            s.input.steer = cl(-Math.atan2(Math.sin(off), Math.cos(off)) * 2.5)
            s.input.pitch = cl((-d.y / Math.max(12, Math.hypot(d.x, d.z))) * 2.4)
            s.step()
          }
        }, stop)
    let n = 0,
      seen = 0
    const t0 = Date.now()
    while ((n = await pilot()) >= 0 && Date.now() - t0 < 30000) {
      if (n > seen) {
        seen = n
        if ([2, 13].includes(n)) {
          await wait(250)
          await shot(`ring-${n}`)
        }
        if (n === 2) await hop(13)
        if (n === 13) await hop(17)
      }
      await wait(30)
    }
    await at(() => game.input.keys.clear())
    await wait(300)
    await shot('finish')
    const times = await at(() => JSON.parse(localStorage.getItem('snapyard-times') ?? '{}')['island/Ring Flight'] ?? [])
    check(
      times.length === 1 && times[0].time > 30,
      'flown start to finish, partly with the keys, in',
      times[0]?.time.toFixed(2),
      's',
    )
    await page.keyboard.press('Space')
    await wait(1700)
    await at(() => {
      game.fly = game.eye.clone().set(-9, 5, -8)
      game.yaw = 0.24
      game.pitch = -0.08
    })
    await wait(500)
    await shot('scores')
    await at(() => {
      game.fly = null
    })
    await page.keyboard.press('m')
    await wait(300)
    await shot('map')
    await page.keyboard.press('m')
    await mount()
    await page.waitForFunction(() => game.sim.character.roost)
    await page.keyboard.press('f')
    await page.waitForFunction(() => game.sim.courses.run, null, { timeout: 9000 })
    await page.keyboard.press('Space')
    await wait(500)
    check(await at(() => !game.sim.courses.run), 'jumping off ends the run')
  },
  async wormrun({ page, shot, log }) {
    const check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what),
      at = (f, a) => page.evaluate(f, a)
    await travel(page, 'desert')
    await page.click('.go')
    await wait(500)
    await at(() => {
      game.fly = game.eye.clone().set(-4, 5, -8)
      game.yaw = 0.24
      game.pitch = -0.08
    })
    await wait(400)
    await shot('board')
    await at(() => {
      const g = game.sim.courses.list[0].gates[0]
      game.fly = game.eye.clone().set(g.at.x - 38, g.at.y + 12, g.at.z + 24)
      game.yaw = Math.atan2(game.fly.x - g.at.x, game.fly.z - g.at.z)
      game.pitch = -0.05
    })
    await wait(400)
    check(await at(() => !game.gates.list[0].gates.some(g => g.group.visible)), 'no arches on foot')
    // Not every worm is well placed to line up with the start, so another may be tried.
    const mount = () =>
      at(() => {
        game.fly = null
        const s = game.sim,
          c = s.character,
          soft = (w, a, d) => s.terrain.isSoft(w.head.x - Math.sin(w.yaw + a) * d, w.head.z - Math.cos(w.yaw + a) * d),
          find = () =>
            s.worms.list.find(
              w =>
                !window.tried.has(w) &&
                w.out > 40 &&
                [-0.9, -0.45, 0, 0.45, 0.9].every(a => [15, 30, 45].every(d => soft(w, a, d))),
            )
        const seek = () => {
          let n = 0
          while (!find() && n++ < 90000) s.worms.step(1 / 120, [], c)
          return find()
        }
        // When every worm has had its turn, any of them may have another.
        const w = (window.w = seek() ?? (window.tried.clear(), seek())),
          p = c.pos.clone()
        if (!w) return
        window.tried.add(w)
        for (let i = 0; i < 120 && !c.perch; i++) {
          w.at(w.s - 12, p)
          if (!i) {
            p.y += 9.5
            c.teleport(p)
          }
          c.pos.x = p.x
          c.pos.z = p.z
          s.step()
        }
        s.worms.mount(c)
      })
    await at(() => {
      window.tried = new Set()
    })
    await mount()
    await wait(600)
    check(await at(() => game.gates.list[0].gates[0].group.visible), 'the start shows once riding')
    await shot('riding')
    // Rides the whole way at speed, steering with the same input the keys give, then draws the pictures.
    const go = stop =>
      at(stop => {
        const s = game.sim,
          w = window.w,
          k = s.courses
        let lined = false
        if (!w) return false
        const near = v => Math.atan2(Math.sin(v), Math.cos(v))
        for (let i = 0; i < 200 * 120; i++) {
          const n = k.run?.next ?? 0
          if ((k.run && n >= stop) || (stop > 90 && window.began && !k.run)) return true
          if (k.run) window.began = true
          const g = k.list[0].gates[n],
            d = g.at.clone().sub(w.head),
            b = -d.dot(g.way)
          if (!n) lined ||= b < -38 && b > -70 && Math.hypot(d.x, d.z) < 75
          const to = !n && !lined ? g.at.clone().addScaledVector(g.way, -55) : g.at
          s.input.steer = Math.max(-1, Math.min(1, -near(Math.atan2(w.head.x - to.x, w.head.z - to.z) - w.yaw) * 2.5))
          s.step()
        }
        return false
      }, stop)
    let begun = await go(3)
    for (let i = 0; i < 3 && !begun; i++) {
      await at(() => {
        const c = game.sim.character
        c.teleport(c.pos.clone().setY(c.pos.y + 1))
        game.sim.courses.run = null
      })
      await mount()
      begun = await go(3)
    }
    check(begun, 'a worm goes through the start and the first arches')
    await wait(250)
    await shot('run')
    await go(9)
    await wait(250)
    await shot('far')
    check(await go(99), 'and on to the finish')
    await wait(400)
    await shot('finish')
    const times = await at(
      () => JSON.parse(localStorage.getItem('snapyard-times') ?? '{}')['desert/Hoopworm Run'] ?? [],
    )
    check(times.length === 1, 'the time is on the board', times[0]?.time.toFixed(2))
  },
}

SCENES.wormrun.startsItself = true
