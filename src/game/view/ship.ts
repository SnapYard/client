import * as THREE from 'three'
import type { Part } from '../../core/build.ts'
import { headroom } from '../../core/terrain/rooms.ts'
import { atBridge, bridge, LEVEL, overBridge } from '../bridge.ts'
import type { Game } from '../game.ts'
import { DOWN } from '../helm.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'driver' | 'sim' | 'stage' | 'yaw' | 'zoom'>>

const _eye = new THREE.Vector3(),
  _rail = new THREE.Vector3(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ'),
  _poseTmp = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() }

/** From 0 for a boat to 1 for a ship, which has funnels and a deck behind its helm. It is seen from farther and higher. */
export function stately(game: Needs) {
  const m = game.driver.machine
  return m?.marine.some(p => p.def.marine === 'hull') ? THREE.MathUtils.clamp((m.behindSeat - 6) / 5, 0, 1) : 0
}
/** Where the view settles for whoever is at a boat's wheel: over the stern, and on a ship over the after rail of her bridge. */
export function wheel(game: Needs, seat: Part) {
  const bow = _e.setFromQuaternion(game.sim.build.worldPose(seat.links[0], _poseTmp).quat, 'YXZ').y,
    ship = stately(game),
    { turn } = bridge(game.stage.camera.aspect)
  return { yaw: bow - turn * ship, pitch: THREE.MathUtils.lerp(DOWN, LEVEL, ship) }
}
/** Brings the eye of a ship's captain from far astern to the after rail of the bridge. Turns `back` that way, and gives how far it is. */
export function beside(game: Needs, focus: THREE.Vector3, back: THREE.Vector3, want: number) {
  const ship = stately(game),
    seat = game.driver.machine?.seat
  if (!ship || !seat) return want
  const { yaw, zoom, stage, sim } = game,
    { aspect } = stage.camera,
    settled = wheel(game, seat).yaw,
    near = ship * atBridge(yaw - settled, zoom)
  if (!near) return want
  const eye = _eye.copy(focus).addScaledVector(back, want)
  // From the captain's own shoulders, so that whatever stands beside her stops it short of there.
  focus.y -= 1.6 * ship * near
  const place = overBridge(settled + bridge(aspect).turn * ship, aspect, _rail).add(focus)
  place.y = Math.min(place.y, Math.max(focus.y, headroom(sim.terrain.rooms, focus, place)))
  back.copy(eye.lerp(place, near)).sub(focus)
  const far = back.length()
  back.divideScalar(far)
  return far
}
