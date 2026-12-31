// Placing pieces with the mouse and keyboard.
import { begin, frames, wait } from './help.mjs'

export const SCENES = {
  // Builds a car from nothing using only the mouse and keyboard.
  async build({ page, shot, log }) {
    await begin(page)
    const aim = (eye, to) =>
      page.evaluate(
        ([e, t]) => {
          const d = t.map((v, i) => v - e[i]),
            l = Math.hypot(...d)
          game.fly = game.eye.clone().set(...e)
          game.pitch = Math.asin(d[1] / l)
          game.yaw = Math.atan2(-d[0], -d[2])
        },
        [eye, to],
      )
    const take = async q => {
      await page.keyboard.press('Tab')
      await page.keyboard.type(q)
      await page.keyboard.press('Enter')
      await frames(page)
    }
    const click = async (what, eye, to, n) => {
      await aim(eye, to)
      await frames(page, 6)
      if (n) await shot(n)
      const before = await page.evaluate(() => [
        game.sim.build.parts.size,
        game.builder.snap && [game.builder.snap.valid, game.builder.snap.reason, game.builder.snap.studs],
      ])
      await page.mouse.click(720, 300)
      await frames(page)
      const after = await page.evaluate(() => game.sim.build.parts.size)
      if (after - before[0] !== 1) log('  events', JSON.stringify(await page.evaluate(() => window.seen.slice(-6))))
      log(what, JSON.stringify(before[1]), after - before[0] === 1 ? 'placed' : 'NOT PLACED')
    }
    const turn = async n => {
      for (let i = 0; i < n; i++) {
        await page.mouse.wheel(0, 60)
        await frames(page, 2)
      }
    }
    await page.evaluate(() => {
      window.seen = []
      const p = game.builder.place.bind(game.builder)
      game.builder.place = () => {
        const s = game.builder.snap
        p()
        seen.push(['place', s?.valid, s?.reason, s?.action, !!game.driver.machine])
      }
      for (const t of ['mousedown', 'mouseup'])
        addEventListener(
          t,
          e => seen.push([t, e.button, e.target.className || e.target.id || e.target.tagName, game.playing]),
          true,
        )
      document.addEventListener('pointerlockchange', () => seen.push(['lock', !!document.pointerLockElement]))
    })
    await page.evaluate(() => game.sim.build.clear()) // the starter plane stands here
    const X = 10.5,
      Z = 0,
      Y = 2.52,
      T = Y + 9 * 0.14
    await take('jack')
    await click('jack', [X + 4, Y + 3, Z + 5], [X, Y, Z])
    await take('blue 4x12 plate')
    await turn(2)
    await click('chassis', [X + 3, T + 2, Z + 3], [X, T, Z], 'chassis')
    await take('suspension steering axle')
    await page.keyboard.press('r')
    await click('front axle', [X + 1.6, Y + 0.5, Z - 4], [X, T, Z - 1.4], 'axle')
    await take('suspension axle')
    await click('rear axle', [X + 1.6, Y + 0.5, Z + 4], [X, T, Z + 1.4])
    await take('monster wheel')
    for (const [sx, sz] of [
      [1, -1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ])
      await click(
        `wheel ${sx},${sz}`,
        [X + sx * 3.4, T + 0.5, Z + sz * 2.6],
        [X + sx * 0.75, T - 0.16, Z + sz * 1.4],
        sx === -1 && sz === -1 ? 'wheel' : '',
      )
    await take('seat')
    await click('seat', [X + 2, T + 2.4, Z + 2.6], [X, T + 0.14, Z])
    await take('v8')
    await click('engine', [X + 2, T + 2.4, Z + 4], [X, T + 0.14, Z + 1.4])
    await take('yellow slope 33 3x4')
    await click('bonnet', [X + 2, T + 2.4, Z - 4], [X, T + 0.14, Z - 1.5])
    await take('red plate 1x6')
    await turn(1)
    await click('45 degree plate', [X + 2, T + 2.4, Z - 4], [X + 0.1, T + 0.56, Z - 1.2])
    await page.keyboard.press('z')
    await frames(page)
    await take('white 1x2 brick')
    await page.keyboard.press('r')
    await page.keyboard.press('Shift+ArrowUp')
    await click('tipped brick', [X - 3, Y + 2, Z + 5], [X - 3, Y, Z + 2.5], 'tipped')
    await aim([X + 4.4, T + 1.3, Z - 5], [X, T - 0.1, Z])
    await page.keyboard.press('Escape')
    await wait(250)
    await shot('done')
    await page.keyboard.press('f')
    await wait(1300)
    await shot('dropped')
    await page.evaluate(() => {
      const s = [...game.sim.build.parts.values()].filter(p => p.def.seat).at(-1)
      game.driver.enter(s)
    })
    await page.keyboard.down('w')
    await wait(2300)
    await shot('driving')
    const [kmh, down] = await page.evaluate(() => [
      game.driver.machine.speed * 3.6,
      game.driver.machine.wheels.filter(w => w.contact).length,
    ])
    log(
      kmh > 15 && down >= 2 ? 'ok' : 'WRONG',
      `the car that was built drives: ${kmh.toFixed(0)} km/h, ${down} wheels down`,
    )
  },
  async hops({ page, log }) {
    // Hopping about off the platform while building says nothing.
    await page.click('.go')
    await wait(300)
    await page.evaluate(() => {
      if (!game.building) game.setBuilding(true)
      const c = game.sim.character,
        p = c.pos.clone()
      p.set(0, 0, 40)
      game.sim.terrain.ensure(p.x, p.z, 26)
      p.y = game.sim.terrain.heightAt(p.x, p.z) + 0.1
      c.teleport(p)
      document.querySelector('.toast').textContent = ''
    })
    await wait(500)
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Space', { delay: 30 })
      await wait(140 + i * 45)
    }
    const s = await page.evaluate(() => ({
      said: document.querySelector('.toast').textContent,
      flying: game.sim.character.flying,
    }))
    log(
      (s.said && !s.said.startsWith('A giant eagle')) || s.flying ? 'WRONG' : 'ok',
      'no message off the platform',
      JSON.stringify(s),
    )
  },
}

// Over a dozen pieces, each found, aimed and looked at. Where a processor draws the pictures that takes one minute, or on a slow day over four.
SCENES.build.long = 2
