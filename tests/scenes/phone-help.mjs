// Playing with fingers: real touches, on a phone held either way.
import { frames, open, picture, wait } from './help.mjs'

export const WIDE = { width: 844, height: 390 },
  TALL = { width: 390, height: 844 }
/** A phone on one island, already playing. */
export async function phone(page, log, island, viewport = WIDE) {
  const context = await page.context().browser().newContext({ viewport, hasTouch: true, isMobile: true }),
    p = await context.newPage(),
    wrong = []
  p.on('pageerror', e => wrong.push(e.message))
  await page.close() // two games at once only slow each other down
  // Some phones have no such thing, so nothing may count on it.
  await p.addInitScript(() => {
    delete Element.prototype.requestPointerLock
  })
  await open(p, island)
  const cdp = await context.newCDPSession(p),
    down = new Map(),
    send = type =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...down].map(([id, [x, y]]) => ({ id, x, y })) }),
    say = (ok, what, s = '') => log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
  const finger = {
    async down(id, x, y) {
      down.set(id, [x, y])
      await send('touchStart')
    },
    async to(id, x, y, steps = 6) {
      const [a, b] = down.get(id)
      for (let i = 1; i <= steps; i++) {
        down.set(id, [a + ((x - a) * i) / steps, b + ((y - b) * i) / steps])
        await send('touchMove')
        await wait(16)
      }
    },
    async up(id) {
      down.delete(id)
      await send('touchEnd')
    },
    async tap(x, y) {
      await this.down(9, x, y)
      await wait(40)
      await this.up(9)
      await wait(120)
    },
    at: async q => {
      await p.locator(q).first().waitFor({ timeout: 5000 })
      const b = await p.evaluate(q => document.querySelector(q)?.getBoundingClientRect().toJSON(), q)
      return [b.x + b.width / 2, b.y + b.height / 2]
    },
  }
  const press = async q => finger.tap(...(await finger.at(q)))
  const shot = n => picture(p, `touch-${n}`)
  /** Everything a finger may press is on the screen, and none of it lies over another. */
  const clear = async what => {
    const bad = await p.evaluate(() => {
      const all = [
          ...document.querySelectorAll(
            '.plan button, .board button, .board .tell, .sling .arc:not([hidden]), .sling .tell, .pads .pad, .tip, .stick:not(.held), body:has(.riding .tip:not([hidden])) .toast, .touch.live .tools .round, .touch .skill, .touch .bar, .team, .rivals, .clock, .lift, .vitals, .hold, .purse, .dash, .coins',
          ),
        ].filter(
          e =>
            e.offsetParent &&
            getComputedStyle(e).opacity !== '0' &&
            getComputedStyle(e).visibility !== 'hidden' &&
            !e.matches('.tools > :not(.go-home, .chart, .out)'),
        ),
        out = []
      const box = all.map(e => [
        e.className || e.tagName,
        e.getBoundingClientRect(),
        getComputedStyle(e).borderRadius === '50%',
      ])
      // Keep a clear view of the hero on short screens in both orientations.
      if (game.above.on && !game.plan.on && !game.fighting.me.down) {
        const feet = game.fighting.me.pos.clone().project(game.stage.camera)
        const x = ((1 + feet.x) * innerWidth) / 2,
          y = ((1 - feet.y) * innerHeight) / 2
        for (const [n, a] of box)
          if (a.left < x + 12 && a.right > x - 12 && a.top < y + 6 && a.bottom > y - 18)
            out.push(n + ' obscures the hero')
      }
      // The name of a skill stays inside its round button.
      for (const e of document.querySelectorAll('.touch.above .skill small')) {
        if (!e.offsetParent) continue
        const a = e.getBoundingClientRect(),
          b = e.parentElement.getBoundingClientRect(),
          y = Math.max(Math.abs(a.top + 2 - b.top - b.height / 2), Math.abs(a.bottom - 3 - b.top - b.height / 2))
        if (Math.hypot(a.width / 2, y) > b.width / 2 + 1) out.push(`${e.textContent} is wider than its button`)
      }
      box.forEach(([n, a, round], i) => {
        if (!a.width) return
        if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1)
          out.push(`${n} is off the screen`)
        for (const [m, b, also] of box.slice(i + 1)) {
          if (!b.width) continue
          const dx = Math.abs(a.x + a.width / 2 - b.x - b.width / 2),
            dy = Math.abs(a.y + a.height / 2 - b.y - b.height / 2),
            over =
              round && also
                ? Math.hypot(dx, dy) < (a.width + b.width) / 2
                : dx < (a.width + b.width) / 2 && dy < (a.height + b.height) / 2
          if (over) out.push(`${n} lies over ${m}`)
        }
      })
      return out
    })
    say(!bad.length, `everything has room: ${what}`, bad)
  }
  const both = async (name, what) => {
    await shot(`${name}-wide`)
    await clear(what)
    await p.setViewportSize(TALL)
    await frames(p, 6)
    await shot(`${name}-tall`)
    await clear(`${what}, upright`)
    await p.setViewportSize(WIDE)
    await frames(p, 6)
  }
  /** The same moment on small phones, big ones and tablets. */
  const sizes = async (name, what) => {
    for (const [width, height] of [
      [568, 320],
      [667, 375],
      [740, 360],
      [932, 430],
      [320, 568],
      [360, 640],
      [1024, 768],
      [768, 1024],
    ]) {
      await p.setViewportSize({ width, height })
      await frames(p, 6)
      await shot(`${name}-${width}`)
      await clear(`${what}, ${width} by ${height}`)
    }
    await p.setViewportSize(WIDE)
    await frames(p, 6)
  }
  /** On a small phone, a big one and a tablet, each both ways: nothing you press runs off the side. */
  const look = async name => {
    const was = p.viewportSize()
    for (const [width, height] of [
      [667, 375],
      [390, 844],
      [1180, 820],
      [820, 1180],
    ]) {
      await p.setViewportSize({ width, height })
      await frames(p, 6)
      await shot(`${name}-${width}`)
      const off = await p.evaluate(() =>
        [...document.querySelectorAll('#ui button, #ui input, #ui [data-press]')]
          .filter(e => e.offsetParent && e.checkVisibility({ visibilityProperty: true }))
          .filter(e => {
            const r = e.getBoundingClientRect()
            return (
              r.width &&
              !e.closest('.bar, .kinds, .hosts, .rail-list, .island-filters') &&
              (r.left < -2 || r.right > innerWidth + 2)
            )
          })
          .map(e => e.className || e.textContent),
      )
      say(!off.length, `nothing runs off the side: ${name}, ${width} by ${height}`, off)
    }
    await p.setViewportSize(was)
    await frames(p, 6)
  }
  return {
    look,
    clear,
    sizes,
    p,
    finger,
    press,
    shot,
    say,
    both,
    wrong,
    done: () => (say(!wrong.length, 'no errors', wrong), context.close()),
  }
}
export const where = p => p.evaluate(() => game.sim.character.pos.toArray())

/** Tries a moment with a notch and a home bar, both ways up. */
export const notched = (p, say, shot) => async name => {
  const cdp = await p.context().newCDPSession(p)
  for (const [n, v, insets] of [
    ['tall', TALL, { top: 47, bottom: 34, left: 0, right: 0 }],
    ['wide', WIDE, { top: 0, bottom: 21, left: 47, right: 47 }],
  ]) {
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets })
    await p.setViewportSize(v)
    await frames(p, 6)
    await shot(`${name}-${n}`)
    const under = await p.evaluate(
      i =>
        [
          ...document.querySelectorAll(
            '.pad, .round, .skill, .bar, .team, .clock, .hold, .vitals, .dash, .heroc, .act, .go, .turn, .sheet .tray, .panel, .tip',
          ),
        ]
          .filter(e => e.offsetParent && e.checkVisibility({ visibilityProperty: true }))
          .filter(e => {
            const r = e.getBoundingClientRect()
            return (
              r.width &&
              (r.left < i.left - 11 ||
                r.right > innerWidth - i.right + 11 ||
                r.top < i.top - 11 ||
                r.bottom > innerHeight - i.bottom + 11)
            )
          })
          .map(e => e.className),
      insets,
    )
    say(!under.length, `clear of the notch: ${name}, ${n}`, under)
  }
}
