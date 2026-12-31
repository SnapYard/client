// Cars: driving, the seat, standing on the roof, and channels.
import { begin, wait } from './help.mjs'
import { deliver } from './windhover.mjs'

export const SCENES = {
  async drive({ page, shot, log }) {
    await begin(page)
    await page.waitForFunction(() => game.playing && document.body.classList.contains('live'))
    // All in one go: the message is up for under three seconds, and where there is no graphics card it is gone before the next picture.
    const [id, clear] = await page.evaluate(async () => {
      const s = [...game.sim.build.parts.values()].find(p => p.def.seat)
      game.sim.build.release(s.links[0])
      // The keys beside it change too, now that there is no jack.
      for (let i = 0; i < 11; i++) game.frame(1 / 60)
      await null
      const note = document.querySelector('.toast')
      const r = note.getBoundingClientRect()
      return [
        s.id,
        document.body.classList.contains('live') &&
          note.textContent === 'It’s off the jack' &&
          note.offsetWidth > 0 &&
          +getComputedStyle(note).opacity > 0 &&
          ['.prompts', '.bar', '.tools'].every(q => {
            const b = document.querySelector(q).getBoundingClientRect()
            return !b.width || r.right <= b.left || b.right <= r.left || r.bottom <= b.top || b.bottom <= r.top
          }),
      ]
    })
    log(clear ? 'ok' : 'WRONG', 'the jack message clears the HUD')
    await shot('drop')
    await wait(1500)
    await shot('landed')
    await page.evaluate(id => {
      game.driver.enter(game.sim.build.parts.get(id))
      game.input.keys.add('KeyW')
    }, id)
    // Measured from the seat a moment after setting off: the figure is not in it at once.
    let fastest = 0,
      from = null
    for (let i = 0; i < 4; i++) {
      await wait(1400)
      await page.evaluate(i => {
        game.input.keys.delete('KeyD')
        game.input.keys.delete('KeyA')
        if (i === 0) game.input.keys.add('KeyA')
      }, i)
      await shot('run' + i)
      const [kmh, at] = await page.evaluate(() => [game.driver.machine?.speed * 3.6, game.sim.character.pos.toArray()])
      fastest = Math.max(fastest, kmh || 0)
      log(`${(kmh || 0).toFixed(0)} km/h ${at.map(v => v.toFixed(1))}`)
      from ??= at
      if (i === 3) {
        const far = Math.hypot(at[0] - from[0], at[2] - from[2])
        log(
          far > 8 && fastest > 10 ? 'ok' : 'WRONG',
          `the car drives off: ${far.toFixed(1)} m, ${fastest.toFixed(0)} km/h at best`,
        )
      }
    }
  },
  async roof({ page, shot, log }) {
    await page.click('.go')
    await wait(400)
    await page.evaluate(() => {
      const b = game.sim.build,
        s = [...b.parts.values()].find(p => p.def.seat)
      b.release(s.links[0])
      window.bangs = 0
      b.listeners.push(e => {
        if (e.type === 'impact') bangs++
      })
    })
    await wait(1800)
    await page.evaluate(() => {
      const b = game.sim.build,
        p = [...b.parts.values()].find(p => p.def.id === 'plate-2x4'),
        at = b.worldPose(p.links[0]).pos
      at.y += 0.25
      game.sim.character.teleport(at)
    })
    await wait(800)
    const n = await page.evaluate(() => {
      window.bangs = 0
      return game.sim.character.pos.y
    })
    await wait(3000)
    const r = await page.evaluate(() => ({
      bangs,
      y: +game.sim.character.pos.y.toFixed(3),
      grounded: game.sim.character.grounded,
    }))
    log(r.bangs || !r.grounded || Math.abs(r.y - n) > 0.05 ? 'WRONG' : 'ok', 'quiet on the roof', JSON.stringify(r))
    await shot('1')
  },
  async seat({ page, shot }) {
    await page.click('.go')
    await wait(400)
    await page.evaluate(() => {
      const s = [...game.sim.build.parts.values()].find(p => p.def.seat)
      game.driver.enter(s)
      window.seat = s
    })
    await wait(900)
    const from = async (name, x, y, z, steer) => {
      await page.evaluate(
        ([x, y, z, steer]) => {
          const p = game.sim.build.worldPose(seat.links[0]).pos
          game.fly = p.clone()
          game.fly.x += x
          game.fly.y += y
          game.fly.z += z
          const d = p.clone()
          d.y += 0.75
          d.z -= 0.35
          d.sub(game.fly)
          game.yaw = Math.atan2(-d.x, -d.z)
          game.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z))
          game.view.looked = 1e9
          game.input.keys.clear()
          if (steer) game.input.keys.add(steer)
        },
        [x, y, z, steer],
      )
      await wait(900)
      await shot(name)
    }
    await from('side', 1.5, 1.3, -0.5)
    await page.evaluate(() => {
      const b = game.sim.build
      b.remove([...b.parts.values()].find(p => p.def.id === 'rally-screen'))
    })
    await from('front', 0.35, 1.35, -1.5)
    await from('left', 0.35, 1.35, -1.5, 'KeyA')
    await from('right', 0.35, 1.35, -1.5, 'KeyD')
  },
  // Esc and a reload while driving: the menu says Keep building, and we are still in our seat.
  async reseat({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      state = () =>
        page.evaluate(() => {
          const b = game.sim.build,
            seat = game.driver.machine?.seat
          return {
            seat: seat?.id,
            sitting: !!seat && game.sim.character.seat === seat,
            pieces: b.parts.size,
            joined: seat && b.mechanism(seat.links[0]).size,
            at: seat && b.worldPose(seat.links[0]).pos.toArray(),
          }
        }),
      again = async () => {
        await page.reload()
        await page.waitForFunction(() => window.game && !document.querySelector('.go').disabled)
      }
    await page.click('.go')
    for (const n of [0, 1]) {
      await page.evaluate(n => {
        const b = game.sim.build,
          s = [...b.parts.values()].filter(p => p.def.seat)[n]
        game.driver.leave()
        if (b.jacksOf(s.links[0]).length) b.release(s.links[0])
        game.driver.enter(s)
      }, n)
      await wait(1500)
      const was = await state()
      for (const old of [false, true]) {
        await page.keyboard.press('Escape')
        await wait(200)
        // Saves from before the seat was kept say only where we were. Leaving the page saves once more, so change what is read.
        if (old)
          await page.addInitScript(() => {
            const s = JSON.parse(localStorage.getItem('snapyard-3') ?? '{}')
            delete s.places[s.world].seat
            localStorage.setItem('snapyard-3', JSON.stringify(s))
          })
        await again()
        const label = await page.textContent('.go')
        await page.click('.go')
        await wait(1500)
        // Sideways only: the flyer may still be floating down.
        const now = await state(),
          moved = now.at ? Math.hypot(now.at[0] - was.at[0], now.at[2] - was.at[2]) : 99
        say(
          label === 'Start' &&
            now.sitting &&
            now.seat === was.seat &&
            now.pieces === was.pieces &&
            now.joined === was.joined &&
            moved < 0.1,
          `vehicle ${n + 1}: in the seat, nothing lost, not moved${old ? ', from an older save' : ''}`,
          [was, now, +moved.toFixed(3)],
        )
        await shot(`${n}${old ? 'old' : ''}`)
      }
    }
  },
  async shared({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      hold = async (k, ms) => {
        await page.keyboard.down(k)
        await wait(ms)
        await page.keyboard.up(k)
      }
    await page.click('.go')
    await wait(300)
    await page.evaluate(() => {
      const b = game.sim.build,
        prop = [...b.parts.values()].find(p => p.def.prop),
        seat = (window.seat = [...b.mechanism(prop.links[0])].find(l => l.part.def.seat).part)
      b.setChannel(prop, 2)
      b.release(seat.links[0])
      game.driver.enter(seat)
    })
    await wait(3500)
    const now = () =>
        page.evaluate(() => {
          const m = game.driver.machine,
            p = game.sim.build.worldPose(seat.links[0]).pos
          return {
            up: m.balloons.filter(b => b.def.id === 'antigravity' && b.up).length === 2,
            y: +p.y.toFixed(1),
            z: +p.z.toFixed(1),
            aloft: m.aloft,
          }
        }),
      hint = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('.prompts span')].map(s => s.textContent).find(t => /^(W \/ )?2/.test(t)),
        )
    const all = () => page.evaluate(() => document.querySelector('.prompts').textContent),
      z0 = (await now()).z
    say(/JFlight keys/.test(await all()), 'J is offered on the ground', await all())
    await page.keyboard.press('j')
    await hold('w', 900)
    say(
      (await page.evaluate(
        () =>
          !document.querySelector('.flykeys').hidden &&
          document.querySelector('.flykeys [aria-current=true]')?.textContent[0] === 'W',
      )) && Math.abs((await now()).z - z0) < 0.2,
      'choosing W there does not drive off',
      [z0, (await now()).z],
    )
    await shot('ground')
    await page.keyboard.press('j')
    await wait(100)
    // W is beside it from the start: the landing cores are on, and W runs the propeller.
    say(/^W \/ 2Tap: Antigravity \(off\)\. Hold: Propeller/.test(await hint()), 'the hint tells both', await hint())
    await hold('2', 80)
    await wait(3500)
    const a = await now()
    say(a.up && a.aloft, 'a tap takes off', a)
    await hold('2', 2000)
    const b = await now()
    say(b.up && a.z - b.z > 6 && b.y > a.y, 'a hold flies ahead and the cores stay powered', b)
    await shot('air')
    await page.keyboard.press('j')
    await wait(150)
    const w = await page.evaluate(() => document.querySelector('.flykeys').textContent)
    say(/W2Forward \(automatic\)/.test(w), 'W flies on it too', w)
    await page.keyboard.press('j')
    await hold('w', 1200)
    const c = await now()
    say(c.up && b.z - c.z > 3, 'and W leaves them powered', c)
    await hold('2', 80)
    await wait(300)
    say(!(await now()).up, 'a tap switches them off')
    // W on several channels at once: a number joins the one it has.
    for (const k of ['j', 'w', '5', '6']) {
      await page.keyboard.press(k)
      await wait(120)
    }
    await shot('keys')
    const keys = () => page.evaluate(() => JSON.stringify(seat.keys))
    say((await keys()) === '{"w":[2,5,6]}', 'W takes 5 and 6 beside its own 2', [
      await keys(),
      await page.evaluate(() => document.querySelector('.flykeys').textContent),
    ])
    await page.keyboard.press('5')
    await page.keyboard.press('w')
    await page.keyboard.press('a')
    await page.keyboard.press('6')
    say((await keys()) === '{"w":[2,6],"a":[5,6]}', '5 again takes it off, then A takes 6 as well', await keys())
    await page.keyboard.press('0')
    await page.keyboard.press('j')
    say((await keys()) === '{"w":[2,6]}', '0 makes A automatic', await keys())
  },
  /** A flying seat: one row at rest and in the air, with W, A, S and D beside their channels, and J adds a channel to a key. */
  async flightKeys({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      hold = async (k, ms) => {
        await page.keyboard.down(k)
        await wait(ms)
        await page.keyboard.up(k)
      },
      row = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('.prompts span')].map(
            s => `${s.firstChild.textContent} ${s.lastChild.textContent}`,
          ),
        ),
      told = () => page.evaluate(() => document.querySelector('.toast')?.textContent ?? ''),
      craft = () =>
        page.evaluate(() => {
          const m = game.driver.machine,
            body = m.frameLink.group.body,
            v = body.linvel()
          return {
            aloft: m.aloft,
            asleep: body.isSleeping(),
            kmh: Math.round(Math.hypot(v.x, v.z) * 3.6),
            y: +body.translation().y.toFixed(1),
          }
        }),
      menu = () => page.evaluate(() => document.querySelector('.flykeys').innerText.replace(/\s+/g, ' ')),
      keys = () => page.evaluate(() => JSON.stringify(game.driver.machine.seat.keys ?? {})),
      tap = async (...all) => {
        for (const k of all) {
          await page.keyboard.press(k)
          await wait(120)
        }
      },
      // Stops it in the air without setting it down, so that two runs begin alike.
      halt = () =>
        page.evaluate(() => {
          for (const { body } of game.driver.machine.groups) {
            body.setLinvel({ x: 0, y: body.linvel().y, z: 0 }, true)
            body.setAngvel({ x: 0, y: 0, z: 0 }, true)
          }
        }),
      lines = async () => {
        await page.setViewportSize({ width: 1280, height: 720 })
        await wait(200)
        const n = await page.evaluate(
          () => new Set([...document.querySelectorAll('.prompts span')].map(s => s.offsetTop)).size,
        )
        await page.setViewportSize({ width: 1440, height: 810 })
        return n
      }
    await page.click('.go')
    await wait(300)
    // A builder has a piece in hand from the first moment and puts it away to get in: nothing about sailing is said then.
    // The players of a scene have been told of it already (`settled` in play.mjs), and this one has not.
    await page.evaluate(() => (game.voyage.setOut.told = false))
    await page.keyboard.press('1')
    await wait(2600)
    await page.keyboard.press('Escape')
    await wait(900)
    const from = await page.evaluate(() => Math.round(Math.hypot(game.sim.character.pos.x, game.sim.character.pos.z)))
    say(!/Sail to/.test(await told()), 'with the piece put away at the start, nothing is said about sailing', [
      await told(),
      from,
    ])
    await page.evaluate(() => {
      const b = game.sim.build,
        prop = [...b.parts.values()].find(p => p.def.prop),
        seat = [...b.mechanism(prop.links[0])].find(l => l.part.def.seat).part
      b.release(seat.links[0])
      game.driver.enter(seat)
    })
    await wait(4500)
    say(!/Sail to/.test(await told()), 'nor in the seat of the plane', await told())
    const REST = [
      ...['W / 1 Propeller', 'A / 5 Turn left', 'D / 6 Turn right', '2 Take off', '3 Rocket', '4 Soft landing (on)'],
      ...['Space Descend', 'F Get out', 'R Flip upright', 'J Flight keys'],
    ]
    let c = await craft()
    say(!c.aloft && c.kmh === 0 && (await row()).join() === REST.join(), 'at rest the row has the letters', [
      c,
      await row(),
    ])
    await shot('rest')
    say((await lines()) <= 2, 'at 1280 px it takes two lines, as it did')
    // In the window a number joins what W works: here both pairs of wing jets, which cancel one another.
    await tap('j', 'w', '5', '6')
    say(
      (await keys()) === '{"w":[1,5,6]}' && /^Flight keys W 1 \+ 5 \+ 6 Forward A /.test(await menu()),
      'J, W, 5 and 6 leave W its automatic 1',
      [await keys(), await menu()],
    )
    await shot('window')
    await tap('j')
    const low = (await craft()).y
    await page.keyboard.press('2')
    await page.waitForFunction(y => game.driver.machine.aloft && game.sim.character.pos.y > y + 3, low)
    await halt()
    await hold('w', 1500)
    const added = (await craft()).kmh
    await shot('air')
    await tap('j', 'w', '5', '6')
    say(
      (await keys()) === '{}' && /W 1 Forward \(automatic\)/.test(await menu()),
      'taking them off again leaves W automatic',
      [await keys(), await menu()],
    )
    await tap('j')
    say((await row()).join() === REST.join().replace('2 Take off', '2 Land'), 'in the air it is the same row', [
      await row(),
    ])
    await halt()
    await hold('w', 1500)
    const plain = (await craft()).kmh
    say(plain > 20 && added > plain * 0.9, 'with them on W it flew ahead as fast as without', { added, plain })
    await tap('j', 'w', '3')
    const both = await keys()
    await tap('0', 'j')
    say(both === '{"w":[1,3]}' && (await keys()) === '{}', '0 makes W automatic again', [both, await keys()])
    // The Windhover stands on skids with its landing stones on: W works there at once, so the row says so.
    await page.evaluate(() => game.driver.leave())
    const put = await deliver(page, [-85, 4, 4], 12)
    await wait(2500)
    await page.evaluate(() => game.driver.enter(window.seat))
    await wait(1500)
    // She comes down on her landing stones in her own time, and that takes longer on a busy machine.
    for (let n = 0; n < 40 && (c = await craft()).aloft; n++) await wait(250)
    say(
      !c.aloft &&
        c.kmh === 0 &&
        (await row()).join() ===
          [
            ...['W / 1 Rockets', 'A / 5 Turn left', 'S / 3 Braking rockets', 'D / 6 Turn right', '2 Take off'],
            ...['4 Soft landing (on)', 'Space Descend', 'F Get out', 'R Flip upright', 'J Flight keys'],
          ].join(),
      'the Windhover at rest has the letters too',
      [put, c, await row()],
    )
    await shot('windhover')
    say((await lines()) <= 2, 'in two lines at 1280 px, as before')
    await hold('w', 1000)
    c = await craft()
    say(c.kmh > 20, 'and W moves her at once', c)
  },
}
