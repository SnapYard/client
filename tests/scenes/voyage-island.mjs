// Volcano Island: what it looks like from the boat and from its shore, and what is found on it.
import assert from 'node:assert/strict'
import { begin, frames, wait, look } from './help.mjs'
import { aboard, pier, press } from './voyage-help.mjs'

export const SCENES = {
  async voyageFinds({ page, shot }) {
    await begin(page)
    await frames(page, 10)
    const visit = async (x, y, z, yaw) => {
      await page.evaluate(
        ([x, y, z, yaw]) => {
          const c = game.sim.character
          game.sim.terrain.ensure(x, z, 26)
          c.teleport(c.pos.clone().set(x, y, z))
          game.yaw = c.yaw = yaw
          game.pitch = -0.115
          game.view.looked = game.clock
        },
        [x, y, z, yaw],
      )
      await wait(540)
    }
    await visit(475, 3.6, 294.7, -Math.PI / 2)
    await shot('tunnel')
    await page.keyboard.down('w')
    await page.waitForFunction(() => game.sim.character.pos.x > 484.95, undefined, { timeout: 5600 })
    await page.keyboard.up('w')
    assert.match(await page.locator('.prompts').innerText(), /Take Cinder Crown/)
    await shot('cave')
    await press(page, 'f')
    assert(await page.evaluate(() => game.world.finds.taken.has('volcano-island/crown')))
    await press(page, 'f')
    const tile = page.getByRole('button', { name: 'Cinder Captain' })
    await tile.first().click({ timeout: 2300 })
    await wait(680)
    await shot('captain')
    await page.locator('.wardrobe .close').first().click({ timeout: 1800 })
    await visit(464.8, 1.2, 403.38, 0)
    await shot('ship')
    await page.keyboard.down('w')
    await page.waitForFunction(() => game.sim.character.pos.z < 401.45, undefined, { timeout: 3700 })
    await page.keyboard.up('w')
    assert.match(await page.locator('.prompts').innerText(), /Take Firecrest plans/)
    await shot('plans')
    await press(page, 'f')
    assert(await page.evaluate(() => game.world.finds.taken.has('volcano-island/plans')))
    await pier(page)
    assert.match(await page.locator('.prompts').innerText(), /Sail Firecrest/)
    await press(page, 'g')
    await aboard(page)
    assert.equal(await page.evaluate(() => game.driver.machine.marine.filter(p => p.def.id === 'outboard').length), 2)
    await wait(670)
    await shot('firecrest')
    await page.reload()
    await begin(page)
    await frames(page, 12)
    assert(await page.evaluate(() => ['crown', 'plans'].every(f => game.world.finds.taken.has('volcano-island/' + f))))
    await aboard(page)
    await press(page, 'f')
    assert(await page.evaluate(() => game.voyage.pier() === game.sim.terrain.offshore[0].pier))
    await pier(page)
    assert.match(await page.locator('.prompts').innerText(), /Sail Firecrest/)
  },
  async voyageIsland({ page, shot }) {
    await begin(page)
    await frames(page, 15)
    for (const [label, x, y, z, X, Y, Z] of [
      ['water', 170, 3, 105, 515, 20, 336],
      ['horizon', 265, 3, 202, 515, 15, 336],
      ['shore', 346, 4.9, 266, 515, 20, 336],
      ['aerial', 375, 126, 226, 515, 13, 336],
      ['lava', 491, 91, 307, 528, 62, 338],
      ['falls', 482, 10, 237, 484, 8, 270],
      ['spring', 503, 25, 247, 489, 12, 270],
      ['wreck', 437, 12, 427, 466, 3, 400],
      ['runway', 454, 7, 400, 454, 4, 299],
    ]) {
      await look(page, [x, y, z], Math.atan2(x - X, z - Z), Math.atan2(Y - y, Math.hypot(X - x, Z - z)))
      await frames(page, 10)
      await shot(label)
    }
  },
}
