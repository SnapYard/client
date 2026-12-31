// The dock behind the Cinder Forge, with the flagship lying in it: pictures from places that stay the same. `ONLY=ledge,stage` takes some.
import { cost, from, QUAY, stand } from './forge.mjs'
import { begin, rush, wait } from './help.mjs'

const E = QUAY + 2.1
/** Eye, what it looks at, and where the figure stands if it is in the picture. A name with `sinking` has the gate half way down, one with `hall` all the way. */
const VIEWS = [
  ['hall-sinking', [15.6, E, -9.2], [-1, 5.4, -3], [9.4, QUAY, -8.3]],
  ['hall-down', [15.6, E, -9.2], [-1, 5.4, -3], [9.4, QUAY, -8.3]],
  ['hall-low', [9.5, 2.2, -0.5], [-10, 5, 0]],
  ['hall-gate', [4.2, E, -9.3], [-9, 4.6, -4]],
  ['far-wall', [-20.4, 5.2, -3.6], [-1, 7.4, -1]],
  ['hall-way-on', [4.6, 4.9, -9], [-9, 1.4, -9.4], [2, QUAY, -8]],
  ['ledge', [-2.4, E, -12.6], [-15, 3.4, -5.5]],
  ['ledge-walk', [-3.4, E, -13.4], [-20, 3.8, -12.4], [-7.2, QUAY, -12.6]],
  ['works', [-23.2, E, -13.6], [-8, 3.6, -19.4]],
  ['ship-side', [-15.6, E, -14.4], [-9.6, 3.6, -1]],
  ['stern', [-23.8, E, -8.2], [-9, 4, 1]],
  ['round', [-24.1, E, 5.4], [-10, 4.6, -7]],
  ['stage', [-11, E + 0.3, -13.8], [-11, 3.6, -3], [-11, QUAY, -9.9]],
  ['stage-back', [-11, 3.6, -7.2], [-13, 3.4, -20]],
  ['bridge', [-10.9, 5.1, 0], [10, 3.6, -0.6]],
  ['bridge-back', [-3.4, 4.6, 1.6], [-16, 5.4, -2]],
  ['vault', [-12.4, E, -13.6], [-13.4, 17, -1.5]],
  ['vault-long', [-3, E, -11], [-19, 14, -1]],
  ['close-hearth', [-16.2, 3.4, -16.8], [-18.2, 3.2, -21]],
  ['close-hammer', [-8.2, 3.5, -16.2], [-5.6, 3.5, -19.8]],
  ['close-screws', [-19.2, 3, -13.6], [-21.3, 2.5, -16.8]],
  ['close-gangway', [-13.9, 3.2, -10.6], [-10.6, 2.6, -5.6]],
  ['close-cascade', [-21.4, 4.4, -4.6], [-25.4, 3.6, -0.6]],
  ['close-fall', [-9.2, 3, 3.2], [-10.4, 2.8, 8]],
  ['close-pool', [-20.2, 3.6, -18], [-24, 3.2, -22]],
  ['close-staging', [-19.6, 5.4, 3.4], [-14.4, 4.6, 7.8]],
  ['close-rock', [-13.2, 3.4, -17.6], [-14.6, 8, -23]],
]

/** Whether the Emberkeel lies in her berth: the game puts her there itself for anybody who has still to take her. */
const berthed = page => page.evaluate(() => game.sim.berths.list.reduce((n, b) => n + (b.ship?.length ?? 0), 0))

export const SCENES = {
  async forgeDock({ page, shot, log }) {
    await page.setViewportSize({ width: 1280, height: 720 })
    await begin(page)
    await page.evaluate(() => game.setBuilding(false))
    await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
    const only = process.env.ONLY?.split(',')
    // While nobody is near to watch, the game lays her in her berth for whoever has still to take her.
    await wait(2500)
    await stand(page, [-8, QUAY, -13], [-12, 0, 0])
    await wait(600)
    await rush(page, 1500)
    const pieces = await berthed(page)
    log(pieces ? 'note' : 'WRONG', 'the Emberkeel in her berth', pieces)
    await rush(page, 3000)
    for (const [name, eye, to, spot] of VIEWS) {
      if (only && !only.some(o => name.startsWith(o))) continue
      const down = name.includes('sinking') ? 0.55 : /hall|bridge$/.test(name) ? 1 : 0
      // The gate shuts itself while the casting floor is unsolved, so it is held for its pictures.
      await page.evaluate(down => {
        for (const d of game.sim.terrain.doors)
          if (d.model === 'forgeGate')
            Object.defineProperty(d, 'open', { get: () => down, set() {}, configurable: true })
      }, down)
      await stand(page, spot ?? (eye[0] > 0 ? [23.4, QUAY, -9.4] : [-24.2, QUAY, 7.2]), to)
      await rush(page, 400)
      await from(page, eye, to)
      log('drawn', name, JSON.stringify(await cost(page)))
      await shot(name)
    }
  },
}
