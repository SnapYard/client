// What the scenes at the temple share: where the camera stands, where the figure does, and what a picture costs.
import { rush, travel, wait } from './help.mjs'

export const tell =
  log =>
  (ok, what, s = '') =>
    log(ok ? 'ok' : 'WRONG', what, JSON.stringify(s))
export async function begin(page) {
  await travel(page, 'desert')
  await page.click('.go')
  await wait(500)
  await page.evaluate(() => game.setBuilding(false))
}
/** Puts the camera somewhere, looking at a point, and gives the sand there time to be made. */
export async function from(page, eye, at) {
  await page.evaluate(
    ([[x, y, z], [tx, ty, tz]]) => {
      game.fly = game.eye.clone().set(x, y, z)
      game.yaw = Math.atan2(x - tx, z - tz)
      game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
      game.view.looked = 1e9
    },
    [eye, at],
  )
  await rush(page, 1500)
  await wait(350)
}
/** So many meters over the ground here. */
export const over = (page, x, up, z) =>
  page.evaluate(([x, up, z]) => [x, game.sim.terrain.heightAt(x, z) + up, z], [x, up, z])
export const drawing = page =>
  page.evaluate(() => {
    const { sand } = game.world,
      tris = m => m._multiDrawCounts.slice(0, m._multiDrawCount).reduce((a, b) => a + b, 0) / 3
    return {
      calls: game.stage.renderer.info.render.calls,
      triangles: game.stage.renderer.info.render.triangles,
      sand: [sand.base, ...sand.tiers.map(t => t.mesh)].map(m => [m._multiDrawCount, Math.round(tris(m))]),
      made: sand.tiers.map(t => t.drawn.size),
    }
  })
/** Stands the figure somewhere, facing a way, and lets it settle. */
export async function stand(page, x, z, yaw, pitch = -0.12, y = 0) {
  await page.evaluate(
    ([x, z, yaw, pitch, y]) => {
      const { sim } = game,
        c = sim.character
      game.fly = null
      sim.terrain.ensure(x, z, 40)
      c.teleport(c.pos.clone().set(x, y || sim.terrain.heightAt(x, z) + 0.2, z))
      c.yaw = game.yaw = yaw
      game.pitch = pitch
      game.view.looked = 1e9
    },
    [x, z, yaw, pitch, y],
  )
  await rush(page, 900)
  await wait(350)
}
/** How long the graphics card takes over a picture, in milliseconds: each is waited for. */
export const cost = page =>
  page.evaluate(() => {
    const { stage } = game,
      gl = stage.renderer.getContext(),
      dot = new Uint8Array(4),
      all = []
    for (let n = 0; n < 40; n++) {
      const t = performance.now()
      stage.render(1 / 60)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot)
      all.push(performance.now() - t)
    }
    all.sort((a, b) => a - b)
    const { render, memory } = stage.renderer.info
    return {
      ms: +all[20].toFixed(2),
      slow: +all[36].toFixed(2),
      calls: render.calls,
      triangles: render.triangles,
      ...memory,
    }
  })
export const landing = page =>
  page.evaluate(() => {
    const [t] = game.sim.terrain.trails,
      { landing: l, from, to } = t
    return { x: l.x, y: l.y, z: l.z, out: l.out, name: l.name, from, to }
  })
