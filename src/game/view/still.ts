import * as THREE from 'three'
import type { Part } from '../../core/build.ts'
import { waterHeight } from '../../core/water.ts'
import { fray } from '../page.ts'
import type { View } from '../view.ts'
import { REDUCED_MOTION } from './motion.ts'

// Views that frame something by themselves, wherever you look.

const _v1 = new THREE.Vector3(),
  _poseTmp = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() },
  UP = new THREE.Vector3(0, 1, 0)

/** Round a machine that is up on a garage's jack. Gives whether there is one to see. */
export function garageShot(v: View, c: THREE.PerspectiveCamera, bench: Part) {
  const m = v.game.driver.machine,
    { sim } = v.game
  if (!m?.seat?.links[0].group.fixed) return false
  const bay = sim.garage.spot(bench)
  if (!bay || !sim.build.jacksOf(m.seat.links[0]).length) return false
  const side = REDUCED_MOTION ? 2.4 : 2.4 + 0.62 * Math.sin(v.game.clock * 0.37)
  const high = THREE.MathUtils.clamp(m.aboveSeat - 1.25, 0, 1)
  v.game.eye
    .set(side, 2.22 - 0.36 * high, -6.47)
    .applyQuaternion(bay.quat)
    .add(bay.pos)
  c.position.copy(v.game.eye)
  c.lookAt(
    _v1
      .set(0, 1.32 + 0.44 * high, -0.48)
      .applyQuaternion(bay.quat)
      .add(bay.pos),
  )
  const fov = THREE.MathUtils.clamp(55 / c.aspect, 35 + 8 * high, 68)
  v.lens.set(c, fov, 0.01)
  v.game.figure.root.visible = true
  return true
}
/** Frame the live lineup between the objective and the four nameplates. */
export function lineup(v: View, c: THREE.PerspectiveCamera) {
  const b = v.game.sim.battle!,
    me = v.game.fighting.me!,
    [x, z] = b.spec.start,
    frame = fray?.framing,
    width = frame?.width ?? innerWidth,
    height = frame ? frame.bottom - frame.top : innerHeight * 0.5,
    // Fighters stand 1.7m apart. Leave room for the tallest hat and raised weapons.
    scale = Math.min(width / 6.8, height / 2.55),
    focal = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(23))),
    back = Math.max(4.65, focal / Math.max(1, scale)),
    feet = (frame?.bottom ?? innerHeight * 0.6) - Math.max(0, height - 2.55 * scale) * 0.28 - 0.08 * scale,
    high = 1.45 + Math.max(0, back - 6) * 0.1,
    pitch = Math.atan2(high, back) - Math.atan2(feet - innerHeight / 2, focal),
    t = REDUCED_MOTION ? 0 : Math.sin(v.game.clock * 0.3) * 0.18
  v.game.eye.set(x + t, me.pos.y + high, z - back)
  c.position.copy(v.game.eye)
  c.lookAt(x, me.pos.y + high - back * Math.tan(pitch), z)
  v.lens.set(c, 46, 0.01)
  v.game.figure.root.visible = true
}
/** Behind the menu, a slow look around whatever you were building, framed clear of the window. */
export function menuShot(v: View, c: THREE.PerspectiveCamera) {
  const { sim } = v.game,
    me = sim.character.pos
  let focus = v.game.driver.machine?.seat ?? null,
    nearSq = 1600
  if (!focus)
    for (const m of sim.vehicles.machines) {
      const s = m.seat
      if (!s) continue
      const dSq = sim.build.worldPose(s.links[0], _poseTmp).pos.distanceToSquared(me)
      if (dSq < nearSq) {
        nearSq = dSq
        focus = s
      }
    }
  const at = focus ? _v1.copy(sim.build.worldPose(focus.links[0], _poseTmp).pos) : _v1.set(me.x, me.y + 1, me.z)
  const t = REDUCED_MOTION ? 0 : v.game.clock,
    a = v.menuAngle + Math.sin(t * 0.07) * 0.5,
    far = focus ? 10.45 : 6
  v.game.eye.set(at.x + Math.sin(a) * far, at.y + 1.7, at.z + Math.cos(a) * far)
  v.game.eye.y = Math.max(
    v.game.eye.y,
    sim.terrain.heightAt(v.game.eye.x, v.game.eye.z) + 0.8,
    waterHeight(v.game.eye.x, v.game.eye.z, sim.time, sim.terrain.roofs) + 0.6,
  )
  v.lens.set(c, 40, 0)
  c.position.copy(v.game.eye)
  c.lookAt(at)
  if (innerWidth > 900) c.rotateOnWorldAxis(UP, Math.atan(0.407 * Math.tan(THREE.MathUtils.degToRad(20)) * c.aspect))
  v.game.figure.root.visible = true
}
