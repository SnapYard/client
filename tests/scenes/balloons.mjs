// Balloons and antigravity cores.
import { wait } from './help.mjs'

export const SCENES = {
  // Flying over the platform with real key presses.
  async bunch({ page, shot, log }) {
    await page.click('.go')
    await wait(300)
    await page.evaluate(() => {
      const b = game.sim.build,
        wing = [...b.parts.values()].find(p => p.def.id === 'plate-2x4' && p.color === 11).links[0],
        put = (id, c, x, z) => {
          const pos = wing.pos.clone()
          pos.x += x * 0.35
          pos.y += 0.14
          pos.z += z * 0.35
          b.place(id, c, { pos, quat: wing.quat.clone().identity() }, null)
        }
      put('balloon-small', 2, -1.5, -0.5)
      put('balloon-small', 4, -1.5, 0.5)
      put('balloon-small', 7, -0.5, -0.5)
      put('balloon-small', 10, -0.5, 0.5)
      put('balloon', 0, 1, 0)
      const s = [...b.parts.values()].find(p => p.def.seat)
      b.release(s.links[0])
      game.driver.enter(s)
      game.yaw = 0.7
      game.pitch = 0
      game.view.looked = 1e9
    })
    await wait(1000)
    await shot('ready')
    await page.keyboard.press('4')
    await wait(300)
    const up = await page.evaluate(() =>
      game.driver.machine.balloons
        .map(p => `${p.def.id} ${!!p.up}`)
        .sort()
        .join(),
    )
    log(up === 'balloon false' + ',balloon-small true'.repeat(4) ? 'ok' : 'WRONG', '4 works the small ones only', up)
    await page.keyboard.press('2')
    await wait(3000)
    await shot('up')
  },
  async balloon({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
    await page.click('.go')
    await wait(400)
    await page.evaluate(id => {
      const b = game.sim.build,
        wing = [...b.parts.values()].find(p => p.def.id === id && p.color === 11).links[0]
      window.why = []
      window.pods = [-1, 1]
        .map((x, i) => {
          const pos = wing.pos.clone()
          pos.x += x * 0.35
          pos.y += 0.14
          return b.place('balloon', i * 2, { pos, quat: wing.quat.clone().identity() }, null)
        })
        .filter(Boolean)
    }, 'plate-2x4')
    say(await page.evaluate(() => pods.length === 2), 'two pods fitted', await page.evaluate(() => why.join()))
    await page.evaluate(() => {
      if (!game.building) game.setBuilding(true)
      const p = game.sim.build.worldPose(pods[0].links[0]).pos
      game.fly = p.clone()
      game.fly.y += 1.6
      game.fly.z += 2
      game.fly.x += 1
      const d = p.clone().sub(game.fly)
      d.y += 0.2
      game.yaw = Math.atan2(-d.x, -d.z)
      game.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z))
    })
    await page.keyboard.press('Escape')
    await wait(400)
    if (!(await page.evaluate(() => game.playing))) await page.keyboard.press('Escape')
    await wait(400)
    await shot('pod')
    await page.keyboard.press('Shift+Digit4')
    await wait(100)
    say(
      await page.evaluate(() => pods[0].channel === 4),
      'Shift 4 puts it on channel 4',
      await page.evaluate(() => pods.map(p => p.channel)),
    )
    await page.evaluate(() => {
      game.fly = null
      const s = [...game.sim.build.parts.values()].find(p => p.def.seat)
      game.sim.build.release(s.links[0])
      game.driver.enter(s)
      window.seat = s
      game.yaw = 0.7
      game.pitch = 0.02
      game.view.looked = 1e9
    })
    await wait(1200)
    const y = () => page.evaluate(() => +seat.links[0].group.body.translation().y.toFixed(2)),
      up = () => page.evaluate(() => pods.map(p => !!p.up)),
      y0 = await y()
    await page.keyboard.press('4')
    await wait(200)
    say((await up()).join() === 'true,false', 'channel 4 sends up one', await up())
    await page.keyboard.press('2')
    await wait(500)
    await shot('filling')
    await wait(2200)
    await shot('up')
    say((await y()) > y0 + 4, 'it flies', [y0, await y()])
    await page.evaluate(() => {
      game.pitch = -0.35
    })
    await wait(400)
    await shot('above')
    await page.keyboard.press('b')
    await wait(1500)
    say((await up()).join() === 'false,false', 'B folds both', await up())
    await wait(1500)
    say((await y()) < y0 + 4, 'and it comes down', await y())
    await shot('down')
  },
  async antigravity({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      hint = n =>
        page.evaluate(
          n => [...document.querySelectorAll('.prompts span')].map(s => s.textContent).find(t => t[0] === n),
          n,
        )
    await page.click('.go')
    await wait(300)
    await page.keyboard.press('Tab')
    await page.fill('.find input', 'anti gravity')
    await wait(700)
    say(
      /Antigravity Core/.test(await page.evaluate(() => document.querySelector('.part.on').textContent)),
      'search finds it',
    )
    await shot('find')
    await page.keyboard.press('Escape')
    await wait(400)
    // A hover sled: a deck with cores for a floor, four large and eight small, and a seat and a thruster on top.
    await page.evaluate(() => {
      const b = game.sim.build,
        S = 0.35,
        P = 0.14,
        V = game.eye.clone(),
        Q = b.parts.values().next().value.links[0].quat.clone().identity(),
        Y = V.clone().set(0, 1, 0),
        y = game.sim.terrain.heightAt(-7, 7),
        put = (id, c, x, up, z, a = 0) =>
          b.place(
            id,
            c,
            {
              pos: V.clone().set(Math.round(-7 / S) * S + x * S, y + up * P, 7 + z * S),
              quat: Q.clone().setFromAxisAngle(Y, a),
            },
            null,
            id === 'jack' ? 'ground' : null,
          )
      const h = 9
      put('jack', 2, 0, 0, 0)
      put('plate-4x8', 12, 0, h, 0, Math.PI / 2)
      for (const z of [-3, 3]) for (const x of [-1, 1]) put('antigravity', x < 0 ? 0 : 7, x, h + 1, z)
      for (const z of [-1.5, -0.5, 0.5, 1.5]) for (const x of [-1.5, 1.5]) put('antigravity-small', 11, x, h + 1, z)
      put('plate-4x8', 0, 0, h + 4, 0, Math.PI / 2)
      window.seat = put('seat', 13, 0, h + 5, 0)
      put('thruster', 11, 0, h + 5, 2 + 0)
      const s = seat.links[0]
      const at = b.worldPose(s).pos
      game.sim.character.teleport(at.clone().set(at.x + 4, y + 0.05, at.z + 2))
      game.fly = at.clone().set(at.x + 3.2, at.y + 0.5, at.z + 3.4)
      game.yaw = Math.atan2(3.2, 3.4)
      game.pitch = -0.28
      game.view.looked = 1e9
    })
    await wait(700)
    const count = await page.evaluate(
      () => game.sim.vehicles.machineOf(seat)?.balloons.filter(p => p.def.gravity).length,
    )
    say(count === 12, 'all twelve cores on this sled', count)
    await shot('off')
    await page.evaluate(() => {
      game.sim.build.release(seat.links[0])
      game.driver.enter(seat)
      game.yaw = 0.8
      game.pitch = -0.15
      game.view.looked = 1e9
    })
    await wait(900)
    say(
      (await Promise.all(['2', '4'].map(hint))).every(h => /Antigravity \(off\)$/.test(h)),
      'hints',
      [await hint('2'), await hint('4')],
    )
    const y = () => page.evaluate(() => +game.sim.build.worldPose(seat.links[0]).pos.y.toFixed(1)),
      y0 = await y()
    await page.keyboard.press('4')
    await wait(1200)
    await shot('small')
    await page.keyboard.press('2')
    await wait(2500)
    await shot('up')
    say((await y()) > y0 + 4, 'it rises', [y0, await y()])
    say(/Antigravity \(on - \d+% of weight\)$/.test(await hint('2')), 'and says how to land', await hint('2'))
    await page.evaluate(() => {
      game.pitch = 0.35
    })
    await wait(500)
    await shot('below')
    await page.keyboard.press('b')
    const dark = () =>
      page.evaluate(() => game.driver.machine.balloons.every(p => game.sim.vehicles.balloons.get(p.id)?.fill === 0))
    await page.waitForFunction(() => game.driver.machine.balloons.every(p => !p.up))
    await wait(1200)
    say(await dark(), 'B turns all twelve off')
  },
}
