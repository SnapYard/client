// The keeper's gate in the vault, and the plate that they jump on to open it.
import * as T from 'three'
import { friendGate as gate, gateDown, help, helperPose, plate } from '../sim/friend-gate.mjs'
import { TAU, rotation } from '../sim/math.mjs'
import { ease } from '../sim/parts.mjs'
import { Batch, block, flat } from './mesh.mjs'
import { edge, plastic } from './sculpt.mjs'

const bronze = 0xb56a29,
  navy = 0x142e40,
  red = 0xff5250,
  gold = 0xffb245,
  mint = 0x62ffdf
const rim = 24

export class FriendGate {
  constructor(parent) {
    this.plate = plate
    this.solid = new Batch(parent, rim + 8, edge, plastic, true)
    this.light = new Batch(parent, rim + 8, block, flat, true)
    this.solid.mesh.receiveShadow = true
  }
  /** `set` is the scenery of the vault. */
  mount(set) {
    this.mesh = set.groups.get('keeper gate')
    // It hangs in the walls, so it also follows them when the view from above cuts them low.
    set.groups.get('sluice walls').add(this.mesh)
  }
  /** While the friend is at work: the corners of what the player should see of it. */
  busy(s) {
    if (s.friendAsked == null || s.charged || s.t - s.friendAsked > help.clear) return null
    const at = helperPose(s.friendAsked, s.t)
    const box = (left, right, low, high, z) => [left, right].flatMap(x => [low, high].map(y => new T.Vector3(x, y, z)))
    return [
      box(at.x - 1.3, at.x + 1.3, at.y, at.y + 2, at.z),
      box(gate.x - gate.w / 2, gate.x + gate.w / 2, plate.y, plate.y + gate.h, gate.z + gate.d / 2),
    ]
  }
  sync(s) {
    const down = gateDown(s.friendAsked, s.t)
    if (this.mesh) {
      this.mesh.position.y = -down * gate.drop
      this.mesh.visible = down < 1
    }
    const { solid, light } = this
    const pressed = s.friendAsked == null ? 0 : ease(help.grip - 0.06, help.grip + 0.08, s.t - s.friendAsked)
    const y = plate.y + 0.07 - 0.045 * pressed
    for (let i = 0; i < rim; i++) {
      const a = (i * TAU) / rim,
        x = plate.x + Math.sin(a) * plate.r,
        z = plate.z + Math.cos(a) * plate.r
      const long = (plate.r * TAU) / rim
      solid.add(x, plate.y + 0.03, z, long * 1.05, 0.07, 0.13, bronze, rotation(a))
      const lit = down * rim > i
      light.add(x, plate.y + 0.072, z, long * 0.8, 0.02, 0.05, lit ? mint : gold, rotation(a))
    }
    for (let i = 0; i < 4; i++)
      solid.add(
        plate.x,
        y - 0.035 + i * 0.001,
        plate.z,
        plate.r * 1.5,
        0.07,
        plate.r * 0.72,
        navy,
        rotation((i * Math.PI) / 4),
      )
    // The red heart that the keeper also wears.
    const color = pressed ? mint : red,
      turned = rotation(Math.PI / 4)
    light.add(plate.x, y + 0.012, plate.z + 0.05, 0.25, 0.02, 0.25, color, turned)
    for (const side of [-1, 1])
      light.add(plate.x + side * 0.1, y + 0.01, plate.z - 0.06, 0.21, 0.02, 0.21, color, turned)
    solid.finish()
    light.finish()
  }
}
