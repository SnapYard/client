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
const WAYS = [162, 90, 18, 306, 234]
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
/** The least there may be between the rims of two numbers, and between a rim and the middle of the finger, in pixels. */
const APART = 44,
  CLEAR = 28
/**
 * What is wrong with where the numbers are, seen from a finger at `at`, and which way each lies from the knob in the middle: the way
 * that a player is shown to slide. `insets` is what a notch and a bar along the bottom take of the screen.
 */
const laid = (p, at, insets) =>
  p.evaluate(
    ([[x, y], insets, APART, CLEAR]) => {
      const box = css => document.querySelector(css).getBoundingClientRect(),
        all = [...document.querySelectorAll('.bay-fan b')].map(b => b.getBoundingClientRect()),
        mid = all.map(r => [r.x + r.width / 2, r.y + r.height / 2]),
        half = all[0].width / 2,
        far = ([a, b], [c, d]) => Math.hypot(a - c, b - d),
        stick = box('.bay-stick'),
        knob = box('.bay-fan'),
        bad = []
      let apart = Infinity
      for (const [n, r] of all.entries()) {
        const edge = Math.min(
          r.left - insets.left,
          r.top - insets.top,
          innerWidth - insets.right - r.right,
          innerHeight - insets.bottom - r.bottom,
        )
        if (edge < 8) bad.push(`${n + 1} is cut off, or nearly`)
        if (r.width < 38) bad.push(`${n + 1} is small`)
        if (far(mid[n], [x, y]) - half < CLEAR) bad.push(`${n + 1} is under the thumb`)
        if (far(mid[n], [stick.x + stick.width / 2, stick.y + stick.height / 2]) < half + stick.width / 2)
          bad.push(`${n + 1} lies over the stick`)
        for (let m = 0; m < n; m++) apart = Math.min(apart, far(mid[n], mid[m]) - 2 * half)
      }
      if (apart < APART) bad.push('two are too close')
      const [one, two, three, four, five] = mid
      if (!(one[0] < two[0] && two[0] < three[0] && five[0] < four[0])) bad.push('not in order round the wheel')
      if (Math.min(four[1], five[1]) < Math.max(one[1], two[1], three[1]) + 30) bad.push('4 and 5 are not behind')
      return {
        bad,
        apart: Math.round(apart),
        ways: mid.map(([a, b]) => (Math.atan2(knob.y - b, a - knob.x) * 180) / Math.PI),
      }
    },
    [at, insets, APART, CLEAR],
  )
const WHOLE = { top: 0, bottom: 0, left: 0, right: 0 },
  NOTCH = {
    tall: { top: 47, bottom: 34, left: 0, right: 0 },
    wide: { top: 0, bottom: 21, left: 47, right: 47 },
  }
const SIZES = [
  [320, 568],
  [360, 640],
  [375, 667],
  [390, 844],
  [412, 915],
  [430, 932],
  [568, 320],
  [667, 375],
  [740, 360],
  [844, 390],
  [932, 430],
  [768, 1024],
  [1024, 768],
]
/**
 * From the rim of Throw to the edge of the glass, or to a notch or the bar along the bottom, in pixels. The narrowest phone has
 * less at the side, because the wheel needs the width there.
 */
const SPACE = { side: 40, bottom: 40, narrow: 24 }
const around = (p, insets) =>
  p.locator('.bay-action').evaluate((b, insets) => {
    const r = b.getBoundingClientRect()
    return { side: innerWidth - insets.right - r.right, bottom: innerHeight - insets.bottom - r.bottom }
  }, insets)
/** Which of the controls lie over each other, or run off the screen. The round ones are measured as circles. */
const piled = p =>
  p.evaluate(() => {
    const all = [
        ...document.querySelectorAll(
          '.bay-pad > *, .bay-score, .bay-job, .bay-clock, .bay-watch, .bay-kickbox, .gridiron .menu-button',
        ),
      ].filter(e => e.offsetWidth && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })),
      box = all.map(e => {
        const r = e.getBoundingClientRect()
        return { n: e.className, r, c: getComputedStyle(e).borderRadius === '50%' ? r.width / 2 : 0 }
      }),
      out = []
    for (const [i, a] of box.entries()) {
      if (a.r.left < 0 || a.r.top < 0 || a.r.right > innerWidth || a.r.bottom > innerHeight) out.push(a.n + ' runs off')
      for (const b of box.slice(i + 1)) {
        // The middle of a circle, or the nearest point of a box to the middle of the other.
        const point = (m, o) =>
          m.c
            ? [m.r.x + m.c, m.r.y + m.c]
            : [
                Math.max(m.r.left, Math.min(m.r.right, o.r.x + o.r.width / 2)),
                Math.max(m.r.top, Math.min(m.r.bottom, o.r.y + o.r.height / 2)),
              ]
        const [x, y] = point(a, b),
          [u, v] = point(b, a),
          over =
            a.c || b.c
              ? Math.hypot(x - u, y - v) < a.c + b.c
              : a.r.left < b.r.right && a.r.right > b.r.left && a.r.top < b.r.bottom && a.r.bottom > b.r.top
        if (over) out.push(`${a.n} and ${b.n}`)
      }
    }
    return { count: box.length, out }
  })
/** The smallest and the largest phone, each way up, by their width: where a slide from the rim of the button is tried as well. */
const RIMS = new Set([320, 430, 568, 932])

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

  const cdp = await p.context().newCDPSession(p),
    /** What the line of advice or the warning lies over. */
    over = () =>
      p.evaluate(() => {
        const line = document.querySelector('.bay-coach'),
          r = line.getBoundingClientRect(),
          over = [...document.querySelectorAll('.bay-pad > :not(.bay-coach), .bay-target, .bay-fan b')]
            .filter(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
            .filter(e => {
              const b = e.getBoundingClientRect()
              return b.width && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top
            })
            .map(e => e.className || e.textContent)
        if (r.left < 0 || r.right > innerWidth || line.scrollWidth > line.clientWidth) over.push('the edge')
        return { text: line.textContent, wide: Math.round(r.width), high: Math.round(r.height), over }
      })
  // Wherever on the button the thumb lands, on phones with and without a notch and on tablets, there is room for all five.
  for (const notch of [false, true])
    for (const [width, height] of SIZES) {
      const insets = notch ? NOTCH[height > width ? 'tall' : 'wide'] : WHOLE,
        name = `${width}${notch ? '-notch' : ''}`,
        size = `${width} by ${height}${notch ? ' with a notch' : ''}`
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets })
      await p.setViewportSize({ width, height })
      const at = await next(),
        half = (await p.locator('.bay-action').evaluate(b => b.offsetWidth)) / 2,
        rim = half * 0.85,
        space = await around(p, insets)
      say(
        space.side >= (width < 350 ? SPACE.narrow : SPACE.side) && space.bottom >= SPACE.bottom,
        `a slide has room between the button and every edge, ${size}`,
        space,
      )
      if (!notch) {
        const advice = await over(),
          { out } = await piled(p)
        say(!out.length, `nothing lies over anything on a pass, ${size}`, out)
        say(
          advice.text.includes('Tap throws away') && !advice.over.length,
          `the line of advice has room, ${size}`,
          advice,
        )
        await shot(`fan-advice-${width}`)
      }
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
        const { bad, apart, ways } = await laid(p, from, insets),
          now = await seen(p)
        say(!bad.length && now.numbers === '12345', `five clear numbers, ${size}, ${dx | 0} ${dy | 0}`, { apart, bad })
        if (!dx && !dy) {
          say(!(await p.locator('.bay-coach').isVisible()), 'no line of advice is left half behind the fan')
          await shot(`fan-${name}`)
        }
        // The way each number lies in the picture is the way to slide to it, with room for an unsteady thumb on either side.
        // At the rim there is little room to the edge of the screen, and it must do.
        const reached = []
        // From the rim only on the smallest and the largest phones: the sizes between differ from them in nothing but size,
        // and every slide takes its time.
        const tries = dx || dy ? (RIMS.has(width) ? [0] : []) : [-30, 0, 30]
        for (const [n, way] of ways.entries())
          for (const off of tries) {
            let far = Math.max(48, half * 1.15),
              to = along(from, way + off, far)
            while (to[0] > width - 2 || to[1] > height - 2) to = along(from, way + off, --far)
            await finger.to(1, ...from, 1)
            await finger.to(1, ...to, 2)
            // A busy computer has not always heard of the finger by now: the page is given until its next picture.
            await frames(p, 1)
            const { fan, field } = await seen(p)
            if (`${fan}` !== `${n + 1}` || `${field}` !== `${n + 1}`) reached.push([n + 1, off, fan, field])
            if (!dx && !dy && !off && !notch && (n === 1 || n === 4)) {
              await frames(p, 2)
              await shot(`fan-${width}-${n + 1}`)
            }
          }
        say(!reached.length, 'a slide the way each number lies picks that number', reached)
        await lose(p)
        await finger.up(1)
      }
      say(!(await seen(p)).asked.length, 'nothing thrown yet')
    }
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: WHOLE })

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

  let at
  for (const [width, height] of SIZES) {
    await p.setViewportSize({ width, height })
    at = await next()
    await p.evaluate(() => {
      const [q, , , , , , , , , , , d] = game.sim.football.field.players
      Object.assign(d, { x: q.x + 1.5, y: q.y + 2, move: 'idle', action: 0 })
    })
    await finger.down(1, ...at)
    await frames(p, 4)
    const warning = await over()
    say(
      (await p.locator('.bay-coach.bay-pressure').isVisible()) && !warning.over.length,
      `a warning stays in sight and covers no number, ${width} by ${height}`,
      warning,
    )
    await shot(`fan-pressure-${width}`)
    await lose(p)
    await finger.up(1)
  }
  await p.setViewportSize({ width: 320, height: 568 })

  at = await next()
  await finger.down(1, ...at)
  await finger.to(1, ...along(at, 30, 55), 1)
  await finger.up(1)
  let now = await seen(p)
  say(`${now.asked}` === '3' && now.to === 3, 'a flick throws to 3', now)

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
  say(`${out.fan}` === '1' && `${now.asked}` === 'yield' && now.away, 'so does a slide that comes back', now)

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
    now.open && `${now.fan}` === '3' && (await p.evaluate(() => game.stadium.hud.x)) < -0.9,
    'steer and aim at once',
    now,
  )
  await shot('fan-both')
  // Chrome lifts the fingers that a touchEnd lists, so leaving out the stick's lifts the other one.
  await finger.up(1)
  await p.waitForFunction(() => window.asked.length, null, { timeout: 2000 })
  now = await seen(p)
  const steering = await p.evaluate(() => game.stadium.hud.x)
  say(`${now.asked}` === '2' && steering < -0.9, 'the aiming thumb throws to 2 while the other steers', now)
  await finger.up(2)

  // The same places in the other phases, on the smallest and the largest phones, with a notch.
  for (const what of ['set', 'run', 'flight', 'defense'])
    for (const [width, height] of SIZES.filter(([w]) => RIMS.has(w))) {
      await cdp.send('Emulation.setSafeAreaInsetsOverride', {
        insets: NOTCH[height > width ? 'tall' : 'wide'],
      })
      await p.setViewportSize({ width, height })
      await down(p, what === 'defense' ? 1 : 0)
      await p.evaluate(what => {
        const s = game.sim.football.field
        if (what === 'set') s.phase = 'set'
        if (what === 'run') Object.assign(s, { passed: true, carrier: 5 })
        if (what === 'flight') {
          game.sim.football.ask(0, { do: 'pass', target: 1, snap: s.snap })
        }
      }, what)
      await frames(p, 3)
      const { count, out } = await piled(p)
      say(!out.length && count > 5, `nothing lies over anything, ${what}, ${width} by ${height}`, out)
    }
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: WHOLE })
  await p.setViewportSize(WIDE)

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
