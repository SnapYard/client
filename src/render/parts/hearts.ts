import * as THREE from 'three'
import type { Link } from '../../core/build.ts'
import type { Sim } from '../../core/sim.ts'
import { eye, lightOf } from '../world/pairs/look.ts'
import { stoneLight } from '../world/pairs/timing.ts'
import type { Entry } from './batch.ts'

const tint = new THREE.Color()
/** What glows in a stone of a puzzle: nothing but light, in the color and as bright as the wall says. */
export const heartMaterial = () => {
  const m = new THREE.MeshBasicMaterial({ name: 'heart', fog: false })
  m.onBeforeCompile = s => {
    s.uniforms.uEye = eye
    s.fragmentShader =
      'uniform float uEye;\n' +
      s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= uEye;\n#include <opaque_fragment>')
  }
  return m
}

type Stone = NonNullable<ReturnType<Sim['puzzles']['stoneOf']>>
/** The stones whose pieces have a glow of their own, each lit as its pair is. A world without any costs nothing. */
export class Hearts {
  private readonly stones = new Map<Link, { entry: Entry; stone: Stone; lit: number }>()
  add(entry: Entry, stone: Stone) {
    if (entry.main.some(s => (s.batch.mesh.material as THREE.Material).name === 'heart'))
      this.stones.set(entry.link, { entry, stone, lit: -1 })
  }
  remove(link: Link) {
    this.stones.delete(link)
  }
  update(sim: Sim, from: THREE.Vector3) {
    for (const s of this.stones.values()) {
      const { wall, pair, end } = s.stone
      if (s.entry.at.distanceTo(from) > 75) continue
      const lit = stoneLight(wall, pair, end, sim.time)
      if (Math.abs(lit - s.lit) < 0.002) continue
      s.lit = lit
      // White in the middle of the light, as it grows stronger.
      tint
        .copy(lightOf(pair.color))
        .lerp(WHITE, 0.12 * Math.min(1, lit))
        .multiplyScalar(0.15 + 1.6 * lit)
      for (const slot of s.entry.main)
        if ((slot.batch.mesh.material as THREE.Material).name === 'heart') slot.batch.mesh.setColorAt(slot.id, tint)
    }
  }
}
const WHITE = new THREE.Color(1, 1, 1)
