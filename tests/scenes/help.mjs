// What the scenes share.
import { fileURLToPath } from 'node:url'

export async function share(p) {
  if (await p.isVisible('.pause-actions')) await p.click('.turn button:text-is("Friends")')
  else await p.click('.pals')
  if (await p.locator('.turn button:text-is("Together")').isVisible()) await p.click('.turn button:text-is("Together")')
}
export async function closePages(p) {
  if (await p.isVisible('.menu-pages')) await p.click('.menu-pages .shut')
}

const sleep = ms => new Promise(r => setTimeout(r, ms))
let browser = null,
  home = ''
/** Says where the pages are, and where the game is. */
export const playIn = (b, url) => {
  browser = b
  home = url
}
export const isReady = p =>
  p.waitForFunction(() => window.game && !document.querySelector('.go')?.disabled, null, { timeout: 30_000 })
/** Loads the game. On a page that is still empty it can start on any island. */
export async function open(page, island) {
  if (island)
    await page.addInitScript(w => {
      if (location.protocol.startsWith('http') && !localStorage.getItem('snapyard-3'))
        localStorage.setItem('snapyard-3', JSON.stringify({ world: w }))
    }, island)
  await page.goto(home)
  await isReady(page)
}
/** To an island, which is loaded only once if the page is still empty. */
export async function travel(page, island) {
  if (page.url() === 'about:blank') return open(page, island)
  await page.evaluate(w => game.travel(w), island).catch(() => {})
  await page.waitForFunction(
    w => window.game?.sim.terrain.island.id === w && !document.querySelector('.go').disabled,
    island,
  )
}
/** A picture for looking at afterwards. */
export const picture = (page, name) =>
  page.screenshot({
    path: fileURLToPath(new URL(`../../shots/${name}.jpg`, import.meta.url)),
    type: 'jpeg',
    quality: 88,
  })
/** With PERF=1, how long the frames take to draw. */
export async function pace(page, log) {
  if (!process.env.PERF) return
  const t = await page.evaluate(async () => {
    const all = []
    let last = performance.now()
    for (let i = 0; i < 90; i++) {
      await new Promise(requestAnimationFrame)
      const now = performance.now()
      all.push(now - last)
      last = now
    }
    return all.sort((a, b) => a - b)
  })
  log('note frame p50', t[45].toFixed(1), 'p95', t[85].toFixed(1), 'ms')
}
/** How much time has gone by in the game on a page. A picture that takes long counts for no more than the game makes of it (`Sim.advance`). */
const played = page =>
  page
    .evaluate(() => {
      if (window.played === undefined) {
        window.played = 0
        let last = performance.now()
        const count = now => {
          window.played += Math.min(Math.max(0, now - last), 58)
          last = now
          requestAnimationFrame(count)
        }
        requestAnimationFrame(count)
      }
      return window.played
    })
    .catch(() => null)
/** The last of a wait is always lived through, for what the page itself animates and for pictures. */
const LAST = 300
/**
 * Plays on without drawing, as fast as the computer can: the same frames, keys and physics. False if this page has to be waited for.
 * That goes for games with others in them, which are heard from at their own pace, for sounds and windows, which keep their own time,
 * and for a scene that has set `window.watching` because it checks the pictures themselves.
 */
export const rush = (page, ms) =>
  page
    .evaluate(ms => {
      const g = window.game
      if (!g?.playing || g.together.shared || g.showroom.active) return false
      // A scene that listens to sounds, or reads every picture that is drawn, has to live through them all.
      if (window.looking || window.fx || window.players || window.watching) return false
      if (document.querySelector('.panel:not([hidden]), dialog[open]')?.offsetWidth) return false
      const { stage } = g,
        own = Object.getOwnPropertyDescriptor(stage, 'render')
      // Some keys go by the clock, such as a press that is held, so it runs ahead as well.
      if (window.ahead === undefined) {
        const now = performance.now.bind(performance)
        window.ahead = 0
        performance.now = () => now() + window.ahead
      }
      stage.render = () => stage.camera.updateMatrixWorld()
      try {
        for (let t = 0; t < ms; t += 1000 / 60) {
          window.ahead += 1000 / 60
          g.frame(1 / 60)
        }
      } finally {
        if (own) Object.defineProperty(stage, 'render', own)
        else delete stage.render
      }
      return true
    }, ms)
    .catch(() => false)
/** Rushes through all but the last of a wait, and gives how much of it is left. */
async function hurry(page, ms) {
  while (ms > LAST + 100) {
    const by = Math.min(1000, ms - LAST)
    if (!(await rush(page, by))) break
    ms -= by
  }
  return ms
}
/** Waits until this much time has gone by, in every game that is being drawn too. On a busy computer that takes longer. LIVE=1 never hurries. */
export async function wait(ms) {
  const pages = browser?.contexts().flatMap(c => c.pages()) ?? []
  if (pages.length === 1 && !process.env.LIVE) ms = await hurry(pages[0], ms)
  const soon = p => Promise.race([played(p), sleep(400).then(() => null)]),
    from = await Promise.all(pages.map(soon)),
    end = performance.now() + ms * 10 + 2000
  await sleep(ms)
  await Promise.all(
    pages.map(async (p, i) => {
      if (from[i] === null) return
      let was = from[i]
      while (performance.now() < end && !p.isClosed()) {
        const now = await soon(p)
        // It is somewhere else by now, or draws nothing.
        if (now === null || now < from[i] || now - from[i] >= ms - 20) return
        if (now === was && now > from[i]) return
        was = now
        await sleep(Math.min(100, ms - (now - from[i])))
      }
    }),
  )
}
/**
 * Looks after every step of the game for a moment that may be over before anybody else can look. Gives a function that waits for it and
 * gives what `when` gave. With `hold` the game stands still there, until the next `watchFor` or `goOn`.
 */
export async function watchFor(page, when, arg = null, hold = false) {
  await page.evaluate(`(() => {
    const when = ${when}, arg = ${JSON.stringify(arg)}, { sim } = game, step = Object.getPrototypeOf(sim).step
    window.caught = null
    sim.step = () => {
      if (window.caught && ${hold}) return
      step.call(sim)
      const value = window.caught ? null : when(arg)
      if (value) window.caught = { value }
    }
  })()`)
  return (timeout = 4000) =>
    page.waitForFunction(() => window.caught, null, { timeout }).then(() => page.evaluate(() => window.caught.value))
}
export const goOn = page =>
  page.evaluate(() => {
    delete game.sim.step
  })
/** Keeps every number that shows over an enemy who is hit. They are gone within a second. */
export const keepSums = page =>
  page.evaluate(() => {
    window.sums = []
    const look = () => {
      for (const e of document.querySelectorAll('.sum')) if (!e.hidden) window.sums.push(e.textContent)
      if (window.sums.length > 5000) window.sums = [...new Set(window.sums)]
      requestAnimationFrame(look)
    }
    if (!window.looking) look()
    window.looking = true
  })
export const frames = (page, n = 3) =>
  page.evaluate(async n => {
    for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame)
  }, n)
// Start through the same button as a player so screenshots also show the live HUD.
export const begin = page => page.click('.go')
export const look = (page, eye, yaw, pitch) =>
  page.evaluate(
    ([e, y, p]) => {
      if (e) game.fly = game.eye.clone().set(...e)
      game.yaw = y
      game.pitch = p
      game.view.looked = 1e9
    },
    [eye, yaw, pitch],
  )
/** Climbs stairs looking every which way, and reads the raw picture before the glow is added: one invalid pixel there blacks out the whole screen. */
export const flicker =
  ({ hold = '', world = '', outfits = [''] }) =>
  async ({ page, log }) => {
    if (world) {
      await travel(page, world)
    }
    await page.click('.go')
    await wait(400)
    await page.mouse.move(720, 300)
    await wait(100)
    if (hold === 'piece') {
      await page.keyboard.press('Tab')
      await page.fill('.find input', 'stairs 4x4')
      await wait(150)
      await page.keyboard.press('Enter')
      await wait(200)
    }
    await page.evaluate(on => {
      if (game.building !== on) game.setBuilding(on)
    }, !!hold)
    await page.evaluate(() => {
      const b = game.sim.build,
        S = 0.35,
        P = 0.14,
        V = game.eye.clone(),
        Q = b.parts.values().next().value.links[0].quat.clone().identity(),
        Y = V.clone().set(0, 1, 0),
        y = (window.floor = game.sim.terrain.heightAt(-8, 5))
      const put = (id, c, x, up, z, a = 0) =>
        b.place(id, c, { pos: V.clone().set(x * S, y + up * P, z * S), quat: Q.clone().setFromAxisAngle(Y, a) }, null)
      for (let i = 0; i < 4; i++) {
        put('stairs-4x4', 0, -30, i * 6, 6 + i * 3)
        put('stairs-rail-4x4', 11, -24, i * 6, 6 + i * 3)
      }
      const pass = game.stage.composer.passes[0],
        draw = pass.render.bind(pass)
      let buf
      window.seen = { frames: 0, bad: [] }
      window.sway = null
      window.watching = true
      pass.render = (r, into, ...a) => {
        draw(r, into, ...a)
        const w = into.width,
          h = into.height
        if (!buf || buf.length !== w * h * 4) buf = new Uint16Array(w * h * 4)
        r.readRenderTargetPixels(into, 0, 0, w, h, buf)
        let n = 0,
          at = -1
        for (let i = 0; i < buf.length; i++)
          if ((buf[i] & 0x7c00) === 0x7c00) {
            n++
            if (at < 0) at = i >> 2
          }
        seen.frames++
        if (n) {
          const c = game.sim.character.pos
          seen.bad.push({
            n,
            x: +((at % w) / w).toFixed(3),
            y: +(((at / w) | 0) / h).toFixed(3),
            up: +(c.y - floor).toFixed(2),
            yaw: +game.yaw.toFixed(3),
            pitch: +game.pitch.toFixed(3),
            far: +game.view.distance.toFixed(2),
          })
        }
        if (sway) {
          const t = seen.frames
          game.pitch = sway + Math.sin(t * 0.05) * 0.25
        }
      }
    })
    const climb = async (name, x, pitch) => {
      await page.evaluate(
        ([x, pitch]) => {
          const c = game.sim.character,
            p = c.pos.clone()
          p.set(x * 0.35, floor + 0.05, 0.7)
          c.teleport(p)
          game.yaw = Math.PI
          game.pitch = pitch
          sway = pitch
          seen.frames = 0
          seen.bad = []
          window.top_ = 0
        },
        [x, pitch],
      )
      await wait(150)
      await page.keyboard.down('KeyW')
      await wait(2400)
      const up = await page.evaluate(() => +(game.sim.character.pos.y - floor).toFixed(2))
      await page.keyboard.up('KeyW')
      await page.evaluate(() => {
        sway = null
      })
      const { frames, bad } = await page.evaluate(() => seen)
      // Too few pictures would prove nothing. A slowed page, or one without a graphics card, draws fewer.
      if (frames < 70 && !process.env.SLOW && !process.env.NO_GPU)
        log('WRONG', name, `only ${frames} frames were looked at`)
      log(
        bad.length ? 'WRONG' : 'ok',
        name,
        `${frames} frames, up ${up} m, frames with invalid pixels ${bad.length}`,
        bad.length ? JSON.stringify(bad.slice(0, 5)) : '',
      )
    }
    for (const o of outfits) {
      if (o) {
        await page.keyboard.press('o')
        await wait(500)
        await page.click('.wardrobe .tabs button:text-is("Outfits")')
        await wait(100)
        await page.click(`.tile:has(span:text-is("${o}"))`)
        await page.keyboard.press('o')
        await wait(300)
      }
      for (const [n, x, pitch] of [
        ['plain', -30, -0.2],
        ['railed', -24, -0.45],
        ['plain, looking up', -30, 0.3],
      ])
        await climb(`${o} ${n}`.trim(), x, pitch)
    }
  }

/**
 * The file that an address asks for, by its path in public/assets: published, a kept file has the mark of what is in it before
 * its ending (`forge.3f9a1c2b0d.glb`), and a scene knows it as `forge.glb`. See `src/kept.ts`.
 */
export const plainPath = url =>
  new URL(url).pathname.replace(/^(?:.*\/(?:assets|kept)\/|\/)/, '').replace(/\.[0-9a-f]{10}(?=\.[^.]+$)/, '')
/** The same without its folder. Files in two folders can share a name: `forge.glb` and `wardrobe/forge.glb`. */
export const plainName = url => plainPath(url).split('/').pop()
