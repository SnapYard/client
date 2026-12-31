// Everything the figure can wear.
import { wait } from './help.mjs'

export const SCENES = {
  async wardrobe({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, s),
      tab = async n => {
        await page.click(`.wardrobe .tabs button:text-is("${n}")`)
        await drawn()
      },
      // The pictures of the clothes are drawn a few at a time.
      drawn = async () => {
        await page.evaluate(() => {
          window.drawn = { n: -1, since: 0 }
        })
        await page.waitForFunction(() => {
          const n = document.querySelectorAll('.racks canvas').length,
            now = performance.now()
          if (n !== window.drawn.n) window.drawn = { n, since: now }
          return n && now - window.drawn.since > 250
        })
      }
    await page.click('.dress')
    await drawn()
    await shot('outfits')
    for (const n of ['Head', 'Hair', 'Face', 'Clothes', 'Armor', 'Back', 'Hands']) {
      await tab(n)
      await shot(n.toLowerCase())
      if (
        await page.evaluate(() => {
          const r = document.querySelector('.racks')
          const more = r.scrollHeight > r.clientHeight + 80
          r.scrollTop = 1e6
          return more
        })
      ) {
        await drawn()
        await shot(n.toLowerCase() + '2')
      }
    }
    await page.keyboard.press('Escape')
    await wait(400)
    say(
      await page.evaluate(() => !document.querySelector('.sheet').hidden && !game.playing),
      'Esc goes back to the menu',
    )
  },
  async fitting({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
    await page.click('.go')
    await page.waitForFunction(() => game.playing && game.sim.character.grounded)
    await page.keyboard.down('w')
    await page.waitForFunction(() => Math.hypot(game.sim.character.vel.x, game.sim.character.vel.z) > 3)
    // The menu stops the world with its velocity intact. The fitting room has its own pose.
    const velocity = await page.evaluate(() => {
      game.pause()
      return game.sim.character.vel.toArray()
    })
    await page.keyboard.up('w')
    await page.click('.pause-actions .wear')
    await page.click('.turn-figure button:first-child')
    await wait(750)
    const inspect = () =>
      page.evaluate(() => {
        const f = game.figure
        const up = f.root.position.clone().set(0, 1, 0).transformDirection(f.body.matrixWorld)
        return {
          lean: Math.abs(1 - up.y),
          legs: [f.bone.legL.rotation.x, f.bone.legR.rotation.x],
          vel: game.sim.character.vel.toArray(),
          pitch: game.stage.camera.getWorldDirection(up).y,
        }
      })
    const first = await inspect()
    await shot('paused')
    await wait(320)
    const next = await inspect()
    say(
      [first, next].every(s => s.lean < 1e-7 && s.legs.every(x => Math.abs(x) < 1e-7)),
      'the figure stands upright with level feet even after pausing mid-stride',
      next,
    )
    say(Math.abs(next.pitch) < 0.0001, 'the fitting room camera is level')
    say(
      next.vel.every((v, i) => v === velocity[i]),
      'the preview leaves the paused velocity alone',
    )
    await page.click('.wardrobe .close')
    await page.click('.pause-actions .resume')
    await page.keyboard.down('w')
    await page.waitForFunction(
      () => game.playing && Math.abs(game.figure.bone.legL.rotation.x) > 0.1 && game.figure.body.rotation.x < -0.03,
      null,
      { timeout: 5000 },
    )
    await page.keyboard.up('w')
    say(true, 'walking and its forward lean return in play')
  },
  async outfits({ page, shot, log }) {
    await page.click('.dress')
    await wait(700)
    const names = await page.evaluate(() =>
      [
        ...[...document.querySelectorAll('.racks h3')]
          .find(h => h.textContent === 'Ready to wear')
          .nextSibling.querySelectorAll('.tile span'),
      ].map(e => e.textContent),
    )
    for (let i = 0; i < names.length; i++) {
      await page.click(`.tile:has(span:text-is("${names[i]}"))`)
      await wait(650)
      await shot(String(i).padStart(2, '0'))
    }
    log(names.join(', '))
  },
  async dressed({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      pick = n => page.click(`.racks .tile:has(span:text-is("${n}"))`),
      look = () => page.evaluate(() => JSON.parse(JSON.stringify(game.figure.look)))
    await page.click('.go')
    await wait(900)
    await page.keyboard.press('o')
    await wait(900)
    say(
      await page.evaluate(
        () => game.playing && !document.querySelector('.wardrobe').hidden && !document.pointerLockElement,
      ),
      'O opens it and frees the mouse',
    )
    await pick('Knight')
    await wait(300)
    say((await look()).head[0] === 'knight', 'an outfit goes on')
    await page.click('.wardrobe .tabs button:text-is("Back")')
    await wait(300)
    await pick('Royal Cloak')
    await page.click('.dyes button[title="Purple"]')
    const l = await look()
    say(l.back.join() === 'royal,purple,gold', 'a cape in a chosen color', l.back)
    await page.click('.wardrobe button:text-is("Undo")')
    say((await look()).back[1] === 'maroon', 'undo')
    const spin = await page.evaluate(() => game.dressing.mirror.turn)
    await page.mouse.move(1100, 400)
    await page.mouse.down()
    await page.mouse.move(1200, 400, { steps: 5 })
    await page.mouse.up()
    say(await page.evaluate(s => Math.abs(game.dressing.mirror.turn - s) > 0.3, spin), 'dragging turns the figure')
    await wait(700)
    await shot('royal')
    await page.click('.wardrobe .tabs button:text-is("Outfits")')
    await page.click('.add')
    await wait(500)
    say(await page.evaluate(() => document.querySelectorAll('.own').length === 1), 'saved an outfit')
    await shot('saved')
    await page.keyboard.press('o')
    await wait(500)
    say(
      await page.evaluate(
        () => game.playing && document.querySelector('.wardrobe').hidden && !!document.pointerLockElement,
      ),
      'O goes back to playing',
    )
    await page.evaluate(() => {
      game.setBuilding(false)
      game.yaw = 0.62
    })
    await page.keyboard.down('ShiftLeft')
    await page.keyboard.down('KeyA')
    await wait(900)
    await shot('running')
    await page.keyboard.up('KeyA')
    await page.keyboard.up('ShiftLeft')
    await page.evaluate(() => {
      const s = [...game.sim.build.parts.values()].find(p => p.def.seat)
      game.sim.build.release(s.links[0])
      game.driver.enter(s)
    })
    await wait(900)
    await shot('seated')
    await page.keyboard.down('KeyW')
    await wait(2600)
    await shot('driving')
    await page.keyboard.up('KeyW')
    await page.keyboard.press('o')
    say(await page.evaluate(() => document.querySelector('.wardrobe').hidden), 'not while driving')
    await page.evaluate(() => game.save())
    await page.reload()
    await page.waitForFunction(() => window.game && !document.querySelector('.go').disabled)
    say((await look()).back[0] === 'royal', 'still dressed after a reload')
  },
  async heavy({ page, log }) {
    await page.click('.go')
    await wait(500)
    const r = await page.evaluate(async () => {
      const out = {},
        l = JSON.parse(JSON.stringify(game.figure.look))
      l.head = ['samurai', 'gold', 'red']
      l.hair = ['braids', 'jet', 'red']
      l.beard = ['long', 'jet', 'red']
      l.chest = ['scale', 'steel', 'gold']
      l.shoulders = ['fur', 'brown', 'tan']
      l.legs = ['robe', 'red', 'gold']
      l.arms = ['gauntlets', 'steel', 'gold']
      l.held = ['shield', 'steel', 'gold']
      l.back = ['royal', 'red', 'gold']
      for (const [name, look] of [
        ['builder', null],
        ['heaviest', l],
      ]) {
        const t0 = performance.now()
        if (look) game.figure.wear(look)
        const wear = performance.now() - t0
        let cpu = 0
        const u = game.figure.update,
          a = []
        game.figure.update = function (...x) {
          const t = performance.now()
          u.apply(this, x)
          cpu += performance.now() - t
        }
        for (let i = 0; i < 30; i++) await new Promise(requestAnimationFrame)
        cpu = 0
        let p = performance.now()
        for (let i = 0; i < 120; i++) {
          await new Promise(requestAnimationFrame)
          const n = performance.now()
          a.push(n - p)
          p = n
        }
        a.sort((x, y) => x - y)
        delete game.figure.update
        out[name] = {
          wearMs: +wear.toFixed(1),
          figureMs: +(cpu / 120).toFixed(2),
          median: +a[60].toFixed(1),
          p95: +a[114].toFixed(1),
          calls: game.stage.renderer.info.render.calls,
          triangles: game.stage.renderer.info.render.triangles,
        }
      }
      return out
    })
    for (const k in r) log(k, JSON.stringify(r[k]))
  },
  async suits({ page, shot, log }) {
    await page.evaluate(() => game.dressing.dress(true))
    await wait(700)
    const names = await page.evaluate(() =>
      [
        ...[...document.querySelectorAll('.racks h3')]
          .find(h => h.textContent === 'For the desert')
          .nextSibling.querySelectorAll('.tile span'),
      ].map(e => e.textContent),
    )
    for (const [i, n] of names.entries()) {
      await page.click(`.tile:has(span:text-is("${n}"))`)
      await wait(650)
      await shot(String(i))
    }
    log(names.join(', '))
  },
}
