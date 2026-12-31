// Flying by touch in a world with two in it, over a slow line: Down for a guest, and for a host whom a guest watches.
import { closePages, picture, share, wait } from './help.mjs'
import { WIDE } from './phone-help.mjs'
import { ready, slowRelay } from './together-help.mjs'

const sleep = ms => new Promise(r => setTimeout(r, ms))
const TOUCH = { viewport: WIDE, hasTouch: true, isMobile: true }

/** Two in one world, one of them on a phone in the seat of the island's flyer, and what both see of it. */
async function pair({ page, log }, island, pilot) {
  const say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s)),
    browser = page.context().browser(),
    net = await slowRelay(),
    others = [],
    wrong = [],
    come = async options => {
      const c = await browser.newContext(options),
        p = await c.newPage()
      others.push(c)
      p.on('pageerror', e => wrong.push(e.message))
      return p
    }
  const stop = async () => {
    for (const c of others) await c.close()
    await net.stop()
  }
  try {
    const host = pilot === 'host' ? await come(TOUCH) : page
    if (host !== page) await page.close()
    await host.addInitScript(world => {
      if (!localStorage.getItem('snapyard-3')) localStorage.setItem('snapyard-3', JSON.stringify({ world }))
    }, island)
    await host.goto('http://localhost:5191/')
    await ready(host)
    await share(host)
    await host.fill('.together input', 'Ann')
    await host.click('text=Open my island')
    await host.waitForSelector('.invite input')
    const link = await host.inputValue('.invite input'),
      guest = await come(pilot === 'guest' ? TOUCH : { viewport: { width: 960, height: 540 } })
    await guest.goto(link)
    await guest.waitForFunction(() => window.game?.sim.others.size, null, { timeout: 25_000 })
    await ready(guest)
    await closePages(host)
    // A click would tell a phone that it has a mouse.
    await (pilot === 'host' ? host.tap('.go') : host.click('.go'))
    await (pilot === 'guest' ? guest.tap('.go') : guest.click('.go'))
    await sleep(500)
    const phone = pilot === 'host' ? host : guest,
      both = (f, a) => Promise.all([host, guest].map(p => p.evaluate(f, a)))
    const id = await phone.evaluate(() => {
      const { seat } = game.sim.vehicles.machines.find(m => m.seat && m.thrusters.length)
      game.together.do({ do: 'release', at: [seat.id, 0] })
      return seat.id
    })
    await sleep(1500)
    await phone.evaluate(id => game.driver.enter(game.sim.build.parts.get(id)), id)
    await sleep(1500)
    await both(id => {
      window.machine = () => game.sim.vehicles.machineOf(game.sim.build.parts.get(id))
      window.high = () => game.sim.build.worldPose(game.sim.build.parts.get(id).links[0]).pos.y
      window.low = window.high()
      window.now = () => {
        const m = window.machine(),
          { lift, weight } = game.sim.vehicles.balance(m)
        return {
          time: game.sim.time,
          high: +(window.high() - window.low).toFixed(1),
          speed: +m.frameLink.group.body.linvel().y.toFixed(1),
          wheel: m.wheels.some(w => w.contact),
          aloft: m.aloft,
          carried: lift > weight,
        }
      }
    }, id)
    // Wherever the lift that carries it goes off, the host writes down how high it is and how fast it falls.
    await host.evaluate(() => {
      const { sim } = game,
        step = Object.getPrototypeOf(sim).step
      let was = false
      window.cuts = []
      sim.step = () => {
        step.call(sim)
        const n = window.now()
        if (was && !n.carried) window.cuts.push([n.high, n.speed])
        was = n.carried
      }
    })
    const cdp = await phone.context().newCDPSession(phone),
      finger = {
        async down(q) {
          await phone.waitForSelector(q)
          const b = await phone.evaluate(q => document.querySelector(q).getBoundingClientRect().toJSON(), q),
            touchPoints = [{ id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 }]
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
        },
        up: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
        async tap(q) {
          await this.down(q)
          await sleep(40)
          await this.up()
        },
      },
      now = () => both(() => window.now()),
      lit = () => phone.evaluate(() => document.querySelector('.pad.side.down').classList.contains('on')),
      until = (f, a) => host.waitForFunction(f, a, { timeout: 30_000 }),
      up = async h => {
        await finger.tap('.pad.main.up')
        await until(h => window.now().high > h, h)
      },
      /** Meters a second downward over three seconds, in the host's world and in the guest's. */
      sinks = async () => {
        await wait(1500)
        const a = await now()
        await wait(3000)
        const b = await now(),
          t = b[0].time - a[0].time
        return [0, 1].map(i => +((a[i].high - b[i].high) / t).toFixed(1))
      },
      rises = async () => {
        await wait(2000)
        const at = await now()
        return at[0].speed > 1.5 && at[0].carried && at[1].carried ? '' : at
      },
      cuts = () => host.evaluate(() => window.cuts)
    return { host, guest, phone, id, say, log, finger, now, lit, until, up, sinks, rises, cuts, wrong, stop }
  } catch (e) {
    await stop()
    throw e
  }
}
const sank = r => r.every(v => v > 2.5 && v < 4)
/** Down on the ground by itself after a tap, there to stay, and up again. */
async function lands({ say, finger, now, lit, until, rises, cuts }, what, letGo = () => {}) {
  const had = (await cuts()).length
  await until(n => window.cuts.length > n, had)
  await sleep(1200)
  await letGo()
  const at = await now(),
    all = await cuts()
  say(all.length === had + 1 && all[had][0] < 0.8, `${what}: the lift goes off once, on the ground`, all)
  say(!at[0].carried && !at[1].carried && !(await lit()), `${what}: off for both, and Down is not lit`, at)
  await sleep(4000)
  const later = await now()
  say(
    Math.abs(later[0].speed) < 0.5 && later[0].high < at[0].high + 0.5 && !later[0].carried,
    `${what}: it stays there`,
    later,
  )
  await finger.tap('.pad.main.up')
  say(!(await rises()), `${what}: Up takes off again`, await now())
}
const flies = island => async stage => {
  const it = await pair(stage, island, 'guest'),
    { host, guest, id, say, log, finger, now, lit, until, up, sinks, rises, cuts, wrong, stop } = it
  try {
    await up(20)
    await finger.down('.pad.side.down')
    const held = await sinks(),
      seen = await now()
    say(sank(held), 'a guest holds Down: meters a second for the host and for the guest', held)
    log('note', 'at that moment', JSON.stringify(seen))
    await finger.up()
    say(!(await rises()), 'let go, it climbs', await now())
    await until(() => window.now().high > 20)
    await finger.tap('.pad.side.down')
    const tapped = await sinks()
    say(sank(tapped) && (await lit()), 'a tap on Down does the same', tapped)
    await finger.tap('.pad.main.up')
    say(!(await rises()) && !(await lit()), 'Up ends it', await now())
    await finger.tap('.pad.side.down')
    await wait(1500)
    const first = await now()
    await finger.tap('.pad.side.down')
    say(first[0].speed < -1 && !(await rises()) && !(await lit()), 'and so does a second tap', [first, await now()])
    say(!(await cuts()).length, 'the lift has been on all the while', await cuts())
    await finger.tap('.pad.side.down')
    await lands(it, 'tapped')
    await picture(guest, `guest-flying-${island}`)
    // Held until it stands there and for a while longer, with the word of the host always a little behind.
    await finger.down('.pad.side.down')
    await lands(it, 'held', finger.up)
    // To the top of its climb, where it hangs until it falls asleep.
    const top = async () => {
      await host.evaluate(id => {
        const { body } = game.sim.build.parts.get(id).links[0].group,
          { x, y, z } = body.translation(),
          by = 86 - body.worldCom().y
        for (const g of window.machine().groups) if (!g.fixed) g.body.setTranslation({ x, y: y + by, z }, true)
      }, id)
      await until(() => window.machine().frameLink.group.body.isSleeping())
      await sleep(1000)
      return now()
    }
    log('note', 'asleep at the top', JSON.stringify(await top()))
    const had = (await cuts()).length
    await finger.down('.pad.side.down')
    const above = await sinks()
    await finger.up()
    say(sank(above) && (await cuts()).length === had, 'from there it sinks while Down is held, with its lift on', above)
    await top()
    await finger.tap('.pad.side.down')
    const alone = await sinks()
    say(sank(alone) && (await cuts()).length === had, 'and after a tap', alone)
    await host.evaluate(() => {
      const { body } = window.machine().frameLink.group,
        { x, y, z } = body.translation()
      body.setTranslation({ x, y: y - window.now().high + 15, z }, true)
    })
    await lands(it, 'from the top')
    say(!wrong.length, 'no errors', wrong)
  } finally {
    await stop()
  }
}
export const SCENES = {
  'guest-plane': flies('island'),
  'guest-skiff': flies('desert'),
  async 'guest-watches'(stage) {
    const it = await pair(stage, 'island', 'host'),
      { say, finger, up, sinks, lit, wrong, stop } = it
    try {
      await up(20)
      await finger.tap('.pad.side.down')
      const rate = await sinks()
      say(sank(rate) && (await lit()), 'a host taps Down: meters a second for the host and for the guest', rate)
      await lands(it, 'the host')
      say(!wrong.length, 'no errors', wrong)
    } finally {
      await stop()
    }
  },
}
for (const scene of Object.values(SCENES)) {
  scene.online = true
  scene.long = 4
}
