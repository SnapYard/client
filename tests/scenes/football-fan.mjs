// Throwing with a thumb: hold Throw, slide to a number and let go.
import { frames } from './help.mjs'
import { phone, WIDE } from './phone-help.mjs'
import { phase } from './football-help.mjs'

/** A down that stands still, with nobody covering: a pass when `side` has the ball, or a run against us. */
const down = (p, side = 0) =>
  p.evaluate(side => {
    const g = game.sim.football
    delete g.ask
    g.step = () => {}
    g.end()
    g.ask(0, { do: 'format', seconds: 0 })
    g.ask(0, { do: 'kickoff' })
    const s = g.field,
      snap = s.snap,
      step = Object.getPrototypeOf(g).step
    if (side) {
      s.offense = 1
      s.carrier = 11
    }
    g.ask(0, { do: 'call', play: side ? 0 : 8, snap })
    g.ask(0, { do: 'lock', snap })
    for (let i = 0; i < 600 && s.phase !== 'live'; i++) step.call(g, 1 / 120)
    if (!side)
      for (const [i, d] of s.players.slice(11).entries())
        Object.assign(d, { x: (i - 5) * 3, y: 3, move: 'down', action: 12 })
    for (let i = 0; i < 100; i++) step.call(g, 1 / 120)
    // Everything that the buttons ask for from here on, but for steering.
    window.asked = []
    g.ask = (id, r) => {
      if (r.do !== 'steer') window.asked.push(r.target ?? r.button ?? r.do)
      return Object.getPrototypeOf(g).ask.call(g, id, r)
    }
  }, side)
const seen = p =>
  p.evaluate(() => {
    const s = game.sim.football.field,
      fan = document.querySelector('.bay-fan'),
      lit = css => [...document.querySelectorAll(css)].map(b => Number(b.textContent))
    return {
      asked: window.asked,
      to: s.flight ? s.flight.target - (s.offense ? 11 : 0) : null,
      away: !!s.flight?.away,
      open: !fan.hidden,
      numbers: fan.hidden ? '' : [...fan.querySelectorAll('b')].map(b => b.textContent).join(''),
      fan: lit('.bay-fan b.picked'),
      field: lit('.bay-target.picked'),
    }
  })
const WAYS = [234, 162, 90, 18, 306]
/** From where the finger came down, this way: 0 is right and 90 is up. */
const along = ([x, y], degrees, far = 45) => [
  x + Math.cos((degrees * Math.PI) / 180) * far,
  y - Math.sin((degrees * Math.PI) / 180) * far,
]
/** The system takes the finger away, as for a call. */
const lose = p =>
  p.evaluate(() =>
    document
      .querySelector('.bay-action')
      .dispatchEvent(new PointerEvent('pointercancel', { pointerId: window.pointer, bubbles: true })),
  )
/** Numbers that are not wholly on the screen, lie over another or are on the wrong side of the finger. */
const misplaced = (p, at) =>
  p.evaluate(([x, y]) => {
    const all = [...document.querySelectorAll('.bay-fan b')].map(b => b.getBoundingClientRect()),
      mid = all.map(r => [r.x + r.width / 2, r.y + r.height / 2]),
      out = []
    for (const [n, r] of all.entries()) {
      if (r.left < 2 || r.top < 2 || r.right > innerWidth - 2 || r.bottom > innerHeight - 2)
        out.push(`${n + 1} is cut off`)
      if (r.width < 38) out.push(`${n + 1} is small`)
      for (let m = 0; m < n; m++)
        if (Math.hypot(mid[n][0] - mid[m][0], mid[n][1] - mid[m][1]) < r.width) out.push(`${n + 1} lies over ${m + 1}`)
    }
    const [one, two, three, four, five] = mid
    if (three[1] > y - 65) out.push('3 is under the thumb')
    if (two[0] > x - 50 || two[1] > y - 10) out.push('2 is not on the left')
    if (four[0] < five[0] || four[1] > five[1] - 30) out.push('4 is not on the right')
    if (one[0] > five[0] - 40 || Math.abs(one[1] - five[1]) > 30 || one[1] < three[1] + 90)
      out.push('1 and 5 are not behind')
    return out
  }, at)

export async function footballFan({ page, log }) {
  const { p, finger, shot, say, done } = await phone(page, log, 'blitz-bay', { width: 320, height: 568 })
  await finger.tap(...(await finger.at('.go')))
  await phase(p, 'lobby')
  await p.evaluate(() => addEventListener('pointerdown', e => (window.pointer = e.pointerId), true))
  const next = async side => {
    await down(p, side)
    await frames(p, 6)
    return finger.at('.bay-action')
  }

  // Wherever on the button the thumb lands, on small phones and on tablets, there is room for all five.
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 844],
    [844, 390],
    [768, 1024],
    [1024, 768],
  ]) {
    await p.setViewportSize({ width, height })
    const at = await next(),
      half = (await p.locator('.bay-action').evaluate(b => b.offsetWidth)) / 2,
      rim = half * 0.85
    const advice = await p.evaluate(() => {
      const line = document.querySelector('.bay-coach'),
        r = line.getBoundingClientRect(),
        over = [...document.querySelectorAll('.bay-pad > :not(.bay-coach), .bay-target')]
          .filter(e => e.checkVisibility())
          .filter(e => {
            const b = e.getBoundingClientRect()
            return b.width && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top
          })
          .map(e => e.className)
      if (r.left < 0 || r.right > innerWidth || line.scrollWidth > line.clientWidth) over.push('the edge')
      return { text: line.textContent, wide: Math.round(r.width), high: Math.round(r.height), over }
    })
    say(advice.text.includes('Tap throws away') && !advice.over.length, 'the line of advice has room', advice)
    await shot(`fan-advice-${width}`)
    for (const [dx, dy] of [
      [0, 0],
      [rim, 0],
      [-rim, 0],
      [0, rim],
      [0, -rim],
    ]) {
      const from = [at[0] + dx, at[1] + dy]
      await finger.down(1, ...from)
      await frames(p, 2)
      const bad = await misplaced(p, from),
        now = await seen(p)
      say(!bad.length && now.numbers === '12345', `five clear numbers, ${width} by ${height}, ${dx | 0} ${dy | 0}`, bad)
      if (!dx && !dy) {
        say(!(await p.locator('.bay-coach').isVisible()), 'no line of advice is left half behind the fan')
        await shot(`fan-${width}`)
      }
      // At the rim there is little room to the edge of the screen, and it must do.
      const reached = []
      for (const [n, way] of WAYS.entries()) {
        let far = Math.max(48, half * 1.15),
          to = along(from, way, far)
        while (to[0] > width - 2 || to[1] > height - 2) to = along(from, way, --far)
        await finger.to(1, ...from, 1)
        await finger.to(1, ...to, 2)
        reached.push(...(await seen(p)).fan)
        if (!dx && !dy && (n === 1 || n === 4)) {
          await frames(p, 2)
          await shot(`fan-${width}-${n + 1}`)
        }
      }
      say(`${reached}` === '1,2,3,4,5', 'all five can be reached from there', reached)
      await lose(p)
      await finger.up(1)
    }
    say(!(await seen(p)).asked.length, 'nothing thrown yet')
  }

  await p.setViewportSize({ width: 320, height: 568 })
  for (const [n, degrees] of WAYS.entries()) {
    const at = await next()
    await finger.down(1, ...at)
    await finger.to(1, ...along(at, degrees), 3)
    await frames(p, 2)
    const held = await seen(p)
    await finger.up(1)
    await frames(p, 2)
    const { asked, to, away, open } = await seen(p),
      k = n + 1
    say(
      `${held.fan}` === `${k}` && `${held.field}` === `${k}` && !held.asked.length,
      `${k} lights up in the fan and on the field`,
      held,
    )
    say(`${asked}` === `${k}` && to === k && !away && !open, `letting go throws to ${k}`, { asked, to })
  }

  let at = await next()
  await p.evaluate(() => {
    const [q, , , , , , , , , , , d] = game.sim.football.field.players
    Object.assign(d, { x: q.x + 1.5, y: q.y + 2, move: 'idle', action: 0 })
  })
  await finger.down(1, ...at)
  await frames(p, 4)
  const [warning, top] = await p.evaluate(() =>
    ['.bay-coach', '.bay-fan b:nth-of-type(3)'].map(css => document.querySelector(css).getBoundingClientRect()),
  )
  const cry = await p.locator('.bay-coach.bay-pressure').isVisible()
  say(cry && warning.bottom < top.top, 'a warning stays in sight above the fan')
  await shot('fan-pressure')
  await lose(p)
  await finger.up(1)

  at = await next()
  await finger.down(1, ...at)
  await finger.to(1, ...along(at, 30, 55), 1)
  await finger.up(1)
  let now = await seen(p)
  say(`${now.asked}` === '4' && now.to === 4, 'a flick throws to 4', now)

  at = await next()
  await finger.down(1, ...at)
  await frames(p, 2)
  say(!(await seen(p)).asked.length, 'a tap waits for the finger to lift')
  await finger.to(1, at[0] + 8, at[1] - 9, 1)
  await finger.up(1)
  now = await seen(p)
  say(`${now.asked}` === 'yield' && now.away, 'a tap throws the ball away', now)

  at = await next()
  await finger.down(1, ...at)
  await finger.to(1, ...along(at, 162), 2)
  const out = await seen(p)
  await finger.to(1, ...at, 2)
  await finger.up(1)
  now = await seen(p)
  say(`${out.fan}` === '2' && `${now.asked}` === 'yield' && now.away, 'so does a slide that comes back', now)

  at = await next()
  await finger.down(1, ...at)
  await finger.to(1, ...along(at, 90), 2)
  await lose(p)
  now = await seen(p)
  await finger.up(1)
  say(!now.open && !(await seen(p)).asked.length, 'a lost finger throws nothing', now)

  await finger.down(1, ...at)
  await finger.to(1, ...along(at, 306), 2)
  await p.evaluate(() => {
    const g = game.sim.football
    Object.getPrototypeOf(g).ask.call(g, 0, { do: 'pass', target: 1, snap: g.field.snap })
  })
  await frames(p, 3)
  now = await seen(p)
  await finger.up(1)
  say(
    !now.open && !(await seen(p)).asked.length,
    'the fan closes when the ball is gone, and letting go does nothing',
    now,
  )

  // The other thumb steers all the while, in a play that goes on.
  await p.setViewportSize(WIDE)
  at = await next()
  const [x, y] = await finger.at('.bay-stick')
  await finger.down(1, x, y)
  await finger.to(1, x - 43, y, 2)
  await finger.down(2, ...at)
  await finger.to(2, ...along(at, 18), 2)
  await p.evaluate(() => delete game.sim.football.step)
  await p.waitForFunction(() => game.sim.football.field.players[0].vx < -1, null, { timeout: 3000 })
  now = await seen(p)
  await finger.to(2, ...along(at, 90), 2)
  say(
    now.open && `${now.fan}` === '4' && (await p.evaluate(() => game.stadium.hud.x)) < -0.9,
    'steer and aim at once',
    now,
  )
  await shot('fan-both')
  // Chrome lifts the fingers that a touchEnd lists, so leaving out the stick's lifts the other one.
  await finger.up(1)
  await p.waitForFunction(() => window.asked.length, null, { timeout: 2000 })
  now = await seen(p)
  const steering = await p.evaluate(() => game.stadium.hud.x)
  say(`${now.asked}` === '3' && steering < -0.9, 'the aiming thumb throws to 3 while the other steers', now)
  await finger.up(2)

  at = await next(1)
  const word = await p.locator('.bay-action').textContent()
  await finger.down(1, ...at)
  now = await seen(p)
  say(word.startsWith('Tackle') && `${now.asked}` === 'main' && !now.open, 'Tackle acts on the press', { word, ...now })
  await finger.up(1)
  say(`${(await seen(p)).asked}` === 'main', 'and only once')
  await done()
}
footballFan.long = 4
