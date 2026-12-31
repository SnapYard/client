// Capture the flag.
import { travel, wait, goOn, keepSums, watchFor, pace } from './help.mjs'

export const SCENES = {
  async flag({ page, shot, log }) {
    await travel(page, 'four-forts')
    const check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what),
      at = (f, a) => page.evaluate(f, a),
      fly = (...v) =>
        at(([x, y, z, tx, ty, tz]) => {
          game.fly = game.eye.clone().set(x, y, z)
          game.yaw = Math.atan2(x - tx, z - tz)
          game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
        }, v)
    await page.click('.go')
    await wait(900)
    await shot('lobby')
    await fly(-30, 30, 62, 6, 0, 2)
    await wait(600)
    await shot('over')
    await at(() => {
      game.fly = null
    })
    await page.keyboard.press('Enter')
    await wait(600)
    await shot('ready')
    await at(() => {
      const b = game.sim.battle
      b.left = 0
      for (const h of b.heroes) if (h.player === null) h.until.stun = 1e9
    })
    await wait(500)
    check((await at(() => game.sim.battle.phase)) === 'play', 'it begins')
    await at(() => {
      const c = game.sim.character
      c.teleport(game.eye.clone().set(0, 2.7, 7))
      game.yaw = 0
      game.pitch = -0.05
    })
    await wait(500)
    await shot('middle')
    await page.keyboard.down('w')
    await page
      .waitForFunction(() => game.sim.battle.contest.by === game.sim.battle.of(0), null, { timeout: 5000 })
      .then(
        () => check(true, 'walking to the flag takes it'),
        () => check(false, 'walking to the flag takes it'),
      )
    await page.keyboard.up('w')
    await at(() => {
      game.yaw = Math.PI
    })
    await wait(500)
    await shot('carry')
    check(await page.locator('.mark.fort').isVisible(), 'a pointer shows the way home')
    await page.keyboard.press('q')
    await wait(200)
    check(await at(() => !game.sim.battle.of(0).deed), 'no grapple with the flag')
    await page.mouse.click(700, 400, { button: 'right' })
    await wait(200)
    check(await at(() => !game.sim.battle.on(game.sim.battle.of(0), 'shield')), 'no shield with the flag')
    check((await page.locator('.skills .skill.ready').count()) <= 2, 'and neither looks ready')
    check((await page.locator('.skills .skill.try:not(.ready)').count()) === 0, 'and no advice to use one')
    await shot('laden')
    await at(() => {
      const b = game.sim.battle,
        c = b.contest,
        h = c.homes[0]
      game.sim.character.teleport(h.clone().add({ x: 0, y: 0.1, z: -7 }))
    })
    await page.keyboard.down('w')
    await page
      .waitForFunction(() => game.sim.battle.of(0).flags === 1, null, { timeout: 5000 })
      .then(
        () => check(true, 'bringing it home scores'),
        () => check(false, 'bringing it home scores'),
      )
    await wait(150)
    await shot('scored')
    await page.keyboard.up('w')
    await page.mouse.move(720, 400)
    await wait(100)
    // Three blows at somebody standing still, and one at nobody.
    await at(() => {
      const b = game.sim.battle,
        m = b.contest.middle
      b.contest.next = 60
      for (const [n, x, z] of [
        [0, 0, 5],
        [1, 0, 2.8],
      ]) {
        const h = b.heroes[n]
        h.until.stun = n ? 1e9 : 0
        h.until.safe = 0
        h.health = h.max
        h.body.teleport(m.clone().add({ x, y: 0.1, z }))
      }
      game.yaw = 0
      game.pitch = -0.1
    })
    await wait(500)
    const swing = async (n, when, name, press) => {
      const there = await watchFor(
        page,
        ([n, when]) => {
          const d = game.sim.battle.of(0).deed
          return d?.do === 'swing' && d.n === n && d.t >= when
        },
        [n, when],
        true,
      )
      await press?.()
      await there().catch(() => check(false, 'the swing', name))
      await wait(60)
      await shot(name)
    }
    await keepSums(page)
    await swing(0, 0.24, 'blow1', () => page.mouse.down())
    await swing(0, 0.345, 'blow2')
    await swing(1, 0.24, 'blow3')
    await swing(2, 0.38, 'blow4')
    await swing(2, 0.505, 'blow5')
    await goOn(page)
    await wait(250)
    const said = await at(() => window.sums.includes('28'))
    await shot('blow6')
    await page.mouse.up()
    check(
      (await at(() => {
        const h = game.sim.battle.heroes[1]
        return h.max - h.health
      })) === 60,
      'three blows do 60',
    )
    check(said, 'and the last says 28')
    // From the air: jump, then click.
    await at(() => {
      const h = game.sim.battle.heroes[1],
        me = game.sim.battle.of(0)
      h.body.teleport(me.pos.clone().add({ x: 0, y: 0.1, z: -2 }))
    })
    await wait(1200)
    // Only now is the last of the swings before over.
    await at(() => {
      const h = game.sim.battle.heroes[1]
      h.health = h.max
    })
    await swing(3, 0.3, 'leap1', async () => {
      await page.keyboard.down('Space')
      await page.waitForFunction(() => !game.sim.character.grounded)
      await page.keyboard.up('Space')
      await page.mouse.down()
      await page.mouse.up()
    })
    await swing(3, 0.4, 'leap2')
    await swing(3, 0.5, 'leap3')
    await goOn(page)
    await wait(500)
    check(
      (await at(() => {
        const h = game.sim.battle.heroes[1]
        return h.max - h.health
      })) === 40,
      'a blow from the air does 40',
    )
    await at(() => {
      game.sim.battle.heroes[1].body.teleport(game.sim.battle.contest.homes[1])
    })
    // Everybody's snare is in their own color.
    await at(() => {
      const b = game.sim.battle,
        m = b.contest.middle
      for (const h of b.heroes) {
        h.until.stun = h.player === 0 ? 0 : 1e9
        b.zones.push({
          id: b.ids++,
          by: h,
          kind: 'snare',
          at: m.clone().add({ x: -4.5 + h.side * 3, y: 0, z: -1 }),
          r: 2.6,
          born: b.time,
          until: b.time + 20,
          next: b.time,
          used: false,
        })
      }
      game.sim.character.teleport(m.clone().add({ x: 0, y: 0.1, z: 6 }))
      game.yaw = 0
      game.pitch = -0.25
    })
    await wait(500)
    await shot('snares')
    await at(() => {
      game.sim.battle.zones.length = 0
    })
    // A brawl in the middle, with everybody awake.
    await at(() => {
      const b = game.sim.battle,
        m = b.contest.middle
      b.contest.next = 0.05
      for (const h of b.heroes) {
        h.until.stun = 0
        h.charge = 1
        h.body.teleport(m.clone().add({ x: Math.sin(h.side * 1.57) * 5, y: 0.1, z: Math.cos(h.side * 1.57) * 5 }))
      }
      game.yaw = 0
      game.pitch = -0.12
    })
    await wait(700)
    await shot('brawl')
    await page.mouse.move(720, 400)
    await page.mouse.down()
    await wait(500)
    await page.mouse.up()
    await page.mouse.down({ button: 'right' })
    await page.mouse.up({ button: 'right' })
    await wait(250)
    await shot('shield')
    await wait(1500)
    await shot('chase')
    await pace(page, log)
    await at(() => {
      const b = game.sim.battle,
        m = b.of(0)
      m.until.safe = 0
      m.until.shield = 0
      m.health = 1
      b.hurt(m, b.heroes[1], 50)
    })
    await wait(400)
    await shot('down')
    check(await page.locator('.downed').isVisible(), 'a fall says when you are back')
    await at(() => {
      const b = game.sim.battle
      for (const h of b.heroes) if (h.player === null) h.until.stun = 1e9
    })
    await wait(4200)
    check(await at(() => !game.sim.battle.of(0).down), 'and you are')
    await page.keyboard.press('m')
    await wait(400)
    await shot('map')
    await page.keyboard.press('m')
    await at(() => {
      const b = game.sim.battle
      b.heroes.forEach((h, n) => {
        h.flags = [4, 2, 3, 1][n]
      })
      b.contest.left = 0.05
    })
    await wait(700)
    await shot('won')
    check((await at(() => game.sim.battle.phase)) === 'won', 'the most flags wins')
    await page.keyboard.press('Enter')
    await wait(300)
    check(await at(() => game.sim.battle.phase === 'rest' && game.sim.battle.of(0).flags === 0), 'Enter plays again')
  },
}

SCENES.flag.startsItself = true
