// The figure in the air: flying, gliding, and riding the eagle.
import { frames, wait } from './help.mjs'

export const SCENES = {
  async flight({ page, shot, log }) {
    await page.click('.go')
    await frames(page, 30)
    const at = () =>
      page.evaluate(() => {
        const c = game.sim.character
        return { y: +c.pos.y.toFixed(2), flying: c.flying, grounded: c.grounded }
      })
    const say = (ok, what, s) => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
    const tap = async () => {
      await page.keyboard.press('Space', { delay: 40 })
    }
    const g = (await at()).y
    let s
    await tap()
    await wait(1300)
    s = await at()
    say(s.grounded && !s.flying, 'one press is a jump', s)
    await tap()
    await wait(90)
    await tap()
    await wait(900)
    s = await at()
    say(s.flying && s.y > g + 1, 'two presses fly', s)
    const h = s.y
    await wait(600)
    s = await at()
    say(Math.abs(s.y - h) < 0.05, 'stays put', s)
    await page.evaluate(() => {
      game.pitch = 0.9
    })
    await page.keyboard.down('w')
    await wait(900)
    await page.keyboard.up('w')
    await wait(300)
    s = await at()
    say(s.y > h + 2, 'W climbs when looking up', s)
    await page.evaluate(() => {
      game.pitch = -0.75
    })
    await page.keyboard.press('1')
    await wait(300)
    await shot('hover')
    const parts = () => page.evaluate(() => game.sim.build.parts.size),
      n = await parts()
    await page.evaluate(() => {
      // From the garage-facing spawn, the old right-hand target lands on the roadster.
      // Aim at the open apron between the jump and the left garage post.
      game.yaw -= 0.72
    })
    await wait(200)
    await shot('place')
    await page.mouse.click(720, 300)
    await wait(150)
    s = await at()
    say((await parts()) === n + 1 && s.flying, 'places a piece from the air', s)
    const low = (await at()).y
    await page.keyboard.down('Space')
    await wait(1000)
    await page.keyboard.up('Space')
    await wait(400)
    s = await at()
    say(s.flying && s.y > low + 2.5, 'holding Space rises', s)
    const top = s.y
    await wait(500)
    s = await at()
    say(s.flying && Math.abs(s.y - top) < 0.05, 'letting go stops there', s)
    await tap()
    await wait(2200)
    s = await at()
    say(!s.flying && s.grounded, 'a tap drops', s)
    await tap()
    await wait(120)
    await page.keyboard.down('Space')
    await wait(1200)
    await page.keyboard.up('Space')
    await wait(300)
    s = await at()
    say(s.flying && s.y > g + 3, 'keeping the second press held keeps rising', s)
    await tap()
    await wait(1900)
    await tap()
    await wait(90)
    await tap()
    await wait(500)
    await page.keyboard.press('b')
    await wait(1500)
    s = await at()
    say(!s.flying && s.grounded, 'leaving building mode lands', s)
    await tap()
    await wait(90)
    await tap()
    await wait(300)
    s = await at()
    say(!s.flying, 'no flying outside building mode', s)
    await page.keyboard.press('b')
    await page.evaluate(() => {
      const p = game.sim.character.pos.clone()
      p.set(24, game.sim.terrain.heightAt(24, 0) + 0.1, 0)
      game.sim.character.teleport(p)
    })
    await wait(900)
    await tap()
    await wait(90)
    await tap()
    await wait(200)
    s = await at()
    say(!s.flying, 'no flying off the platform', s)
    await page.keyboard.press('Escape')
    await wait(500)
    await shot('menu')
  },
  // Space twice at different speeds, as different people press it.
  async taps({ page, log }) {
    await page.click('.go')
    await frames(page, 30)
    for (const [hold, gap] of [
      [40, 90],
      [90, 160],
      [110, 300],
      [130, 450],
    ]) {
      await page.keyboard.press('Space', { delay: hold })
      await wait(gap)
      await page.keyboard.press('Space', { delay: hold })
      await wait(400)
      const flying = await page.evaluate(() => game.sim.character.flying)
      log(flying ? 'ok' : 'WRONG', `held ${hold} ms, ${gap} ms apart:`, flying ? 'flies' : 'does not fly')
      if (flying) await page.keyboard.press('Space', { delay: 60 })
      await wait(1300)
    }
  },
  async glide({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      at = f => page.evaluate(f),
      c = () =>
        at(() => {
          const c = game.sim.character
          return {
            y: +c.pos.y.toFixed(1),
            gliding: c.gliding,
            yaw: +c.yaw.toFixed(2),
            vy: +c.vel.y.toFixed(1),
            flying: c.flying,
          }
        }),
      hints = () => at(() => document.querySelector('.prompts')?.textContent ?? '')
    await page.click('.go')
    await wait(500)
    await page.keyboard.press('o')
    await wait(700)
    await page.click('.wardrobe .tabs button:text-is("Glider")')
    await wait(900)
    await shot('rack')
    for (const [i, n] of ['Sky Ray', 'Box Kite', 'Big Leaf', 'Dune Crescent', 'Brick Flyer'].entries()) {
      await page.click(`.tile:has(span:text-is("${n}"))`)
      await wait(450)
      await shot(`pick${i}`)
    }
    await page.click('.wardrobe .tabs button:text-is("Outfits")')
    await wait(200)
    await page.click('.tile:has(span:text-is("Hero"))')
    say(await at(() => game.figure.look.glider[0] === 'flyer'), 'an outfit keeps your glider')
    await page.click('.wardrobe .tabs button:text-is("Glider")')
    await page.click('.tile:has(span:text-is("Dune Crescent"))')
    await page.keyboard.press('o')
    await wait(400)
    // Off the platform the real way: fly up, drop, then open it.
    await page.keyboard.press('Space')
    await wait(150)
    await page.keyboard.down('Space')
    await wait(150)
    await page.keyboard.up('Space')
    await wait(200)
    await page.keyboard.down('ShiftLeft')
    await page.keyboard.down('Space')
    await wait(3600)
    await page.keyboard.up('Space')
    await page.keyboard.up('ShiftLeft')
    const high = await c()
    say(high.flying && high.y > 15, 'up in the air', high)
    await page.keyboard.press('Space')
    await wait(600)
    const fall = await c()
    say(!fall.flying && fall.vy < -4 && (await hints()).includes('Open your glider'), 'falling, and told how', fall)
    await page.keyboard.press('Space')
    await wait(700)
    const g = await c()
    say(g.gliding && g.vy > -5, 'glider out', g)
    await shot('air')
    await page.keyboard.down('KeyD')
    await wait(700)
    await shot('bank')
    await page.keyboard.up('KeyD')
    const t = await c()
    say(t.yaw < g.yaw - 0.3, 'turns', t)
    await page.keyboard.down('KeyW')
    await wait(700)
    await shot('dive')
    await page.keyboard.up('KeyW')
    const before = (await c()).vy
    await page.keyboard.press('Space')
    await wait(350)
    const f = await c()
    say(!f.gliding && f.vy < before, 'folds', f)
  },
  // The giant eagle: from the ground, from beside, and ridden with real keys.
  async eagle({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      at = (f, a) => page.evaluate(f, a)
    // Beside it, looking back: x right of it, y above, z behind.
    const beside = (x, y, z) =>
      at(
        ([x, y, z]) => {
          const e = game.sim.eagles.list[0],
            p = e.pos.clone().set(x, y, z).applyQuaternion(e.quat).add(e.pos),
            d = e.pos.clone().sub(p)
          game.fly = p
          game.yaw = Math.atan2(-d.x, -d.z)
          game.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z))
        },
        [x, y, z],
      )
    await page.click('.go')
    await wait(400)
    await page.keyboard.press('b')
    await wait(300)
    await shot('yard')
    await beside(-13, 6, -15)
    await wait(60)
    await shot('front')
    await beside(3, 13, 15)
    await wait(60)
    await shot('above')
    await beside(10, -9, -10)
    await wait(60)
    await shot('below')
    await beside(-4.5, 3, -7.5)
    await wait(60)
    await shot('face')
    // Dropped above it with real play from there: glide, land, take the reins, fly.
    await at(() => {
      game.fly = null
      const { sim } = game,
        e = sim.eagles.list[0],
        c = sim.character
      c.teleport(e.pos.clone().set(0, 4.5, -2).applyQuaternion(e.quat).add(e.pos))
      c.vel.copy(e.vel)
      game.yaw = c.yaw = e.yaw
    })
    await page.waitForFunction(() => game.sim.character.roost, null, { timeout: 5000 })
    await wait(500)
    await shot('standing')
    const hints = () =>
      page
        .locator('.prompts')
        .textContent()
        .catch(() => '')
    say((await hints()).includes('Ride the eagle'), 'landed on its back', await hints())
    await page.keyboard.press('f')
    await wait(900)
    await shot('saddle')
    await beside(-3.4, 3.6, -4.2)
    await wait(50)
    await shot('rider')
    await beside(4.4, 3.4, -0.6)
    await wait(50)
    await shot('side')
    await at(() => {
      game.fly = null
    })
    await wait(300)
    say(await at(() => game.sim.character.roost?.riding), 'riding')
    await page.keyboard.down('d')
    await wait(1500)
    await shot('turning')
    await page.keyboard.up('d')
    const low = await at(() => game.sim.eagles.list[0].pos.y)
    await page.keyboard.down('s')
    await wait(2500)
    await shot('climbing')
    await page.keyboard.up('s')
    say((await at(() => game.sim.eagles.list[0].pos.y)) > low + 5, 'S climbs')
    await page.keyboard.down('w')
    await wait(1800)
    await shot('diving')
    await page.keyboard.up('w')
    say(
      (await at(() => game.sim.eagles.list[0].speed)) > 21,
      'W dives',
      await at(() => +game.sim.eagles.list[0].speed.toFixed(1)),
    )
    await wait(600)
    await page.keyboard.press('m')
    await wait(300)
    await shot('map')
    await page.keyboard.press('m')
    await page.keyboard.press('Space')
    await wait(700)
    await page.keyboard.press('Space')
    await wait(700)
    await shot('leaving')
    say(await at(() => game.sim.character.gliding && !game.sim.character.roost), 'jumps off and glides away')
  },
}
