// The box of first steps, as a new player meets it: off the jack, in, and away, with keys and with fingers. It never covers anything.
import { begin, frames, isReady, open, picture, wait } from './help.mjs'
import { phone } from './phone-help.mjs'

const DESK = { width: 1280, height: 720 }
/** The lines of the box and how far each is, or nothing where there is no box to be seen. */
const read = page =>
  page.evaluate(() => {
    const box = document.querySelector('.steps')
    if (!box?.checkVisibility({ opacityProperty: true })) return null
    const all = [...box.querySelectorAll('li, p')].map(e => e.textContent)
    return {
      ticks: [...box.querySelectorAll('.tick')].map(e => e.classList[1]).join(' '),
      now: all.length > 1 ? box.querySelector('li.now')?.textContent : all[0],
      all,
    }
  })
/** What the box, or something else that is up, lies over, of all that has a place on the page. */
const over = (page, what = '.steps') =>
  page.evaluate(what => {
    const self = document.querySelector(what),
      a = self.getBoundingClientRect(),
      off = a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight,
      cross = self.querySelector('button.skip svg')?.getBoundingClientRect().left
    return [
      ...([...self.querySelectorAll('.tick')].some(t => t.getBoundingClientRect().right > cross) ? ['its cross'] : []),
      ...(off ? ['the edge'] : []),
      ...[
        ...document.querySelectorAll(
          '.steps, .prompts, .sailing, .bar, .tools > *, .toast, .dash, .pads .pad, .pads .say, .pads .tip, .stick, .cross, .why, .flykeys',
        ),
      ]
        .filter(e => e !== self && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
        .filter(e => {
          const b = e.getBoundingClientRect()
          return b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
        })
        .map(e => `${e.className}: ${e.textContent}`),
    ]
  }, what)
/** In a seat, Get out is at the right edge, under the round buttons at the top, whatever else there is to press, and neither it nor what is beside it covers anything. */
async function chips(page, tell) {
  const was = page.viewportSize()
  for (const [width, height] of [
    [844, 390],
    [667, 375],
    [568, 320],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height })
    await frames(page, 5)
    const s = await page.evaluate(() => {
      const box = e => e.getBoundingClientRect(),
        shown = q =>
          [...document.querySelectorAll(q)].filter(e =>
            e.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
          ),
        all = shown('.pads .chip'),
        others = shown('.pads .pad:not(.chip), .stick, .tools > *, .dash, .steps, .sailing, .toast'),
        out = all.find(e => e.textContent === 'Get out')
      return {
        edge: out && innerWidth - box(out).right,
        top: out && box(out).top,
        round: others.filter(e => e.matches('.side')).length,
        bad: all.flatMap(e =>
          [...others, ...all.filter(o => o !== e)]
            .filter(o => {
              const a = box(e),
                b = box(o)
              return b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
            })
            .map(o => `${e.textContent} over ${o.className}`),
        ),
      }
    })
    tell(
      s.edge < 24 && s.top < 90 && !s.bad.length,
      `Get out is at the top right and nothing is covered, ${width} by ${height}`,
      s,
    )
  }
  await page.setViewportSize(was)
  await frames(page, 5)
}
/** Walks up to a vehicle on foot, as a player does, until the middle of the screen is on it. */
async function walkTo(page, kind, push, near = 4) {
  await page.evaluate(kind => {
    const m = game.sim.vehicles.machines.filter(m => m.seat).find(m => !!m.balloons.length === (kind === 'plane'))
    const goal = m.seat.id
    window.face = () => {
      const { sim } = game,
        at = sim.build.worldPose(sim.build.parts.get(goal).links[0]).pos,
        c = sim.character.pos
      game.yaw = Math.atan2(c.x - at.x, c.z - at.z)
      game.pitch = -0.2
      game.view.looked = game.clock
      return Math.hypot(c.x - at.x, c.z - at.z)
    }
  }, kind)
  let far = await page.evaluate(() => window.face())
  for (let i = 0; i < 40 && far > near; i++) {
    await push(180)
    far = await page.evaluate(() => window.face())
  }
  await wait(300)
  // Then they look about until it is in the middle.
  const from = await page.evaluate(() => [game.yaw, game.pitch])
  for (const up of [0, -0.2, -0.4, 0.2])
    for (const side of [0, 0.25, -0.25, 0.5, -0.5]) {
      await page.evaluate(
        ([yaw, pitch]) => {
          game.yaw = yaw
          game.pitch = pitch
          game.view.looked = game.clock
        },
        [from[0] + side, from[1] + up],
      )
      await wait(150)
      const on = await page.evaluate(() => {
        const l = game.builder.aim?.link
        return !!l && game.sim.build.jacksOf(l).length > 0
      })
      if (on) return far
    }
  return `never pointed at from ${far} m`
}
/** Waits for the message that says where to sail or ride, which a new player is told by itself. */
async function whereTo(page) {
  const said = await page
    .waitForFunction(
      () => {
        const e = document.querySelector('.toast')
        return /^(Sail|Ride|Open the map)/.test(e.textContent) && e.checkVisibility({ opacityProperty: true })
      },
      null,
      { timeout: 9000 },
    )
    .then(
      () => true,
      () => false,
    )
  await frames(page, 4)
  return said
}
const say =
  (log, name) =>
  (ok, what, s = '') =>
    log(ok ? 'ok' : 'WRONG', `${name}: ${what}`, JSON.stringify(s))
/** Waits until the last line is the one they are at. */
const closing = page =>
  page.waitForFunction(() => [...document.querySelectorAll('.steps .tick')].at(-1)?.matches('.now'), null, {
    timeout: 9000,
  })
const aboard = page => page.evaluate(() => !!game.driver.machine)
/** Waits for what they fly to lie still for a second, which nothing does in the air. */
const landed = page =>
  page
    .waitForFunction(
      () => {
        const v = game.driver.machine.frameLink.group.body.linvel()
        if (Math.hypot(v.x, v.y, v.z) > 0.5) window.still = game.clock
        return game.clock - (window.still ??= game.clock) > 1
      },
      null,
      { timeout: 40_000 },
    )
    .then(
      () => true,
      () => false,
    )
/** Shows the compass whatever is near, since a new player seldom has it and the two must share a corner. */
const compass = (page, on) =>
  page.evaluate(on => {
    delete game.voyage.update
    if (!on) return
    const own = game.voyage.update
    game.voyage.update = dt => {
      own.call(game.voyage, dt)
      game.voyage.compass.set('Sunstone Temple', 1640, 0)
    }
  }, on)

async function desk(page, log, island) {
  const context = await page.context().browser().newContext({ viewport: DESK }),
    p = await context.newPage(),
    wrong = []
  p.on('pageerror', e => wrong.push(e.message))
  await page.close()
  await open(p, island)
  const tell = say(log, island),
    clear = async what => tell(!(await over(p)).length, `covers nothing, ${what}`, await over(p))
  return {
    p,
    tell,
    clear,
    push: async ms => {
      await p.keyboard.down('w')
      await wait(ms)
      await p.keyboard.up('w')
    },
    shot: n => picture(p, `firstSteps-${island}-${n}`),
    done: () => (tell(!wrong.length, 'no errors', wrong), context.close()),
  }
}

/** Off the jack, in, away in the car and out of it, and it never comes back. */
async function firstCar({ page, log }) {
  for (const [island, either] of [
    ['island', 'car or plane'],
    ['desert', 'buggy or skiff'],
  ]) {
    const { p, tell, clear, push, shot, done } = await desk(page, log, island)
    tell(!(await read(p)), 'not over the menu')
    await begin(p)
    await wait(400)
    let s = await read(p)
    tell(s?.ticks === 'now later later' && s.now.includes(either), 'a new player sees it', s)
    await clear('at the start')
    await shot('start')
    tell(await whereTo(p), 'where to go is said')
    await clear('beside the message that says where to go')
    tell(!(await over(p, '.toast')).length, 'and the message covers nothing', await over(p, '.toast'))
    await shot('message')
    for (const [key, what] of [
      ['m', 'the map'],
      ['Tab', 'the pieces'],
      ['Escape', 'the pause menu'],
    ]) {
      await p.keyboard.press(key)
      await wait(400)
      tell(!(await read(p)), `not over ${what}`)
      if (key === 'Escape') await p.click('.resume')
      else await p.keyboard.press(key === 'Tab' ? 'Escape' : key)
      await wait(500)
      tell(!!(await read(p)), `back after ${what}`)
    }
    const far = await walkTo(p, 'car', push)
    await clear('at the jack')
    await p.keyboard.press('f')
    await wait(300)
    s = await read(p)
    tell(s?.ticks === 'done now later', 'F drops it off the jack', [far, s])
    await clear('with the message about the jack')
    await wait(900)
    await p.keyboard.press('f')
    await wait(500)
    s = await read(p)
    tell(s?.ticks === 'done done now later' && s.now === 'W A S D to drive', 'F gets in', s)
    await clear('in the seat')
    await compass(p, true)
    await wait(400)
    await clear('under the compass')
    await shot('compass')
    await compass(p, false)
    await p.keyboard.down('w')
    await closing(p)
    s = await read(p)
    tell(s?.ticks === 'done done done now' && s.now === 'Press F to get out', 'driving leaves only getting out', s)
    await p.keyboard.up('w')
    await clear('with only getting out left')
    await compass(p, true)
    await wait(400)
    await clear('with only getting out left, under the compass')
    await compass(p, false)
    await wait(4000)
    tell((await read(p))?.now === 'Press F to get out', 'which it waits for')
    await p.reload()
    await isReady(p)
    await begin(p)
    await wait(500)
    tell((await read(p))?.now === 'Press F to get out', 'after a reload as well, in the same seat', await read(p))
    await p.keyboard.press('f')
    await wait(500)
    s = await read(p)
    tell(s?.ticks === 'done done done done' && !(await aboard(p)), 'getting out ends it', s)
    await clear('at the end')
    await wait(5000)
    tell(!(await p.locator('.steps').count()), 'then it is gone')
    await p.reload()
    await isReady(p)
    await begin(p)
    await wait(600)
    tell(!(await p.locator('.steps').count()), 'and does not come back')
    await done()
  }
}
firstCar.long = 4

/** In first, then G, up and away, and down again. A reload on the way goes on from there. */
async function firstFlight({ page, log }) {
  for (const island of ['island', 'desert']) {
    const { p, tell, clear, push, shot, done } = await desk(page, log, island)
    await begin(p)
    await wait(400)
    const far = await walkTo(p, 'plane', push, 3)
    // Close to the seat and looking away from it, F gets in.
    await p.evaluate(() => (game.yaw += Math.PI))
    await wait(400)
    await p.keyboard.press('f')
    await wait(500)
    let s = await read(p)
    tell(
      s?.ticks === 'now done later later later' && s.now === 'Press G to drop it off the jack',
      'in first, still up',
      [far, s],
    )
    await clear('in the seat on the jack')
    await shot('jacked')
    await p.reload()
    await isReady(p)
    await begin(p)
    await wait(500)
    const again = await read(p)
    tell(JSON.stringify(again) === JSON.stringify(s), 'a reload goes on from there', again)
    await p.keyboard.press('g')
    await wait(1500)
    s = await read(p)
    tell(
      s?.ticks === 'done done now later later' && s.now === 'Press 2 to take off',
      'G drops it, and it is not up yet',
      s,
    )
    await p.keyboard.press('j')
    await wait(300)
    tell(!(await read(p)), 'not over Flight keys')
    await p.keyboard.press('j')
    await p.keyboard.press('2')
    await p.waitForFunction(
      () => document.querySelector('.steps .tick.now')?.parentElement.textContent.includes('fly'),
      null,
      { timeout: 15_000 },
    )
    await wait(1200)
    s = await read(p)
    tell(
      s?.ticks === 'done done done now later' && s.now === 'W A S D to fly',
      '2 takes off, and that is not flying yet',
      s,
    )
    await clear('in the air')
    await shot('air')
    await compass(p, true)
    await wait(400)
    await clear('in the air under the compass')
    await compass(p, false)
    await p.keyboard.down('w')
    await closing(p)
    await p.keyboard.up('w')
    s = await read(p)
    tell(
      s?.ticks === 'done done done done now' && s.now === 'Press 2 to land, then F to get out',
      'flying leaves landing and getting out',
      s,
    )
    await wait(400)
    await clear('with only landing left')
    await shot('closing')
    await compass(p, true)
    await wait(400)
    await clear('with only landing left, under the compass')
    await compass(p, false)
    await p.keyboard.press('2')
    tell(await landed(p), '2 lands it')
    tell((await read(p))?.ticks === 'done done done done now', 'and on the ground it still waits for them to get out')
    await clear('on the ground again')
    await p.keyboard.press('f')
    await wait(500)
    s = await read(p)
    tell(
      s?.ticks === 'done done done done done' && s.all.at(-1) === 'Press 2 to land, then F to get out',
      'getting out ends it, and it reads as it did',
      s,
    )
    await clear('at the end')
    await wait(5000)
    tell(!(await p.locator('.steps').count()), 'then it is gone')
    await done()
  }
}
firstFlight.long = 4

/** Whoever does not want it, and whoever has been here before. */
async function firstSkip({ page, log }) {
  const { p, tell, done } = await desk(page, log, 'island')
  await begin(p)
  await wait(400)
  await p.keyboard.press('Tab')
  await wait(400)
  await p.keyboard.press('Enter')
  await wait(300)
  await p.keyboard.press('Escape')
  await wait(300)
  if (await p.evaluate(() => !game.playing)) await p.click('.resume')
  await wait(400)
  tell(!!(await read(p)), 'Enter in the pieces window takes a piece and skips nothing')
  await p.keyboard.press('m')
  await wait(400)
  await p.keyboard.press('Enter')
  await wait(400)
  tell(!!(await read(p)), 'Enter over the map closes the map and skips nothing')
  await p.keyboard.press('Enter')
  await wait(1200)
  tell(!(await p.locator('.steps').count()), 'Enter skips it')
  await p.reload()
  await isReady(p)
  await begin(p)
  await wait(600)
  tell(!(await p.locator('.steps').count()), 'and it does not come back')
  // Somebody from before there was such a box, who has built.
  const flag = () => p.evaluate(() => localStorage.getItem('snapyard-found-first-steps'))
  const newer = async () => {
    await p.evaluate(() => addEventListener('pagehide', () => localStorage.removeItem('snapyard-found-first-steps')))
    await p.reload()
    await isReady(p)
    await begin(p)
    await wait(600)
  }
  await newer()
  tell(!!(await read(p)), 'who came before and built nothing sees it', await flag())
  await p.evaluate(() => {
    const c = game.sim.character.pos
    game.sim.build.place(
      'brick-2x4',
      0,
      {
        pos: c.clone().set(-3.5, game.sim.terrain.heightAt(-3.5, 9.8), 9.8),
        quat: game.stage.camera.quaternion.clone().identity(),
      },
      null,
    )
    game.idle = false
    game.save()
  })
  await newer()
  tell(!(await p.locator('.steps').count()) && (await flag()) === 'yes', 'who has built never does', await flag())
  await done()
}
firstSkip.long = 2

const SMALL = [
  [568, 320],
  [740, 360],
  [932, 430],
  [390, 844],
  [320, 568],
  [1024, 768],
  [768, 1024],
]
/** The strip on a phone, by touch alone. */
async function firstTouch({ page, log }) {
  for (const [island, kind, width, height] of [
    ['island', 'car', 667, 375],
    ['desert', 'plane', 844, 390],
    ['desert', 'car', 844, 390],
    ['island', 'plane', 667, 375],
  ]) {
    const { p, finger, press, done } = await phone(page, log, island, { width, height }),
      name = `${island} ${kind} ${width}`,
      tell = say(log, name),
      shot = n => picture(p, `firstTouch-${island}-${kind}-${n}`),
      clear = async what => {
        const bad = await over(p)
        tell(!bad.length, `covers nothing, ${what}`, bad)
      },
      /** The same with the compass, and on other screens. */
      everywhere = async what => {
        for (const on of [false, true]) {
          await compass(p, on)
          await wait(250)
          await clear(`${what}${on ? ', compass' : ''}`)
          for (const [w, h] of SMALL) {
            await p.setViewportSize({ width: w, height: h })
            // A message that is up looks for its place again four times a second.
            await wait(300)
            await clear(`${what}${on ? ', compass' : ''}, ${w} by ${h}`)
          }
          await p.setViewportSize({ width, height })
          await frames(p, 5)
        }
        await compass(p, false)
      }
    await press('.go')
    await wait(500)
    let s = await read(p)
    tell(
      s?.ticks === 'now later later' && /^Walk up to the .* and tap Drop it off the jack$/.test(s.now),
      'the first step',
      s,
    )
    await clear('at the start, with the tips')
    await shot('start')
    tell(await whereTo(p), 'where to go is said')
    await clear('beside the message that says where to go')
    // Under the tip there is no room but in the middle, where there is nothing to press.
    const under = (await over(p, '.toast')).filter(w => !w.startsWith('cross'))
    tell(!under.length, 'and the message covers nothing', under)
    await shot('message')
    // Looking around once takes the tip away. Nobody has the compass before that.
    await finger.down(2, width / 2, height * 0.6)
    await finger.to(2, width / 2 + 90, height * 0.6)
    await finger.up(2)
    await wait(200)
    await everywhere('at the start')
    if (kind === 'car' && island === 'desert') {
      await press('.steps .skip')
      await wait(1200)
      tell(!(await p.locator('.steps').count()), 'the cross takes it away')
      await p.reload()
      await isReady(p)
      await press('.go')
      await wait(600)
      tell(!(await p.locator('.steps').count()), 'and it does not come back')
      await p.evaluate(() => {
        const { seat } = game.sim.vehicles.machines.find(m => m.seat && !m.balloons.length)
        game.sim.build.release(seat.links[0])
        game.driver.enter(seat)
      })
      await wait(1500)
      await chips(p, tell)
      await done()
      continue
    }
    await walkTo(p, kind, async ms => {
      await finger.down(1, 90, height - 90)
      await finger.to(1, 90, height - 150)
      await wait(ms)
      await finger.up(1)
    })
    await clear('at the jack')
    /** The button that the box names, or that is on the page under that name. */
    const tap = async text => {
      const q = `.pads .pad[aria-label="${text}"]`
      tell(!!(await p.locator(q).count()), `there is a button called ${text}`)
      await press(q)
      await wait(700)
    }
    const named = () => p.evaluate(() => document.querySelector('.steps p b')?.textContent)
    await tap(await named())
    s = await read(p)
    tell(s?.ticks === 'done now later', 'off the jack', s)
    await clear('off the jack')
    await wait(900)
    await tap(await named())
    s = await read(p)
    tell(s?.ticks === (kind === 'car' ? 'done done now later' : 'done done now later later'), 'in the seat', s)
    await everywhere('in the seat')
    await chips(p, tell)
    await shot('seat')
    if (kind === 'car') {
      const [x, y] = await finger.at('.pads .pad[aria-label="Gas"]')
      await finger.down(1, x, y)
      await closing(p)
      await finger.up(1)
      s = await read(p)
      tell(s?.ticks === 'done done done now' && s.now === 'Tap Get out', 'driving leaves only getting out', s)
      await everywhere('with only getting out left')
      await shot('closing')
    } else {
      await tap(await named())
      await p.waitForFunction(() => document.querySelector('.steps p')?.textContent.startsWith('Push'), null, {
        timeout: 15_000,
      })
      await wait(1200)
      await everywhere('in the air')
      await shot('air')
      await finger.down(1, 82, height - 82)
      await finger.to(1, 82, height - 140)
      await closing(p)
      await finger.up(1)
      s = await read(p)
      tell(
        s?.ticks === 'done done done done now' && s.now === 'Tap Down to land, then tap Get out',
        'flying leaves landing and getting out',
        s,
      )
      await everywhere('with only landing left')
      await shot('closing')
      await tap(await named())
      tell(await landed(p), 'a tap on Down lands it')
      await wait(1500)
      tell(await landed(p), 'and it stays down')
      await clear('on the ground again')
    }
    await tap('Get out')
    s = await read(p)
    tell(s?.now === 'All done' && !(await aboard(p)), 'all done', s)
    await clear('at the end')
    await wait(4200)
    tell(!(await p.locator('.steps').count()), 'then it is gone')
    await done()
  }
}
firstTouch.long = 6

export const SCENES = { firstCar, firstFlight, firstSkip, firstTouch }
for (const s of Object.values(SCENES)) s.startsItself = s.newcomer = true
