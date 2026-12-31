// The box of first steps with fingers on every size of phone and tablet: it and its cross lie over nothing else that a finger presses.
import { frames, picture, wait } from './help.mjs'
import { phone } from './phone-help.mjs'

const UPRIGHT = [
    [320, 568],
    [360, 640],
    [375, 667],
    [390, 844],
    [393, 852],
    [412, 915],
    [430, 932],
    [768, 1024],
    [820, 1180],
  ],
  /** Between those above, where one layout makes way for another. */
  BETWEEN = [
    [568, 384],
    [693, 320],
    [660, 360],
    [661, 360],
    [740, 360],
    [741, 360],
    [800, 360],
    [640, 900],
    [641, 900],
    [700, 900],
    [900, 700],
    [1024, 600],
  ],
  SIZES = [...UPRIGHT, ...UPRIGHT.map(([w, h]) => [h, w]), ...BETWEEN],
  /** What a notch and a home bar take. No tablet has a notch, and no phone that is only 568 wide on its side. */
  notch = ([w, h]) =>
    Math.min(w, h) >= 600 || w === 568
      ? null
      : w < h
        ? { top: h < 852 ? 47 : 59, bottom: 34, left: 0, right: 0 }
        : { top: 0, bottom: 21, left: w < 852 ? 47 : 59, right: w < 852 ? 47 : 59 },
  ON_FOOT = [[], ['dropped'], ['dropped', 'seated']],
  LEAVING = ['dropped', 'seated', 'driven', 'left'],
  /** Where they are, how they get there, and how far the steps may be by then. */
  SEATS = {
    'on foot': [null, [...ON_FOOT, LEAVING]],
    'car on its jack': ['car', [['seated']]],
    'plane on its jack': ['plane', [['seated']]],
    car: ['car', [['dropped', 'seated'], LEAVING.slice(0, 3)]],
    plane: [
      'plane',
      [
        ['dropped', 'seated'],
        ['dropped', 'seated', 'aloft'],
        ['dropped', 'seated', 'aloft', 'flown'],
      ],
    ],
    boat: ['boat', ON_FOOT],
  }

/** Sits down in one of them, or gets out. What they do from here on is not noted, so that every step can be looked at. */
async function sit(p, name, kind) {
  await p.evaluate(
    ([kind, up]) => {
      const { driver, sim, firstSteps } = game
      firstSteps.learn = () => {}
      if (driver.machine) driver.leave()
      if (kind === 'boat') {
        const { x, y, z } = sim.terrain.offshore[0].pier
        sim.terrain.ensure(x, z, 30)
        sim.character.teleport(sim.character.pos.clone().set(x, y + 0.2, z))
        const was = new Set(sim.vehicles.machines)
        game.together.do({ do: 'launch', boat: 'launch', port: false }, no => {
          window.no = no
          const m = sim.vehicles.machines.find(m => m.seat && m.marine.length && !was.has(m))
          if (m) driver.enter(m.seat)
        })
        return
      }
      const m = kind && sim.vehicles.machines.find(m => m.seat && !!m.balloons.length === (kind === 'plane'))
      if (!m) return
      if (!up) sim.build.release(m.seat.links[0])
      driver.enter(m.seat)
    },
    [kind, name.endsWith('jack')],
  )
  await wait(1500)
}
/** Looks at every step in turn, with and without the compass and the button for the next song, which only a copy with the recordings has. */
const look = (p, steps) =>
  p.evaluate(async steps => {
    const { voyage, firstSteps } = game,
      frames = async n => {
        for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame)
      },
      tune = document.querySelector('.tools [title^="Next song"]'),
      had = [tune.hidden, tune.className],
      own = voyage.update,
      // The notch, as the page itself is told of it.
      probe = document.createElement('div'),
      out = []
    probe.style.cssText =
      'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
    document.body.append(probe)
    const s = getComputedStyle(probe),
      [top, right, bottom, left] = [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(parseFloat)
    probe.remove()
    const shown = q =>
        [...document.querySelectorAll(q)].filter(
          e =>
            e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width,
        ),
      call = e => e.ariaLabel || e.title || `${e.className} ${e.textContent}`.trim(),
      /** Points all over it, a few pixels apart. The corners of what is round are not its own. */
      points = e => {
        const r = e.getBoundingClientRect(),
          round = getComputedStyle(e).borderRadius === '50%',
          all = []
        for (let i = 0; i <= 10; i++)
          for (let j = 0; j <= 10; j++) {
            const u = i / 10 - 0.5,
              v = j / 10 - 0.5
            if (round ? Math.hypot(u, v) <= 0.48 : i % 10 || j % 10)
              all.push([r.x + r.width / 2 + u * (r.width - 1), r.y + r.height / 2 + v * (r.height - 1)])
          }
        return all.filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight)
      },
      look = () => {
        const box = document.querySelector('.steps'),
          cross = box.querySelector('.skip'),
          mark = cross?.querySelector('svg'),
          bad = new Set()
        if (!shown('.steps').length || !cross) return ['there is no box']
        const a = box.getBoundingClientRect(),
          c = cross.getBoundingClientRect(),
          m = mark.getBoundingClientRect()
        if (a.left < left || a.top < top || a.right > innerWidth - right || a.bottom > innerHeight - bottom)
          bad.add('runs off the screen')
        if (Math.min(c.width, c.height) < 44) bad.add(`its cross is ${c.width} by ${c.height}`)
        if (c.left < a.left - 0.5 || c.top < a.top - 0.5 || c.right > a.right + 0.5 || c.bottom > a.bottom + 0.5)
          bad.add('its cross is pressed outside the box')
        if (Math.hypot(m.x + m.width / 2 - c.x - c.width / 2, m.y + m.height / 2 - c.y - c.height / 2) > 2)
          bad.add('its cross is not in the middle of what is pressed')
        if (new Set([...box.querySelectorAll('.tick')].map(e => e.offsetTop)).size > 1)
          bad.add('its ticks are in two rows')
        // Every line of words, and every tick, is inside it and beside the cross.
        const inside = document.createRange()
        for (const e of box.querySelectorAll('h2, p, .tick')) {
          inside.selectNodeContents(e)
          for (const r of e.matches('.tick') ? [e.getBoundingClientRect()] : inside.getClientRects())
            if (r.left < a.left + 4 || r.right > c.left + 0.5 || r.top < a.top || r.bottom > a.bottom)
              bad.add(`${e.tagName} does not fit`)
        }
        for (const [x, y] of points(box)) {
          const on = document.elementFromPoint(x, y)
          if (box.contains(on) && !cross.contains(on)) bad.add('takes a tap beside its cross')
        }
        for (const [x, y] of points(cross).filter(([x, y]) => x < c.right - 6 && y > c.top + 6 && y < c.bottom - 6))
          if (!cross.contains(document.elementFromPoint(x, y)))
            bad.add(`${call(document.elementFromPoint(x, y))} takes the taps of its cross`)
        for (const e of shown(
          '#ui button, #ui a, #ui input, #ui [data-press], .stick, .prompts, .dash, .sailing, .tip',
        )) {
          if (box.contains(e)) continue
          if (points(e).some(([x, y]) => box.contains(document.elementFromPoint(x, y))))
            bad.add(`takes the taps of ${call(e)}`)
          const b = e.getBoundingClientRect()
          if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
            bad.add(`lies over ${call(e)}`)
        }
        return [...bad]
      }
    for (const song of [false, true])
      for (const compass of [false, true]) {
        tune.hidden = !song
        tune.classList.toggle('vignette', song)
        voyage.update = dt => {
          own.call(voyage, dt)
          if (compass) voyage.compass.set('Sunstone Temple', 1640, 0)
          else voyage.compass.root.hidden = true
          // Nobody has the compass before they have looked around, which takes the tip away.
          for (const t of document.querySelectorAll('.tip:nth-child(2)')) t.style.display = compass ? 'none' : ''
        }
        for (const done of steps) {
          firstSteps.done = new Set(done)
          await frames(2)
          const at = document.querySelector('.steps p')?.textContent
          for (const what of look()) out.push({ at, song, compass, what })
        }
      }
    delete voyage.update
    tune.hidden = had[0]
    tune.className = had[1]
    return out
  }, steps)

/** A finger on Map opens the map, and the box is there again after it. */
async function mapOpens(p, press, log) {
  // Only a copy with the recordings has a next song, and with it one more button in the row.
  await p.evaluate(() => {
    const tune = document.querySelector('.tools [title^="Next song"]')
    tune.hidden = false
    tune.classList.add('vignette')
  })
  for (const [width, height] of [
    [667, 375],
    [768, 1024],
  ]) {
    await p.setViewportSize({ width, height })
    await frames(p, 5)
    await press('.tools .chart')
    await wait(400)
    const open = await p.evaluate(() => !!document.querySelector('.steps')?.hidden)
    if (open) await p.keyboard.press('m')
    await wait(900)
    const there = await p.locator('.steps').isVisible()
    log(open && there ? 'ok' : 'WRONG', `a tap on Map opens it and skips nothing, ${width} by ${height}`, open, there)
  }
}
async function firstFit({ page, log }) {
  for (const island of ['island', 'desert']) {
    const { p, press, done } = await phone(page, log, island),
      cdp = await p.context().newCDPSession(p)
    await press('.go')
    await wait(500)
    if (island === 'island') await mapOpens(p, press, log)
    for (const [name, [kind, steps]] of Object.entries(SEATS)) {
      if (island === 'desert' && kind === 'boat') continue
      await sit(p, name, kind)
      const [seat, no] = await p.evaluate(() => [game.driver.machine?.parts.size ?? 0, window.no])
      log(!!seat === !!kind ? 'ok' : 'WRONG', `${island}, ${name}: they are there`, seat, no ?? '')
      for (const size of SIZES)
        for (const insets of [null, notch(size)].slice(0, notch(size) ? 2 : 1)) {
          const [width, height] = size
          await cdp.send('Emulation.setSafeAreaInsetsOverride', {
            insets: insets ?? { top: 0, bottom: 0, left: 0, right: 0 },
          })
          await p.setViewportSize({ width, height })
          await frames(p, 3)
          const bad = await look(p, steps),
            what = `${island}, ${name}, ${width} by ${height}${insets ? ' with a notch' : ''}`
          log(bad.length ? 'WRONG' : 'ok', `${what}: the box covers nothing`, bad.length ? JSON.stringify(bad) : '')
          if (process.env.SHOTS) await picture(p, `firstFit-${what.replace(/\W+/g, '-')}`)
        }
    }
    await done()
  }
}
firstFit.long = 9

export const SCENES = { firstFit }
for (const s of Object.values(SCENES)) s.startsItself = s.newcomer = true
