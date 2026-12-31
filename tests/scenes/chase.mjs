import { begin } from './help.mjs'

/** Frames never arrive evenly. However long each one takes, what you drive must hold still in the view. */
export async function chase({ page, log }) {
  await begin(page)
  const worst = await page.evaluate(() => {
    const g = window.game,
      { sim } = g
    g.stage.renderer.setAnimationLoop(null)
    const seat = [...sim.build.parts.values()].find(p => p.def.seat)
    sim.build.release(seat.links[0])
    g.driver.enter(seat)
    const body = seat.links[0].group.body,
      at = body.translation()
    body.setTranslation({ x: at.x, y: at.y + 150, z: at.z }, true)
    const off = []
    for (let i = 0; i < 150; i++) {
      body.setLinvel({ x: 0, y: 0, z: -30 }, true)
      body.setAngvel({ x: 0, y: 0, z: 0 }, true)
      g.looked = g.clock
      g.frame(i % 7 === 3 ? 0.034 : 0.0167)
      if (i > 90) off.push(g.figure.root.position.distanceTo(g.eye))
    }
    return Math.max(...off.slice(1).map((d, i) => Math.abs(d - off[i])))
  })
  log(worst < 0.05 ? 'ok' : 'WRONG', 'the most it jumped in the view, in meters:', worst)
}

export const SCENES = { chase }
