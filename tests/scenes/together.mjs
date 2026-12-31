// Two players in one world, between tabs and over the relay.
import { wait, closePages, share, picture } from './help.mjs'
import { ready, slowRelay, openGame } from './together-help.mjs'

export const SCENES = {
  // Two players in one browser: one opens the island, the other comes by the link.
  async together({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
    await share(page)
    await page.fill('.together input', 'Ann')
    // Blur saves the name. The button under the pointer must survive that update.
    await page.click('text=Open my island')
    await wait(300)
    say(await page.isVisible('.invite input'), 'one click opens the island immediately after typing a name')
    await shot('open')
    await page.fill('.your-name input', 'Anna')
    await page.click('.sharing .switch')
    say(
      (await page.isChecked('.sharing .switch')) && (await page.isVisible('.crew >> text=Anna (you)')),
      'a host can rename and list an island with one click',
    )
    await page.fill('.your-name input', 'Ann')
    await page.click('.sharing .switch')
    say(!(await page.isChecked('.sharing .switch')), 'and make it private again')
    const link = await page.inputValue('.invite input'),
      two = await page.context().newPage()
    await two.goto(link)
    await two.waitForFunction(() => window.game?.sim.others.size && !document.querySelector('.go').disabled, null, {
      timeout: 20_000,
    })
    await wait(400)
    await shot('joined')
    const pic = n => picture(two, `together-${n}`)
    const both = (f, a) => Promise.all([page, two].map(p => p.evaluate(f, a))),
      count = () => both(() => game.sim.build.parts.size),
      same = async what => {
        const [a, b] = await count()
        say(a === b, what, [a, b])
      }
    await same('the guest has every piece')
    await pic('menu')
    await closePages(page)
    await page.click('.place[data-island="desert"]')
    await page.click('.go')
    await page.waitForSelector('.switch-island[open]')
    await shot('switch')
    await page.click('.switch-island .quiet')
    await page.waitForSelector('.place[data-island="island"][aria-pressed=true]')
    say(
      await page.evaluate(
        () => !!game.together.host && game.sim.others.size === 1 && game.sim.terrain.island.id === 'island',
      ),
      'canceling travel keeps the host and guest together on the same island',
    )
    await page.click('.go')
    await two.click('.go')
    await wait(500)
    // Side by side, looking at each other.
    await both(() => {
      const h = game.together.host !== null,
        s = game.sim,
        x = h ? 5 : 7.4
      game.setBuilding(true)
      const p = s.character.pos.clone().set(x, s.terrain.heightAt(x, 9) + 0.05, 9)
      s.character.teleport(p)
      s.character.yaw = game.yaw = h ? -Math.PI / 2 : Math.PI / 2
      game.pitch = -0.1
    })
    await wait(900)
    await two.evaluate(() => {
      game.yaw = 0.7
      game.pitch = -0.25
    })
    await page.evaluate(() => {
      game.yaw = -0.95
      game.pitch = -0.25
    })
    await wait(500)
    await shot('ann')
    await pic('bo')
    const names = await Promise.all([page, two].map(p => p.locator('.names span').allTextContents()))
    say(names[0].join() === 'Ann 2' && names[1].join() === 'Ann', 'names over heads', names)
    await page.evaluate(() => game.together.callMe('Anna'))
    await wait(300)
    const renamed = await two.locator('.names span').allTextContents()
    say(renamed.join() === 'Anna', 'a new name is over its owner’s head at once', renamed)
    await page.evaluate(() => game.together.callMe('Ann'))
    await wait(300)
    // The guest builds with real clicks and undoes it.
    const n = (await count())[0]
    await two.evaluate(() => {
      game.yaw = Math.PI
      game.pitch = -0.6
    })
    await two.keyboard.press('1')
    await wait(400)
    await two.mouse.click(720, 400)
    await wait(500)
    let now = await count()
    say(now[0] === n + 1 && now[1] === n + 1, 'a piece the guest places is there for both', now)
    await pic('placed')
    await two.keyboard.press('z')
    await wait(400)
    now = await count()
    say(now[0] === n && now[1] === n, 'and undo takes it away', now)
    await two.keyboard.press('Escape')
    await wait(400)
    // The guest drops the car, gets in and drives; the host watches.
    const seat = await two.evaluate(() => {
      const m = game.sim.vehicles.machines.find(m => m.seat && !m.balloons.length)
      game.together.do({ do: 'release', at: [m.seat.id, 0] })
      return m.seat.id
    })
    await wait(1300)
    await two.evaluate(id => game.driver.enter(game.sim.build.parts.get(id)), seat)
    await wait(400)
    // By distance and not by time, so that it always stops well before anything it could run into.
    await two.evaluate(id => {
      const at = () => game.sim.build.worldPose(game.sim.build.parts.get(id).links[0]).pos.clone(),
        from = at()
      window.gone = () => at().distanceTo(from)
    }, seat)
    await two.keyboard.down('w')
    await two.waitForFunction(() => window.gone() > 5)
    await two.keyboard.up('w')
    await shot('watching')
    await pic('driving')
    const where = () =>
      both(
        id =>
          game.sim.build
            .worldPose(game.sim.build.parts.get(id).links[0])
            .pos.toArray()
            .map(v => +v.toFixed(2)),
        seat,
      )
    await two.keyboard.down('Space')
    await wait(1800)
    await two.keyboard.up('Space')
    await wait(400)
    const at = await where()
    say(Math.hypot(...at[0].map((v, i) => v - at[1][i])) < 0.05, 'the car stops in the same place for both', at)
    await page.evaluate(id => {
      const p = game.sim.build.worldPose(game.sim.build.parts.get(id).links[0]).pos
      game.sim.character.teleport(p.setX(p.x + 2))
      game.driver.use()
    }, seat)
    await wait(200)
    say(await page.evaluate(() => !game.driver.machine), 'the host cannot take the seat')
    await page.keyboard.press('m')
    await wait(300)
    await shot('map')
    await page.keyboard.press('m')
    // The host opens the menu, then hides the tab: the world must go on.
    await page.keyboard.press('Escape')
    await wait(300)
    if (await page.evaluate(() => game.playing)) await page.keyboard.press('Escape')
    await wait(500)
    const clock = () => page.evaluate(() => game.sim.time)
    let t = await clock()
    await wait(1000)
    say((await clock()) - t > 0.9, 'the world goes on behind the host’s menu', (await clock()) - t)
    await shot('paused')
    await page.evaluate(() => {
      game.stage.renderer.setAnimationLoop(null)
      Object.defineProperty(document, 'hidden', { get: () => true })
    })
    t = await clock()
    await two.keyboard.down('s')
    await wait(1500)
    await two.keyboard.up('s')
    const went = (await clock()) - t
    say(went > 1.4 && went < 1.9, 'and with its tab hidden', went)
    const to = await where()
    say(Math.hypot(...to[1].map((v, i) => v - at[1][i])) > 0.5, 'the guest still drives', to[1])
    say(
      await two.evaluate(() => {
        const read = () => {
            const s = JSON.parse(localStorage.getItem('snapyard-3'))
            return JSON.stringify([s.places, s.world])
          },
          was = read()
        game.save()
        return was.length > 5000 && read() === was
      }),
      'the guest’s saving leaves the owner’s island alone',
    )
    await page.close()
    await wait(500)
    say((await two.textContent('.joining')).includes('closed'), 'the guest is told when the island closes')
    await pic('closed')
    await two.click('.joining a', { timeout: 3000 })
    await two.waitForURL(u => !u.search)
    say(true, 'and its button leads to the main menu')
  },
  async online({ page, shot, log }) {
    const url = 'http://localhost:5191/',
      say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      net = await slowRelay()
    const other = await page
        .context()
        .browser()
        .newContext({ viewport: { width: 1440, height: 810 } }),
      two = await other.newPage(),
      wrong = []
    two.on('pageerror', e => wrong.push(e.message))
    const ready = p =>
      p.waitForFunction(() => window.game && !document.querySelector('.go')?.disabled, null, { timeout: 20_000 })
    try {
      await page.goto(url)
      await ready(page)
      await share(page)
      await shot('page')
      await page.fill('.together input', 'Ann')
      await page.keyboard.press('Enter')
      await page.click('text=Open my island')
      await page.waitForSelector('.invite input')
      await wait(200)
      const link = await page.inputValue('.invite input')
      await two.goto(link)
      await two.waitForFunction(() => window.game?.sim.others.size, null, { timeout: 20_000 })
      await ready(two)
      await wait(500)
      await shot('joined')
      const both = (f, a) => Promise.all([page, two].map(p => p.evaluate(f, a))),
        count = () => both(() => game.sim.build.parts.size)
      let n = await count()
      say(n[0] === n[1] && n[0] > 50, 'a guest from another browser gets the island', n)
      const behind = await Promise.all([
        page.evaluate(() => [Date.now(), game.sim.time]),
        two.evaluate(() => [Date.now(), game.sim.time]),
      ])
      say(
        true,
        'the guest sees the world this many ms late',
        Math.round((behind[0][1] - behind[1][1] + (behind[1][0] - behind[0][0]) / 1000) * 1000),
      )
      const seat = await two.evaluate(() => {
        const m = game.sim.vehicles.machines.find(m => m.seat && !m.balloons.length)
        game.together.do({ do: 'release', at: [m.seat.id, 0] })
        return m.seat.id
      })
      await wait(1500)
      await two.evaluate(id => {
        game.setPlaying?.(true)
        game.driver.enter(game.sim.build.parts.get(id))
      }, seat)
      await two.click('.go').catch(() => {})
      await wait(400)
      const where = () =>
          both(
            id =>
              game.sim.build
                .worldPose(game.sim.build.parts.get(id).links[0])
                .pos.toArray()
                .map(v => +v.toFixed(2)),
            seat,
          ),
        apart = a => Math.hypot(...a[0].map((v, i) => v - a[1][i])),
        was = await where()
      // How smooth the car looks to the one driving it: no frame may jump much further than its neighbors.
      const watch = two.evaluate(
        id =>
          new Promise(done => {
            const out = [],
              end = performance.now() + 1600
            let last = null
            const f = () => {
              const p = game.sim.build.worldPose(game.sim.build.parts.get(id).links[0]).pos.clone(),
                t = performance.now()
              if (last && t > last.t) out.push((p.distanceTo(last.p) / (t - last.t)) * 1000)
              last = { p, t }
              if (t < end) requestAnimationFrame(f)
              else done(out)
            }
            f()
          }),
        seat,
      )
      await two.keyboard.down('w')
      const speeds = await watch
      await two.keyboard.up('w')
      say(
        Math.max(...speeds) < 40,
        'the car moves without jumping; fastest frame in m/s',
        +Math.max(...speeds).toFixed(1),
      )
      await two.keyboard.down('Space')
      await wait(1800)
      await two.keyboard.up('Space')
      await wait(600)
      let at = await where()
      say(
        apart(at) < 0.05 && Math.hypot(...at[1].map((v, i) => v - was[1][i])) > 1,
        'driven, and in the same place for both',
        at,
      )
      // The line breaks for a second and a half. Each builds or removes something meanwhile.
      net.cut(true)
      await wait(300)
      await page.evaluate(() => {
        const b = game.sim.build
        b.remove([...b.parts.values()].at(-1))
      })
      await wait(300)
      await shot('cut')
      await wait(900)
      n = await count()
      say(n[0] === n[1] - 1, 'while cut off the guest cannot know', n)
      net.cut(false)
      await wait(4500)
      n = await count()
      say(n[0] === n[1], 'and catches up when the line is back', n)
      at = await where()
      say(apart(at) < 0.05, 'with everything in its place', at)
      say(await two.evaluate(() => !!game.driver.machine), 'still in the driver’s seat')
      say((await page.evaluate(() => game.sim.others.size)) === 1, 'nobody came or went')
      await picture(two, 'online-guest')
      await page.close()
      await wait(700)
      say(
        (await two.textContent('.joining').catch(() => '')).includes('closed'),
        'the guest is told when the island closes',
      )
      await two.keyboard.press('Escape')
      await two.waitForURL(u => !u.search)
      say(true, 'and Escape leads to the main menu')
      const three = await other.newPage()
      await three.goto(link)
      await three.waitForSelector('text=isn’t open', { timeout: 8000 })
      say(true, 'an old link says so')
      say(!wrong.length, 'no errors', wrong)
    } finally {
      await other.close()
      await net.stop()
    }
  },
  // A battle through a relay, found on the public list by somebody at another computer.
  async duel({ page, log }) {
    const url = 'http://localhost:5191/',
      say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      net = await slowRelay(),
      other = await page
        .context()
        .browser()
        .newContext({ viewport: { width: 1440, height: 810 } }),
      two = await other.newPage(),
      wrong = []
    two.on('pageerror', e => wrong.push(e.message))
    try {
      await page.goto(url)
      await ready(page)
      await openGame(page, 'four-forts', 'Ann')
      await page.click('label:has-text("Public") input')
      await two.goto(url)
      await ready(two)
      await share(two)
      await two.fill('.together input', 'Bo')
      await two.keyboard.press('Enter')
      await closePages(two)
      await two.click('.opens.some', { timeout: 16_000 })
      await two.click('.world')
      await two.waitForURL(/join=/)
      await ready(two)
      await closePages(page)
      await page.click('.go')
      await two.click('.go')
      await wait(500)
      const both = (f, a) => Promise.all([page, two].map(p => p.evaluate(f, a)))
      say((await both(() => game.sim.battle.names[1])).join() === 'Bo,Bo', 'joined from the list')
      await page.keyboard.press('Enter')
      await two.waitForFunction(() => game.sim.battle.phase === 'play', null, { timeout: 9000 })
      // How smooth another hero looks from afar: no frame may jump much further than its neighbors.
      const watch = two.evaluate(
        () =>
          new Promise(done => {
            const steps = [],
              end = performance.now() + 1500
            let last = null
            const f = () => {
              const p = game.sim.battle.of(0).pos.clone()
              if (last) steps.push(p.distanceTo(last))
              last = p
              if (performance.now() < end) requestAnimationFrame(f)
              else done(Math.max(...steps))
            }
            f()
          }),
      )
      await page.keyboard.down('w')
      const jump = await watch
      await page.keyboard.up('w')
      say(jump > 0.02 && jump < 0.6, 'the owner is seen to run smoothly; longest step in meters', +jump.toFixed(2))
      const before = await two.evaluate(() => game.sim.character.pos.toArray())
      await two.keyboard.down('w')
      await wait(900)
      await two.keyboard.up('w')
      await wait(700)
      const at = await both(() => game.sim.battle.of(1).pos.toArray())
      say(Math.hypot(...at[0].map((v, i) => v - at[1][i])) < 0.2, 'the friend is where they think they are')
      say(Math.hypot(...at[1].map((v, i) => v - before[i])) > 2, 'having run')
      net.cut(true)
      await wait(1500)
      net.cut(false)
      await wait(4000)
      const phases = await both(() => [game.sim.battle.of(1)?.side, Math.round(game.sim.battle.contest.left)])
      say(
        phases[0][0] === 1 && phases[1][0] === 1 && Math.abs(phases[0][1] - phases[1][1]) < 2,
        'a cut line mends',
        phases,
      )
      say(!wrong.length, 'no errors', wrong)
    } finally {
      await other.close()
      await net.stop()
    }
  },
}

SCENES.online.online = true
SCENES.duel.online = true
