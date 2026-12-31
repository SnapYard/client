// Siege with fingers: the plot, the catapult and watching.
import { wait } from './help.mjs'
import { WIDE, phone } from './phone-help.mjs'

export const SCENES = {
  // The siege: building with coins, and the catapult.
  async 'phone-siege'({ page, log }) {
    const { p, finger, press, shot, say, both, sizes, done } = await phone(page, log, 'siege-isles')
    await p.tap('.go')
    await wait(500)
    await both('siege', 'before the siege')
    await p.tap('.lobby-back')
    say(
      (await p.isVisible('.island-rail')) && !(await p.isVisible('.menu-pages')),
      'the arrow goes straight back to the islands',
    )
    await p.tap('.go')
    await p.waitForSelector('.siege-setup:visible')
    await p.tap('.matchcard .acts .main')
    await p.waitForFunction(() => game.sim.match.phase === 'build', null, { timeout: 9000 })
    // The plot has the screen: a touch puts a piece there, and nothing you do turns the view.
    await wait(700)
    await both('fort', 'building a fort')
    const spent = () => p.evaluate(() => game.sim.match.spent(game.matching.me)),
      mine = () =>
        p.evaluate(() =>
          [...game.sim.build.parts.values()]
            .filter(x => x.by === game.matching.me.id && !x.def.game)
            .map(x => {
              const w = game.sim.build.worldPose(x.links[0]).pos,
                v = w.clone().project(game.stage.camera)
              return {
                x: ((v.x + 1) / 2) * innerWidth,
                y: ((1 - v.y) / 2) * innerHeight,
                up: w.y - game.matching.me.at.y,
              }
            }),
        ),
      plot = () => p.evaluate(() => document.querySelector('.board .plot').getBoundingClientRect().toJSON()),
      side = async n => {
        await press(`.sides button:nth-child(${n})`)
        await wait(250)
      }
    const r = await plot()
    const mx = r.x + r.width / 2,
      my = r.y + r.height / 2
    await finger.tap(mx + 70, my + 60)
    await wait(250)
    let all = await mine()
    say(
      all.length === 1 && Math.hypot(all[0].x - mx - 70, all[0].y - my - 60) < 16,
      'a tap puts the piece right there',
      all,
    )
    const view = await p.evaluate(() => [game.yaw, game.pitch])
    await finger.down(1, mx - 90, my + 100)
    await finger.to(1, mx - 70, my + 20)
    await wait(150)
    await shot('slide')
    say((await mine()).length === 1, 'nothing goes down while you slide it')
    await finger.up(1)
    await wait(250)
    all = await mine()
    say(all.length === 2 && all[1].y < my + 20 - 30, 'letting go puts it above the finger, where you see it', all[1])
    say(
      JSON.stringify(await p.evaluate(() => [game.yaw, game.pitch])) === JSON.stringify(view),
      'and the view stays as it was',
    )
    await finger.down(1, mx, my + 80)
    await finger.to(1, 30, my + 80)
    await finger.up(1)
    await wait(200)
    say((await mine()).length === 2, 'sliding it off the plot puts nothing down')
    await finger.tap(mx + 70, my + 60)
    await wait(250)
    all = await mine()
    say(all.length === 3 && all[2].up > 0.4, 'a second one on the same place goes on top', all[2]?.up)
    for (const [n, name] of [
      [2, 'front'],
      [3, 'back'],
    ]) {
      await side(n)
      const before = (await mine()).length,
        [a] = (await mine()).slice(-1)
      await finger.tap(a.x, a.y - 6)
      await wait(250)
      say((await mine()).length === before + 1, `building goes on from the ${name}`)
      await both(`fort-${name}`, `building from the ${name}`)
    }
    await side(1)
    const n = (await mine()).length,
      was = await spent()
    await press('.board .remove')
    await wait(150)
    await both('fort-remove', 'taking pieces away')
    all = await mine()
    await finger.tap(all[1].x, all[1].y)
    await wait(250)
    say(
      (await mine()).length === n - 1 && (await spent()) < was,
      'Remove takes away what you tap, and gives its coins back',
    )
    await p.locator('.board .tool', { hasText: 'Undo' }).tap()
    await wait(250)
    say((await mine()).length === n, 'and Undo brings it back')
    await press('.board .remove')
    await wait(150)
    await press('.board .does .tool:nth-child(1)')
    await finger.tap(mx - 100, my - 110)
    await wait(250)
    say(
      await p.evaluate(() => {
        const x = [...game.sim.build.parts.values()].filter(x => x.by === game.matching.me.id && !x.def.game).pop(),
          q = x.links[0].quat
        return Math.abs(Math.sin(2 * Math.atan2(q.y, q.w))) > 0.99
      }),
      'Turn is a quarter turn',
      await p.evaluate(() => [
        game.builder.orientation.heading,
        document.querySelector('.toast').textContent,
        game.toolbox.slot,
      ]),
    )
    await press('.board .remove')
    const whole = (await mine()).length
    await press('.board .all')
    await wait(200)
    say((await mine()).length === whole, 'one tap does not remove everything')
    await press('.board .all')
    await wait(300)
    say((await mine()).length === 0, 'a second one does')
    for (let i = 0; i < whole; i++) await p.locator('.board .tool', { hasText: 'Undo' }).tap()
    await wait(300)
    say((await mine()).length === whole, 'and Undo brings it back, piece by piece', whole)
    await press('.board .remove')
    await sizes('fort', 'building a fort')
    await press('.slot.more')
    await wait(400)
    await both('fort-pieces', 'choosing among all pieces')
    await press('.panel .part:nth-child(3)')
    await wait(300)
    say(
      await p.evaluate(() => game.board.on && !document.body.classList.contains('finding') && !!game.toolbox.held),
      'and a tap takes one back to the plot',
    )
    await press('.board .ready')
    await wait(200)
    say(!(await p.evaluate(() => game.matching.me.ready)), 'one tap on Ready does not end your building')
    await press('.board .ready')
    await wait(200)
    say(await p.evaluate(() => game.matching.me.ready), 'and a second one does')
    await press('.tools .out')
    await press('.pause-actions .stop')
    await p.waitForSelector('.siege-setup .main:visible', { timeout: 3000 })
    say(
      (await p.evaluate(() => game.playing && game.inLobby && !game.board.on && !game.toolbox.held)) &&
        !(await p.isVisible('.toast')),
      'End match takes you straight to Ready with no piece or battle message',
    )
    await shot('end-match')
    await press('.siege-setup .main')
    await p.waitForFunction(() => game.board.on, null, { timeout: 3000 })
    say((await mine()).length === whole, 'Ready brings the same fort back')
    await done()
  },
  // The siege: the slingshot on the map.
  async 'phone-sling'({ page, log }) {
    const { p, finger, press, shot, say, both, sizes, done } = await phone(page, log, 'siege-isles')
    await p.tap('.go')
    await wait(500)
    await p.tap('.matchcard .acts .main')
    await p.waitForFunction(() => game.board.on, null, { timeout: 9000 })
    await press('.board .ready')
    await press('.board .ready')
    await p
      .waitForFunction(() => game.sim.match.phase === 'play', null, { timeout: 12_000 })
      .catch(() => p.evaluate(() => (game.sim.match.left = 0.1)))
    await p.waitForFunction(() => game.matching.manning, null, { timeout: 9000 })
    // The bots would soon knock out a frog with one brick around it, so they never get to fire.
    await p.evaluate(() => {
      const { guns } = game.sim.match.rules
      guns.forEach((g, i) => i !== game.matching.me.n && (g.wait = 1e9))
    })
    await p.waitForFunction(() => game.sim.match.rules.guns[game.matching.me.n].wait <= 0, null, { timeout: 9000 })
    await both('catapult', 'at the catapult')
    // Pull back anywhere on the map, and let go.
    const W = WIDE.width / 2,
      gun = () =>
        p.evaluate(() => {
          const g = game.sim.match.rules.guns[game.matching.me.n]
          return { ago: game.sim.time - g.fired, wait: g.wait, yaw: g.yaw - game.matching.me.facing, power: g.power }
        }),
      loaded = () =>
        p.waitForFunction(() => game.sim.match.rules.guns[game.matching.me.n].wait <= 0, null, { timeout: 9000 }),
      /** Meters from our catapult, along the way it faces and to the right of that. */
      mark = () =>
        p.evaluate(() => {
          const me = game.matching.me,
            v = game.sling.marks[0]?.clone().sub(game.sim.match.rules.stand(me))
          if (!v) return null
          const s = Math.sin(me.facing),
            c = Math.cos(me.facing)
          return { ahead: -v.x * s - v.z * c, right: v.x * c - v.z * s }
        }),
      landed = n => p.waitForFunction(n => game.sling.marks.length >= n, n, { timeout: 9000 }),
      /** Where the map shows the boulder coming down, measured as `mark` is, and what is drawn of the way there. */
      shown = () =>
        p.evaluate(() => {
          const me = game.matching.me,
            { path, struck } = game.sling.aimed,
            v = path[path.length - 1].clone().sub(game.sim.match.rules.stand(me)),
            s = Math.sin(me.facing),
            c = Math.cos(me.facing)
          return {
            ahead: -v.x * s - v.z * c,
            right: v.x * c - v.z * s,
            points: path.length,
            top: Math.max(...path.map(q => q.y)) - path[0].y,
            struck,
          }
        }),
      same = (a, b) => Math.hypot(a.ahead - b.ahead, a.right - b.right) < 1
    await finger.down(1, W, 200)
    await finger.to(1, W, 212)
    await wait(100)
    await finger.up(1)
    await wait(200)
    say((await gun()).ago > 1, 'a touch that hardly moves does not fire')
    await finger.down(1, W, 200)
    await finger.to(1, W, 320)
    await finger.to(1, W, 206)
    await finger.up(1)
    await wait(200)
    say((await gun()).ago > 1, 'going back to where you began calls it off')
    await finger.down(1, W, 190)
    await finger.to(1, W, 300)
    await wait(200)
    await shot('sling-pull')
    const bound = await shown()
    say(bound.points > 20 && bound.top > 6, 'the whole of the way it will go is shown, up and over', bound)
    await finger.up(1)
    await wait(150)
    let g = await gun()
    say(g.ago < 1 && Math.abs(g.yaw) < 0.03, 'pulling straight back fires straight ahead', g)
    await shot('sling-flight')
    await wait(1100)
    const close = await p.evaluate(() => {
      const me = game.matching.me,
        v = game.sling.visit
      return {
        close: game.sling.close,
        ahead: v && v.place !== me && Math.abs(Math.sin(v.place.facing - me.facing)) < 0.1,
      }
    })
    say(close.close === 1 && close.ahead, 'the camera goes to the island you fired at', close)
    await shot('sling-close')
    await landed(1)
    await wait(300)
    await shot('sling-look')
    say(await p.evaluate(() => game.sling.close === 1), 'and stays to show the damage')
    const first = await mark()
    say(first.ahead > 20 && Math.abs(first.right) < 2, 'the spot where it lands is marked', first)
    say(same(first, bound), 'and that is where the map showed it coming down', [first, bound])
    await finger.down(1, W, 190)
    await finger.to(1, W, 240)
    await finger.up(1)
    await wait(150)
    say((await gun()).ago > 1, 'nothing happens while it is loading')
    say(await p.evaluate(() => !game.sling.visit), 'a touch takes you straight back to the map')
    await loaded()
    await wait(500)
    await finger.down(1, W, 190)
    await finger.to(1, W, 250)
    await wait(500)
    await shot('sling-again')
    await finger.up(1)
    await landed(2)
    const second = await mark()
    say(second.ahead < first.ahead - 8 && second.ahead > 8, 'a shorter pull lands nearer', second)
    await loaded()
    await finger.down(1, W, 190)
    await finger.to(1, W - 60, 250)
    await wait(200)
    await shot('sling-side')
    const aside = await shown()
    await finger.up(1)
    await wait(150)
    g = await gun()
    say(Math.abs(g.yaw + Math.PI / 4) < 0.05, 'pulling down and to the left fires up and to the right', g.yaw)
    await landed(3)
    const third = await mark()
    say(third.right > 5, 'and that is where it lands', third)
    say(same(third, aside), 'as it was shown to', [third, aside])
    await wait(2500)
    await both('sling', 'after three shots')
    await press('.sling .arc button')
    await loaded()
    await finger.down(1, W, 190)
    await finger.to(1, W, 250)
    await wait(200)
    await shot('sling-low')
    const flat = await shown()
    say(flat.top < bound.top / 2, 'a low throw is shown lower', flat)
    await finger.up(1)
    await wait(150)
    say((await p.evaluate(() => game.sim.match.rules.guns[game.matching.me.n].pitch)) < 0.6, 'Low throws it flat')
    await sizes('sling', 'at the catapult')
    await done()
  },
  // The siege: a hit seen from close by, and then being out.
  async 'phone-watch'({ page, log }) {
    const { p, finger, press, shot, say, both, sizes, done } = await phone(page, log, 'siege-isles')
    await p.tap('.go')
    await wait(500)
    await p.tap('.matchcard .acts .main')
    await p.waitForFunction(() => game.board.on, null, { timeout: 9000 })
    await press('.board .ready')
    await press('.board .ready')
    await p
      .waitForFunction(() => game.sim.match.phase === 'play', null, { timeout: 12_000 })
      .catch(() => p.evaluate(() => (game.sim.match.left = 0.1)))
    await p.waitForFunction(() => game.matching.manning, null, { timeout: 9000 })
    // The bots would soon knock out a frog with one brick around it, so they never get to fire.
    await p.evaluate(() => {
      const { guns } = game.sim.match.rules
      guns.forEach((g, i) => i !== game.matching.me.n && (g.wait = 1e9))
    })
    await p.waitForFunction(() => game.sim.match.rules.guns[game.matching.me.n].wait <= 0, null, { timeout: 9000 })
    const standing = () =>
      p.evaluate(() => {
        const me = game.matching.me,
          him = game.sim.match.places.find(x => Math.abs(Math.abs(x.facing - me.facing) - Math.PI) < 0.1)
        return [...game.sim.build.parts.values()].filter(x => x.by === him.id && x.loose === undefined).length
      })
    const before = await standing()
    await finger.down(1, 422, 190)
    await finger.to(1, 422, 338)
    await finger.up(1)
    await p.waitForFunction(() => game.sling.visit?.left < 5, null, { timeout: 9000 })
    await wait(250)
    await shot('sling-hit')
    await wait(900)
    await shot('sling-damage')
    const after = await standing()
    say(
      after < before && (await p.evaluate(() => game.sling.close === 1)),
      'you see the fort lose pieces from close by',
      [before, after],
    )
    await wait(2600)
    say(await p.evaluate(() => game.sling.close === 0), 'and then the map comes back')
    // Out of the round: watch from above.
    await p.evaluate(() => {
      const me = game.matching.me
      me.out = game.sim.time
    })
    await wait(700)
    await both('watching', 'watching after you are out')
    const watched = () => p.evaluate(() => [game.sling.watch?.n ?? -1, game.sling.close])
    await press('.isles button:nth-child(3)')
    await wait(900)
    const [seen, near] = await watched()
    say(seen > 0 && near === 1, 'a button picks an island to watch', seen)
    await both('island', 'watching one island')
    await press('.isles button:nth-child(1)')
    await wait(900)
    say((await watched()).join() === '-1,0', 'and another goes back to the map')
    const [ix, iy] = await p.evaluate(() => {
      const s = game.sling.spots[game.sim.match.places.find(x => x !== game.matching.me).n]
      return [s.x, s.y]
    })
    await finger.tap(ix, iy)
    await wait(900)
    say((await watched())[1] === 1, 'touching an island on the map works too')
    await sizes('island', 'watching one island')
    await done()
  },
}

for (const scene of Object.values(SCENES)) scene.startsItself = true
