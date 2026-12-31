// The Cinder Forge from outside: what a player sees of it who sails toward it, walks up to it or flies over it. The places stay the
// same, so that one stage of it can be laid beside the next. `ONLY=sea,door` takes those whose names begin so.
import { cost, from, QUAY, stand } from './forge.mjs'
import { begin, rush, wait } from './help.mjs'

/** Eye, what it looks at, and where the figure stands if it is in the picture. */
const VIEWS = [
  ['sea-150', [182, 3, 26], [22, 15, 0]],
  ['sea-60', [91, 2.6, -8], [27, 13, -3]],
  ['sea-arch', [52, 2.4, 3], [28, 11.5, -1]],
  ['sea-close', [40, 3.6, -1], [31, 15.5, 1]],
  ['landing', [47, 9, -31], [30, 8.5, -9], [36.4, QUAY, -13]],
  ['landing-walk', [38.4, 3.7, -20], [28, 6, -14], [34.4, QUAY, -17.6]],
  ['beach', [36, 4.2, -64], [17, 11, -26]],
  // Back up the slope, from where the chimneys are seen over the hall.
  ['path-far', [24, 7, -78], [14, 24, -28], [20, 2.2, -62]],
  ['path', [15.4, 4.9, -50], [21.2, 7.2, -30], [18.4, 2.2, -42.6]],
  ['door', [21.4, 5.2, -39.6], [21.9, 7.3, -29.8], [21.6, 2.94, -35.6]],
  ['door-close', [24.6, 5, -34.4], [20.8, 6.2, -29.8]],
  ['yard', [31.6, 6.2, -38.4], [25.4, 3.4, -29]],
  ['crest', [44, 17, -7], [31, 18.6, 0]],
  ['above', [92, 64, -74], [14, 13, -6]],
  ['over', [-31, 90, -44], [-2, 14, -7]],
  ['roof', [38, 42, 22], [10, 20, -8]],
  ['south', [40, 14, 52], [12, 12, 6]],
  ['mountain', [-6, 23, -50], [6, 14, -24]],
  // Each mouth with its smoke: the tallest chimney, the two beside it, and the one over the fairway.
  ['mouth-tall', [27, 51, -42], [12.6, 49, -27.2]],
  ['mouths-north', [32, 43, -34], [10, 39, -20]],
  ['mouth-south', [20, 43, 22], [4.4, 41, 8.7]],
  ['rock', [3, 13, -38], [6, 11, -26]],
]

/** In the hall: from the sea's arch, from the land door, from where the keeper stands, across the casting floor and down on it. */
const INSIDE = [
  ['arch', [29.5, 3.4, 0], [6, 6.4, -9]],
  ['land', [22.7, 4.7, -22.9], [8, 4.6, -5], [21.8, QUAY, -20.4]],
  ['odell', [15.2, 4.3, -5.6], [12, 4.4, -22]],
  ['board', [6.2, 6.4, -8.6], [15.6, 1.8, -17.6]],
  ['down', [12.6, 13.5, -10.2], [12.6, QUAY, -14.4]],
  ['west', [23.4, 4.6, -10.6], [0, 6.6, -5.4]],
  ['east', [2.2, 4.2, -7.4], [26, 6.4, -7]],
  ['fall', [18.4, 4.6, -10], [8.6, 5, 7]],
  ['roof', [22, 3.4, -9], [8, 18, -8]],
  ['floor', [18.9, 3.6, -7.6], [22.4, QUAY, -14.6]],
]

/** Milliseconds for a picture from here with the chimneys' smoke and without it: the middle one of 320 each way, a few of one and then of the other. */
const smokeCost = page =>
  page.evaluate(async () => {
    const { stage, world } = game,
      { chimneys } = world,
      gl = stage.renderer.getContext(),
      eye = stage.camera.position,
      all = [[], []]
    game.frame = () => {} // nothing else is drawn meanwhile
    for (let i = 0; i < 32; i++) {
      const on = i % 2
      for (let k = 0; k < 24; k++) {
        const t = performance.now()
        if (on) chimneys.update(k / 60 + i, eye)
        else chimneys.clouds.visible = false
        stage.render(1 / 60)
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
        if (k >= 4) all[on].push(performance.now() - t)
      }
      await new Promise(requestAnimationFrame)
    }
    delete game.frame
    const [without, smoke] = all.map(a => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(2))
    return { without, smoke, puffs: chimneys.clouds.geometry.instanceCount }
  })

export const SCENES = {
  /** How high a player's own camera can go over the casting floor: zoomed out as far as it will, looking straight down, with a piece in hand. The lamps' shades end at 14.17. */
  async forgeCamera({ page, shot, log }) {
    await begin(page)
    await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
    let high = 0
    for (const [name, width, height] of [
      ['wide', 1280, 720],
      ['phone', 390, 844],
      ['phone-flat', 844, 390],
    ]) {
      await page.setViewportSize({ width, height })
      for (const [n, spot] of [
        [12.6, QUAY + 0.4, -14.7],
        [12.6, QUAY, -8.9],
        [6.6, QUAY, -14.7],
        [18.6, QUAY, -14.7],
      ].entries()) {
        await stand(page, spot, [12.6, 0, -14.8])
        const y = await page.evaluate(async () => {
          game.setBuilding(true)
          game.toolbox.slot = Math.max(0, game.toolbox.slot)
          let top = 0
          for (const pitch of [-1.45, -1.1, -0.8]) {
            game.zoom = 2.4
            game.pitch = pitch
            await new Promise(r => setTimeout(r, 900))
            top = Math.max(top, game.stage.camera.position.y)
          }
          game.pitch = -1.45
          await new Promise(r => setTimeout(r, 700))
          return top
        })
        high = Math.max(high, y)
        log('eye at most', name, n, y.toFixed(2))
        if (n < 2) await shot(`${name}-${n}`)
      }
    }
    log(high < 14.17 ? 'clear' : 'WRONG', 'highest', high.toFixed(2))
  },
  async forgeInside({ page, shot, log }) {
    await page.setViewportSize({ width: 1280, height: 720 })
    await begin(page)
    await page.evaluate(() => game.setBuilding(false))
    await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
    const only = process.env.ONLY?.split(',')
    await stand(page, [21, QUAY, -12], [10, 0, -12])
    await wait(600)
    await rush(page, 1500)
    for (const [name, eye, to, spot] of INSIDE) {
      if (only && !only.some(o => name.startsWith(o))) continue
      await stand(page, spot ?? [20.4, QUAY, -21.6], spot ? to : [12, 0, -14])
      await rush(page, 400)
      await from(page, eye, to)
      log('drawn', name, JSON.stringify(await cost(page)))
      await shot(name)
    }
  },
  async forgeOutside({ page, shot, log }) {
    await page.setViewportSize({ width: 1280, height: 720 })
    await begin(page)
    await page.evaluate(() => game.setBuilding(false))
    await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
    const only = process.env.ONLY?.split(',')
    await stand(page, [34, QUAY, -20], [20, 0, 0])
    await wait(600)
    await rush(page, 1500)
    for (const [name, eye, to, spot] of VIEWS) {
      if (only && !only.some(o => name.startsWith(o))) continue
      await stand(page, spot ?? [30, QUAY, -22.5], spot ? to : [20, 0, -22])
      await rush(page, 400)
      await from(page, eye, to)
      log('drawn', name, JSON.stringify(await cost(page)))
      await shot(name)
      if (process.env.COST) log('smoke', name, JSON.stringify(await smokeCost(page)))
    }
    // Nobody in the hall or far out at sea pays for it.
    for (const [where, eye, to, on] of [
      ['the hall', [15, 4, -6], [28, 3, 0], false],
      ['the dock', [-12, 4, -20], [0, 3, 0], false],
      ['200 m off', [212, 3, 0], [20, 15, 0], false],
      ['60 m off', [91, 2.6, -8], [27, 13, -3], true],
    ]) {
      await from(page, eye, to)
      const seen = await page.evaluate(() => game.world.chimneys.clouds.visible)
      log(seen === on ? 'ok' : 'WRONG', seen ? 'smoke from' : 'no smoke from', where)
    }
  },
}
