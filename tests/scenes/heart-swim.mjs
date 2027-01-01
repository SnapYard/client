// Somebody swims to the mountain, finds the stairs beside its pier and walks out of the water on them, with keys and with a finger.
import assert from 'node:assert/strict'
import { dock, quay } from '../../src/core/sanctuary.ts'
import { treads, stairs, quay as boards } from '../../heart/facade.mjs'
import { begin, frames } from './help.mjs'
import { phone } from './phone-help.mjs'

/** How far the stairs are to the left of the middle of the pier, for who comes from the sea. */
const LEFT = boards.x - stairs.x
/** In the open water in front of the stairs, facing the mountain. */
const swim = (page, { x, z }) =>
  page.evaluate(
    ([x, z]) => {
      const g = game,
        c = g.sim.character
      if (g.building) g.setBuilding(false, false)
      g.sim.terrain.ensure(x, z, 30)
      c.teleport(c.pos.clone().set(x, -1, z))
      c.yaw = g.yaw = -Math.PI / 2
      g.pitch = -0.12
    },
    [x, z],
  )
const where = page =>
  page.evaluate(() => {
    const { pos, swimming } = game.sim.character
    return { x: pos.x, y: pos.y, z: pos.z, swimming }
  })
const ready = page =>
  page.waitForFunction(() => game.sanctuary.mountain.ready && !game.sanctuary.mountain.far, null, { timeout: 30000 })
const wet = page => page.waitForFunction(() => game.sim.character.swimming, null, { timeout: 4000 })
const upTo = (page, y) =>
  page.waitForFunction(y => !game.sim.character.swimming && game.sim.character.pos.y > y, y, { timeout: 20000 })

async function heartSwim({ page, log, shot }) {
  await begin(page)
  await page.waitForFunction(() => game.playing)
  const site = await page.evaluate(() => game.sim.terrain.island.sanctuary),
    q = quay(site),
    start = { x: q.x - 9, z: q.z - LEFT },
    stands = async (p, how) => {
      await frames(p, 20)
      const at = await where(p),
        d = dock(site, at)
      assert.ok(d.onDeck && !at.swimming, `${how}: on the boards, not at ${JSON.stringify(at)}`)
      log('ok', how, 'on the pier', at.x.toFixed(1), at.y.toFixed(2), at.z.toFixed(1))
    }
  await swim(page, start)
  await ready(page)
  await wet(page)
  await shot('water')
  await page.keyboard.down('w')
  await upTo(page, treads[5].top + 0.1)
  await shot('steps')
  await upTo(page, q.y - 0.1)
  await page.keyboard.up('w')
  await page.keyboard.down('d')
  await page.waitForFunction(z => game.sim.character.pos.z > z, q.z - q.width / 2 + 0.8, { timeout: 15000 })
  await page.keyboard.up('d')
  await stands(page, 'by keyboard')
  await shot('pier')
  // And down again the same way, into the sea.
  await page.keyboard.down('a')
  await page.waitForFunction(z => game.sim.character.pos.z < z, start.z + 0.3, { timeout: 15000 })
  await page.keyboard.up('a')
  await page.keyboard.down('s')
  await page.waitForFunction(() => game.sim.character.swimming, null, { timeout: 9000 })
  await page.keyboard.up('s')
  log('ok', 'and back into the water')

  const { p, finger, done } = await phone(page, log, 'island')
  await p.tap('.go')
  await p.waitForFunction(() => game.playing)
  await swim(p, start)
  await ready(p)
  await wet(p)
  const [x, y] = [120, 270]
  await finger.down(1, x, y)
  await finger.to(1, x, y - 60)
  await upTo(p, q.y - 0.1)
  await finger.to(1, x + 60, y)
  await p.waitForFunction(z => game.sim.character.pos.z > z, q.z - q.width / 2 + 0.8, { timeout: 15000 })
  await finger.up(1)
  await stands(p, 'by touch')
  await done()
}
heartSwim.long = 3
export const SCENES = { heartSwim }
