// Shows one piece by its id: found in the pieces window by its name, put on Green Isle's starting platform, seen from two sides.
// PIECE=your-piece-id npm run scenes -- piece        A few ids, with commas between them, are shown one after another.
import { Quaternion } from 'three'
import { boundsOf, PART_BY_ID } from '../../src/core/catalog.ts'
import { begin, frames, wait } from './help.mjs'

/** Where the figure stands, on a bare stretch of the platform, and how far in front of it the piece goes, in meters. */
const STAND = [-9, 5],
  AHEAD = 3.5

export async function piece({ page, shot, log }) {
  const ids = (process.env.PIECE || 'brick-2x4')
    .split(',')
    .map(id => id.trim())
    .filter(Boolean)
  await begin(page)
  await wait(400)
  for (const id of ids) {
    const d = PART_BY_ID.get(id)
    if (!d) {
      log('WRONG', `${id}: there is no piece with that id in src/core/catalog/`)
      continue
    }
    // A piece of a match is never in the window or in anybody's hand. It can still be looked at.
    if (d.game) log('note', `${id} belongs to a match (game: true), so the pieces window never shows it`)
    const placed = d.game ? null : (await find(page, shot, log, d)) && (await build(page, log, d))
    const at = placed || (await stand(page, log, d))
    if (at) await sides(page, shot, d, at)
  }
}

/** The pieces that are built, and the newest of them. */
const built = page =>
  page.evaluate(() => {
    const all = [...game.sim.build.parts.values()],
      p = all.at(-1)?.links[0].pos
    return { n: all.length, id: all.at(-1)?.def.id, at: p ? [p.x, p.y, p.z] : null }
  })
/** What a piece takes up, as it lies when nobody has turned it. */
const box = d => boundsOf(d, new Quaternion())

/** Looks for it in the window as a player does, by the name on its tile, and takes it. True if it is in hand then. */
async function find(page, shot, log, d) {
  const panel = page.locator('.pieces'),
    search = panel.getByLabel('Search pieces')
  await page.keyboard.press('Tab')
  await search.waitFor()
  await search.fill(d.name)
  const at = (await panel.locator('.part > span').allTextContents()).indexOf(d.name)
  if (at < 0) {
    await wait(600)
    await shot(`${d.id}-window`)
    log('WRONG', `${d.id}: typing its name, ${d.name}, into the pieces window does not find it`)
    await page.keyboard.press('Escape')
  } else {
    const tile = panel.locator('.part').nth(at)
    await tile.hover()
    // Its picture on the tile and on the stage is drawn a moment later.
    await wait(900)
    await shot(`${d.id}-window`)
    log(at ? 'note' : 'ok', `${d.id}: its name finds it in the pieces window, ${at ? `after ${at} others` : 'first'}`)
    await tile.click()
  }
  await wait(200)
  // Off the window's buttons, so that the next click is on the world.
  await page.mouse.move(720, 300)
  if ((await page.evaluate(() => game.toolbox.held?.id ?? null)) === d.id) return true
  if (at >= 0) log('WRONG', `${d.id}: a click on its tile did not put it in hand`)
  // It is put in hand all the same, to be seen.
  await page.evaluate(id => game.toolbox.pick({ id }, game.toolbox.held?.color ?? 0, false), d.id)
  return true
}

/** Puts what is in hand on the platform with a click, as a player does. Gives where it is then, or nothing. */
async function build(page, log, d) {
  await page.evaluate(
    ([x, z]) => {
      const c = game.sim.character
      c.teleport(c.pos.clone().set(x, game.sim.terrain.heightAt(x, z) + 0.1, z))
      game.fly = null
      game.yaw = 0
      game.pitch = -0.38
      game.view.looked = 1e9
      if (!game.building) game.setBuilding(true)
    },
    [...STAND],
  )
  await wait(600)
  const before = await built(page),
    ghost = await page.evaluate(() => {
      const s = game.builder.snap
      return s ? { ok: s.valid, why: s.reason } : { ok: false, why: '' }
    })
  if (ghost.ok) {
    await page.mouse.down()
    await page.mouse.up()
    await frames(page, 4)
  }
  const now = await built(page)
  if (now.n === before.n + 1 && now.id === d.id) {
    log('ok', `${d.id}: placed on the platform`)
    return now.at
  }
  // A wheel wants an axle, and some pieces have nothing underneath to hold on with. Only one that sits on studs is at fault.
  const sits = d.connectors.some(c => c.type === 'tube')
  log(sits ? 'WRONG' : 'note', `${d.id}: the builder does not put it on the platform${ghost.why && `: ${ghost.why}`}`)
  return null
}

/** Stands it on the platform without the builder, so that there is something to look at. Gives where it is, or nothing. */
async function stand(page, log, d) {
  const stood = await page.evaluate(
    ([id, x, z, foot]) => {
      const color = game.toolbox.held?.color ?? 0,
        pos = game.eye.clone().set(x, game.sim.terrain.heightAt(x, z) - foot, z),
        quat = game.stage.camera.quaternion.clone().identity()
      try {
        return !!game.sim.build.place(id, color, { pos, quat }, null, 'ground')
      } catch (e) {
        return String(e.message)
      }
    },
    [d.id, STAND[0], STAND[1] - AHEAD, box(d).min.y],
  )
  const now = await built(page)
  if (stood === true && now.id === d.id) return now.at
  log('WRONG', `${d.id}: it cannot be placed at all${typeof stood === 'string' ? `: ${stood}` : ''}`)
  return null
}

/** Pictures from two opposite sides, with nothing in hand and nobody in the way. Then the place is bare again. */
async function sides(page, shot, d, [x, y, z]) {
  const { min, max } = box(d),
    far = Math.max(1.3, Math.max(max.x - min.x, max.y - min.y, max.z - min.z) * 1.9),
    middle = [x, y + (min.y + max.y) / 2, z]
  await page.evaluate(
    ([x, z]) => {
      const c = game.sim.character
      c.teleport(c.pos.clone().set(x, game.sim.terrain.heightAt(x, z) + 0.1, z))
      if (game.toolbox.held) game.toolbox.putAway()
      if (game.building) game.setBuilding(false)
      document.querySelector('.toast').textContent = ''
    },
    [STAND[0] + 14, STAND[1] + 6],
  )
  for (const [n, sx, sz] of [
    [0, 0.75, 1],
    [1, -0.75, -1],
  ]) {
    await page.evaluate(
      ([eye, to]) => {
        const v = to.map((t, i) => t - eye[i]),
          l = Math.hypot(...v)
        game.fly = game.eye.clone().set(...eye)
        game.pitch = Math.asin(v[1] / l)
        game.yaw = Math.atan2(-v[0], -v[2])
        game.view.looked = 1e9
      },
      [[middle[0] + sx * far, middle[1] + far * 0.62, middle[2] + sz * far], middle],
    )
    await wait(500)
    await shot(`${d.id}-${n}`)
  }
  await page.evaluate(() => {
    game.fly = null
    game.sim.build.remove([...game.sim.build.parts.values()].at(-1))
    game.setBuilding(true)
    document.querySelector('.toast').textContent = ''
  })
  await wait(200)
}

export const SCENES = { piece }
