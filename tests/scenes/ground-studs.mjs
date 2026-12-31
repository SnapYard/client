// The studs on the ground near the camera, low over home ground and over the ground of destinations, and what they cost.
import { picture, travel, wait } from './help.mjs'

/** Where the eye is, how far over the ground, and where it looks: so many meters from there each way, and up or down. */
const HOME = [
    ['yard', [6, 1.7, 26], [-6, -1.2, -10]],
    ['meadow', [-60, 1.2, 0], [8, -0.8, 3]],
    ['hill', [66, 1.6, -48], [8, 0.5, 4]],
  ],
  VOLCANO = [
    ['runway', [447, 1.7, 345], [3, -1.1, -9]],
    ['jungle', [466, 1.6, 392], [6, -1.1, 6]],
    ['beach', [508, 1.6, 418], [9, -1.6, 4]],
    ['lava', [592, 2.2, 357.6], [-9, -0.6, -2.3]],
    ['pool', [490, 2.2, 256], [0, -1.6, 9]],
    ['summit', [520, 1.8, 336], [8, -1.4, 3]],
    ['above', [452, 14, 330], [-3, -9, 6]],
    ['cave', [487, 1.7, 294.7], [-7, -1, 0]],
    ['forge', [588, 1.8, 326], [-7, -1.6, -3]],
    ['trench', [582, 1.3, 331], [-3, -1.2, -1.4]],
    ['forge-door', [598, 1.8, 331], [-9, -1, 0]],
  ],
  TEMPLE = [
    ['court', [113, 1.7, 562], [5, -1.1, 9]],
    ['sand', [70, 1.6, 575], [9, -1.2, 5]],
    ['edge', [6, 1.6, 560], [-9, -2, 5]],
    ['stairs', [113, 1.8, 512], [3, 0.6, 9]],
    ['hall', [116, 1.7, 606], [0.5, -1.1, -8]],
    ['desert', [20, 1.6, 40], [9, -1.6, 5]],
  ]

/** Starts on an island with nothing in the way of the view, and lets the scene say when each moment passes. */
async function begin(page, island) {
  await travel(page, island)
  await page.click('.go')
  await wait(500)
  await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
  await page.evaluate(() => {
    game.setBuilding(false)
    game.stage.renderer.setAnimationLoop(null)
    window.look = ([x, up, z], [dx, dy, dz], turn = 0) => {
      const c = Math.cos(turn),
        s = Math.sin(turn)
      game.fly = game.eye.clone().set(x, game.sim.terrain.heightAt(x, z) + up, z)
      game.yaw = Math.atan2(-dx * c + dz * s, -dx * s - dz * c)
      game.pitch = Math.atan2(dy, Math.hypot(dx, dz))
      game.view.looked = 1e9
      for (let n = 0; n < 6; n++) game.frame(1 / 60)
      return game.world.studs.mesh.geometry.instanceCount
    }
  })
}
async function views(page, log, all, name) {
  for (const [what, eye, way] of all) {
    const studs = await page.evaluate(([e, w]) => window.look(e, w), [eye, way])
    // The first look at a place may still be waiting for its models.
    await new Promise(r => setTimeout(r, 350))
    await page.evaluate(([e, w]) => window.look(e, w), [eye, way])
    await picture(page, `${name}-${what}`)
    log('note', what, 'raised studs', studs)
  }
}

/** Milliseconds to gather the studs on a walk of forty meters, and what a picture takes with them and without. */
const spend = (page, eye, way) =>
  page.evaluate(
    ([eye, way]) => {
      const { stage, world } = game,
        { studs } = world,
        { mesh } = studs,
        gl = stage.renderer.getContext(),
        dot = new Uint8Array(4),
        round = v => +v.toFixed(3),
        middle = a => a.sort((p, q) => p - q)[a.length >> 1]
      // The clock is too coarse for one call, so what is in the cache already is gathered many times over.
      const AGAIN = 25,
        fresh = [],
        warm = []
      studs.update = (...a) => {
        const own = Object.getPrototypeOf(studs).update,
          from = performance.now()
        own.apply(studs, a)
        const once = performance.now()
        for (let n = 0; n < AGAIN; n++) own.apply(studs, a)
        fresh.push(once - from)
        warm.push((performance.now() - once) / AGAIN)
      }
      stage.render = () => stage.camera.updateMatrixWorld()
      const [x, up, z] = eye,
        l = Math.hypot(way[0], way[2])
      for (let d = 40; d >= 0; d--) window.look([x - (way[0] / l) * d, up, z - (way[2] / l) * d], way)
      delete stage.render
      delete studs.update
      const count = window.look(eye, way),
        shown = mesh.visible,
        took = [[], []]
      for (let n = 0; n < 160; n++) {
        const on = n % 2
        mesh.visible = !!on && shown
        const from = performance.now()
        stage.render(1 / 60)
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot)
        if (n > 19) took[on].push(performance.now() - from)
      }
      mesh.visible = shown
      const sum = fresh.reduce((a, b) => a + b, 0)
      return {
        studs: count,
        gathers: fresh.length,
        fresh: round(sum / fresh.length),
        worst: round(Math.max(...fresh)),
        warm: round(warm.reduce((a, b) => a + b, 0) / warm.length),
        pictureWithout: round(middle(took[0])),
        pictureWith: round(middle(took[1])),
        kept: studs.patches.size,
      }
    },
    [eye, way],
  )

export const SCENES = {
  async studsVolcano({ page, log }) {
    await begin(page, 'island')
    await views(page, log, [...HOME, ...VOLCANO], 'studs')
  },
  async studsTemple({ page, log }) {
    await begin(page, 'desert')
    await views(page, log, TEMPLE, 'studs')
  },
  async studsCost({ page, log }) {
    await begin(page, 'island')
    const places = [...HOME, ...VOLCANO.slice(0, 4)]
    for (let turn = 0; turn < 2; turn++)
      for (const [what, eye, way] of places) log('note', what, JSON.stringify(await spend(page, eye, way)))
  },
}

for (const scene of Object.values(SCENES)) scene.startsItself = true
SCENES.studsVolcano.long = 2
SCENES.studsTemple.long = 2
SCENES.studsCost.long = 3
