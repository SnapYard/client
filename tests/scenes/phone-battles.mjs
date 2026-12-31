// Battles with fingers, seen from above.
import { frames, goOn, wait, watchFor } from './help.mjs'
import { TALL, phone } from './phone-help.mjs'

export const SCENES = {
  // Capture the flag, and the castle.
  async 'phone-fight'({ page, log }) {
    const { p, finger, shot, say, both, sizes, done } = await phone(page, log, 'four-forts')
    await p.tap('.go')
    await wait(500)
    await both('lobby', 'before the fight')
    await p.tap('.show-moves')
    await p.tap('.moves button:nth-child(3)')
    say(await p.isVisible('.skill-hint'), 'moves can be inspected on a landscape phone')
    await p.tap('.show-moves')
    await p.tap('.tools .out')
    await p.tap('.turn button:text-is("Settings")')
    await p.tap('.pause-actions .resume')
    say(await p.isVisible('.pick'), 'resume returns to the lobby')
    const level = await p.evaluate(() => game.sim.battle.level)
    await p.tap('.pick .difficulty [data-press=KeyE]')
    say((await p.evaluate(() => game.sim.battle.level)) !== level, 'how good the bots are can be tapped')
    await p.tap('.acts .main')
    await p.waitForFunction(() => game.sim.battle.phase === 'play', null, { timeout: 9000 })
    say(true, 'and so can Start')
    await wait(600)
    await both('fight', 'fighting')
    await sizes('fight', 'fighting')
    // Nobody else about, so that nothing is hit or in the way.
    await p.evaluate(() => {
      const { battle } = game.sim
      for (const f of battle.heroes) if (f.player === null) f.until.stun = 1e9
    })
    const me = f => p.evaluate(f)
    say(await me(() => Math.abs(Math.sin(game.yaw - Math.atan2(0, 46))) < 0.01), 'your own fort is down the screen')
    await finger.down(1, 90, 300)
    await finger.to(1, 150, 300)
    await wait(300)
    const right = await me(() => game.fighting.me.vel.x)
    say(right > 2, 'the stick walks across the screen', right)
    const [ax, ay] = await finger.at('.pad.main')
    await finger.down(2, ax, ay)
    await wait(60)
    say(
      await me(() => game.fighting.me.deed?.do === 'swing' && game.fighting.me.intent.x > 0.5),
      'Attack while walking',
    )
    await finger.up(2)
    await finger.up(1)
    await wait(900)
    const still = await me(() => game.yaw)
    await finger.down(2, ax, ay)
    await finger.to(2, ax - 70, ay)
    await wait(350)
    await shot('fight-aim')
    const swung = await me(() => {
      const { pos, intent, yaw } = game.fighting.me
      return { left: pos.x - intent.aim.x, level: Math.abs(pos.z - intent.aim.z), faces: Math.sin(yaw) }
    })
    say(swung.left > 3 && swung.level < 0.6 && swung.faces > 0.8, 'sliding it to the left hits to the left', swung)
    await finger.up(2)
    await wait(80)
    say(
      !(await me(() => game.fighting.me.intent.attack)) && still === (await me(() => game.yaw)),
      'until it is let go, and the view never turns',
    )
    await finger.down(3, 520, 120)
    await finger.to(3, 640, 120)
    await finger.up(3)
    say(still === (await me(() => game.yaw)), 'not even when you drag it')
    await wait(900)
    // A tap on somebody hits at them, on open ground it does nothing.
    const spot = await p.evaluate(() => {
      const { me } = game.fighting,
        foe = game.sim.battle.heroes.find(h => h !== me)
      foe.body.teleport(me.pos.clone().add({ x: 1.7, y: 0.05, z: 0 }))
      window.foe = foe
      return new Promise(ok =>
        setTimeout(() => {
          const v = foe.pos.clone()
          v.y += 0.8
          v.project(game.stage.camera)
          ok([((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight, foe.health])
        }, 250),
      )
    })
    await finger.tap(spot[0], spot[1] - 130)
    await wait(150)
    say(!(await me(() => game.fighting.me.deed)), 'a tap on open ground does nothing')
    await finger.tap(spot[0], spot[1])
    await wait(700)
    const hurt = await me(() => [foe.health, Math.sin(game.fighting.me.yaw)])
    say(hurt[0] < spot[2] && hurt[1] < -0.8, 'a tap on an enemy hits them', [spot, hurt])
    await wait(700)
    say((await me(() => foe.health)) === hurt[0], 'once', hurt)
    say(await me(() => game.target.who === foe), 'and makes them the target')
    await p.evaluate(() => foe.body.teleport(game.fighting.me.pos.clone().add({ x: 0, y: 0.05, z: 1.7 })))
    await wait(300)
    await shot('fight-target')
    await finger.tap(ax, ay)
    await wait(700)
    const again = await me(() => [foe.health, Math.cos(game.fighting.me.yaw)])
    say(again[0] < hurt[0] && again[1] < -0.8, 'then Attack goes at them wherever they are', again)
    await finger.down(2, ax, ay)
    await finger.to(2, ax, ay - 34)
    await wait(900)
    say(await me(() => Math.cos(game.fighting.me.yaw) < -0.8), 'and a thumb that rolls about does not lose them')
    await finger.up(2)
    await wait(300)
    await finger.tap(spot[0], spot[1] - 130)
    await p.evaluate(() => foe.body.teleport(game.sim.battle.contest.homes[foe.side]))
    await wait(700)
    say(await me(() => game.target.who === foe), 'neither open ground nor distance lets them go')
    await p.evaluate(() => {
      game.sim.battle.hurt(foe, null, 1e4)
    })
    await wait(100)
    say(!(await me(() => game.target.who)), 'only their end does')
    // What a bot laid before they all stood still is not ours.
    await p.evaluate(() => {
      game.sim.battle.zones.length = 0
    })
    // Grapple and snare lie in the ring around the attack.
    const skill = n =>
      p.evaluate(n => {
        const r = document.querySelectorAll('.skill:not(.mouse)')[n].getBoundingClientRect()
        return [r.x + r.width / 2, r.y + r.height / 2]
      }, n)
    const [sx, sy] = await skill(1)
    await finger.down(2, sx, sy)
    await finger.to(2, sx - 60, sy - 40)
    await wait(120)
    await shot('fight-cast')
    await finger.to(2, sx, sy)
    await wait(120)
    await shot('fight-cancel')
    await finger.up(2)
    await wait(200)
    say(
      await me(() => !game.sim.battle.zones.length && !game.fighting.me.wait[1]),
      'sliding a skill back changes your mind',
    )
    await finger.down(2, sx, sy)
    await finger.to(2, sx + 60, sy)
    await finger.up(2)
    await wait(200)
    const trap = await me(() => {
      const z = game.sim.battle.zones[0]
      return z && [z.kind, z.at.x - game.fighting.me.pos.x, z.at.z - game.fighting.me.pos.z]
    })
    say(trap?.[0] === 'snare' && trap[1] > 3 && Math.abs(trap[2]) < 1.5, 'letting go puts it where it pointed', trap)
    // Or a tap on it, and then one on the place.
    await p.evaluate(() => {
      game.sim.battle.zones.length = 0
      game.fighting.me.wait[1] = 0
    })
    await finger.tap(sx, sy)
    await wait(150)
    say(await me(() => game.placing.slot === 1 && !game.sim.battle.zones.length), 'a tap on Snare lays nothing yet')
    await both('fight-place', 'choosing a place')
    await finger.tap(sx, sy)
    say((await me(() => game.placing.slot)) === null, 'and a second one changes your mind')
    await finger.tap(sx, sy)
    await finger.tap(430, 330)
    await wait(150)
    const put = await me(() => {
      const z = game.sim.battle.zones[0]
      if (!z) return null
      const v = z.at.clone().project(game.stage.camera)
      return [z.kind, ((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]
    })
    say(put?.[0] === 'snare' && Math.hypot(put[1] - 430, put[2] - 330) < 25, 'it goes where you tap', put)
    const [gx, gy] = await skill(0),
      from = await me(() => game.fighting.me.pos.toArray())
    await finger.down(2, gx, gy)
    await finger.to(2, gx - 50, gy)
    await finger.up(2)
    await wait(900)
    const went = await me(() => game.fighting.me.pos.toArray())
    say(went[0] < from[0] - 5, 'the grapple flies where it pointed', [from, went])
    await done()
  },
  // Down on Four Forts, with the flag on every side: its marker leaves you and the words about it to be seen.
  async 'phone-fallen'({ page, log }) {
    const { p, shot, say, done } = await phone(page, log, 'four-forts')
    await p.tap('.go')
    await wait(500)
    await p.tap('.acts .main')
    await p.waitForFunction(() => game.sim.battle.phase === 'play', null, { timeout: 9000 })
    await p.evaluate(() => {
      const b = game.sim.battle,
        me = game.fighting.me
      for (const f of b.heroes) if (f !== me) f.until.stun = 1e9
      b.hurt(me, null, 1e4)
      me.back = b.contest.lies = 900 // or you are up again while we measure
      b.contest.lost = true
    })
    for (const [width, height] of [
      [568, 320],
      [844, 390],
      [320, 568],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height })
      for (const meters of [-6, 0, 3, 6, 20]) {
        await p.evaluate(n => {
          const { me } = game.fighting,
            { homes, pos } = game.sim.battle.contest,
            home = homes[me.side].clone().sub(me.pos).setY(0).normalize()
          pos.copy(me.pos).addScaledVector(home, n)
        }, meters)
        await frames(p, 4)
        const over = await p.evaluate(() => {
          const v = game.fighting.me.pos.clone().project(game.stage.camera),
            x = ((1 + v.x) * innerWidth) / 2,
            y = ((1 - v.y) * innerHeight) / 2,
            mark = document.querySelector('.mark.flag').getBoundingClientRect(),
            words = document.querySelector('.downed').getBoundingClientRect(),
            on = r => mark.left < r.right && mark.right > r.left && mark.top < r.bottom && mark.bottom > r.top
          return [
            mark.width ? '' : 'there is no marker',
            on({ left: x - 12, right: x + 12, top: y - 12, bottom: y + 12 }) ? 'over you' : '',
            on(words) ? 'over the words' : '',
          ].filter(Boolean)
        })
        if (meters === 6) await shot(`fallen-${width}`)
        say(!over.length, `the flag ${meters} m toward your fort, ${width} by ${height}`, over)
      }
    }
    await done()
  },
  // The view from above, wherever a hero can go.
  async 'phone-above'({ page, log }) {
    const { p, finger, shot, say, both, sizes, done } = await phone(page, log, 'beacon-keep')
    await p.tap('.go')
    await wait(400)
    await p.locator('.heroc').nth(2).tap()
    await wait(300)
    await p.tap('.acts .main')
    await p.waitForFunction(() => game.fighting.on, null, { timeout: 9000 })
    await wait(450) // the touch that opens the map cannot press what is on it
    await p.tap('.plan .walk')
    const stand = (x, z, y = 12) =>
      p.evaluate(
        ([x, y, z]) => {
          const { body } = game.fighting.me
          body.teleport(body.pos.clone().set(x, y, z))
        },
        [x, y, z],
      )
    for (const [name, x, z, y] of [
      ['yard', 0, -8, 3],
      ['wall', -20, -24.5, 12],
      ['gateway', 0, -23, 3],
      ['beacon', 0, 20, 14],
      ['stair', -18, -20.5, 9],
      ['outside', 0, -27.8, 3],
      ['font', 9, 27, 14],
    ]) {
      await stand(x, z, y)
      await wait(1100)
      await shot(`above-${name}`)
      const seen = await p.evaluate(() => {
        const { me } = game.fighting,
          at = me.pos.clone()
        at.y += 1
        const d = game.eye.distanceTo(at),
          hit = at.clone()
        game.fighting.along(hit, at.clone(), game.eye.clone().sub(at).normalize())
        return [at.distanceTo(hit) > Math.min(d - game.stage.camera.near, 60) - 1, me.pos.toArray()]
      })
      say(seen[0], `you see yourself: ${name}`, seen[1])
    }
    // A wave.
    await stand(4, -21, 12)
    await p.evaluate(() => {
      const b = game.sim.battle
      b.left = 0.1
    })
    await wait(600)
    await p.evaluate(() => {
      const b = game.sim.battle
      b.foes.forEach((f, i) => f.pos.set(-6 + (i % 7) * 2, 2.6, -34 - Math.floor(i / 7) * 2))
      for (const f of b.foes) f.body?.teleport?.(f.pos)
    })
    await wait(700)
    const mark = await p.evaluate(() => {
      const b = game.sim.battle,
        { me } = game.fighting,
        on = f => {
          const v = f.pos.clone()
          v.y += 0.8
          v.project(game.stage.camera)
          return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]
        },
        f = b.foes.find(f => {
          const [x, y] = on(f)
          return b.alive(f) && document.elementFromPoint(x, y)?.tagName === 'CANVAS'
        })
      return f && [...on(f), Math.atan2(me.pos.x - f.pos.x, me.pos.z - f.pos.z)]
    })
    // A short flight may be over between two looks.
    const arrow = await watchFor(
      p,
      () => game.sim.battle.shots.some(s => s.by === game.fighting.me) && [game.fighting.me.yaw, !game.above.shooting],
    )
    if (mark) await finger.tap(mark[0], mark[1])
    say(await p.evaluate(() => !!game.target.who), 'a tap on a foe draws the bow at it', mark)
    const flew = await arrow().catch(() => null)
    await goOn(p)
    say(flew && Math.cos(flew[0] - mark[2]) > 0.8 && flew[1], 'and lets go by itself', [mark, flew])
    await shot('above-target')
    await wait(500)
    const [ax, ay] = await finger.at('.pad.main')
    await finger.down(2, ax, ay)
    await finger.to(2, ax - 10, ay - 60)
    await wait(900)
    await shot('above-bow')
    await finger.up(2)
    await wait(300)
    await both('above-wave', 'in a wave')
    await sizes('above', 'in a wave')
    await done()
  },
  async 'phone-castle'({ page, log }) {
    const { p, press, finger, say, both, sizes, done } = await phone(page, log, 'beacon-keep')
    await p.tap('.go')
    await wait(500)
    await both('heroes', 'choosing a hero')
    const [x, y] = await p.evaluate(() => {
      const pos = game.sim.battle.heroes[3].pos.clone()
      pos.y += 1
      pos.project(game.stage.camera)
      return [((pos.x + 1) * innerWidth) / 2, ((1 - pos.y) * innerHeight) / 2]
    })
    await finger.tap(x, y)
    await wait(300)
    say((await p.evaluate(() => game.fighting.me.hero.id)) === 'wizard', 'a hero can be tapped')
    await p.tap('.acts .main')
    await p.waitForFunction(() => game.fighting.on, null, { timeout: 9000 })
    await wait(500)
    // The castle's defenses, on a map that opens by itself.
    say(await p.evaluate(() => game.plan.on), 'the castle opens as a map')
    await p.evaluate(() => {
      const b = game.sim.battle
      b.of(0).coins = 500
      b.left = 1e3 // or the first wave comes while we measure
    })
    await wait(200)
    await both('plan', 'the map of defenses')
    await sizes('plan', 'the map of defenses')
    const spot = p.locator('.spot.ballista').first()
    await spot.tap()
    await wait(200)
    const bought = await p.evaluate(() => {
      const b = game.sim.battle
      return [b.of(0).coins, b.sites.filter(s => s.kind === 'ballista' && s.level === 1).length]
    })
    say(bought[0] === 390 && bought[1] >= 1, 'a tap buys, wherever you stand', bought)
    say(await p.locator('.spot.gate').isDisabled(), 'nothing to mend, nothing to press')
    await p.tap('.plan .walk')
    await wait(200)
    say(await p.evaluate(() => !game.plan.on && game.above.on), 'and Walk around leaves it')
    await both('castle', 'getting ready')
    await press('.pad.KeyB')
    await wait(200)
    say(await p.evaluate(() => game.plan.on), 'Buy defenses brings it back')
    await p.tap('.plan .go-on')
    await p.waitForFunction(() => game.sim.battle.phase === 'wave' && !game.plan.on, null, { timeout: 4000 })
    say(true, 'and Start wave starts one')
    await press('.skill.mouse')
    await wait(200)
    say(await p.evaluate(() => game.fighting.me.recharge > 0), 'the wizard’s shield')
    await done()
  },
  async 'phone-sizes-fight'({ page, log }) {
    const { p, say, finger, shot, sizes, clear, done } = await phone(page, log, 'beacon-keep')
    await p.tap('.go')
    await wait(400)
    await sizes('s-heroes', 'choosing')
    await p.tap('.acts .main')
    await p.waitForFunction(() => game.fighting.on, null, { timeout: 9000 })
    await wait(500)
    await p.tap('.plan .walk')
    await wait(200)
    // By a defense, Help must win over Buy even while holding Attack.
    const [x, y] = await finger.at('.pad.main')
    await finger.down(1, x, y)
    await p.evaluate(() => {
      const b = game.sim.battle
      const me = game.fighting.me,
        o = b.heroes.find(h => h !== me),
        at = b.sites.find(s => s.kind === 'stakes' && b.price(s) !== null).pos
      o.down = 20
      o.health = 0
      o.body.teleport(at.clone().add({ x: -0.65, y: 0.5, z: 0 }))
      me.body.teleport(at.clone().add({ x: 0.65, y: 0.5, z: 0 }))
    })
    await wait(300)
    const offers = await p.evaluate(() => document.querySelector('.pads').innerText)
    await finger.up(1)
    say(/Hold: help/i.test(offers), 'Help comes up while you hold Attack', offers)
    const before = await p.evaluate(() => {
      const me = game.fighting.me,
        b = game.sim.battle,
        site = b.siteBy(me)
      return site && b.price(site) !== null && me.coins >= b.price(site) ? me.coins : null
    })
    await finger.down(2, ...(await finger.at('.pad.chip.KeyF')))
    await wait(250)
    const helping = await p.evaluate(() => {
      const me = game.fighting.me
      return me.intent.help && game.sim.battle.fallen(me)?.help > 0 ? me.coins : null
    })
    await shot('help-hold')
    await clear('holding Help beside a defense')
    await finger.up(2)
    say(before !== null && before === helping, 'Helping beside a defense spends no coins', [before, helping])
    await sizes('s-castle', 'the castle')
    await shot('help')
    await p.evaluate(() => {
      const me = game.fighting.me
      me.down = 20
      me.health = 0
    })
    await wait(300)
    await shot('down')
    await p.setViewportSize(TALL)
    await wait(300)
    await shot('down-tall')
    await done()
  },
}

for (const scene of Object.values(SCENES)) scene.startsItself = true
