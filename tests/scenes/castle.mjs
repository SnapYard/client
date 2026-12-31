// Holding the castle: walls, gate, defenses and the waves.
import { rush, travel, wait, pace } from './help.mjs'

export const SCENES = {
  async castle({ page, shot, log }) {
    await travel(page, 'beacon-keep')
    const check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what),
      at = (f, a) => page.evaluate(f, a),
      fly = (...v) =>
        at(([x, y, z, tx, ty, tz]) => {
          game.fly = game.eye.clone().set(x, y, z)
          game.yaw = Math.atan2(x - tx, z - tz)
          game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
        }, v),
      land = () =>
        at(() => {
          game.fly = null
          game.yaw = 0
          game.pitch = -0.06
        })
    await shot('menu')
    await page.click('.go')
    await wait(900)
    await shot('lobby')
    await page.keyboard.press('Enter')
    await wait(700)
    await shot('courtyard')
    await at(() => {
      game.yaw = Math.PI
      game.pitch = 0.16
    })
    await wait(400)
    await shot('keep')
    await fly(-34, 17, -62, 3, 13, -4)
    await wait(500)
    await shot('front')
    await fly(20, 26, 8, -6, 2, -42)
    await wait(500)
    await shot('over')
    await land()
    // Up each stair close to its walls, looking every way: the view must never end up inside the stone.
    await at(() => {
      game.sim.battle.left = 300
    })
    const inside = []
    for (const [name, x, y, z] of [
      ['wall stair', -16, 6, -22.3],
      ['wall stair', -20, 7.6, -22.3],
      ['wall stair', 16, 6, -22.3],
      ['beacon steps', 4.55, 5, 11.5],
      ['beacon steps', -4.55, 5, 11.5],
      ['beacon steps', 4.55, 6.4, 15.5],
      ['gate', 3.4, 2.7, -24.5],
      ['wall foot', -30, 2.7, -22.3],
    ]) {
      await at(
        ([x, y, z]) => {
          game.sim.character.teleport(game.eye.clone().set(x, y, z))
          game.pitch = -0.1
        },
        [x, y, z],
      )
      await wait(250)
      for (let k = 0; k < 8; k++) {
        await at(
          a => {
            game.yaw = a
          },
          (k * Math.PI) / 4,
        )
        await rush(page, 110)
        const r = await at(() => {
          const s = game.sim,
            e = game.eye
          let n = false
          s.physics.intersectionsWithShape(e, { x: 0, y: 0, z: 0, w: 1 }, new s.build.rapier.Ball(0.07), c => {
            if (s.terrain.solid.has(c.handle) && !c.isSensor()) n = true
            return !n
          })
          return n
        })
        if (r) inside.push(`${name} at ${x} facing ${k * 45}`)
      }
    }
    check(!inside.length, 'the view stays out of the walls', inside.join('; '))
    await at(() => {
      const c = game.sim.character
      c.teleport(game.eye.clone().set(-18, 6.9, -22.2))
      game.yaw = Math.PI / 2
      game.pitch = -0.1
    })
    await wait(700)
    await shot('stair')
    await at(() => {
      game.sim.character.teleport(game.eye.clone().set(4.5, 5, 11.5))
      game.yaw = Math.PI
    })
    await wait(700)
    await shot('steps')
    await at(() => {
      game.sim.battle.left = 25
    })
    // Buy something the way a player does.
    await at(() => {
      const b = game.sim.battle,
        s = b.sites.find(s => s.kind === 'ballista')
      game.sim.character.teleport(s.pos.clone().add({ x: 1.6, y: 0.1, z: 0.6 }))
      b.of(0).coins = 400
    })
    await wait(400)
    await shot('site')
    await page.keyboard.press('f')
    await wait(300)
    check(
      await at(() => {
        const b = game.sim.battle
        return b.of(0).coins < 400 && b.siteBy(b.of(0))?.kind === 'ballista' && b.siteBy(b.of(0)).level > 0
      }),
      'F buys a ballista',
      await at(() => {
        const b = game.sim.battle,
          s = b.siteBy(b.of(0))
        return `${b.phase}, ${b.of(0).coins} coins, ${s?.kind} at level ${s?.level}`
      }),
    )
    // Or from anywhere, on the map.
    await page.keyboard.press('b')
    await wait(400)
    await shot('plan')
    // A bot may have built this font already. Give the player exactly the price shown for its next level.
    const font = page.locator('.spot.font').first()
    const price = Number(await font.locator('b').textContent())
    const before = await at(coins => {
      const b = game.sim.battle
      b.of(0).coins = coins
      return b.sites.find(s => s.kind === 'font').level
    }, price)
    await wait(100)
    await font.click()
    await wait(200)
    const after = await at(() => {
      const b = game.sim.battle
      return { open: game.plan.on, coins: b.of(0).coins, level: b.sites.find(s => s.kind === 'font').level }
    })
    check(
      after.open && price > 0 && after.coins === 0 && after.level === before + 1,
      'B opens the map, and a click buys one level for the displayed price',
      JSON.stringify({ price, before, after }),
    )
    await page.keyboard.press('Escape')
    await wait(300)
    check(await at(() => !game.plan.on && game.playing), 'and Esc shuts it')
    await at(() => {
      const b = game.sim.battle
      for (const s of b.sites) if (s.kind !== 'gate' && s.kind !== 'beacon') s.level = 1
      for (const h of b.heroes)
        if (h.player === null) h.hero = { ...h.hero, blows: h.hero.blows.map(w => ({ ...w, damage: 4 })) }
      window.guard = setInterval(() => {
        const m = b.of(0)
        m.health = m.max
        b.beacon.health = Math.max(700, b.beacon.health)
      }, 20)
      b.round = 4
      b.left = 0.01
    })
    await wait(300)
    // Run on until they are at the wall.
    await at(() => {
      const s = game.sim
      for (let i = 0; i < 6 * 120; i++) s.step()
    })
    await fly(12, 12.5, -29, -2, 2, -75)
    await wait(400)
    await shot('coming')
    await land()
    await at(() => {
      const s = game.sim
      for (let i = 0; i < 10 * 120; i++) s.step()
    })
    await wait(300)
    await shot('assault')
    await fly(-19, 14, -46, 4, 5, -24)
    await wait(500)
    await shot('siege')
    await fly(9, 13.5, -15, -4, 4, -42)
    await wait(600)
    await shot('wall')
    await pace(page, log)
    await at(() => {
      const b = game.sim.battle
      b.hurt(b.gate, b.foes[0], 1e5)
    })
    await wait(150)
    await shot('broken')
    check(await at(() => game.sim.battle.gate.down), 'the gate can be broken')
    await at(() => {
      const s = game.sim
      for (let i = 0; i < 9 * 120; i++) s.step()
    })
    await fly(-11, 9, 2, 3, 5, 22)
    await wait(500)
    await shot('courtfight')
    await at(() => {
      const b = game.sim.battle
      clearInterval(window.guard)
      b.hurt(b.beacon, b.foes[0] ?? null, 1e5)
    })
    await land()
    await wait(600)
    await shot('lost')
    check(await at(() => game.sim.battle.phase === 'lost'), 'without the beacon it is lost')
    await page.click('.matchcard.tray [data-press=Escape]')
    check(await at(() => !game.playing && !document.pointerLockElement), 'Menu works after a loss')
  },
}

SCENES.castle.startsItself = true
