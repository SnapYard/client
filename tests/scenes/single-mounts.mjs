import { begin, frames, wait } from './help.mjs'

/** Pick both suspension parts, mirror a mount and inspect a wide six-wheeler. */
export async function singleMounts({ page, shot, log }) {
  await begin(page)
  await page.keyboard.press('Tab')
  await page.click('.tabs button:text-is("Wheels")')
  await page.fill('.find input', 'single')
  const card = name => page.locator('.parts .part').filter({ hasText: name })
  await card('Single Steering').hover()
  await card('Single Fixed').locator('canvas').waitFor()
  await card('Single Steering').locator('canvas').waitFor()
  await wait(380)
  await shot('shelf')
  const desktop = page.viewportSize()
  await page.setViewportSize({ width: 390, height: 844 })
  await frames(page)
  await shot('phone')
  await page.setViewportSize(desktop)
  await frames(page)
  const pick = async name => {
    await card(name).click()
    await frames(page)
    return page.evaluate(() => game.toolbox.held?.id)
  }
  const steering = await pick('Single Steering')
  const heading = () => page.evaluate(() => game.builder.orientation.heading)
  const start = await heading()
  for (let i = 0; i < 4; i++) await page.keyboard.press('e')
  log((await heading()) === (start + 4) % 8 ? 'ok' : 'WRONG', 'turn the single pin outwards')
  await page.keyboard.press('Tab')
  await page.fill('.find input', 'individual fixed')
  const fixed = await pick('Single Fixed')
  log(
    fixed === 'axle-single' && steering === 'axle-single-steer' ? 'ok' : 'WRONG',
    'choose both mounts',
    fixed,
    steering,
  )
  await page.evaluate(() => game.setBuilding(false))
  await frames(page)
  const floor = await page.evaluate(
    ({ fixed, steering }) => {
      const g = window.game,
        b = g.sim.build
      g.stage.renderer.setAnimationLoop(null)
      g.stage.setQuality('high')
      document.getElementById('ui').style.display = 'none'
      const Q = b.parts.values().next().value.links[0].quat.clone().identity()
      const V = g.eye.clone(),
        up = V.clone().set(0, 1, 0)
      const floor = g.sim.terrain.heightAt(0, 0)
      b.clear()
      const put = (id, c, x, h, z, turn = 0) =>
        b.place(
          id,
          c,
          {
            pos: V.clone().set(x * 0.35, floor + h * 0.14, z * 0.35),
            quat: Q.clone().setFromAxisAngle(up, (turn * Math.PI) / 2),
          },
          null,
          id === 'jack' ? 'ground' : null,
          false,
        )
      put('jack', 2, 0, 0, 0)
      put('plate-8x16', 8, 0, 9, 0, 1)
      put('seat', 14, 0, 10, -1)
      put('engine-small', 1, 0, 10, 2)
      for (const z of [-6, 1, 6])
        for (const side of [-1, 1]) put(z < 0 ? steering : fixed, 13, 3 * side, 8, z, side < 0 ? 2 : 0)
      return floor
    },
    { fixed, steering },
  )
  const view = async (name, eye, at, fov) => {
    await page.evaluate(
      ({ eye, at, floor, fov }) => {
        const c = game.stage.camera
        c.fov = fov
        c.position.set(eye[0], floor + eye[1], eye[2])
        c.lookAt(at[0], floor + at[1], at[2])
        c.updateProjectionMatrix()
        game.stage.csm.updateFrustums()
        game.parts.update(game.clock + 1, c.position)
        game.world.update(0, 0, c)
        game.stage.render(1 / 60)
        game.stage.render(1 / 60)
      },
      { eye, at, floor, fov },
    )
    await shot(name)
  }
  await view('fixed', [1.84, 0.55, 3.27], [1.05, 1.065, 2.1], 32)
  await view('steering', [1.84, 0.55, -0.93], [1.05, 1.065, -2.1], 32)
  await view('servo', [1.6, 0.37, -3.37], [1.05, 1.053, -2.1], 29)
  await view('outward', [0.1, 0.53, -6.2], [0, 1.1, -2.1], 30)
  const wheels = await page.evaluate(() => {
    const { build, vehicles } = game.sim
    for (const p of [...build.parts.values()]) {
      if (!p.def.axle) continue
      const link = p.links[0],
        pin = p.def.connectors.find(c => c.type === 'pin')
      const pos = pin.pos.clone().applyQuaternion(link.quat).add(link.pos)
      build.place('wheel-offroad', 1, { pos, quat: link.quat.clone() }, null, null, false)
    }
    for (let i = 0; i < 100; i++) game.sim.step()
    const m = vehicles.machines.find(m => m.seat)
    return m.wheels.filter(w => !w.opposite && w.lift < -0.15).length
  })
  log(wheels === 6 ? 'ok' : 'WRONG', 'individual springs hanging at full travel', wheels)
  await view('extended', [0.65, 0.46, 3.5], [1.15, 0.97, 2.1], 32)
  await view('truck', [6.4, 4.3, -5.9], [0, 1.36, 0], 35)
}

export const SCENES = { singleMounts }
