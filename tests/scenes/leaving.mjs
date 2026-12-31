// Going, being sent away and being left, at awkward moments, over the relay.
import { picture, share, wait } from './help.mjs'
import { ready, slowRelay } from './together-help.mjs'

const url = 'http://localhost:5191/'
/** Holds back the last of what a page needs, so that it stays on its loading screen. */
async function stall(page) {
  let go = () => {}
  const gate = new Promise(done => {
    go = done
  })
  await page.route('**/*.glb', async r => {
    await gate
    await r.continue().catch(() => {})
  })
  return go
}

export async function leaving({ page, log }) {
  const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
    net = await slowRelay(),
    others = [],
    wrong = [],
    somebody = async () => {
      const c = await page.context().browser().newContext()
      others.push(c)
      const p = await c.newPage()
      p.on('pageerror', e => wrong.push(e.message))
      return p
    },
    guests = () => page.evaluate(() => game.together.host?.guests.size ?? -1),
    until = n =>
      page
        .waitForFunction(n => game.together.host.guests.size === n, n, { timeout: 5000 })
        .then(
          () => true,
          () => false,
        ),
    host = async () => {
      await page.goto(url)
      await ready(page)
      await share(page)
      await page.click('text=Open my island')
      await page.waitForSelector('.invite input')
      await wait(300)
      return page.inputValue('.invite input')
    }
  try {
    let link = await host()
    const [slow, two] = await Promise.all([somebody(), somebody()])
    // Somebody who gives up while it loads.
    await stall(slow)
    await slow.goto(link, { waitUntil: 'commit' })
    say(await until(1), 'somebody is on their way')
    await slow.goto('about:blank')
    say(await until(0), 'and their place is free as soon as they give up', await guests())
    // The host closes while somebody loads.
    await slow.unroute('**/*.glb')
    const go = await stall(slow)
    await slow.goto(link, { waitUntil: 'commit' })
    await until(1)
    await wait(700)
    await page.evaluate(() => game.together.closeIsland())
    const told = () =>
      slow
        .waitForSelector('text=This island has closed', { timeout: 4000 })
        .then(() => true)
        .catch(() => false)
    say(await told(), 'whoever is still loading hears that it has closed')
    go()
    await wait(4000)
    say(await told(), 'and still does when everything has loaded')
    await picture(slow, 'leaving-closed')
    await slow.click('text=Return to main menu')
    await slow.waitForURL(u => !u.search, { timeout: 5000 })
    await ready(slow)
    say(await slow.isVisible('.go'), 'and can return to the main menu from there')
    // Two people in one house: one is sent away, and the other is still welcome.
    link = await host()
    await two.goto(link)
    await ready(two)
    await until(1)
    await page.evaluate(() => {
      const { host } = game.together
      host.remove([...host.guests.keys()][0])
    })
    await two.waitForSelector('text=You were removed', { timeout: 5000 })
    await two.goto(link)
    await two.waitForSelector('text=You can’t join right now', { timeout: 15_000 })
    say(true, 'somebody sent away stays out')
    await slow.goto(link)
    await ready(slow)
    say(await until(1), 'somebody else in their house gets in', await guests())
    // A refresh gives the place back at once.
    await slow.reload({ waitUntil: 'commit' })
    await ready(slow)
    say((await guests()) === 1, 'a guest who refreshes takes one place, not two', await guests())
    // The network goes and comes back.
    await slow.context().setOffline(true)
    net.cut(true)
    await wait(1500)
    net.cut(false)
    await slow.context().setOffline(false)
    await wait(1500)
    const n = await slow.evaluate(() => game.sim.build.parts.size)
    await page.evaluate(() => {
      const b = game.sim.build
      b.remove([...b.parts.values()].at(-1))
    })
    await wait(1000)
    say((await slow.evaluate(() => game.sim.build.parts.size)) === n - 1, 'a guest is back soon after their network is')
    // The island closes while a guest is in the garage, which covers everything else.
    await slow.click('.go')
    await wait(300)
    await slow.keyboard.press('Tab')
    await slow.click('.tabs button:text-is("My builds")')
    await slow.click('.open-garage')
    await slow.waitForSelector('dialog[open]', { timeout: 15_000 })
    await page.evaluate(() => game.together.closeIsland())
    const seen = await slow
      .waitForSelector('text=This island has closed', { state: 'visible', timeout: 5000 })
      .then(() => true)
      .catch(() => false)
    say(seen && !(await slow.$('dialog[open]')), 'the garage makes way for the word that the island has closed')
    await picture(slow, 'leaving-garage')
    await slow.keyboard.press('Escape')
    await slow.waitForURL(u => !u.search, { timeout: 5000 })
    await ready(slow)
    say(await slow.isVisible('.go'), 'and Escape goes to the main menu, not back to a garage')
    say(!wrong.length, 'no errors', wrong)
  } finally {
    for (const c of others) await c.close()
    await net.stop()
  }
}

export const SCENES = { leaving }
leaving.online = true
