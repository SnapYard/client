// The siege: the building before it, the battle, and the round after.
import { travel, wait } from './help.mjs'

export const SCENES = {
  // Two players with nothing in common but the relay, 60 ms away from each of them, on a line that breaks.
  async siege({ page, shot, log }) {
    await travel(page, 'siege-isles')
    const check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what),
      phase = () => page.evaluate(() => game.sim.match.phase),
      skip = s =>
        page.evaluate(s => {
          for (let i = 0; i < s * 120; i++) game.sim.step()
        }, s)
    await shot('menu')
    await page.click('.go')
    await wait(500)
    await page.mouse.move(720, 400)
    await wait(300)
    await shot('lobby')
    await page.keyboard.press('e')
    check((await page.evaluate(() => game.sim.match.level)) === 'hard', 'the bots can be made harder')
    await page.keyboard.press('q')
    await page.keyboard.press('Enter')
    await wait(500)
    check((await phase()) === 'build', 'Enter starts the building')
    await shot('build')
    await page.keyboard.press('Tab')
    await wait(700)
    await shot('shop')
    await page.fill('.find input', 'thruster')
    await wait(200)
    check((await page.locator('.part').count()) === 0, 'only plain pieces are for sale')
    await page.fill('.find input', '2x4')
    await wait(200)
    await page.keyboard.press('Enter')
    await wait(300)
    // Two courses around the frog, by hand: point at the ground, click, and see the coins go down.
    const spend = () => page.evaluate(() => game.sim.match.spent(game.sim.match.places[0]))
    await page.keyboard.press('1')
    if (await page.evaluate(() => !game.toolbox.held)) await page.keyboard.press('1')
    await page.evaluate(() => {
      game.pitch = -0.62
    })
    await wait(300)
    await shot('place')
    await page.mouse.down()
    await wait(80)
    await page.mouse.up()
    await wait(200)
    check((await spend()) === 8, 'a 2x4 brick costs 8 coins, spent', await spend())
    // How many sounds begin when each player builds, and when something breaks.
    const heard = await page.evaluate(() => {
      const { build, match } = game.sim,
        part = [...build.parts.values()][0],
        pos = game.eye.clone(),
        kinds = [AudioBufferSourceNode.prototype, OscillatorNode.prototype],
        was = kinds.map(k => k.start)
      let n = 0
      kinds.forEach((k, i) => {
        k.start = function (...a) {
          n++
          return was[i].apply(this, a)
        }
      })
      const count = e => {
          n = 0
          build.tell(e)
          return n
        },
        built = by => [
          ...['place', 'remove'].map(type => count({ type, part, pos, by })),
          count({ type: 'stamp', parts: [], by }),
          count({ type: 'move', from: new Map(), by }),
        ]
      const [me, other] = match.places.map(p => p.id),
        out = { mine: built(me), theirs: built(other), broken: count({ type: 'break', part, pos, by: other }) }
      kinds.forEach((k, i) => {
        k.start = was[i]
      })
      return out
    })
    check(
      heard.mine.every(n => n > 0),
      'you hear yourself build',
      JSON.stringify(heard),
    )
    check(heard.theirs.every(n => n === 0) && heard.broken > 0, 'and of the others only what breaks')
    await page.evaluate(() => {
      const m = game.sim.match,
        p = m.places[0],
        put = (id, x, y, z, h, c) =>
          m.act(
            { id: 0, pos: p.at, seat: null },
            {
              do: 'place',
              def: id,
              color: c,
              pos: [p.at.x + x * 0.35, p.at.y + y * 0.14, p.at.z + z * 0.35],
              quat: [0, Math.sin((h * Math.PI) / 4), 0, Math.cos((h * Math.PI) / 4)],
              group: 0,
              clip: null,
            },
          )
      for (let c = 0; c < 4; c++) {
        for (const x of [-4, 0, 4]) for (const z of [-5, 5]) put('brick-2x4', x, c * 3, z, 0, 0)
        for (const z of [-2, 2]) for (const x of [-5, 5]) put('brick-2x4', x, c * 3, z, 1, 11)
      }
      put('plate-6x12', 0, 12, -3, 0, 12)
      put('plate-6x12', 0, 12, 3, 0, 12)
    })
    await skip(12)
    await page.evaluate(() => {
      game.fly = game.eye.clone().set(9, 9, 46)
      game.yaw = 0.25
      game.pitch = -0.25
    })
    await wait(600)
    await shot('forts')
    await page.evaluate(() => {
      game.fly = null
    })
    // The bots hold their fire, or a lucky shot could put us out before we have tried ours.
    await page.evaluate(() => {
      window.hush = setInterval(
        () =>
          game.sim.match.rules.guns?.slice(1).forEach(g => {
            g.wait = Math.max(g.wait, 3)
          }),
        10,
      )
      const s = game.sim,
        step = s.step.bind(s)
      s.step = () => {
        if (window.hush)
          s.match.rules.guns?.slice(1).forEach(g => {
            g.wait = Math.max(g.wait, 3)
          })
        step()
      }
    })
    await page.keyboard.press('Enter')
    await skip(14)
    await wait(400)
    check((await phase()) === 'play', 'the battle starts early when everyone is ready')
    await wait(600)
    await skip(2.6)
    await wait(200)
    await shot('aim')
    await page.mouse.down()
    await wait(800)
    await shot('draw')
    await page.mouse.up()
    await wait(120)
    check(await page.evaluate(() => game.sim.match.rules.shots.some(s => s.by.n === 0)), 'letting go fires')
    await wait(500)
    await shot('fire')
    await wait(1400)
    await shot('hit')
    // The bots go on shooting, and being knocked out part way would spoil the checks of the controls.
    await page.evaluate(() => {
      const { rules } = game.sim.match
      window.guard = setInterval(() => {
        rules.health[0] = 100
      }, 20)
    })
    // A tap must never let one go: it draws, and the next click fires. Nor may a press made while it is still loading be lost.
    const mine = () => page.evaluate(() => game.sim.match.rules.guns[0].fired),
      drawn = () => page.evaluate(() => game.matching.drawn)
    const loaded = () =>
        page.evaluate(() => {
          const g = game.sim.match.rules.guns[0]
          g.wait = 0
        }),
      before = await mine()
    await loaded()
    await page.mouse.down()
    await page.mouse.up()
    await wait(700)
    check((await mine()) === before && (await drawn()) > 0.2, 'a tap draws without firing', await drawn())
    await page.mouse.click(720, 400, { button: 'right' })
    await wait(60)
    check((await drawn()) === null && (await mine()) === before, 'right click lets it down')
    await page.mouse.down()
    await wait(60)
    await page.mouse.up()
    await wait(500)
    await page.mouse.click(720, 400)
    await wait(80)
    check((await mine()) > before, 'the next click fires')
    await page.evaluate(() => {
      game.sim.match.rules.guns[0].wait = 0.6
    })
    await page.mouse.down()
    await page.waitForFunction(() => game.matching.drawn > 0.2, null, { timeout: 6000 }).catch(() => {})
    check((await drawn()) > 0.2, 'holding while it loads starts the draw', await drawn())
    const last = await mine()
    await page.mouse.up()
    await wait(80)
    check((await mine()) > last, 'and letting go fires')
    await page.evaluate(() => {
      clearInterval(window.hush)
      window.hush = 0
    })
    await loaded()
    const space = await mine()
    await page.keyboard.down('Space')
    await wait(700)
    await page.keyboard.up('Space')
    await wait(80)
    check((await mine()) > space, 'Space works too')
    await page.evaluate(() => clearInterval(window.guard))
    await skip(30)
    await wait(400)
    await shot('battle')
    await page.evaluate(() => {
      game.sim.match.rules.health[0] = 0
    })
    await wait(700)
    check(await page.evaluate(() => !!game.fly), 'losing your frog leaves you watching')
    await page.evaluate(() => {
      game.fly.set(4, 15, 44)
      game.yaw = 0.05
      game.pitch = -0.3
    })
    await wait(500)
    await shot('watch')
    await page.evaluate(() => {
      const s = game.sim
      for (let i = 0; i < 260 * 120 && s.match.phase === 'play'; i++) s.step()
    })
    await wait(500)
    check((await phase()) === 'over', 'the round ends')
    await shot('over')
    check(
      await page.evaluate(
        () => !document.pointerLockElement && document.querySelectorAll('.matchcard.tray li.self').length === 1,
      ),
      'the player can see their place and use the mouse after a round',
    )
    await page.click('.matchcard.tray .main')
    await wait(500)
    check(
      (await phase()) === 'build' && (await spend()) > 300,
      'the next round puts your fort back up, worth',
      await spend(),
    )
    await shot('again')
    await page.keyboard.press('u')
    await wait(200)
    check((await spend()) === 0, 'and it can all be taken down')
    await page.evaluate(() => game.pause())
    await wait(400)
    await shot('paused')
    const middles = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.pause-actions button')]
          .map(b => b.getBoundingClientRect())
          .filter(b => b.width)
          .map(b => b.y + b.height / 2),
      )
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [1440, 810],
    ]) {
      await page.setViewportSize({ width, height })
      await wait(200)
      const at = await middles()
      check(at.length > 2 && Math.max(...at) - Math.min(...at) < 1, 'the pause buttons line up', width, at)
    }
    await page.click('.stop')
    await page.waitForSelector('.siege-setup .main:visible', { timeout: 3000 })
    check(
      (await phase()) === 'lobby' &&
        !(await page.isVisible('.menu-pages')) &&
        (await page.innerText('.siege-setup .seat.on b')) === 'You' &&
        (await page.locator('.siege-setup .seat:not(.on)').filter({ hasText: 'Bot' }).count()) === 3 &&
        (await page.isVisible('.siege-setup button:has-text("Make public")')) &&
        (await page.isVisible('.siege-setup button:has-text("Copy invite link")')),
      'End match shows You, three bots and sharing controls without another click',
    )
    await wait(300)
    await shot('ended')
  },
}

SCENES.siege.startsItself = true
