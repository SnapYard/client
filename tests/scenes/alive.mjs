// What burns and what hangs in the wind, and how the eye takes the way into the temple and out again: each as pictures in a row.
import { picture, rush, travel, wait } from './help.mjs'

/** Takes the game out of the hands of the clock, so that however long a picture takes, the next is just as much later. */
const hold = page =>
  page.evaluate(() => {
    const { stage } = game
    stage.renderer.setAnimationLoop(null)
    window.pass = seconds => {
      // The eye goes on getting used to the light, but nothing is drawn.
      stage.render = dt => {
        stage.camera.updateMatrixWorld()
        if (stage.air) stage.see(stage.air, dt)
      }
      for (let n = Math.round(seconds * 60); n > 1; n--) game.frame(1 / 60)
      delete stage.render
      game.frame(1 / 60)
      return +(stage.air?.dim ?? 0).toFixed(3)
    }
  })
/** `count` pictures, `apart` seconds from each other. */
async function film(page, name, count, apart) {
  const dim = []
  for (let n = 0; n < count; n++) {
    dim.push(await page.evaluate(s => window.pass(s), apart))
    await picture(page, `${name}-${String(n).padStart(2, '0')}`)
  }
  return dim
}
const from = (page, eye, at) =>
  page.evaluate(
    ([[x, y, z], [tx, ty, tz]]) => {
      game.fly = game.eye.clone().set(x, y, z)
      game.yaw = Math.atan2(x - tx, z - tz)
      game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
      game.view.looked = 1e9
    },
    [eye, at],
  )

export async function templeAlive({ page, log }) {
  await travel(page, 'desert')
  await page.click('.go')
  await wait(500)
  await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
  // A row of what burns and what blows, where building is allowed.
  const row = await page.evaluate(() => {
    game.setBuilding(false)
    const { build, terrain, character } = game.sim,
      turn = game.stage.camera.quaternion.clone().identity(),
      [x, z] = [character.pos.x + 28, character.pos.z + 10].map(v => Math.round(v / 2.8) * 2.8),
      y = terrain.heightAt(x, z),
      set = ['barque-brazier', 'sun-lantern', 'barque-pavilion', 'barque-standard'].map((id, i) => {
        const pos = character.pos.clone().set(x + [-5.6, -2.8, 1.4, 5.6][i], y, z)
        return [id, !!build.place(id, 2, { pos, quat: turn.clone() }, null, 'ground')]
      })
    character.teleport(character.pos.clone().set(x - 14, terrain.heightAt(x - 14, z) + 0.3, z))
    return { x, y, z, set }
  })
  log('note placed', JSON.stringify(row))
  const by = (x, up, z) => [row.x + x, row.y + up, row.z + z]
  await rush(page, 1000)
  await wait(600)
  await hold(page)
  await from(page, by(-0.5, 2.6, -9), by(-0.5, 1.4, 0))
  await film(page, 'alive-row', 6, 0.35)
  await from(page, by(-5.6, 1.7, -2.4), by(-5.6, 1.05, 0))
  await film(page, 'alive-fire', 8, 0.17)
  await from(page, by(4.3, 2.3, -4), by(3.9, 1.6, 0))
  await film(page, 'alive-cloth', 8, 0.4)
  // Places in the temple's own meters: see templeLight.
  const at = (x, up, z) => [116.2 - x, 16.1 + up, 602 - z]
  await from(page, at(3.4, 2.4, 9.6), at(3.4, 1.5, 7.05))
  await page.evaluate(() => window.pass(4))
  await film(page, 'alive-brazier', 8, 0.17)
  await from(page, at(0.6, 2.9, 10.6), at(-0.6, 3.4, -8.5))
  await film(page, 'alive-hall', 8, 0.5)
  // In through the door, and out again.
  await page.evaluate(() => {
    const c = game.sim.character,
      y = game.sim.terrain.heightAt(116.2, 573)
    game.fly = null
    c.teleport(c.pos.clone().set(116.2, y + 0.3, 573))
    c.yaw = game.yaw = Math.PI
    game.pitch = 0.03
    game.view.looked = 1e9
    window.pass(3)
  })
  for (const [name, yaw] of [
    ['in', Math.PI],
    ['out', 0],
  ]) {
    await page.evaluate(yaw => {
      game.yaw = game.sim.character.yaw = yaw
      game.view.looked = 1e9
      window.pass(1.5)
    }, yaw)
    await page.keyboard.down('KeyW')
    const dim = await film(page, `alive-${name}`, 20, 0.3)
    await page.keyboard.up('KeyW')
    const z = await page.evaluate(() => +game.sim.character.pos.z.toFixed(1))
    log('note dark walking', name, JSON.stringify({ dim, z }))
  }
}

/** Milliseconds and triangles for a picture. The graphics card is waited for. */
const spend = page =>
  page.evaluate(() => {
    const { stage } = game,
      gl = stage.renderer.getContext(),
      dot = new Uint8Array(4),
      all = []
    for (let n = 0; n < 60; n++) {
      const t = performance.now()
      stage.render(1 / 60)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot)
      all.push(performance.now() - t)
    }
    all.sort((a, b) => a - b)
    return { ms: +all[30].toFixed(1), slow: +all[54].toFixed(1), triangles: stage.renderer.info.render.triangles }
  })

/** What the temple costs by turns with and without what saves: rooms drawn only where they are seen, and plainer shadows in them. */
export async function templeCost({ page, log }) {
  await travel(page, 'desert')
  await page.click('.go')
  await wait(500)
  await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
  const at = (x, up, z) => [116.2 - x, 16.1 + up, 602 - z]
  for (const [name, eye, to] of [
    ['hall', at(1.1, 2.9, 12.6), at(-0.5, 3.3, -8.5)],
    ['nave', at(-3.2, 1.9, 6), at(3.6, 3.7, -4)],
    ['vault', at(6.3, 2.7, -10.9), at(6.3, 1.9, -20)],
    ['forecourt', at(2.6, 2.6, 41), at(-0.6, 7.4, 15)],
    ['far court', at(3.6, 5.5, 55), at(0, 7.5, 15)],
  ]) {
    await from(page, eye, to)
    await wait(3000)
    for (let turn = 0; turn < 4; turn++)
      for (const saves of [true, false]) {
        await page.evaluate(on => (game.world.coast.thrifty = on), saves)
        await wait(500)
        log('note', name, saves ? 'saving' : 'all', JSON.stringify(await spend(page)))
      }
    await page.evaluate(() => (game.world.coast.thrifty = true))
    await wait(300)
    // Whose shadows they are: each thing left out in turn.
    const shares = await page.evaluate(() => {
      const { scene, renderer } = game.stage,
        count = () => (game.frame(1 / 60), renderer.info.render.triangles),
        all = count(),
        out = []
      scene.traverse(o => {
        if (!o.isMesh || !o.visible || !o.castShadow) return
        o.castShadow = false
        const n = all - count()
        o.castShadow = true
        if (n > 15_000)
          out.push([n, o.name || o.material.name || o.type, o.count ?? 1, (o.geometry.index?.count ?? 0) / 3])
      })
      return { all, out: out.sort((a, b) => b[0] - a[0]).slice(0, 24) }
    })
    log('note', name, 'shadows', JSON.stringify(shares))
  }
}

export const SCENES = { templeAlive, templeCost }
templeAlive.startsItself = true
templeCost.startsItself = true
