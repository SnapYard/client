// What you build stays in sight: your own figure is seen through while it stands before the ghost, and the camera is where it always was.
import { begin, wait } from './help.mjs'

const near = (a, b, by) => a.every((v, i) => Math.abs(v - b[i]) < by)

/** Stands us there, looking that way, and gives where the eye, the ghost and the figure are once all of it has settled. */
async function stand(page, x, z, yaw, pitch) {
  await page.evaluate(
    ([x, z, yaw, pitch]) => {
      const c = game.sim.character,
        p = c.pos.clone()
      c.teleport(p.set(x, game.sim.terrain.heightAt(x, z) + 0.05, z))
      Object.assign(game, { yaw, pitch })
      game.view.looked = 1e9
    },
    [x, z, yaw, pitch],
  )
  await wait(1600)
  return page.evaluate(() => {
    const c = game.stage.camera,
      s = game.builder.snap
    return {
      eye: c.position.clone().sub(game.sim.character.pos).toArray(),
      turned: c.quaternion.toArray(),
      ghost: s && s.world.pos.toArray(),
      share: game.sight.share,
    }
  })
}
/**
 * Draws the ghost alone, our figure alone as it is now, and our figure alone when solid, each as the game draws it, and counts dots:
 * those of the ghost, those that a solid figure would hide, how much of them ours hides, and those of ours on the crosshair.
 */
const count = page =>
  page.evaluate(() => {
    const { stage, figure, builder, sight } = game,
      { renderer: r, scene } = stage,
      into = stage.composer.inputBuffer.clone(),
      { width: w, height: h } = into,
      ours = new Set([figure.root, figure.cape.mesh, sight.veil.group, ...figure.batches.map(b => b.mesh)]),
      ghost = new Set([builder.ghost.group]),
      kept = scene.children.map(o => o.visible),
      { background } = scene,
      { share } = sight,
      before = r.getRenderTarget()
    const draw = only => {
      scene.children.forEach((o, i) => (o.visible = kept[i] && (o.isLight || only.has(o))))
      r.setRenderTarget(into)
      r.setClearColor(0, 0)
      r.clear()
      r.render(scene, stage.camera)
      const dots = new Uint16Array(w * h * 4)
      r.readRenderTargetPixels(into, 0, 0, w, h, dots)
      // How solid each dot is, from 0 to 1, out of the half floats that the picture is made of.
      return Float32Array.from({ length: w * h }, (_, i) => {
        const v = dots[i * 4 + 3]
        return Math.min(1, v >> 10 ? 2 ** ((v >> 10) - 15) * (1 + (v & 1023) / 1024) : v / 2 ** 24)
      })
    }
    r.shadowMap.autoUpdate = false
    scene.background = null
    const work = draw(ghost),
      now = draw(ours)
    sight.veil.set(0)
    const solid = draw(ours)
    sight.veil.set(1 - share)
    scene.children.forEach((o, i) => (o.visible = kept[i]))
    scene.background = background
    r.shadowMap.autoUpdate = true
    r.setRenderTarget(before)
    into.dispose()
    const sum = { ghost: 0, solid: 0, hidden: 0, cross: 0 }
    for (let i = 0; i < w * h; i++) {
      if (work[i]) {
        sum.ghost++
        sum.solid += solid[i] > 0.5
        sum.hidden += now[i]
      }
      if (now[i] && Math.hypot((i % w) - w / 2, Math.floor(i / w) - h / 2) < h / 50) sum.cross++
    }
    return sum
  })
/** Plays on without drawing while the view swings up and down, and gives the share of the figure that is drawn after each frame. */
const swing = (page, seconds, period, from, to) =>
  page.evaluate(
    ([seconds, period, from, to]) => {
      const { stage } = game,
        shares = []
      stage.render = () => stage.camera.updateMatrixWorld()
      for (let i = 0; i < seconds * 60; i++) {
        game.pitch = from + ((to - from) * (1 - Math.cos((i / 60 / period) * Math.PI * 2))) / 2
        game.frame(1 / 60)
        shares.push(game.sight.share)
      }
      delete stage.render
      return shares
    },
    [seconds, period, from, to],
  )

// All as measured before our figure could be seen through: the eye from our feet, and where the ghost goes.
const HELD = { eye: [1.98488, 5.24171, 1.96464], turned: [-0.44312, 0.22001, 0.11315, 0.86165] },
  EMPTY = { eye: [0.55, 2.59343, 3.53484], turned: [-0.14944, 0, 0, 0.98877] }

export async function inSight({ page, shot, log }) {
  const check = (ok, ...what) => log(ok ? 'ok' : 'WRONG', ...what)
  await begin(page)
  await wait(500)
  await page.keyboard.press('4')
  await stand(page, -5, -3.8, 0, -0.45)
  await page.mouse.down()
  await page.mouse.up()
  await wait(300)
  // A wall of bricks, low enough to build on and close enough to stand right behind, and a tower.
  await page.evaluate(() => {
    const b = game.sim.build,
      at = b.parts.values().next().value.links[0],
      y = game.sim.terrain.heightAt(-10.15, -3.85)
    const put = (x, up, z) =>
      b.place('brick-2x4', 4, { pos: at.pos.clone().set(x, y + up * 0.42, z), quat: at.quat.clone().identity() }, null)
    for (let i = -1; i < 2; i++) for (let up = 0; up < 2; up++) put(-10.15 + i * 0.7, up, -5.25)
    for (let up = 0; up < 14; up++) put(-3.15, up, -5.6)
  })
  for (const [name, key, x, z, yaw, pitch, ghost] of [
    ['a plate over the jack', '3', -5, -3.8, 0, -0.08099, [-4.2, 3.78, -7]],
    ['a brick on a low wall', '1', -10.15, -3.84452, 0.60662, -0.56163, [-10.15, 3.36, -5.25]],
    ['a plate on the ground a stride ahead', '3', -9.98, -0.85, 0.5, -0.95, [-9.8, 2.52, -2.1]],
    ['a brick high on a tower', '1', -3.15, -3.85, 0.80396, 0.63781, [-3.5, 4.76, -4.9]],
  ]) {
    await page.keyboard.press(key)
    const s = await stand(page, x, z, yaw, pitch),
      dots = await count(page)
    await shot(name.replaceAll(' ', '-'))
    check(s.ghost && near(s.ghost, ghost, 0.01), `${name} goes where it always went`, JSON.stringify(s.ghost))
    // The low wall is just beside us, where even a solid figure would hide nothing.
    const part = dots.hidden / Math.max(1, dots.solid)
    check(
      dots.ghost > 5000 && (dots.solid > 200 || key === '1'),
      `${name}: a solid figure would hide ${dots.solid} of the ghost's ${dots.ghost} dots`,
    )
    check(part < 0.15, `${name}: ours hides ${(part * 100).toFixed(1)}% of what is there`)
    check(!dots.cross, `${name}: ${dots.cross} dots of ours are on the crosshair`)
    if (pitch === -0.95)
      check(near(s.eye, HELD.eye, 0.004) && near(s.turned, HELD.turned, 1e-4), 'the camera is where it was', s.eye)
    await page.keyboard.press(key)
  }

  await page.keyboard.press('1')
  const free = await stand(page, -10.15, -0.85, 0.5, 0.2)
  check(free.share === 1, `looking out over it all, all of us is drawn: ${free.share}`)
  const once = await swing(page, 3, 6, 0.2, -0.95),
    steps = once.map((v, i) => Math.abs(v - (once[i - 1] ?? 1)))
  check(once.at(-1) < 0.1, `looking down thins us out, to ${once.at(-1).toFixed(2)}`)
  check(Math.max(...steps) < 0.13, `no frame changes that by more than ${Math.max(...steps).toFixed(3)}`)
  const quick = await swing(page, 4, 0.7, -0.95, 0.2)
  check(Math.max(...quick) < 0.1, 'an aim that goes to and fro does not bring us back each time')
  const back = await swing(page, 2, 1e9, 0.2, 0.2)
  check(back.at(-1) === 1, 'once it stays clear we are solid again')

  await page.keyboard.press('3')
  await stand(page, -10.15, -0.85, 0.5, -0.95)
  await page.keyboard.press('Space')
  await wait(100)
  await page.keyboard.press('Space')
  await wait(1500)
  const air = await page.evaluate(() => [game.sim.character.flying, game.sight.share])
  check(air[0] && air[1] === 1, 'in the air nothing has changed', air)
  await page.keyboard.press('Space')
  await wait(100)
  await page.keyboard.press('Space')

  for (const [name, key] of [
    ['with empty hands', 'Escape'],
    ['outside building mode', 'b'],
  ]) {
    await page.keyboard.press(key)
    const s = await stand(page, -7, -0.85, 0, -0.3)
    check(!s.ghost && near(s.eye, EMPTY.eye, 0.004), `${name} the camera is where it was`, s.eye)
    check(near(s.turned, EMPTY.turned, 1e-4) && s.share === 1, `${name} it looks the same way, and we are solid`)
  }
}

export const SCENES = { inSight }
