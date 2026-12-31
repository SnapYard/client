// What the pictures of the forged flagship share: putting her together, and where the camera is.
import { frames, wait } from './help.mjs'

/** Puts pieces down around a place, the first of them on the ground, and gives back the seat or the first one. */
export const build = (page, pieces, at, release, east) =>
  page.evaluate(
    ([pieces, at, release, east]) => {
      const { sim } = game,
        { build } = sim,
        pos = sim.character.pos.clone(),
        quat = game.stage.camera.quaternion.clone()
      let main = null,
        first = null
      for (const [id, color, x, py, z, way = 0] of pieces) {
        // With its bow to the east it is turned a quarter to the right.
        const [sx, sz, turn] = east ? [-z, x, (way + 6) % 8] : [x, z, way]
        const p = build.place(
          id,
          color,
          {
            pos: pos.clone().set(at[0] + sx * 0.35, at[1] + py * 0.14, at[2] + sz * 0.35),
            quat: quat.clone().set(0, Math.sin((turn * Math.PI) / 8), 0, Math.cos((turn * Math.PI) / 8)),
          },
          null,
          !main || id === 'jack' ? 'ground' : null,
          false,
        )
        if (!p) return `NOT PLACED ${id} at ${sx}, ${py}, ${sz}`
        first ??= p
        if (!main || p.def.seat) main = p
      }
      if (release) build.release(main.links[0])
      if (east) build.remove(first, false)
      window.main = main
      window.ship = () => sim.vehicles.machineOf(main)
      return 'ok'
    },
    [pieces, at, release, east],
  )
/** Holds the camera at `eye`, looking at `at`: meters from the middle of the ship at the waterline, or from where a piece stands. */
export async function from(page, eye, at, wide, origin) {
  await page.evaluate(
    ([eye, at, wide, origin]) => {
      const { sim, stage } = game,
        s = sim.build.worldPose(window.main.links[0]),
        turn = origin
          ? 0
          : Math.atan2(2 * (s.quat.w * s.quat.y + s.quat.x * s.quat.z), 1 - 2 * (s.quat.y ** 2 + s.quat.x ** 2)),
        o = origin ?? [s.pos.x, 0.06, s.pos.z],
        to = ([x, y, z]) => {
          if (!origin) z += 2.1
          return [
            o[0] + x * Math.cos(turn) + z * Math.sin(turn),
            o[1] + y,
            o[2] - x * Math.sin(turn) + z * Math.cos(turn),
          ]
        },
        [x, y, z] = to(eye),
        [tx, ty, tz] = to(at)
      game.fly = game.eye.clone().set(x, y, z)
      game.yaw = Math.atan2(x - tx, z - tz)
      game.pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
      game.view.looked = 1e9
      window.fov = (Math.atan(Math.tan((wide * Math.PI) / 360) / stage.camera.aspect) * 360) / Math.PI
      if (!window.lens) {
        const draw = stage.render
        window.lens = true
        stage.render = dt => {
          if (window.fov && Math.abs(stage.camera.fov - window.fov) > 0.01) {
            stage.camera.fov = window.fov
            stage.camera.updateProjectionMatrix()
            stage.csm.updateFrustums()
          }
          draw.call(stage, dt)
        }
      }
    },
    [eye, at, wide, origin],
  )
  await wait(350)
  await frames(page, 3)
}
export const plainly = page =>
  page.evaluate(() => {
    const s = document.createElement('style')
    s.textContent = 'body > :not(#view) { visibility: hidden !important }'
    document.head.append(s)
  })
