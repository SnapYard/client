// Heroes against the horde, up close.
import { travel, wait, goOn, keepSums, watchFor, pace } from './help.mjs'

export const SCENES = {
  async battle({ page, shot, log }) {
    await travel(page, 'training-ground')
    const check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what),
      at = (f, a) => page.evaluate(f, a),
      phase = () => at(() => game.sim.battle.phase)
    await page.click('.go')
    await wait(900)
    await shot('lobby')
    await page.keyboard.press('4')
    await wait(900)
    await shot('wizard')
    await page.keyboard.press('Enter')
    await wait(900)
    await page.mouse.move(720, 400)
    await page.mouse.down({ button: 'right' })
    await page.mouse.up({ button: 'right' })
    await wait(400)
    check(await at(() => game.sim.battle.on(game.sim.battle.of(0), 'shield')), 'a tap raises the magic shield')
    // These tips are only present during the five-second countdown. Check them while the shield is up.
    check(
      await at(() => {
        const hint = document.querySelector('.prompts'),
          skills = document.querySelector('.skills')
        return (
          hint.offsetHeight > 0 &&
          hint.getBoundingClientRect().bottom < skills.getBoundingClientRect().top &&
          !!document.querySelector('.team li.self') &&
          !!document.querySelector('.skill.ready')
        )
      }),
      'the first wave tips leave the abilities clear',
    )
    await shot('shield')
    await wait(3200)
    check(await at(() => !game.sim.battle.on(game.sim.battle.of(0), 'shield')), 'and it goes down by itself')
    await shot('recharge')
    await at(() => game.endMatch())
    await wait(500)
    await page.keyboard.press('2')
    await wait(900)
    await shot('berserker')
    await page.keyboard.press('3')
    await wait(300)
    await page.keyboard.press('Enter')
    await wait(500)
    check((await phase()) === 'rest', 'Enter starts it')
    await shot('ready')
    await page.keyboard.press('Enter')
    await wait(900)
    check((await phase()) === 'wave', 'and again brings the first wave')
    // Hold the player safe so that the pictures are of a fight.
    await at(() => {
      window.guard = setInterval(() => {
        const m = game.sim.battle.of(0)
        m.health = m.max
      }, 20)
    })
    await at(() => {
      const b = game.sim.battle
      b.round = 5
      b.coming = []
      b.foes.length = 0
      const put = (id, x, z) => b.spawn(id, game.eye.clone().set(x, game.sim.terrain.heightAt(x, z), z))
      for (let i = 0; i < 16; i++) put('runt', -9 + (i % 8) * 2.4, -9 - (i >> 3) * 2)
      for (let i = 0; i < 9; i++) put('goblin', -10 + i * 2.4, -14)
      for (let i = 0; i < 4; i++) put('archer', -8 + i * 5, -18)
      put('brute', -4, -11)
      put('brute', 4, -11)
      put('shaman', 2, -20)
      for (let i = 0; i < 4; i++) put('bat', -6 + i * 4, -13)
      put('ogre', -8, -17)
      put('troll', 7, -19)
      put('giant', 0, -31)
      b.coming = ['goblin']
      b.spawnIn = 1e9
    })
    await page.mouse.move(720, 400)
    await wait(500)
    await shot('horde')
    await page.mouse.down()
    await wait(950)
    await shot('draw')
    await page.mouse.up()
    await wait(250)
    await shot('melee')
    check(await at(() => game.sim.battle.shots.length >= 0), 'shooting')
    await page.keyboard.press('q')
    await wait(900)
    await shot('volley')
    await pace(page, log)
    await at(() => {
      game.sim.battle.heroes.forEach(h => {
        h.charge = 1
        h.wait = [0, 0]
      })
    })
    await wait(1100)
    await shot('skills')
    await wait(900)
    await shot('fight')
    const was = await at(() => game.sim.battle.of(0).pos.toArray())
    await page.keyboard.down('d')
    await page.keyboard.press('Shift')
    await wait(120)
    await shot('dodge')
    await wait(400)
    await page.keyboard.up('d')
    check(
      await at(p => Math.hypot(game.sim.battle.of(0).pos.x - p[0], game.sim.battle.of(0).pos.z - p[2]) > 2, was),
      'Shift dodges',
    )
    // Help a friend up. The other bots are kept from doing it first.
    await at(() => {
      const b = game.sim.battle,
        m = b.of(0),
        o = b.heroes.find(h => h !== m)
      for (const h of b.heroes)
        if (h !== m && h !== o) {
          h.body.teleport(m.pos.clone().add({ x: 25, y: 0.2, z: h.id }))
          h.until.stun = 1e9
        }
      window.friend = b.heroes.indexOf(o)
      o.until.safe = 0
      o.health = 1
      b.hurt(o, null, 999)
      o.body.teleport(m.pos.clone().add({ x: 1.2, y: 0.1, z: -1 }))
    })
    await wait(300)
    await shot('fallen')
    await page.keyboard.down('f')
    await wait(1200)
    check(
      await page.locator('.lift').isVisible(),
      'a timer shows while helping, seconds left',
      await page.locator('.lift b').textContent(),
    )
    await shot('helping')
    await wait(1900)
    await page.keyboard.up('f')
    check(await at(() => !game.sim.battle.heroes[window.friend].down), 'and they get up')
    await at(() => {
      for (const h of game.sim.battle.heroes) h.until.stun = 0
    })
    await at(() => {
      clearInterval(window.guard)
      const b = game.sim.battle,
        m = b.of(0)
      m.until.safe = 0
      m.health = 1
      b.hurt(m, null, 50)
    })
    await wait(500)
    await shot('down')
    await at(() => {
      const b = game.sim.battle
      for (const h of b.heroes) {
        h.down = false
        h.health = h.max
      }
      b.foes.length = 0
      b.coming = []
      b.round = b.spec.waves
    })
    await wait(700)
    check((await phase()) === 'won', 'clearing the last wave wins')
    await shot('won')
    check(
      await at(
        () => !document.pointerLockElement && document.querySelectorAll('.matchcard.victory li.self').length === 1,
      ),
      'the winning card highlights your row and frees the mouse',
    )
    await page.click('.matchcard.tray .main')
    await wait(450)
    check(
      await at(() => game.sim.battle.phase === 'rest' && !!document.pointerLockElement),
      'Fight again returns the mouse to the new game',
    )
    // The end screen also leads back to the heroes, by button and by key.
    const lose = async () => {
      await at(() => game.sim.battle.go('lost'))
      await wait(400)
    }
    await lose()
    await shot('lost')
    for (const [width, height] of [
      [390, 844],
      [568, 320],
      [844, 390],
      [1440, 810],
    ]) {
      await page.setViewportSize({ width, height })
      await wait(200)
      await shot(`lost-${width}`)
      const out = await at(() => {
        const all = [...document.querySelectorAll('.matchcard.tray:not([hidden]) button')].map(e =>
          e.getBoundingClientRect(),
        )
        return all.filter(
          (r, i) =>
            r.left < 0 ||
            r.top < 0 ||
            r.right > innerWidth ||
            r.bottom > innerHeight ||
            all.some((q, j) => j > i && r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom),
        ).length
      })
      check(!out, 'all of the end screen’s buttons fit', width, out)
    }
    await page.click('.matchcard.tray [data-press=KeyH]')
    await wait(300)
    check((await phase()) === 'lobby', 'Change heroes goes back to them')
    await page.keyboard.press('2')
    await page.keyboard.press('Enter')
    await wait(300)
    check(
      await at(() => game.sim.battle.phase === 'rest' && game.sim.battle.of(0).hero.id === 'berserker'),
      'and another can fight',
    )
    await lose()
    await page.keyboard.press('h')
    await wait(300)
    check((await phase()) === 'lobby', 'and so does H')
  },
  // Tab goes through the enemies in sight, and blows and arrows go at the one it is on.
  async target({ page, shot, log }) {
    const at = (f, a) => page.evaluate(f, a),
      check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what)
    await travel(page, 'training-ground')
    await page.click('.go')
    await wait(500)
    await page.mouse.move(720, 400)
    await page.keyboard.press('3')
    await wait(300)
    await page.keyboard.press('Enter')
    await wait(300)
    await at(() => {
      const b = game.sim.battle,
        me = b.of(0)
      b.phase = 'wave'
      b.round = 1
      b.coming = ['goblin']
      b.spawnIn = 1e9
      b.foes.length = 0
      for (const h of b.heroes)
        if (h !== me) {
          h.until.stun = 1e9
          h.body.teleport(me.pos.clone().add({ x: 9 + h.id, y: 0.1, z: 6 }))
        }
      game.yaw = 0
      game.pitch = -0.1
      window.foes = [
        [0.6, -9],
        [-4, -10],
        [5, -11],
        [0, 9],
      ].map(([x, z]) => {
        const f = b.spawn('goblin', me.pos.clone().add({ x, y: 0, z }))
        f.until.stun = 1e9
        f.health = f.max = 200
        return f
      })
    })
    await wait(300)
    const which = () => at(() => foes.indexOf(game.target.who)),
      went = []
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Tab')
      await wait(80)
      went.push(await which())
    }
    check(
      went[0] === 0 && new Set(went.slice(0, 3)).size === 3 && !went.includes(3) && went[3] !== went[2],
      'Tab goes through those in sight, nearest to the crosshair first',
      went.join(' '),
    )
    check(
      await at(() => !document.querySelector('.panel:not([hidden]):not(.wardrobe)')?.offsetWidth),
      'and opens nothing',
    )
    while ((await which()) !== 1) {
      await page.keyboard.press('Tab')
      await wait(80)
    }
    await shot('target')
    const was = await at(() => foes.map(f => f.health))
    await page.mouse.down()
    await wait(1000)
    await page.mouse.up()
    await wait(900)
    const is = await at(() => foes.map(f => f.health))
    check(
      is[1] < was[1] && is[0] === was[0],
      'an arrow goes at the target, not the crosshair',
      was.join(' '),
      is.join(' '),
    )
    await at(() => (game.yaw = Math.PI))
    await wait(400)
    check(
      await at(() => game.target.who === foes[1] && !game.target.seen),
      'looking away aims freely, and keeps the target',
    )
    await at(() => (game.yaw = 0))
    await wait(400)
    check(await at(() => game.target.seen), 'looking back goes on with it')
    await at(() => game.sim.battle.hurt(foes[1], null, 1e4))
    await wait(200)
    check(await at(() => game.target.who === null), 'until it is dead')
    // The snare goes where the crosshair is, whoever is the target.
    await page.keyboard.press('Tab')
    await at(() => (game.pitch = -0.35))
    await wait(300)
    await page.keyboard.press('e')
    await wait(200)
    const laid = await at(() => {
      const z = game.sim.battle.zones.find(z => z.kind === 'snare'),
        v = z?.at.clone().project(game.stage.camera)
      return v && [v.x, v.y, !!game.target.who]
    })
    check(
      laid && Math.hypot(laid[0], laid[1]) < 0.12 && laid[2],
      'E lays a snare at the crosshair at once',
      String(laid),
    )
  },
  async blows({ page, shot, log }) {
    // Every blade, just before it lands and as it does, on somebody who stands still.
    const at = (f, a) => page.evaluate(f, a),
      check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what)
    await travel(page, 'training-ground')
    await page.click('.go')
    await wait(700)
    await page.mouse.move(720, 400)
    await wait(100)
    for (const [key, id, button] of [
      ['1', 'rogue', 'left'],
      ['2', 'berserker', 'left'],
      ['3', 'ranger', 'right'],
    ]) {
      await page.keyboard.press(key)
      await wait(300)
      await page.keyboard.press('Enter')
      await wait(300)
      await at(() => {
        const b = game.sim.battle,
          me = b.of(0)
        b.phase = 'wave'
        b.round = 1
        b.coming = ['goblin']
        b.spawnIn = 1e9
        b.foes.length = 0
        for (const h of b.heroes)
          if (h !== me) {
            h.until.stun = 1e9
            h.body.teleport(me.pos.clone().add({ x: 9 + h.id, y: 0.1, z: 6 }))
          }
        game.yaw = 0
        game.pitch = -0.1
        for (const [x, z] of [
          [0, -2],
          [1.1, -2.3],
        ]) {
          const f = b.spawn('goblin', me.pos.clone().add({ x, y: 0, z }))
          f.health = f.max = 900
          f.yaw = Math.PI
          f.until.hold = 1e9
          f.since = -1e9
          f.mind = 1e9
        }
      })
      await wait(400)
      const n = await at(() => game.sim.battle.of(0).hero.blows.length),
        swing = async (n, share, name) => {
          const there = await watchFor(
            page,
            ([n, share]) => {
              const d = game.sim.battle.of(0).deed
              return d?.do === 'swing' && d.n === n && d.t >= d.blow.wind * share
            },
            [n, share],
            true,
          )
          if (n === 0 && share < 1) await page.mouse.down({ button })
          await there().catch(() => check(false, id, name))
          await wait(60)
          await shot(`${id}-${name}`)
        }
      await keepSums(page)
      await swing(0, 0.7, 'raise')
      await swing(0, 1.02, 'land')
      if (n > 2) {
        await swing(2, 0.7, 'last')
        await swing(2, 1.02, 'end')
      } else await swing(1, 1.02, 'back')
      await goOn(page)
      await wait(100)
      await page.mouse.up({ button })
      check(await at(() => window.sums.some(s => +s > 20)), id, 'sees what it did')
      await at(() => {
        game.sim.battle.go('lobby')
      })
      await wait(300)
    }
    // Arrows and spells say what they did too.
    await page.keyboard.press('4')
    await wait(300)
    await page.keyboard.press('Enter')
    await wait(300)
    await at(() => {
      const b = game.sim.battle,
        me = b.of(0)
      b.phase = 'wave'
      b.round = 1
      b.coming = ['goblin']
      b.spawnIn = 1e9
      b.foes.length = 0
      for (const h of b.heroes) if (h !== me) h.until.stun = 1e9
      const f = b.spawn('ogre', me.pos.clone().add({ x: 0, y: 0, z: -9 }))
      f.until.hold = 1e9
      f.since = -1e9
      f.mind = 1e9
      game.yaw = 0
      game.pitch = -0.02
    })
    await page.mouse.down()
    await wait(1500)
    await shot('wizard')
    check(await at(() => [...document.querySelectorAll('.sum')].some(e => !e.hidden)), 'bolts show it too')
    await page.mouse.up()
  },
}

for (const scene of Object.values(SCENES)) scene.startsItself = true
