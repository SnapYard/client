// The eagle and the worm with fingers.
import { wait } from './help.mjs'
import { phone } from './phone-help.mjs'

export const SCENES = {
  // The giant eagle, and jumping off it with the glider.
  async 'phone-eagle'({ page, log }) {
    const { p, finger, press, say, both, done } = await phone(page, log, 'island')
    await p.tap('.go')
    await wait(400)
    await p.evaluate(() => {
      const { sim } = game,
        e = sim.eagles.list[0],
        c = sim.character
      c.teleport(e.pos.clone().set(0, 4.5, -2).applyQuaternion(e.quat).add(e.pos))
      c.vel.copy(e.vel)
      game.yaw = c.yaw = e.yaw
    })
    await p.waitForFunction(() => game.sim.character.roost, null, { timeout: 6000 })
    await wait(300)
    await press('.pad.chip.KeyF')
    await p.waitForFunction(() => game.sim.character.roost?.riding, null, { timeout: 6000 })
    say(true, 'a button takes the reins')
    await wait(500)
    await both('eagle', 'on the eagle')
    const was = await p.evaluate(() => [game.sim.eagles.list[0].pos.y, game.sim.eagles.list[0].yaw])
    await finger.down(1, 500, 200) // anywhere will do
    await finger.to(1, 540, 245)
    await wait(2200)
    await finger.up(1)
    const now = await p.evaluate(() => [game.sim.eagles.list[0].pos.y, game.sim.eagles.list[0].yaw])
    say(now[0] > was[0] + 2 && now[1] !== was[1], 'a drag climbs and turns', [was, now])
    await press('.pad.main')
    await wait(700)
    await press('.pad.main')
    await wait(400)
    const g = await p.evaluate(() => [!!game.sim.character.roost, game.sim.character.gliding])
    say(!g[0] && g[1], 'off its back and into the glider', g)
    await both('glider', 'gliding')
    await done()
  },
  async 'phone-worm'({ page, log }) {
    const { p, finger, press, say, both, done } = await phone(page, log, 'desert')
    await p.tap('.go')
    await wait(400)
    await p.evaluate(() => {
      const s = game.sim,
        c = s.character
      let n = 0,
        w
      while (!(w = s.worms.list.find(w => w.out > 40)) && n++ < 90000) s.worms.step(1 / 120, [], c)
      const at = w.at(w.s + 6, w.head.clone())
      at.y += 8
      s.terrain.ensure(at.x, at.z, 26)
      c.teleport(at)
      c.yaw = game.yaw = w.yaw
    })
    await p.waitForFunction(() => game.sim.character.perch, null, { timeout: 6000 })
    await wait(300)
    if (!(await p.locator('.pad.chip.KeyF').count())) {
      await finger.down(1, 90, 300)
      await finger.to(1, 90, 240)
      await p.waitForFunction(() => document.querySelector('.pad.chip.KeyF'), null, { timeout: 9000 })
      await finger.up(1)
    }
    await press('.pad.chip.KeyF')
    await p.waitForFunction(() => game.sim.character.perch?.riding, null, { timeout: 6000 })
    say(true, 'a button throws the harpoons')
    await wait(500)
    await both('worm', 'on the worm')
    await finger.down(1, 90, 290)
    await finger.to(1, 140, 290)
    await wait(200)
    say((await p.evaluate(() => game.sim.input.steer)) > 0.8, 'a drag steers it')
    await finger.up(1)
    await done()
  },
}

SCENES['phone-eagle'].startsItself = true
SCENES['phone-worm'].startsItself = true
