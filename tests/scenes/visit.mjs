// Check a contributor's island through the real picker. Leave existing menu artwork alone.
import { ISLANDS } from '../../src/core/island.ts'
import { frames, wait } from './help.mjs'

async function islandVisit({ page, shot, log }) {
  const id = process.env.ISLAND || 'island'
  const world = ISLANDS.find(w => w.id === id)
  if (!world) throw Error('Unknown island ' + id)
  await page.click('.browse')
  await page.fill('.island-search input', world.name)
  await page.click('.result[data-island="' + world.id + '"]')
  await page.locator('.island-copy h1').filter({ hasText: world.name }).waitFor()
  await wait(450)
  await shot(id + '-menu')
  await page.click('.go')
  await page.waitForFunction(w => window.game?.sim.terrain.island.id === w && game.playing, id, { timeout: 30000 })
  await frames(page, 20)
  await shot(id + '-start')
  log('ok', 'Found ' + world.name + ' by name. Start loaded ' + id + '.')
}
export const SCENES = { islandVisit }
