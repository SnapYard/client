// Battles with somebody else in them.
import { wait, closePages, share } from './help.mjs'
import { ready, openGame, photo } from './together-help.mjs'

export const SCENES = {
  // Capture the flag with a friend, who finds the game on the public list.
  async rivals({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
    await openGame(page, 'four-forts', 'Ann')
    const two = await page.context().newPage()
    await two.goto(page.url())
    await ready(two)
    await wait(900)
    say((await two.locator('.world').count()) === 0, 'not listed until it is made public')
    await page.click('label:has-text("Public") input')
    await wait(200)
    await shot('public')
    // A menu that stays open looks at the list every 30 seconds: see ui/games.ts.
    await two.waitForSelector('.opens.some', { timeout: 35_000 })
    say((await two.textContent('.opens b')) === '1', 'the menu says by itself that a game is open')
    await photo(two, 'rivals-count')
    await two.click('.opens')
    await two.waitForSelector('.world', { timeout: 15_000 })
    const words = await two.textContent('.world')
    say(/Four Forts.*Ann.*3 places left/.test(words), 'the list says what, who and how many places', words)
    await photo(two, 'rivals-list')
    await two.click('.world')
    await two.waitForURL(/join=/)
    await ready(two)
    await wait(500)
    const both = (f, a) => Promise.all([page, two].map(p => p.evaluate(f, a)))
    const cast = await both(() => game.sim.battle.heroes.map(h => h.player).join())
    say(cast[0] === cast[1] && cast[0] === '0,1,,', 'the friend has a fort, and bots the others', cast)
    await shot('joined')
    await closePages(page)
    await page.click('.go')
    await two.click('.go')
    await wait(500)
    await photo(two, 'rivals-lobby')
    say((await two.textContent('.pick')).includes('Ann starts it'), 'the friend waits for the owner')
    await two.keyboard.press('Enter')
    await wait(200)
    say(await page.evaluate(() => game.sim.battle.phase === 'lobby'), 'and cannot start it')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => game.sim.battle.phase === 'play', null, { timeout: 9000 })
    await wait(400)
    // Face to face in the open, and the bots out of it.
    await page.evaluate(() => {
      const b = game.sim.battle,
        m = b.contest.middle
      for (const h of b.heroes) if (h.player === null) h.until.stun = 1e9
      b.of(0).body.teleport(m.clone().setZ(m.z + 9))
      b.of(1).body.teleport(m.clone().setZ(m.z + 6.4))
    })
    await wait(500)
    await both(() => {
      game.yaw = game.sim.battle.me ? Math.PI : 0
      game.pitch = -0.1
    })
    await wait(300)
    await shot('face')
    await photo(two, 'rivals-face')
    const health = () => both(() => game.sim.battle.heroes.slice(0, 2).map(h => Math.round(h.health)))
    // The third swing can land after mouse-up. Compare the players after both have shown the full swing.
    const afterSwing = async attacker => {
      await Promise.all(
        [page, two].map(p =>
          p.waitForFunction(i => game.sim.battle.of(i).deed?.do !== 'swing', attacker, { timeout: 2000 }),
        ),
      )
      return health()
    }
    const was = await health()
    await two.mouse.move(720, 400)
    await two.mouse.down()
    await wait(1700)
    await photo(two, 'rivals-swing')
    await two.mouse.up()
    let now = await afterSwing(1)
    say(now[0][0] < was[0][0] && Math.abs(now[0][0] - now[1][0]) < 2, 'the friend’s sword hurts the owner', now)
    await page.mouse.move(720, 400)
    await page.mouse.down()
    await wait(1700)
    await shot('swing')
    await page.mouse.up()
    now = await afterSwing(0)
    say(now[0][1] < was[0][1] && Math.abs(now[0][1] - now[1][1]) < 2, 'and the other way round', now)
    // The friend walks, and is seen where they are.
    await two.keyboard.down('d')
    await wait(900)
    await two.keyboard.up('d')
    await wait(500)
    const at = await both(() =>
      game.sim.battle
        .of(1)
        .pos.toArray()
        .map(v => +v.toFixed(2)),
    )
    say(Math.hypot(...at[0].map((v, i) => v - at[1][i])) < 0.2, 'the friend is in the same place for both', at)
    // The flag goes home.
    await page.evaluate(() => {
      const b = game.sim.battle
      b.of(1).body.teleport(b.contest.pos.clone())
    })
    await wait(700)
    say((await both(() => game.sim.battle.contest.by?.player)).join() === '1,1', 'the friend has the flag')
    await photo(two, 'rivals-carry')
    await page.evaluate(() => {
      const b = game.sim.battle
      b.of(1).body.teleport(b.contest.homes[1].clone())
    })
    await wait(700)
    say((await both(() => game.sim.battle.of(1).flags)).join() === '1,1', 'and brings it home')
    await page.keyboard.press('Escape')
    await wait(300)
    await share(page)
    await shot('remove')
    const off = await page.evaluate(() => {
      const [a, b] = ['.crew button', '.crew button svg'].map(s => document.querySelector(s).getBoundingClientRect())
      return [a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2, a.width - a.height]
    })
    say(
      off.every(n => Math.abs(n) < 0.6),
      'the X is in the middle of its circle',
      off,
    )
    await page.click('.crew button')
    await wait(500)
    say((await two.textContent('.joining')).includes('removed'), 'the owner can remove somebody')
    say(await page.evaluate(() => game.sim.battle.heroes[1].player === null), 'and a bot has the fort back')
  },
  // The castle and the siege with a friend.
  async allies({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
    const pair = async (island, name) => {
      await openGame(page, island, name)
      const link = await page.inputValue('.invite input'),
        two = await page.context().newPage()
      await two.goto(link)
      await ready(two)
      await wait(400)
      await closePages(page)
      await page.click('.go')
      await two.click('.go')
      await wait(500)
      return { two, both: (f, a) => Promise.all([page, two].map(p => p.evaluate(f, a))) }
    }
    {
      const { two, both } = await pair('beacon-keep', 'Ann')
      await two.keyboard.press('4')
      await wait(500)
      const who = await both(() => game.sim.battle.of(1).hero.id)
      say(who.join() === 'wizard,wizard', 'the friend chooses a hero', who)
      await photo(two, 'allies-choose')
      await page.keyboard.press('Enter')
      await wait(800)
      await page.evaluate(() => {
        game.sim.battle.left = 0.2
      })
      await wait(7000)
      const n = await both(() => game.sim.battle.foes.length)
      say(n[1] > 8 && Math.abs(n[0] - n[1]) < 5, 'both see the horde', n)
      await two.keyboard.press('q')
      await wait(500)
      await photo(two, 'allies-wave')
      await shot('wave')
      const fps = await two.evaluate(
        () =>
          new Promise(done => {
            let n = 0
            const end = performance.now() + 1000
            const f = () => {
              n++
              if (performance.now() < end) requestAnimationFrame(f)
              else done(n)
            }
            f()
          }),
      )
      say(true, 'frames a second for the friend', fps)
      await two.close()
      await wait(400)
      say(await page.evaluate(() => game.sim.battle.of(1) === null), 'a bot takes over when they leave')
    }
    {
      const { two, both } = await pair('siege-isles', 'Ann')
      await page.keyboard.press('Enter')
      await wait(300)
      await photo(two, 'allies-ready')
      say((await page.evaluate(() => game.sim.match.phase)) === 'lobby', 'the siege waits for the friend')
      await two.keyboard.press('Enter')
      await wait(700)
      const phase = await both(() => game.sim.match.phase)
      say(phase.join() === 'build,build', 'and starts when they are ready', phase)
      await two.keyboard.press('1')
      await wait(500)
      await two.evaluate(() => {
        game.pitch = -0.5
      })
      await wait(300)
      await two.mouse.click(720, 400)
      await wait(600)
      const spent = await both(() => game.sim.match.spent(game.sim.match.of(1)))
      say(spent[0] > 0 && spent[0] === spent[1], 'the friend builds with their own coins', spent)
      await photo(two, 'allies-build')
      await page.keyboard.press('Enter')
      await two.keyboard.press('Enter')
      await wait(400)
      say((await both(() => game.sim.match.of(1).ready)).join() === 'true,true', 'both say they are ready')
      await page.evaluate(() => {
        game.sim.match.left = 0.1 // the bots take their time
      })
      await page.waitForFunction(() => game.sim.match.phase === 'play', null, { timeout: 12_000 })
      await two.waitForFunction(() => game.sim.match.phase === 'play')
      // Bots would sooner or later knock the friend out.
      await page.evaluate(() => {
        for (const g of game.sim.match.rules.guns.slice(2)) g.wait = 1e9
      })
      await wait(900) // for the owner to say how far it is loaded
      await two.waitForFunction(() => game.sim.match.rules.guns[game.sim.match.of(1).n].wait <= 0, null, {
        timeout: 9000,
      })
      await wait(300)
      await two.mouse.down()
      await wait(1000)
      await photo(two, 'allies-draw')
      await two.mouse.up()
      await wait(500)
      const fired = await both(() => {
        const m = game.sim.match,
          g = m.rules.guns[m.of(1).n]
        return +(game.sim.time - g.fired).toFixed(1)
      })
      say(
        fired.every(t => t > 0 && t < 1.5),
        'and fires',
        fired,
      )
      await photo(two, 'allies-fired')
      await shot('fired')
      // The friend picks up a phone, more or less: the map must follow their boulder from what it is told.
      await two.evaluate(() => {
        dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' }))
      })
      await two.waitForFunction(() => game.sling.on && game.sim.match.rules.guns[game.matching.me.n].wait <= 0, null, {
        timeout: 9000,
      })
      await wait(300)
      await two.evaluate(() => {
        const e = document.querySelector('.sling .surface'),
          send = (type, x, y) =>
            e.dispatchEvent(
              new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }),
            )
        game.sling.marks = []
        send('pointerdown', 720, 300)
        send('pointermove', 720, 430)
        send('pointerup', 720, 430)
      })
      const seen = await two
        .waitForFunction(() => game.sling.marks.length, null, { timeout: 8000 })
        .then(() =>
          two.evaluate(() => {
            const me = game.matching.me,
              at = game.sling.marks[0],
              from = game.sim.match.rules.stand(me)
            return Math.round(Math.hypot(at.x - from.x, at.z - from.z))
          }),
        )
        .catch(() => null)
      say(seen > 15 && seen < 60, 'and on a phone sees where their boulder came down', seen)
      await photo(two, 'allies-map')
      await page.keyboard.press('Escape')
      await page.click('.pause-actions .stop', { timeout: 3000 })
      await Promise.all([page, two].map(p => p.waitForSelector('.siege-setup .main:visible', { timeout: 3000 })))
      // Releasing the pointer is asynchronous, including when the owner ends the match remotely.
      await Promise.all(
        [page, two].map(p => p.waitForFunction(() => !document.pointerLockElement, null, { timeout: 1000 })),
      )
      const back = await both(() => game.playing && !game.sling.on && !!game.sim.match.of(1))
      say(back.every(Boolean), 'End match keeps the guest seated and frees both cursors', back)
      await page.click('.siege-setup .main')
      await two.click('.siege-setup .main')
      await Promise.all(
        [page, two].map(p => p.waitForFunction(() => game.sim.match.phase === 'build', null, { timeout: 3000 })),
      )
      say(true, 'both players can ready up for another match')
    }
  },
}

SCENES.rivals.startsItself = true
SCENES.rivals.long = 2
