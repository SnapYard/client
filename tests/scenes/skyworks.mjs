// Kestrel Rock and the Skyworks: pictures from places that stay the same, so that one stage of it can be laid beside the next.
// `ONLY=sea,rose` takes those whose names begin so.
import { cost } from './forge.mjs'
import { begin, rush, wait } from './help.mjs'
import { skyworksHoist } from './skyworks-hoist.mjs'
import { skyworksRigs } from './skyworks-rigs.mjs'

/** The hall's own 0, 0 in the world, as in blender/skyworks_plan.py: x east, y up from the sea, z south, out of the mouth. */
const AT = [469 + 10.5, 0, -357 - 7]
const FLOOR = 5.74,
  E = FLOOR + 1.9
const world = ([x, y, z]) => [AT[0] + x, AT[1] + y, AT[2] + z]

/** Eye, what it looks at, and where the figure stands if it is in the picture. */
const OUTSIDE = [
  ['far-1000', [430, 9, 900], [-10, 34, -30]],
  ['far-500', [-200, 6, 430], [-10, 32, -30]],
  ['sea-250', [-190, 5, 150], [-6, 30, -28]],
  ['sea-120', [-122, 4, 52], [-8, 24, -24]],
  ['sea-runway', [34, 4, 150], [-2, 26, -30]],
  ['quay', [-93, 5.4, 15], [-34, 14, -8], [-72, 1.5, 7]],
  ['quay-land', [-66, 4.2, 12.4], [-30, 13, -6], [-61, 1.2, 8]],
  ['way-up', [-55.5, 4, 8.6], [-24, 10.5, 3], [-49, 1.6, 7]],
  ['arch', [-41, 7, 9], [-18, 10.5, 4], [-36, 4, 7]],
  ['terrace', [-23, 8.4, 9.4], [3, 13, -2], [-17, 5.7, 8]],
  ['front', [1.5, 8.4, 34], [0, 17, 0], [2.4, 5.7, 26]],
  ['front-close', [-6, 7.8, 13], [2, 15, 0], [-3.2, 5.7, 8.4]],
  ['runway', [0, 9, 104], [0, 16, 0]],
  ['landing', [0, 27, 176], [0, 16, 10]],
  ['above', [66, 74, 78], [-4, 20, -28]],
  ['east', [84, 22, -34], [4, 18, -36]],
  ['north', [-20, 26, -190], [-8, 34, -60]],
  ['roof', [38, 38, 10], [4, 22, -26]],
  ['beacon', [6, 92, -34], [-18, 84, -67]],
  // From the shore of Green Isle, from 300 m on the way in, and at arm's length where one walks.
  ['isle', [-290, 9, 222], [-14, 40, -40]],
  ['near-300', [-218, 7, 214], [-10, 34, -30]],
  // From a boat that comes in to the quay: 100, 60 and 30 m from its end, and off to the side.
  ['boat-100', [-192, 4.6, 16], [-34, 24, -18]],
  ['boat-60', [-152, 4.6, 14], [-34, 20, -14]],
  ['boat-30', [-122, 4.6, 12], [-34, 16, -10]],
  ['boat-side', [-118, 4.6, 62], [-30, 20, -16]],
  // Ten meters from the stone on either hand, and up the tower from the steps.
  ['pass-left', [-47.5, 5.0, 8.4], [-41, 7.6, -6], [-45, 2.4, 3]],
  ['east-lawn', [38, 7.4, 6], [22, 10, -14], [34, 6.3, 0]],
  ['pass-up', [-40, 6.2, 8], [-34, 26, -26]],
  ['path', [-49.5, 4.4, 4.6], [-32, 6.6, 8.4], [-46.4, 1.6, 6]],
  ['stone-stair', [-36.6, 5.2, 4.4], [-30.4, 6.6, -2.4], [-31.5, 3.6, 6]],
  ['stone-arch', [-30.6, 7.2, 8.6], [-25.4, 8.0, 13.2], [-31.6, 3.6, 5]],
  ['stone-terrace', [-14.4, 7.5, 8.2], [-22, 8.6, 1.4], [-16, 5.8, 5.2]],
  ['apron', [13, 8, 21], [-6, 11, 2], [6, 5.8, 14]],
  ['runway-out', [-7.6, 9.6, 5], [6, 5, 60], [-2, 5.8, 14]],
  ['stores', [-18.4, 7.8, 22.6], [-23.4, 6.4, 17.6]],
  ['quay-edge', [-64.5, 3.2, 2.2], [-56.5, 1.5, 7.5]],
  ['beak', [-78, 52, -30], [-28, 70, -66]],
  ['runway-edge', [-6.4, 7.4, 26], [-15, 7.6, 6], [-9.6, 5.8, 20]],
  // The stone from 2, 6 and 20 m: in the shade under the far foot of the arch, and in the sun on its other side.
  ['shade-2', [-33.8, 6.6, 16.6], [-31, 6.7, 16.2], [-36, 5, 20]],
  ['shade-6', [-37.8, 6.7, 17.2], [-31, 7, 16.2], [-40, 4, 22]],
  ['shade-20', [-51, 6.6, 19], [-31, 9, 16], [-52, 3, 22]],
  ['sun-2', [-20.4, 7.4, 18.6], [-23.4, 7.3, 16.6], [-16, 5.8, 22]],
  ['sun-6', [-17, 7.6, 20.8], [-23.6, 8, 16.6], [-14, 5.8, 24]],
  ['sun-20', [-5, 8.2, 26.5], [-24, 9.5, 15.6], [-2, 5.8, 30]],
  // The gallery up the rock: its foot at the steps, on it over the wing, at a turn on the tower, and its end under the lamp.
  ['gallery-foot', [-44.5, 6.4, 8.6], [-39.6, 6.4, -4], [-41.4, 3.6, 5.2]],
  ['gallery-deck', [-41.7, 24.4, -31], [-42.6, 27.2, -46], [-42.5, 23.2, -33.9]],
  ['gallery-side', [-74, 26, -14], [-36, 24, -30]],
  ['gallery-tower', [-66, 48, -84], [-30, 46, -58]],
  ['gallery-end', [-20.5, 66.5, -47], [-25.4, 62, -56], [-24.78, 61.1, -54.6]],
]
/** In the hall: from the mouth, along each wall, up and down, close by, and at the shutter. */
const INSIDE = [
  ['enter', [0, E + 0.5, 6.5], [0, 14.2, -40], [1.6, FLOOR, 1]],
  ['hall', [4.6, E, -7], [-2.4, 11.6, -48], [2.6, FLOOR, -12.4]],
  ['hall-east', [-6.6, E, -9], [9, 10.4, -40]],
  ['hall-high', [-7.8, 15.4, -3.6], [2, 9.6, -46]],
  ['rose', [6.6, 12.6, -15.8], [-0.4, FLOOR, -28.4], [-3.4, FLOOR, -24.4]],
  ['out', [2.4, E, -47], [0, 12.4, 0], [-1.4, FLOOR, -40]],
  ['roof', [3, E, -14], [-1.6, 23, -34]],
  ['drawings', [-4.6, E, -9.6], [-13, 9, -12]],
  ['wing', [-3.4, E, -14.6], [-11.6, 7.4, -24]],
  ['engine', [4.8, E, -24], [11.2, 8.2, -29.4]],
  ['hull', [4.2, E, -14.4], [11.4, 7.4, -20.6]],
  ['props', [5.4, E, -7.4], [12.6, 7.6, -12]],
  ['bolts', [4.8, E, -36.4], [12.4, 7.6, -40.6]],
  ['rigs', [-3.2, 9.2, -34.6], [-13, 7.4, -34.6], [-7.4, FLOOR, -32]],
  ['wren', [-4.4, E, -38.6], [-12.4, 7.7, -43.4]],
  ['shutter', [0, E, -33], [0, 13.2, -54], [2.6, FLOOR, -39]],
  ['street', [1.6, E, -14], [-0.6, FLOOR, -24]],
]
/** With the shutter up. */
const OPEN = [
  ['open', [0, E, -33], [0, 12.6, -60], [3, FLOOR, -40]],
  ['open-far', [2.2, E + 0.4, -10], [-0.6, 11.4, -60]],
  ['bay', [-6.8, E, -56.6], [2.4, 10, -72]],
  ['threshold', [4.2, E, -49.4], [-1.4, FLOOR, -55.4]],
  ['berth', [3.2, E + 0.5, -42], [-0.2, 8.4, -64]],
  ['skids', [6.6, FLOOR + 0.75, -57.6], [0, FLOOR + 0.3, -64.4]],
  ['bay-up', [-5, E, -60], [3.4, 17.6, -69]],
  ['bay-out', [0.4, E + 1.5, -77.6], [0, 10.6, -20]],
]

/** Stands the figure somewhere, facing a point. */
const stand = (page, spot, to) =>
  page.evaluate(
    ([[x, y, z], [tx, , tz]]) => {
      const c = game.sim.character
      game.fly = null
      game.sim.terrain.ensure(x, z, 50)
      c.teleport(c.pos.clone().set(x, y + 0.1, z))
      c.yaw = game.yaw = Math.atan2(x - tx, z - tz)
    },
    [world(spot), world(to)],
  )
/** Puts the camera somewhere, looking at a point. */
async function from(page, eye, to) {
  await page.evaluate(
    ([[x, y, z], [tx, ty, tz]]) => {
      game.fly = game.eye.clone().set(x, y, z)
      game.yaw = Math.atan2(x - tx, z - tz)
      game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
      game.view.looked = 1e9
    },
    [world(eye), world(to)],
  )
  await rush(page, 700)
  await wait(300)
}
const only = name => !process.env.ONLY || process.env.ONLY.split(',').some(o => name.startsWith(o))

async function pictures({ page, shot, log }, views, idle) {
  for (const [name, eye, to, spot] of views.filter(v => only(v[0]))) {
    await stand(page, spot ?? idle, to)
    await rush(page, 400)
    await from(page, eye, to)
    const at = await page.evaluate(() => game.sim.character.pos.toArray())
    log(
      'drawn',
      name,
      JSON.stringify(await cost(page)),
      'figure at',
      at.map((v, i) => +(v - AT[i]).toFixed(1)).join(' '),
    )
    await shot(name)
  }
}
async function start({ page }, at) {
  await page.setViewportSize({ width: 1280, height: 720 })
  await begin(page)
  await page.evaluate(() => game.setBuilding(false))
  await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
  await stand(page, at, [0, 0, -30])
  await wait(600)
  await rush(page, 1500)
}

export const SCENES = {
  async skyworksOutside(t) {
    await start(t, [0, FLOOR, 12])
    await pictures(t, OUTSIDE, [0, FLOOR, 6])
  },
  async skyworksHall(t) {
    const { page } = t
    await start(t, [0, FLOOR, -8])
    await pictures(t, INSIDE, [7.4, FLOOR, -46])
    // The shutter comes down again while its hoist has not raised it, so it is held up for its pictures.
    await page.evaluate(() => {
      for (const d of game.sim.terrain.doors)
        if (d.model === 'skyworksShutter') Object.defineProperty(d, 'open', { get: () => 1, set() {} })
    })
    await pictures(t, OPEN, [7.4, FLOOR, -46])
  },
  skyworksHoist,
  skyworksRigs,
}

SCENES.skyworksRigs.long = 6
