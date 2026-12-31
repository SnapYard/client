// The forged flagship at sea and on its slip: how it looks from every side, how each piece looks alone, and what its captain sees.
// PAINT=White,Teal gives its black and its gray other colors.
// IRONCLAD=sea,close,slip,pieces,helm,cost,weight,pool,berth,outfit picks what is played. Left out, it is the pictures at sea and the helm.
import { readFileSync } from 'node:fs'
import { colorIndex } from '../../src/core/catalog.ts'
import { travel, wait } from './help.mjs'
import { berth, pool, weight } from './ironclad-dock.mjs'
import { outfit } from './ironclad-outfit.mjs'
import { build, from, plainly } from './ironclad-view.mjs'

const [black, gray] = process.env.PAINT?.split(',') ?? [],
  repaint = color => ({ Black: black, 'Dark Gray': gray })[color] ?? color
const PIECES = JSON.parse(
    readFileSync(new URL('../../islands/destinations/volcano-island.json', import.meta.url), 'utf8'),
  )
    .finds.find(f => f.id === 'emberkeel')
    .build.pieces.map(([id, color, ...rest]) => [id, colorIndex(repaint(color)), ...rest]),
  parts = (process.env.IRONCLAD ?? 'sea,helm').split(','),
  dry = parts.some(p => ['slip', 'pieces'].includes(p))

/** Eye, what it looks at, and how wide the picture is, in degrees. Forward is -z. */
const SEA = {
    side: [[27, 3.6, 0.2], [0, 3.1, 0.2], 44],
    bow: [[10.5, 3.8, -17.5], [0.4, 2.6, -2.4], 54],
    stern: [[-10.5, 4.6, 18], [0, 2.4, 2.2], 54],
    top: [[0.01, 27, 0.3], [0, 1, 0.3], 47],
    low: [[5.2, 0.9, -16], [0, 3, -4], 60],
    high: [[14, 11, -15], [0, 1.2, -0.4], 48],
    far: [[46, 5, -38], [0, 2, 0], 26],
  },
  CLOSE = {
    crest: [[3.6, 3.2, -13], [0, 3, -9.9], 30],
    'crest-front': [[1.3, 2.9, -14.4], [0, 3, -9.9], 26],
    citadel: [[7.6, 4.2, -4.6], [0, 2.6, 0.6], 52],
    funnels: [[-5.4, 6.2, 5.6], [0, 3.8, 0.8], 50],
    foredeck: [[2.6, 4.2, -10.2], [0, 1.5, -5.4], 58],
    afterdeck: [[-3.6, 4.4, 10.8], [0, 1.4, 5.6], 58],
    belt: [[5.6, 1.4, -3.2], [2.2, 0.6, 0.6], 46],
    house: [[4.4, 5.6, -7.4], [0, 4, -1.8], 50],
    bridge: [[-2.6, 6, 2.2], [0, 4, -2.4], 56],
    mast: [[-5.5, 6.6, 5], [0, 6.2, -0.4], 40],
    boat: [[8, 4.6, 5.6], [1.6, 2.6, 1.2], 44],
  },
  SLIP = {
    'slip-stern': [[-5, -0.1, 14.6], [0, -0.1, 7.6], 48],
    'slip-screws': [[2.9, -0.9, 11.8], [0.2, -0.55, 7.6], 48],
    badge: [[-1.6, 2, 13], [0, 0.9, 9.7], 40],
    'slip-side': [[27, 1.6, 0.2], [0, 1.1, 0.2], 46],
    'slip-bow': [[6.4, 0.2, -16], [0, 0.6, -7.4], 50],
  }

async function pictures(page, shot, list) {
  await plainly(page)
  for (const [name, view] of Object.entries(list)) {
    await from(page, ...view)
    await shot(name)
  }
}
/** What each piece is painted and turned like in the build, and the ones that are looked at from below. */
async function pieces({ page, shot }) {
  const seen = new Map(PIECES.filter(p => p[0].startsWith('ironclad')).map(p => [p[0], p[1]])),
    spot = await page.evaluate(() => {
      const c = game.sim.character,
        { x, z } = c.pos
      // Out of the picture.
      c.teleport(c.pos.clone().set(x + 30, game.sim.terrain.heightAt(x + 30, z) + 0.5, z + 30))
      return [Math.round(x / 0.35) * 0.35, game.sim.terrain.heightAt(x, z), Math.round(z / 0.35) * 0.35]
    })
  await plainly(page)
  const only = process.env.ONLY?.split(',')
  for (const [id, color] of seen) {
    if (only && !only.some(o => id.includes(o))) continue
    const under = /screw|rudder/.test(id),
      hull = /hull|bow|stern/.test(id),
      size = await page.evaluate(
        ([id, color, spot, up]) => {
          const { build } = game.sim
          for (const p of [...build.parts.values()]) build.remove(p, false)
          const v = game.sim.character.pos.clone(),
            q = game.stage.camera.quaternion.clone().set(0, 0, 0, 1)
          const p = build.place(
            id,
            color,
            { pos: v.set(spot[0], spot[1] + up, spot[2]), quat: q },
            null,
            'ground',
            false,
          )
          window.main = p
          return p && [p.def.w * 0.35, p.def.h * 0.14, p.def.d * 0.35]
        },
        [id, color, spot, 0.02],
      )
    if (!size) continue
    const r = Math.max(Math.hypot(size[0], size[2]) * 0.62, size[1]) * (hull ? 1.9 : 2.5),
      views =
        under || hull
          ? [
              [0.62, 0.42, -0.75],
              [-0.62, 0.36, 0.78],
            ]
          : [
              [0.62, 0.42, -0.75],
              [-0.72, 0.5, 0.62],
            ]
    let n = 0
    for (const v of views) {
      await from(
        page,
        v.map(k => k * r),
        [0, size[1] * (hull ? 0.55 : 0.48), 0],
        44,
        spot,
      )
      await shot(`piece-${id.slice(9)}-${n++}`)
    }
  }
}
async function helm({ page, shot, log }) {
  const read = () =>
    page.evaluate(() => {
      const m = window.ship()
      return {
        speed: +m.speed.toFixed(1),
        parts: m.parts.size,
        back: +m.behindSeat.toFixed(1),
        far: +game.view.distance.toFixed(1),
      }
    })
  await page.evaluate(() => {
    game.fly = null
    window.fov = 0
    game.driver.enter(window.main)
    Object.assign(game, game.view.wheel(window.main))
  })
  await wait(2500)
  await shot('helm-rest')
  await page.keyboard.down('KeyW')
  await wait(7000)
  await shot('helm-speed')
  log('note', JSON.stringify(await read()))
  await page.keyboard.down('KeyD')
  await wait(2500)
  await shot('helm-turn')
  await page.keyboard.up('KeyD')
  await wait(2500)
  // How much of the captain can be seen: rays from the eye to the shoulders and the head, against every solid there is.
  const seen = await page.evaluate(() => {
    const { sim, stage, figure } = game,
      R = sim.build.rapier,
      eye = stage.camera.position,
      root = figure.root.position
    return [1.25, 1.5].map(y => {
      const d = root
          .clone()
          .setY(root.y + y)
          .sub(eye),
        far = d.length(),
        hit = sim.physics.castRay(
          new R.Ray(eye, d.normalize()),
          far - 0.45,
          true,
          undefined,
          undefined,
          sim.character.collider,
        )
      return hit ? +hit.timeOfImpact.toFixed(2) : 'clear'
    })
  })
  log(seen.every(v => v === 'clear') ? 'ok' : 'WRONG', 'the captain from the eye', seen.join())
  // Phones, upright and on their side, with the game's own camera.
  const was = page.viewportSize()
  for (const [name, width, height] of [
    ['upright', 390, 844],
    ['sideways', 844, 390],
    ['tablet', 820, 1180],
  ]) {
    await page.setViewportSize({ width, height })
    await wait(1600)
    await shot('helm-' + name)
  }
  await page.setViewportSize(was)
  // Looking round shows the whole of her, and the view comes back by itself.
  await page.evaluate(() => {
    game.yaw += 2.2
    game.view.looked = game.clock
  })
  await wait(1100)
  await shot('helm-round')
  await wait(4500)
  await shot('helm-back')
  await from(page, [13, 3.4, -20], [0, 1.4, -5], 60)
  await shot('under-way')
  await page.keyboard.up('KeyW')
  const s = await read()
  log(s.parts === PIECES.length - 1 ? 'ok' : 'WRONG', 'it is whole', JSON.stringify(s))
}
/** Draws with the ship there and with it far away, by turns. */
async function cost({ page, log }) {
  await plainly(page)
  for (const [name, view] of Object.entries({ bow: SEA.bow, far: SEA.far })) {
    await from(page, ...view)
    const all = { here: [], away: [] }
    for (let i = 0; i < 6; i++) {
      const away = i % 2 === 1
      all[away ? 'away' : 'here'].push(
        await page.evaluate(async away => {
          const { stage } = game,
            gl = stage.renderer.getContext(),
            ms = []
          for (const g of window.ship().groups) {
            const t = g.body.translation()
            if (away !== !!window.gone) g.body.setTranslation({ x: t.x, y: t.y + (away ? 4000 : -4000), z: t.z }, true)
          }
          window.gone = away
          for (let k = 0; k < 10; k++) await new Promise(requestAnimationFrame)
          for (let k = 0; k < 24; k++) {
            const t = performance.now()
            stage.render(1 / 60)
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
            ms.push(performance.now() - t)
          }
          const { calls, triangles } = stage.renderer.info.render
          return { ms: ms.sort((a, b) => a - b)[12], calls, triangles }
        }, away),
      )
    }
    for (const [k, l] of Object.entries(all)) {
      const mid = l.sort((a, b) => a.ms - b.ms)[1]
      log('note cost', name, k, JSON.stringify({ ...mid, ms: +mid.ms.toFixed(2) }))
    }
  }
}

export async function ironclad({ page, shot, log }) {
  if (dry) await travel(page, 'desert')
  await page.click('.go')
  await wait(400)
  await page.evaluate(() => game.setBuilding(false))
  if (parts.includes('outfit')) return outfit({ page, shot, log })
  if (parts.includes('weight')) return weight({ page, shot, log }, PIECES)
  if (parts.includes('pool')) return pool({ page, shot, log })
  if (parts.includes('berth')) return berth({ page, shot, log })
  const at = await page.evaluate(dry => {
    const { sim } = game,
      c = sim.character
    if (!dry) {
      // Off the volcano, with the island behind.
      const v = sim.terrain.offshore[0]
      c.teleport(c.pos.clone().set(v.x - 120, 1, v.z - 62))
      return [Math.round(c.pos.x / 0.35) * 0.35, 0.06 - 1.47 - 9 * 0.14, Math.round(c.pos.z / 0.35) * 0.35]
    }
    // The most level sand there is near by.
    let best = null
    for (let x = 0; x <= 120; x += 4)
      for (let z = 460; z <= 580; z += 4) {
        let low = 99,
          high = -99
        for (let a = -10; a <= 10; a += 2.5)
          for (let b = -14; b <= 14; b += 2.5) {
            const h = sim.terrain.heightAt(x + a, z + b)
            low = Math.min(low, h)
            high = Math.max(high, h)
          }
        if (!best || high - low < best[3]) best = [x, high, z, high - low]
      }
    c.teleport(c.pos.clone().set(best[0], best[1] + 0.5, best[2]))
    return best.slice(0, 3).map((v, i) => (i === 1 ? v : Math.round(v / 0.35) * 0.35))
  }, dry)
  await wait(500)
  if (parts.includes('pieces')) return pieces({ page, shot })
  log(await build(page, PIECES, at, !dry))
  await page.evaluate(() => {
    const c = game.sim.character
    c.teleport(c.pos.clone().setX(c.pos.x + 60))
  })
  if (dry) {
    // The slip is measured from the ship's own waterline.
    for (const [name, [eye, look, wide]] of Object.entries(SLIP)) {
      await plainly(page)
      await from(page, eye, look, wide, [at[0], at[1] + 9 * 0.14 + 1.47, at[2]])
      await shot(name)
    }
    return
  }
  await wait(3000)
  await page.evaluate(() => game.driver.enter(window.main))
  await wait(800)
  if (parts.includes('cost')) await cost({ page, log })
  if (parts.includes('sea')) await pictures(page, shot, SEA)
  if (parts.includes('close')) await pictures(page, shot, CLOSE)
  if (parts.includes('helm')) await helm({ page, shot, log })
}

export const SCENES = { ironclad }
