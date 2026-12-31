// A player's own worlds: the button beside Start, the window that has them, and what a party's leader is asked. On every size of screen.
import { isReady, picture, share, wait } from './help.mjs'
import { ready, slowRelay } from './together-help.mjs'

const SIZES = [
    ['desktop', { width: 1440, height: 810 }],
    ['tall', { width: 390, height: 844 }],
    ['wide', { width: 844, height: 390 }],
    ['small', { width: 320, height: 568 }],
  ],
  LONGEST = 'Wonderful Windmill Workshop!'
/** A picture at each size, and whether everything that can be pressed is on the screen and clear of the rest. */
const sizes = say => async (p, name, clear) => {
  for (const [size, viewport] of SIZES) {
    await p.setViewportSize(viewport)
    await p.evaluate(
      () =>
        document.querySelector('dialog[open]')?.contains(document.activeElement) &&
        document.activeElement.scrollIntoView({ block: 'nearest' }),
    )
    await wait(300)
    await picture(p, `${name}-${size}`)
    const off = await p.evaluate(clear => {
      const box = e => e.getBoundingClientRect(),
        shown = s => [...document.querySelectorAll(s)].filter(e => e.checkVisibility() && box(e).width),
        out = shown('#ui button, #ui input, .in-world')
          .filter(e => !e.closest('.rail-list, .island-filters') && (box(e).left < -1 || box(e).right > innerWidth + 1))
          .map(e => `off the side: ${e.className || e.textContent}`),
        wide = shown('dialog[open], dialog[open] .pages, .sheet')
          .filter(e => e.scrollWidth > e.clientWidth + 1)
          .map(e => `scrolls sideways: ${e.className}`),
        over = clear
          ? shown('.in-world').flatMap(e =>
              shown('.go, .actions .control, .tools button, .social button, .utilities button, .island-copy p')
                .filter(o => o !== e && !e.contains(o))
                .filter(o => {
                  const [a, b] = [box(e), box(o)]
                  return a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
                })
                .map(o => `under the world: ${o.className || o.textContent}`),
            )
          : []
      return [...out, ...wide, ...over]
    }, clear)
    say(!off.length, `${name} fits, ${size}`, off)
  }
  await p.setViewportSize(SIZES[0][1])
  await wait(200)
}
/** Puts a brick on the ground and saves. How many pieces stand there. */
const builds = p =>
  p.evaluate(() => {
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
const pieces = p => p.evaluate(() => game.sim.build.parts.size),
  first = p => p.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('snapyard-3')).places)),
  open = p => p.click('button.in-world'),
  row = name => `.own-worlds li:has(strong:text-is("${name}"))`

export async function worlds({ page, log }) {
  const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
    look = sizes(say),
    /** Does something that has the page load again. */
    goes = async what => {
      await page.evaluate(() => (window.before = true))
      await what()
      await page.waitForFunction(() => !window.before)
      await isReady(page)
    }
  say((await page.innerText('button.in-world')).trim() === 'My world', 'with one world there is a word beside Controls')
  await look(page, 'worlds-one', true)
  const fresh = await pieces(page),
    mine = await builds(page),
    was = await first(page)
  await open(page)
  await look(page, 'worlds-picker-one')
  say(!(await page.locator('.own-worlds .trash').count()), 'the only world cannot be deleted')
  await page.click('.own-worlds .make')
  await page.keyboard.type(LONGEST)
  await look(page, 'worlds-new')
  await goes(() => page.keyboard.press('Enter'))
  say((await page.innerText('button.in-world strong')) === LONGEST, 'a new world is open once it is made')
  say((await pieces(page)) === fresh, 'with nothing in it but what a new island has', [await pieces(page), fresh])
  await builds(page)
  say((await first(page)) === was, 'what is built there leaves the first world as it was')
  await look(page, 'worlds-several', true)
  // Two more, as they are kept.
  await page.evaluate(() => {
    for (const [id, name, days, desert] of [
      ['aaaaaaaaaa', 'Bram and Juno', 1, 0],
      ['bbbbbbbbbb', 'Race tracks', 13, 1204],
    ]) {
      const at = Date.now() - days * 864e5,
        many = n => Array.from({ length: n }, () => ({}))
      localStorage.setItem(`snapyard-card-${id}`, JSON.stringify({ name, made: at, at }))
      if (desert)
        localStorage.setItem(
          `snapyard-w-${id}`,
          JSON.stringify({ places: { desert: { build: { parts: many(desert) } } } }),
        )
    }
  })
  await open(page)
  await look(page, 'worlds-most')
  say(await page.isDisabled('.own-worlds .make'), 'with four there can be no other')
  say(/^4 worlds is the most/.test(await page.innerText('.own-worlds .no-more')), 'and it says why')
  await page.click(`${row('Race tracks')} button:text-is("Delete")`)
  await wait(400)
  await look(page, 'worlds-delete')
  await page.keyboard.press('Escape')
  say(await page.isVisible(row('Race tracks')), 'Escape keeps it')
  await page.click(`${row('Race tracks')} button:text-is("Delete")`)
  await wait(400)
  await page.click('.own-worlds button:text-is("Delete it")')
  say(
    !(await page.isVisible(row('Race tracks'))) && (await page.isEnabled('.own-worlds .make')),
    'deleting frees a place',
  )
  say(
    await page.evaluate(() => !Object.keys(localStorage).some(k => k.includes('bbbbbbbbbb'))),
    'and nothing of it is left',
  )
  await look(page, 'worlds-picker')
  await page.click(`${row('Bram and Juno')} [aria-label="Rename Bram and Juno"]`)
  await page.keyboard.type('Bram')
  await look(page, 'worlds-rename')
  await page.keyboard.press('Enter')
  say(await page.isVisible(row('Bram')), 'a world is renamed')
  await goes(() => page.click(`${row('My world')} .pick`))
  say((await pieces(page)) === mine, 'back in the first world all is as it was', [await pieces(page), mine])
  // An island for a game keeps nothing, so there is no world there.
  await page.click('.browse')
  await page.fill('.island-search input', 'four forts')
  await page.click('.result')
  say(!(await page.isVisible('.in-world')), 'a hero battle has no world beside Start')
}

export async function worldsParty({ page, log }) {
  const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
    look = sizes(say),
    net = await slowRelay(),
    home = 'http://localhost:5191/',
    link = id => `${home}?party=${id.padEnd(24, '7')}&island=island`,
    wrong = [],
    contexts = [],
    somebody = async name => {
      const c = await page.context().browser().newContext({ viewport: SIZES[0][1] })
      contexts.push(c)
      await c.addInitScript(n => location.protocol === 'http:' && localStorage.setItem('snapyard-name', n), name)
      const p = await c.newPage()
      p.on('pageerror', e => wrong.push(e.message))
      return p
    },
    leads = p =>
      p.waitForFunction(() => window.game?.together.host && !document.querySelector('.go')?.disabled, null, {
        timeout: 60_000,
      })
  try {
    const ada = await somebody('Ada'),
      bo = await somebody('Bo')
    for (const p of [ada, bo]) {
      await p.goto(home)
      await ready(p)
    }
    const mine = await builds(ada),
      was = await first(ada)
    await builds(bo)
    const theirs = await first(bo)
    await ada.goto(link('one'))
    await ada.waitForSelector('.choosing')
    say(
      await ada.isVisible('.choosing :text("Where will your party build?")'),
      'a leader with something built is asked',
    )
    // The three small ones take a moment each, and there are thirty seconds.
    await look(ada, 'worlds-ask')
    await ada.click('.choosing .fresh')
    await ada.keyboard.type('Skyhaven')
    await picture(ada, 'worlds-ask-new')
    await ada.keyboard.press('Enter')
    await leads(ada)
    await bo.goto(link('one'))
    await bo.waitForFunction(() => window.game?.together.guest && !document.querySelector('.go')?.disabled, null, {
      timeout: 60_000,
    })
    say(!(await bo.isVisible('.choosing')), 'who comes to a party that is there is asked nothing')
    say((await ada.innerText('.in-world strong')) === 'Skyhaven', 'the leader sees the name of the world')
    say((await bo.innerText('.in-world strong')) === 'Ada’s world', 'and the other whose it is')
    say((await ada.locator('button.in-world').count()) === 0, 'which stays while the party plays')
    await look(bo, 'worlds-member-menu', true)
    await share(ada)
    await bo.click('.pals')
    await bo.click('.turn button:text-is("Players")')
    say((await ada.innerText('.party-world h2')) === 'Skyhaven', 'so says the party’s page of the leader')
    say((await bo.innerText('.party-world h2')) === 'Ada’s world', 'and that of the other')
    await look(ada, 'worlds-party')
    await look(bo, 'worlds-member')
    const built = await builds(ada)
    say(built !== mine || built > 0, 'the party builds', built)
    await bo.evaluate(() => game.save())
    say((await first(ada)) === was, 'the leader’s first world is as it was')
    say((await first(bo)) === theirs, 'and so is what the other has')
    say(
      await bo.evaluate(() => !Object.keys(localStorage).some(k => /^snapyard-(w|card)-/.test(k))),
      'and nothing of the party’s is kept there',
    )
    // The next session: another link, and the same world.
    await bo.goto('about:blank')
    await ada.goto(link('two'))
    await ada.click('.choosing .place:has-text("Skyhaven")')
    await leads(ada)
    say((await pieces(ada)) === built, 'the next time they play it is all there', [await pieces(ada), built])
    // At the most worlds a place can be freed from the question itself, and no answer opens a new one.
    await ada.evaluate(() => {
      for (const id of ['aaaaaaaaaa', 'bbbbbbbbbb'])
        localStorage.setItem(
          `snapyard-card-${id}`,
          JSON.stringify({ name: id[0] === 'a' ? 'Bram' : 'Race tracks', made: 1 }),
        )
    })
    await ada.goto(link('three'))
    await ada.waitForSelector('.choosing')
    // As the page before left them.
    const skyhaven = await ada.evaluate(() =>
      JSON.stringify(Object.entries(localStorage).filter(([k]) => /^snapyard-w-/.test(k))),
    )
    say(await ada.isDisabled('.choosing .fresh'), 'with four there can be no new one')
    await look(ada, 'worlds-ask-most')
    await ada.click('.choosing li:has-text("Race tracks") button:text-is("Delete")')
    await wait(400)
    await picture(ada, 'worlds-ask-delete')
    await ada.click('.choosing button:text-is("Delete it")')
    say(await ada.isEnabled('.choosing .fresh'), 'until one is deleted')
    await leads(ada)
    const name = await ada.innerText('.in-world strong')
    say(/^Party, /.test(name), 'without an answer it is a new world', name)
    say(
      (
        await ada.evaluate(() =>
          JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('snapyard-w-'))),
        )
      ).includes(skyhaven.slice(1, -1)) && (await first(ada)) === was,
      'and the others are as they were',
    )
    // Who has only looked at the game has an island saved as well, and nothing to choose.
    const cy = await somebody('Cy')
    await cy.goto(home)
    await ready(cy)
    await cy.goto(link('four'))
    say(!!(await first(cy)), 'closing the page has saved the island')
    await leads(cy)
    say(
      await cy.evaluate(
        () =>
          sessionStorage.getItem('snapyard-party-world')?.includes('first') &&
          !Object.keys(localStorage).some(k => k.startsWith('snapyard-card-')),
      ),
      'who has built nothing plays in their first world without being asked',
      await cy.evaluate(() => sessionStorage.getItem('snapyard-party-world')),
    )
    say(!wrong.length, 'no errors', wrong)
  } finally {
    for (const c of contexts) await c.close().catch(() => {})
    await net.stop()
  }
}

/** Somebody who was let in takes a piece away, and the owner has the world back as it was before they came. */
export async function worldsBefore({ page, log }) {
  const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
    look = sizes(say),
    net = await slowRelay(),
    home = 'http://localhost:5191/',
    wrong = [],
    other = await page.context().browser().newContext({ viewport: SIZES[0][1] }),
    two = await other.newPage()
  for (const p of [page, two]) p.on('pageerror', e => wrong.push(e.message))
  try {
    await page.goto(home)
    await ready(page)
    const was = await builds(page)
    await open(page)
    say(!(await page.locator('.before').count()), 'nobody has come, so there is nothing to go back to')
    await page.click('.own-worlds .shut')
    await page.evaluate(() => game.together.openIsland())
    const code = await page.evaluate(() => game.together.code)
    await two.goto(`${home}?join=${code}`)
    await two.waitForFunction(() => window.game?.together.guest && !document.querySelector('.go')?.disabled, null, {
      timeout: 60_000,
    })
    await page.waitForFunction(() => game.sim.others.size === 1)
    await two.evaluate(() => {
      const last = Math.max(...game.sim.build.parts.keys())
      game.together.do({ do: 'remove', id: last })
    })
    await page.waitForFunction(n => game.sim.build.parts.size === n - 1, was, { timeout: 15_000 })
    await page.evaluate(() => game.save())
    await open(page)
    await look(page, 'worlds-before')
    await page.click('.own-worlds .before')
    await look(page, 'worlds-before-ask')
    say(/disconnected/.test(await page.innerText('.going-back')), 'it says that the game ends')
    await page.evaluate(() => (window.before = true))
    await page.click('.going-back button:text-is("Restore")')
    await page.waitForFunction(() => !window.before)
    await ready(page)
    say((await pieces(page)) === was, 'all of it stands again', [await pieces(page), was])
    await open(page)
    say(!(await page.locator('.before').count()), 'and the copy is used up')
    say(!wrong.length, 'no errors', wrong)
  } finally {
    await other.close()
    await net.stop()
  }
}

export const SCENES = { worlds, worldsBefore, worldsParty }
worldsParty.online = true
worldsBefore.online = true
worlds.long = 2
worldsBefore.long = 2
worldsParty.long = 4
