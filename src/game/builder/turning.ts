import * as THREE from 'three'
import { boundsOf, def, type PartDef } from '../../core/catalog.ts'
import { facing, sideOf } from '../../core/facing.ts'
import type { Aim } from '../../core/snap.ts'
import type { Builder } from '../builder.ts'
import { sound } from '../page.ts'

// Which way around the piece in hand is, and who turned it so: you, or what it would be put on.

const _idQ = new THREE.Quaternion()

export function turn(b: Builder, s: number) {
  if (b.game.fly && (b.game.input.keys.has('KeyQ') || b.game.input.keys.has('KeyE'))) return
  if (b.game.toolbox.kit) {
    b.game.kits.kitTurns = (b.game.kits.kitTurns - s) & 3
    sound.tick()
    return
  }
  b.pin = null
  decide(b)
  b.orientation.turn(-s)
  sound.tick()
}
/** From here on the piece in hand stays as you turn it. */
export function decide(b: Builder, id = b.game.toolbox.held?.id) {
  if (id) b.decided.add(id)
  b.own = null
}
/** Back to how pieces come. */
export function straighten(b: Builder) {
  b.pin = null
  b.stance = 0
  b.orientation.reset()
  b.own = null
  b.decided.clear()
  b.looked = ''
}
/** Until you turn it yourself, a seat faces the front and an axle goes across. */
export function suggest(b: Builder, d: PartDef, aim: Aim | null) {
  const { build } = b.game.sim,
    key = `${d.id} ${aim?.link?.part.id ?? ''} ${build.revision} ${aim?.link ? sideOf(d, aim.link, build, aim.point) : 0}`
  if (key === b.looked) return
  b.looked = key
  if (!b.orientation.flat) return
  const way = !b.decided.has(d.id) && aim?.link && facing(d, aim.link, build, aim.point)
  if (way) {
    b.own ??= b.orientation.heading
    b.orientation.copy(way)
  } else if (b.own !== null) {
    b.orientation.heading = b.own
    b.own = null
  }
}
/** Steps the held piece through flat, on end and on edge. Upright, its studs face you. */
export function stand(b: Builder) {
  const held = b.game.toolbox.held
  if (!held || b.game.driver.machine) return
  decide(b)
  const o = b.orientation,
    d = def(held.id),
    box = boundsOf(d, _idQ),
    w = box.max.x - box.min.x,
    l = box.max.z - box.min.z
  if (o.flat) {
    b.stance = 0
    b.flatHeading = o.heading
  }
  b.square = Math.abs(w - l) < 0.01
  b.stance = (b.stance + 1) % (b.square ? 2 : 3)
  if (b.stance)
    o.stand(b.compass(b.snap?.group).ahead, new THREE.Vector3(w > l ? 1 : 0, 0, w > l ? 0 : 1), b.stance === 1)
  else {
    o.reset()
    o.heading = b.flatHeading
  }
  b.pin = null
  sound.tick()
}
/** Tips the build plane a quarter turn, relative to where the camera is looking. */
export function tip(b: Builder, x: number, z: number) {
  if (!b.game.toolbox.held) return
  const { ahead, right } = b.compass(b.snap?.group)
  b.pin = null
  b.stance = 0
  decide(b)
  b.orientation.tip(z ? right.multiplyScalar(z) : ahead.multiplyScalar(x))
  sound.tick()
}
