// Accounts and friends, the lobby, and the list of open games.
import { ISLANDS } from '../../src/core/island.ts'
import { VERSION } from '../../src/net/messages.ts'
import { wait, closePages, share } from './help.mjs'
import { ready, slowRelay, photo } from './together-help.mjs'

const url = 'http://localhost:5191/'
/** Signs in with the local Firebase's stand-in for Google, and takes a username. */
async function signInAs(p, name, shot) {
  await p.goto(url)
  await ready(p)
  await p.click('.pals')
  const opened = p.waitForEvent('popup')
  await p.click('text=Sign in with Google')
  const w = await opened
  await w.waitForFunction(() => document.readyState === 'complete' && !!document.querySelector('.js-new-account'))
  await w.click('.js-new-account')
  await w.fill('#email-input', `${name.toLowerCase()}@example.test`)
  await w.click('#sign-in')
  await p.waitForSelector('text=Choose your username')
  if (shot) await shot('naming')
  await p.fill('.friends .find input', name)
  await p.keyboard.press('Enter')
  await p.waitForSelector('.friends .add-friend input')
}

export const SCENES = {
  // Two people sign in, become friends, see each other online, and one invites the other into a game.
  async friends({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      net = await slowRelay(),
      other = await page
        .context()
        .browser()
        .newContext({ viewport: { width: 1440, height: 810 } }),
      two = await other.newPage(),
      tag = Date.now().toString(36).slice(-5),
      [ann, bo] = [`Ann-${tag}`, `Bo-${tag}`],
      wrong = []
    two.on('pageerror', e => wrong.push(e.message))
    page.on('console', m => m.text().startsWith('Sign-in failed') && log('WRONG', m.text()))
    page.setDefaultTimeout(9000)
    two.setDefaultTimeout(9000)
    const signIn = (p, name) => signInAs(p, name, p === page ? shot : null)
    try {
      await Promise.all([signIn(page, ann), signIn(two, bo)])
      say(
        (await page.evaluate(() => game.together.nameOf(0) || document.querySelector('.together input').value)) === ann,
        'goes by the username',
      )
      await page.fill('[aria-label="Their username"]', bo.toUpperCase())
      await page.keyboard.press('Enter')
      await two.waitForSelector('text=Wants to be friends')
      say((await two.locator('.pals b:visible').innerText()) === '1', 'the menu shows a request is waiting')
      await photo(two, 'friends-request')
      await two.click('text=Accept')
      await page.waitForSelector('.friends li.online')
      await two.waitForSelector('.friends li.online')
      await shot('online')
      await page.evaluate(() => document.body.classList.add('touch'))
      for (const [n, width, height] of [
        ['sideways', 844, 390],
        ['upright', 390, 844],
      ]) {
        await page.setViewportSize({ width, height })
        await wait(250)
        await shot(`phone-${n}`)
      }
      await page.evaluate(() => document.body.classList.remove('touch'))
      await page.setViewportSize({ width: 1440, height: 810 })
      // Bo is playing when the invitation comes.
      await closePages(two)
      await two.click('.go')
      await page.evaluate(() => game.travel('four-forts')).catch(() => {})
      await page.waitForFunction(() => window.game?.sim.terrain.island.id === 'four-forts')
      await ready(page)
      await page.click('.go')
      await page.waitForSelector('.acts >> text=1 online')
      await shot('lobby')
      await page.keyboard.press('f')
      await page.click('.friends li.online >> text=Invite')
      await two.waitForSelector('.toast >> text=invites you to Four Forts')
      await photo(two, 'friends-invited')
      await two.evaluate(() => document.exitPointerLock())
      await two.waitForSelector('.friends >> text=Invites you to Four Forts')
      await wait(300)
      await photo(two, 'friends-invitation')
      await two.click('.friends li:has-text("Invites you to Four Forts") button:text-is("Join")')
      await two.waitForURL(/join=/)
      await ready(two)
      await page.waitForFunction(n => game.sim.battle.names.includes(n), bo)
      say(true, 'the friend took a place under their username')
      await page.click('.friends >> text=Account')
      await wait(200)
      await shot('account')
      await page.click('.friends .switch')
      await two.click('.pals')
      await two.waitForSelector('.friends li:not(.online)', { state: 'visible' })
      say(true, 'looking offline is seen at once')
      say(!wrong.length, 'no errors for the friend', wrong)
    } catch (e) {
      await shot('stuck')
      await photo(two, 'friends-stuck')
      throw e
    } finally {
      await other.close()
      await net.stop()
    }
  },
  // One asks a friend into a party from the friends page. The party begins there, and the two stay together from game to game.
  async friendsParty({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      net = await slowRelay(),
      other = await page
        .context()
        .browser()
        .newContext({ viewport: { width: 1440, height: 810 } }),
      two = await other.newPage(),
      tag = Date.now().toString(36).slice(-5),
      [ann, bo] = [`Ann-${tag}`, `Bo-${tag}`],
      wrong = [],
      /** Once this page has its game on that island with the other in it, as the party's host or its guest. */
      on = (p, island, hosting) =>
        p.waitForFunction(
          ([island, hosting]) => {
            const g = window.game
            return g?.sim.terrain.island.id === island && !!g.together.host === hosting && g.sim.others.size === 1
          },
          [island, hosting],
          { timeout: 40_000 },
        ),
      offer = '.friends li.online button:text-is("Invite to party")'
    page.on('pageerror', e => wrong.push(e.message))
    two.on('pageerror', e => wrong.push(e.message))
    page.setDefaultTimeout(15_000)
    two.setDefaultTimeout(15_000)
    try {
      await Promise.all([signInAs(page, ann), signInAs(two, bo)])
      await page.fill('[aria-label="Their username"]', bo)
      await page.keyboard.press('Enter')
      await two.waitForSelector('text=Wants to be friends')
      await two.click('text=Accept')
      await page.waitForSelector(offer)
      const [island, place] = await page.evaluate(() => [game.sim.terrain.island.id, game.sim.terrain.island.name])
      say(
        (await page.locator('.friends li.online button').allInnerTexts()).join() === 'Invite,Invite to party,⋯',
        'a friend who is online can be asked into this game, or into a party',
        await page.locator('.friends li.online button').allInnerTexts(),
      )
      await shot('party-offer')
      // With something built, so that they are asked where the party plays.
      const built = await page.evaluate(() => {
        const { build, terrain, character } = game.sim,
          pos = character.pos.clone()
        pos.x += 6
        pos.z += 6
        pos.y = terrain.heightAt(pos.x, pos.z)
        build.place('brick-2x4', 2, { pos, quat: game.stage.camera.quaternion.clone().identity() }, null, 'ground')
        game.idle = false
        game.save()
        return build.parts.size
      })
      await page.click(offer)
      await page.waitForURL(/[?&]party=[a-z0-9]{20}(&|$)/)
      const id = new URL(page.url()).searchParams.get('party')
      await page.click('.choosing .place:has-text("My world")', { timeout: 40_000 })
      await page.waitForFunction(() => window.game?.together.host, null, { timeout: 40_000 })
      say(
        (await page.evaluate(() => game.sim.build.parts.size)) === built,
        'who has built something is asked where their party plays, and finds it there',
      )
      say(new URL(page.url()).searchParams.get('island') === island, 'the party begins on the island they were on')
      await two.waitForSelector(`.toast >> text=${ann} invites you to their party on ${place}`, { timeout: 40_000 })
      say(true, 'the friend is asked once the party is there')
      say(await page.isVisible(`text=${bo} is invited to your party`), 'and the one who asked is told so')
      await two.waitForSelector(`.friends li:has-text("Invites you to their party on ${place}")`)
      await photo(two, 'friends-party-invitation')
      await two.click(`.friends li:has-text("Invites you to their party on ${place}") button:text-is("Join")`)
      await two.waitForURL(/[?&]party=/)
      say(new URL(two.url()).searchParams.get('party') === id, 'joining leads to the same party')
      await Promise.all([on(page, island, true), on(two, island, false)])
      say(true, 'both are in the party’s world, and the one who started it leads')
      // In a party there is one way to ask, and it is into the party.
      await page.click('.pals')
      await page.waitForSelector(offer)
      say(
        (await page.locator('.friends li.online button').allInnerTexts()).join() === 'Invite to party,⋯',
        'in a party every invitation is into it',
        await page.locator('.friends li.online button').allInnerTexts(),
      )
      await shot('party-in')
      await closePages(page)
      // The leader goes to another game, and the friend comes too.
      await page.click('.go')
      await page.evaluate(() => game.pause('home'))
      await page.waitForSelector('.go:not([disabled])')
      await page.click('.island-rail button:has-text("Amber Reach")')
      await page.click('.go')
      await page.click('text=Go together')
      await Promise.all([on(page, 'desert', true), on(two, 'desert', false)])
      say(true, 'when the leader changes games the friend comes along')
      say(!wrong.length, 'no errors on either page', wrong)
    } catch (e) {
      await shot('party-stuck')
      await photo(two, 'friends-party-stuck')
      throw e
    } finally {
      await other.close()
      await net.stop()
    }
  },
  // From the lobby alone, without the menu: one key makes the game public, and the list there fills up.
  async lobby({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      visit = async w => {
        await page.evaluate(w => game.travel(w), w).catch(() => {})
        await page.waitForFunction(w => window.game?.sim.terrain.island.id === w, w)
        await ready(page)
        await page.click('.go')
        await wait(500)
      },
      text = s => page.locator(s).first().innerText()
    await visit('four-forts')
    say(
      /Just you and bots/.test(await text('.pick')) && /Make public/.test(await text('.pick')),
      'says that nobody can join yet',
    )
    await shot('closed')
    await page.setViewportSize({ width: 1000, height: 640 })
    await wait(400)
    await shot('small')
    // Everybody has to be in view, however narrow the window.
    for (const [width, height] of [
      [1000, 640],
      [1074, 1120],
      [800, 900],
    ]) {
      await page.setViewportSize({ width, height })
      await wait(500)
      const at = await page.evaluate(() =>
        game.sim.battle.heroes.map(f => ((f.pos.clone().project(game.stage.camera).x + 1) / 2) * innerWidth),
      )
      say(
        Math.min(...at) > width * 0.07 && Math.max(...at) < width * 0.93,
        `all four are in view at ${width} by ${height}`,
        at.map(Math.round),
      )
    }
    await shot('narrow')
    await page.setViewportSize({ width: 1074, height: 1120 })
    await wait(500)
    await shot('tall')
    await page.setViewportSize({ width: 1440, height: 810 })
    await wait(300)
    await page.keyboard.press('p')
    await page.waitForSelector('.acts .on')
    await wait(300)
    await shot('public')
    const two = await page.context().newPage()
    await two.goto(page.url())
    await ready(two)
    await share(two)
    await two.fill('.together input', 'Bo')
    await two.keyboard.press('Enter')
    await closePages(two)
    await two.click('.opens.some', { timeout: 15_000 })
    await two.click('.world')
    await two.waitForURL(/join=/)
    await ready(two)
    await two.click('.go')
    await wait(700)
    const list = await text('.seats')
    say(
      /You/.test(list) &&
        /2 places left/.test(await text('.pick .note')) &&
        /Bo\b/.test(list) &&
        list.match(/Open/g).length === 2,
      'the owner sees who has joined',
      list,
    )
    await shot('joined')
    await page.click('.lobby-back')
    say(
      (await page.isVisible('.island-rail')) && (await page.evaluate(() => game.together.shared)),
      'the owner can go back without disconnecting friends',
    )
    await page.click('.go')
    await page.waitForSelector('.setup .invite .on')
    say(/Bo\b/.test(await text('.seats')), 'Resume keeps the guest and public listing')
    await photo(two, 'lobby-friend')
    say(!/ublic/.test(await two.locator('.acts').first().innerText()), 'and the friend has no such keys')
    await two.keyboard.press('p')
    await page.keyboard.press('p')
    await page.waitForSelector('.acts >> text=Make public')
    say(await page.evaluate(() => game.together.shared), 'taken off the list, the friend stays')
    await two.close()
    await page.evaluate(() => game.together.closeIsland())
    await visit('beacon-keep')
    await shot('castle')
    await page.setViewportSize({ width: 1000, height: 640 })
    await wait(400)
    await shot('castle-small')
    await visit('siege-isles')
    await shot('siege')
    await page.keyboard.press('p')
    await page.waitForSelector('.matchcard .acts .on')
    say(await page.evaluate(() => game.sim.match.phase === 'lobby'), 'the siege can be made public too')
  },
  // Finding a game: the button on the menu, the window, the types, and hosting from there.
  async games({ page, shot, log }) {
    const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
      strip = p => p.getAttribute('.opens', 'title'),
      wrong = []
    await page.waitForSelector('.opens[title^="No open"]', { timeout: 15_000 })
    say(/No open games/.test(await strip(page)), 'says that there are none', await strip(page))
    await shot('none')
    await page.click('.opens')
    await wait(300)
    say((await page.locator('.hosts button').count()) === ISLANDS.length, 'offers every island to host')
    await shot('empty')
    // Somebody hosts on each of three islands, straight from the window.
    const host = await page.context().newPage()
    host.on('pageerror', e => wrong.push(e.message))
    await host.goto(page.url())
    await ready(host)
    await host.evaluate(() => game.together.callMe('Ann'))
    await host.click('.opens', { timeout: 15_000 })
    await host.click('.hosts >> text=Four Forts')
    await host.waitForFunction(() => window.game?.together.sharing.listed && game.playing, null, { timeout: 30_000 })
    say(true, 'one click hosts a public game on another island, and goes into its lobby')
    await photo(host, 'games-hosting')
    // The others only say what a host of this version would, one of them a stranger with a tale to tell.
    await page.evaluate(v => {
      const board = new BroadcastChannel('snapyard-list'),
        all = [
          ['siege-isles', 'Bo', 'Round 2', 1],
          ['beacon-keep', 'Cy', 'Wave 3 of 7', 2],
          ['training-ground', 'Di', 'About to start', 2],
          ['island', 'Ed', 'Building', 3],
          ['made-up', '<img src=x onerror=alert(1)>', '<b>Free coins</b> at every place you can think of', 3],
        ]
      board.onmessage = e => {
        if (e.data !== 'activity') return
        all.forEach(([i, h, s, free], n) =>
          board.postMessage({ code: `other${n}`, free, text: JSON.stringify({ i, n: 'Moon <i>Base</i>', h, s, v }) }),
        )
      }
    }, VERSION)
    await page.waitForFunction(() => document.querySelectorAll('.world').length === 6, null, { timeout: 30_000 })
    await wait(300)
    const rows = () => page.locator('.world').allInnerTexts(),
      order = async () => (await rows()).map(r => r.split('\n')[0]).join()
    say(/^Training Ground,Four Forts,/.test(await order()), 'those about to start come first', await order())
    await shot('list')
    await page.click('.games .choice >> text=Most players')
    say(/^Siege Isles,/.test(await order()), 'or the fullest', await order())
    say(
      (await page.locator('.world b, .world img[src=x]').count()) === 0,
      'a stranger’s words stay words',
      (await rows()).at(-1),
    )
    await page.click('.kinds >> text=Fort battles')
    say((await rows()).length === 1 && (await order()) === 'Siege Isles', 'one type at a time', await rows())
    say((await page.locator('.hosts button').count()) === 1, 'and hosting offers that type too')
    await shot('type')
    await page.setViewportSize({ width: 700, height: 640 })
    await page.click('.kinds >> text=All')
    await wait(300)
    await shot('small')
    await page.setViewportSize({ width: 390, height: 664 })
    await wait(200)
    say(
      await page.evaluate(() => {
        const edge = document.querySelector('.worlds').getBoundingClientRect().right
        return [...document.querySelectorAll('.world em')].every(e => e.getBoundingClientRect().right <= edge)
      }),
      'every Join is in reach on a phone',
    )
    await shot('phone')
    await page.keyboard.press('Escape')
    await wait(200)
    say(!(await page.evaluate(() => document.querySelector('.games').open || game.playing)), 'Esc closes it')
    await shot('menu-small')
    await page.setViewportSize({ width: 1440, height: 810 })
    await wait(200)
    say(/6 open games/.test(await strip(page)), 'the menu says how many', await strip(page))
    say(
      (await page.textContent('.place[data-island="siege-isles"] .player-count')) === '3 players',
      'the island includes the host and two guests',
    )
    say(
      (await page.locator('.place').first().getAttribute('data-island')) === 'siege-isles',
      'the busiest island comes first',
    )
    await shot('strip')
    for (const [width, height] of [
      [1440, 810],
      [1180, 680],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height })
      await wait(200)
      const [box, sign] = await page.evaluate(() =>
        ['.opening .title', '.opens'].map(q => document.querySelector(q).getBoundingClientRect().toJSON()),
      )
      say(
        sign.top >= 0 && sign.top < box.bottom && sign.left > box.right && sign.right < width - 10,
        `the games button is clear of the logo at ${width} by ${height}`,
      )
      await shot(`strip-${width}`)
    }
    await page.setViewportSize({ width: 1440, height: 810 })
    await page.click('.opens')
    await page.click('.world >> text=Four Forts')
    await page.waitForURL(/join=/)
    await ready(page)
    say((await page.evaluate(() => game.sim.terrain.island.id)) === 'four-forts', 'and joins the one chosen')
    say(!(await page.isVisible('.opens')), 'a guest is not offered other games')
    await host.keyboard.press('Escape')
    await wait(300)
    say(!(await host.isVisible('.opens')), 'nor is a host with a guest')
    say(!wrong.length, 'no errors for the host', wrong)
    await host.close()
  },
}

SCENES.games.long = 2
SCENES.friends.online = true
SCENES.friendsParty.online = true
