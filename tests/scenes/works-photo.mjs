import { writeFileSync } from 'node:fs'
import { travel, begin, frames } from './help.mjs'

/** A crew picture on the apron of the actual workshop. Same rig, costume and sun as on foot. */
function portrait({ view }) {
  const g = game,
    w = g.works,
    sim = g.sim,
    c = g.stage.camera
  const wide = view === 'hero'
  // Lens, eye, aim point, Rivet, truck. Leave room for the headline to the left.
  const [lens, x, y, z, ax, ay, az, rx, rz, bx, bz, turn] = wide
    ? [43, -1.46, 3.47, 16.46, -1.2, 4.05, 13.39, -0.09, 13.44, -2.69, 11.18, -2.45]
    : view === 'tall'
      ? [45, -1.36, 3.65, 16.42, -0.1, 4.15, 13.42, 0.17, 13.48, -2.04, 10.37, -2.51]
      : [49, -1.05, 3.8, 15.48, -0.83, 4.18, 12.04, 0.28, 12.04, -2.52, 9.24, -2.35]
  c.clearViewOffset()
  c.position.set(x, y, z)
  c.fov = lens
  c.lookAt(ax, ay, az)
  c.updateProjectionMatrix()
  c.updateMatrixWorld()
  g.eye.copy(c.position)
  g.stage.csm.updateFrustums()
  g.figure.root.visible = false
  g.figure.rest_()
  g.world.update(0, 0, c)
  const truck = w.builds.get('jump')
  truck.root.position.set(bx, 1.855, bz)
  truck.root.rotation.y = turn
  truck.draw([2, 2, 2, 2, 2, 1, 1, 0], null, g.eye, true)
  truck.stand.visible = false
  // The parcel would stand between the camera and the driver.
  truck.load.getObjectByName('Parcel').visible = false
  const [rivet, dash] = w.crew.hands
  rivet.body.yaw = Math.atan2(rx - x, rz - z)
  rivet.walk(sim, 1 / 60, rx, 2.72, rz, c.position, 0, 1.05 - sim.time, false)
  dash.driver(sim, 1 / 60, truck)
  g.stage.render(1 / 60)
  return g.stage.renderer.domElement
    .toDataURL(view === 'world' ? 'image/jpeg' : 'image/webp', wide ? 0.9 : 0.88)
    .split(',')[1]
}
export async function workshopCard(page, id) {
  await travel(page, id)
  await begin(page)
  await page.evaluate(() => {
    game.workshop.explore()
    game.stage.setQuality('high')
  })
  await frames(page, 5)
  const files = []
  const views = [
    ['world', 1120, 630],
    ['hero', 1920, 1080],
    ['tall', 1320, 743],
    ['thumb', 700, 394],
  ]
  for (const [view, width, height] of views) {
    await page.setViewportSize({ width, height })
    await frames(page, 4)
    const output =
      view === 'world' ? 'public/assets/ui/world-' + id + '.jpg' : 'src/ui/previews/' + view + '-' + id + '.webp'
    files.push([output, Buffer.from(await page.evaluate(portrait, { view }), 'base64')])
  }
  for (const [file, data] of files) writeFileSync(new URL('../../' + file, import.meta.url), data)
}
