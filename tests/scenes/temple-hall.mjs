// Inside the temple in the sand: the way through it on foot, and its light.
import { wait } from './help.mjs'
import { begin, cost, drawing, from, landing, stand, tell } from './temple-help.mjs'

export const SCENES = {
  async templeInside({ page, shot, log }) {
    const say = tell(log)
    await begin(page)
    const { y } = await landing(page),
      south = Math.PI
    /** Whether the camera has a clear line to the figure's head, and is under the roof. */
    const seen = () =>
      page.evaluate(() => {
        const { sim, stage } = game,
          p = sim.character.pos.clone(),
          d = p.setY(p.y + 1.5).sub(stage.camera.position),
          l = d.length(),
          { Ray } = sim.build.rapier,
          hit = sim.physics.castRay(
            new Ray(stage.camera.position, d.divideScalar(l)),
            l - 0.5,
            true,
            undefined,
            undefined,
            sim.character.collider,
          )
        return { far: +l.toFixed(2), clear: !hit, at: sim.character.pos.toArray().map(v => +v.toFixed(1)) }
      })
    await stand(page, 116.2, 552, south, -0.02, y + 0.2)
    await shot('forecourt')
    await stand(page, 116.2, 580, south, 0.05, y + 0.2)
    await page.keyboard.down('KeyW')
    await wait(4200)
    await page.keyboard.up('KeyW')
    await wait(300)
    const hall = await seen()
    say(hall.at[2] > 594 && hall.clear, 'walked in through the door', hall)
    await shot('hall')
    await stand(page, 108, 607, -0.7, 0.05, y + 0.3)
    say((await seen()).clear, 'in a corner of the hall', await seen())
    await shot('hall-back')
    await stand(page, 109.9, 614.5, south - 0.3, -0.05, y + 0.3)
    say((await seen()).clear, 'in the vault', await seen())
    await shot('vault')
    await stand(page, 124, 597, 1.2, 0, y + 0.3)
    await shot('aisle')
    log('drawn', JSON.stringify(await drawing(page)))
  },
  /** The light in the temple, from places that stay the same, so that pictures from before and after a change can be laid side by side. */
  async templeLight({ page, shot, log }) {
    await begin(page)
    const { y } = await landing(page)
    await page.addStyleTag({ content: 'body > :not(#view) { visibility: hidden !important }' })
    // Places in the temple's own meters, as in blender/temple_plan.py: it faces north, so both ways are turned about.
    const at = (x, up, z) => [116.2 - x, y + up, 602 - z],
      view = async (name, eye, to, figure) => {
        if (figure) {
          const [x, , z] = at(figure[0], 0, figure[1])
          await stand(page, x, z, figure[2] + Math.PI, 0, y + (figure[3] ?? 0.3))
        }
        await from(page, at(...eye), at(...to))
        await wait(1500) // the eye gets used to the dark
        await shot(name)
      }
    await view('hall', [1.1, 2.9, 12.6], [-0.5, 3.3, -8.5], [0, 6, 0])
    log('note in the hall', JSON.stringify(await cost(page)))
    // The same by turns without the baked light: the air switched off, and the stone drawn like any other scenery.
    const baked = on =>
      page.evaluate(on => {
        const { world, scene } = { world: game.world, scene: game.stage.scene },
          { air } = world
        air.usual ??= air.update
        air.update = on ? air.usual : () => (air.uniforms.uAirOn.value = 0)
        let nature
        scene.traverse(o => o.material?.name === 'nature' && (nature ??= o.material))
        let n = 0
        scene.traverse(o => {
          if (o.material?.name === 'stone') o.userData.stone = o.material
          if (!o.userData.stone) return
          o.material = on ? o.userData.stone : nature
          n++
        })
        return n
      }, on)
    for (let turn = 0; turn < 4; turn++)
      for (const on of [true, false]) {
        const n = await baked(on)
        await wait(600)
        const { ms, slow } = await cost(page)
        log('note', on ? 'baked' : 'unbaked', JSON.stringify({ ms, slow, n }))
      }
    await baked(true)
    await view('doorway-from-inside', [-2.4, 2.3, -7.2], [0.5, 3.4, 16])
    await view('nave', [-3.2, 1.9, 10.6], [3.6, 3.7, -4])
    await view('altar', [-1.2, 3.1, 1.6], [-5.6, 3.2, -9])
    await view('aisle', [6.9, 2.2, 10.6], [9.4, 2.2, -1])
    await view('beam', [-3.4, 2.1, 9.6], [5.4, 3.9, -0.5])
    await view('ceiling', [1.6, 1.8, 8.6], [-1.2, 10.5, -5])
    await view('niche', [-3.1, 3.1, -3.4], [-5.7, 3, -9])
    await view('door-half', [3.4, 2.1, 10], [0.2, 1.7, 15.8], [0.2, 15.6, -0.9])
    await view('vault', [6.3, 2.7, -10.9], [6.3, 1.9, -20])
    await view('fire', [6.2, 2.1, -12.2], [9.4, 1.4, -15.6], [8.6, -15.1, -2.2])
    await view('hall-fire', [0.4, 2.4, 1.6], [3.8, 1.9, 7.6], [2.6, 7.6, -2.4])
    await view('front', [3.6, 5.5, 55], [0, 7.5, 15])
    log('note outside', JSON.stringify(await cost(page)))
    await view('forecourt', [2.6, 2.6, 41], [-0.6, 7.4, 15], [0, 33, 0])
    log('note in the forecourt', JSON.stringify(await cost(page)))
    await view('door', [2.2, 2.2, 27.5], [-0.6, 5, 14])
    await view('landing', [28.6, 2.2, 38], [0, 6, 14])
    // Either side of where the near model gives way to the far one.
    await view('last-of-near', [0, 14, 147], [0, 7, 0], [0, 135, 0, 0])
    await view('first-of-far', [0, 14, 153], [0, 7, 0])
    log('drawn', JSON.stringify(await drawing(page)))
  },
}

SCENES.templeInside.startsItself = true
SCENES.templeLight.startsItself = true
