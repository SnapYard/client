// One link that brings people together, over the relay, and a party that stays together from island to island.
import { closePages, picture, share, wait } from './help.mjs'
import { slowRelay } from './together-help.mjs'

const url = 'http://localhost:5191/',
  slow = Number(process.env.SLOW) || 1,
  link = (id, island) => `${url}?party=${id.padEnd(24, '7')}&island=${island}`

/** Somewhere to play parties, and people to play them. */
async function yard({ page, log }) {
  const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
    net = await slowRelay(),
    others = [],
    wrong = [],
    somebody = async (name, viewport = { width: 960, height: 540 }) => {
      const c = await page.context().browser().newContext({ viewport })
      others.push(c)
      await c.addInitScript(n => location.protocol === 'http:' && localStorage.setItem('snapyard-name', n), name)
      const p = await c.newPage()
      p.on('pageerror', e => wrong.push(e.message))
      return p
    },
    /** Once this page has its game on that island, with so many others, as host or guest. */
    on = (p, island, others, hosting, ms = 40_000) =>
      p.waitForFunction(
        ([island, others, hosting]) => {
          const g = window.game
          return (
            g?.sim.terrain.island.id === island &&
            !!g.together.host === hosting &&
            g.sim.others.size === others &&
            !document.querySelector('.go')?.disabled
          )
        },
        [island, others, hosting],
        { timeout: ms },
      ),
    code = p => p.evaluate(() => game.together.worldCode),
    toast = (p, text) => p.waitForSelector(`text=${text}`, { timeout: 15_000 }).then(() => true)
  return {
    say,
    others,
    wrong,
    somebody,
    on,
    code,
    toast,
    async end() {
      for (const c of others) await c.close().catch(() => {})
      await net.stop()
    },
  }
}

export async function party({ page, log }) {
  const { say, wrong, somebody, on, code, toast, end } = await yard({ page, log })
  try {
    await page.goto(link('nowhere', 'no-such-place'))
    await page.waitForSelector('text=That island isn’t here')
    say(await page.isVisible('text=Play on Green Isle'), 'an island that does not exist is said to, with a way on')
    await page.goto('about:blank')

    // Two at the same moment. One of them is on a phone.
    const a = await somebody('Ada'),
      b = await somebody('Bo', { width: 390, height: 844 }),
      from = Date.now(),
      came = await Promise.all(
        [a, b].map(async p => {
          await p.goto(link('first', 'island'))
          await p.waitForFunction(() => window.game?.sim.others.size === 1, null, { timeout: 40_000 })
          return Date.now() - from
        }),
      ),
      first = (await a.evaluate(() => !!game.together.host)) ? a : b,
      second = first === a ? b : a,
      [lead, next] = first === a ? ['Ada', 'Bo'] : ['Bo', 'Ada']
    await on(first, 'island', 1, true)
    await on(second, 'island', 1, false)
    say(true, 'of two who come at once one leads and the other joins, on the island of the link')
    log('a first visit, from nothing to a world with both in it, in ms', JSON.stringify(came), 'SLOW', slow)

    // Who has built nothing yet is not asked for a world. The party plays in the one that they have, and it is kept there.
    await first.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('snapyard-3') ?? '{}')
      localStorage.setItem('snapyard-3', JSON.stringify({ ...s, world: 'island', places: { island: { mine: 'yes' } } }))
    })
    await first.click('.go')
    await second.click('.go')
    await first.evaluate(() => game.pause('home'))
    await first.waitForSelector('.go:not([disabled])')
    await first.click('.island-rail button:has-text("Amber Reach")')
    await first.click('.go')
    say(await toast(first, 'Your party comes with you'), 'the leader hears that the party comes along')
    await picture(first, 'party-go')
    const left = Date.now()
    await first.click('text=Go together')
    say(await toast(second, `Following ${lead} to Amber Reach`), 'the other is told where they are going')
    await picture(second, 'party-following')
    await Promise.all([on(first, 'desert', 1, true), on(second, 'desert', 1, false)])
    say(true, 'and both arrive in the leader’s new world')
    log('a move, until both are there, in ms', Date.now() - left)
    say(await second.evaluate(() => game.playing), 'and play on without pressing anything')
    say(
      (await first.evaluate(() => JSON.parse(localStorage.getItem('snapyard-3')).places.island.mine)) === 'yes',
      'what the party left on the first island is still in its leader’s world',
    )
    await wait(500)
    await picture(second, 'party-arrived')

    // The leader loads the page again, and still leads.
    await first.reload()
    await Promise.all([on(first, 'desert', 1, true), on(second, 'desert', 1, false)])
    say(true, 'a leader who loads the page again still leads')

    // The leader closes the page.
    const was = await code(first)
    const [told] = await Promise.all([toast(second, `${lead} has left`), first.goto('about:blank')])
    say(told, 'when the leader goes the other is told')
    await picture(second, 'party-left')
    await on(second, 'desert', 0, true)
    say((await code(second)) !== was, 'and leads on a new world of the same island')
    say(await toast(second, 'You lead the party now'), 'and hears so')
    await picture(second, 'party-leads')
    // Somebody new finds them there, whatever the link says.
    const third = await somebody('Cy')
    await third.goto(link('first', 'island'))
    await on(third, 'desert', 1, false)
    say(true, 'who comes later lands where the party is now')
    await second.evaluate(() => {
      document.querySelector('.leave')?.click()
    })
    await third.waitForFunction(() => window.game?.together.host, null, { timeout: 40_000 })
    say(
      await toast(third, 'You lead the party now'),
      'a leader can leave the party from the menu, and the next one leads',
      next,
    )
    await second.waitForFunction(() => !location.search && window.game && !game.together.host, null, {
      timeout: 40_000,
    })
    say(!wrong.length, 'no errors', wrong)
  } finally {
    await end()
  }
}

/** Who comes when there is no room, and who is still on the way when the leader goes. */
export async function partyfull({ page, log }) {
  const { say, others, wrong, somebody, on, toast, end } = await yard({ page, log })
  try {
    // A leader who goes while the other is still loading.
    const early = await somebody('Ivy'),
      late = await somebody('Jo')
    await early.goto(link('third', 'island'))
    await on(early, 'island', 0, true)
    let hold = true
    await late.route('**/*.glb', async r => {
      while (hold) await wait(100)
      await r.continue().catch(() => {})
    })
    await late.goto(link('third', 'island'), { waitUntil: 'commit' })
    await early.waitForFunction(() => game.together.host.guests.size === 1, null, { timeout: 40_000 })
    await early.goto('about:blank')
    await late.waitForFunction(() => performance.getEntriesByType('navigation')[0].type === 'reload', null, {
      timeout: 40_000,
    })
    hold = false
    await on(late, 'island', 0, true)
    say(true, 'one who was still loading when the leader left leads as well')
    for (const c of others.splice(0)) await c.close()

    // Four places, then another party. Most stay on their loading screens, which is quicker.
    const four = []
    for (const n of ['Di', 'Ed', 'Flo', 'Gus']) {
      const p = await somebody(n)
      await p.route('**/*.glb', () => {})
      await p.goto(link('second', 'island'), { waitUntil: 'commit' })
      four.push(p)
      await wait(300 * slow)
    }
    const fifth = await somebody('Hal', { width: 390, height: 844 })
    await wait(1500 * slow)
    await fifth.goto(link('second', 'island'))
    await on(fifth, 'island', 0, true)
    say(await toast(fifth, 'That party is full. You lead a new one'), 'a fifth has a party of their own, and is told')
    await picture(fifth, 'party-fifth')
    const under = await fifth.evaluate(() => {
      const t = document.querySelector('.toast').getBoundingClientRect()
      return [...document.querySelectorAll('.sheet button, .sheet a, .sheet h1, .sheet p, .sheet .title')]
        .filter(e => {
          const r = e.getBoundingClientRect()
          return (
            e.checkVisibility() &&
            r.left < t.right &&
            t.left < r.right &&
            r.top < t.bottom &&
            t.top < r.bottom &&
            r.width
          )
        })
        .map(e => e.className || e.textContent)
    })
    say(!under.length, 'and those words cover nothing on a phone', under)
    say(!wrong.length, 'no errors', wrong)
  } finally {
    await end()
  }
}

/** A party of two goes to every island in turn. Each has to take a leader and a guest who arrive that way. */
export async function partygames({ page, log }) {
  const { ISLANDS } = await import('../../src/core/island.ts'),
    net = await slowRelay(),
    say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
    wrong = [],
    other = await page
      .context()
      .browser()
      .newContext({ viewport: { width: 390, height: 844 } }),
    friend = await other.newPage()
  for (const p of [page, friend]) p.on('pageerror', e => wrong.push(e.message))
  try {
    await page.goto(link('tour', 'island'))
    await page.waitForFunction(() => window.game?.together.host, null, { timeout: 40_000 })
    await friend.goto(link('tour', 'island'))
    await friend.waitForFunction(() => window.game?.together.guest, null, { timeout: 40_000 })
    for (const { id, name } of [...ISLANDS.slice(1), ISLANDS[0]]) {
      await page.evaluate(to => game.travel(to, true), id)
      const there = p =>
        p.waitForFunction(
          to => {
            const g = window.game
            return (
              g?.sim.terrain.island.id === to && g.playing && (g.together.host?.guests.size === 1 || g.together.guest)
            )
          },
          id,
          { timeout: 40_000 },
        )
      await Promise.all([page, friend].map(there))
      await page.waitForFunction(() => [...game.together.host.guests.values()].every(g => g.ready), null, {
        timeout: 20_000,
      })
      await wait(1200)
      const [a, b] = await Promise.all(
        [page, friend].map(p =>
          p.evaluate(() => {
            const { battle, match, football } = game.sim
            return {
              me: game.together.myId,
              phase: football?.field.phase ?? battle?.phase ?? match?.phase ?? 'free',
              // A hero, or a plot, is given to whoever comes.
              seat: battle ? !!battle.of(game.together.myId) : match ? !!match.of(game.together.myId) : true,
            }
          }),
        ),
      )
      say(a.phase === b.phase && b.me > 0 && a.seat && b.seat, `${name} takes a party`, [a, b])
      await picture(friend, `partygames-${id}`)
    }
    say(!wrong.length, 'no errors', wrong)
  } finally {
    await other.close()
    await net.stop()
  }
}

// The leader hands the party to somebody else, at the main menu. The party plays in the new leader's world, and each keeps what was built in theirs.
export async function partylead({ page, log }) {
  const { say, wrong, somebody, on, end } = await yard({ page, log })
  try {
    const ada = await somebody('Ada'),
      bo = await somebody('Bo'),
      cy = await somebody('Cy'),
      all = (lead, island = 'island') => Promise.all([ada, bo, cy].map(p => on(p, island, 2, p === lead))),
      /** Whether a page has said this since it loaded. Notes come and go, so each page keeps what it showed. */
      told = (p, text) =>
        p
          .waitForFunction(text => window.said?.some(t => t.includes(text)), text, { timeout: 20_000 })
          .then(() => true)
          .catch(async () => (log('said instead', JSON.stringify(await p.evaluate(() => window.said))), false)),
      pieces = p => p.evaluate(() => game.sim.build.parts.size),
      /** What somebody has of their own: their islands, and the builds that they saved. */
      own = p =>
        p.evaluate(() =>
          JSON.stringify([
            JSON.parse(localStorage.getItem('snapyard-3') ?? '{}').places,
            localStorage.getItem('snapyard-builds'),
          ]),
        ),
      /** How many pieces are kept in their first world, on the island of the party. */
      stands = async p => JSON.parse(await own(p))[0].island.build.parts.length,
      menu = async p => {
        await p.evaluate(() => game.pause('home'))
        await p.waitForSelector('.go:not([disabled])')
        await share(p)
      }
    for (const p of [ada, bo, cy])
      await p.context().addInitScript(() => {
        window.said = []
        new MutationObserver(() => {
          const t = document.querySelector('.toast')?.textContent
          if (t && window.said.at(-1) !== t) window.said.push(t)
        }).observe(document, { subtree: true, childList: true, characterData: true })
      })
    await ada.goto(link('lead', 'island'))
    await on(ada, 'island', 0, true)
    await bo.goto(link('lead', 'island'))
    await on(bo, 'island', 1, false)
    await cy.goto(link('lead', 'island'))
    await all(ada)
    for (const p of [ada, bo])
      await p.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('snapyard-3') ?? '{}')
        localStorage.setItem(
          'snapyard-3',
          JSON.stringify({ ...s, world: 'island', places: { island: { mine: 'yes' } } }),
        )
      })
    // The leader builds on the party's island.
    await ada.click('.go')
    const [fresh, built] = await ada.evaluate(() => {
      const { build, terrain, character } = game.sim,
        pos = character.pos.clone()
      pos.x += 6
      pos.z += 6
      pos.y = terrain.heightAt(pos.x, pos.z)
      const fresh = build.parts.size
      build.place('brick-2x4', 2, { pos, quat: game.stage.camera.quaternion.clone().identity() }, null, 'ground')
      return [fresh, build.parts.size]
    })
    say(built === fresh + 1, 'the leader builds something', [fresh, built])
    await bo.waitForFunction(n => game.sim.build.parts.size === n, built)
    const before = [await own(ada), await own(bo), await own(cy)]

    // Only at the main menu.
    await ada.evaluate(() => game.pause())
    await share(ada)
    await ada.waitForSelector('.crew >> text=Bo')
    say(
      (await ada.locator('.crew button.lead').count()) === 0 && (await ada.locator('.crew button').count()) === 2,
      'while playing nobody can be made leader, only removed',
    )
    await closePages(ada)
    await menu(ada)
    await ada.waitForSelector('.crew button.lead')
    say(
      (await ada.locator('.crew button.lead').count()) === 2,
      'at the main menu the leader can hand the party to either',
    )
    await picture(ada, 'partylead-offer')
    say((await own(bo)) === before[1], 'nothing of the party’s is in what a member has')
    say(
      (await bo.locator('.crew button').count()) === 0 && (await cy.locator('.crew button').count()) === 0,
      'and nobody else can',
    )
    await ada.click('.crew span:has-text("Bo") button.lead')
    // Who has something of their own is asked where the party plays from now on.
    await bo.click('.choosing .place:has-text("My world")')
    await all(bo)
    say(true, 'the one chosen leads, and the others are in their world, the old leader too')
    const said = await Promise.all([
      told(bo, 'You lead the party now. What you built there stays with Ada'),
      told(ada, 'Bo leads the party now. What you built there stays with you'),
      told(cy, 'Bo leads the party now. What you built there stays with Ada'),
    ])
    say(said.every(Boolean), 'everybody is told who leads, and whose the builds are', said)
    await picture(ada, 'partylead-handed')
    say((await pieces(bo)) === fresh, 'the party plays on the island as the new leader has it', [
      await pieces(bo),
      fresh,
    ])
    say((await stands(ada)) === built, 'what the party built is kept in the first leader’s world', await stands(ada))

    // Handed back, the first leader has the island as they left it.
    const left = await own(ada)
    await bo.evaluate(() => ((game.idle = false), game.save()))
    await wait(500)
    say((await own(ada)) === left, 'and nothing of the new leader’s party comes to it')
    await menu(bo)
    await bo.waitForSelector('.crew button.lead')
    await bo.click('.crew span:has-text("Ada") button.lead')
    await all(ada)
    say((await pieces(ada)) === built, 'handed back, the first leader’s island is as they left it', [
      await pieces(ada),
      built,
    ])
    say((await pieces(cy)) === built, 'and the others see it so')
    say((await own(cy)) === before[2], 'and who never led has what they had')
    say(!wrong.length, 'no errors', wrong)
  } finally {
    await end()
  }
}

export const SCENES = { party, partyfull, partygames, partylead }
for (const scene of Object.values(SCENES)) scene.online = true
partylead.long = 3
