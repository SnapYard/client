import * as THREE from 'three'
import type { Game } from '../game.ts'
import { REDUCED_MOTION } from './motion.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'eye' | 'fly' | 'input' | 'pitch' | 'sim' | 'yaw'>>

const _start = new THREE.Vector3(),
  _ahead = new THREE.Quaternion(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ')

/** The view that a battle in the arena opens with: the whole party in front of the gate that lights up. */
export class Entrance {
  private readonly game: Needs
  /** How much of it is left, from 1 to 0. */
  private opening = 0
  constructor(game: Needs) {
    this.game = game
  }
  /** In the lobby: whether there will be one. */
  ready(gatehouses: boolean) {
    this.opening = gatehouses ? 1 : 0
  }
  /** Start with the whole party facing the lit gate. Yield at once to movement, looking or skipping. */
  shot(dt: number, c: THREE.PerspectiveCamera, look: THREE.Quaternion, normal: number) {
    if (!this.opening) return normal
    const g = this.game,
      s = g.sim,
      b = s.battle!
    if (
      this.opening < 1 ||
      g.fly ||
      b.phase !== 'rest' ||
      b.round ||
      b.left < 1.1 ||
      s.input.x ||
      s.input.z ||
      s.input.jump ||
      g.input.buttons.some(Boolean) ||
      Math.abs(g.yaw) > 0.02 ||
      Math.abs(g.pitch + 0.06) > 0.02
    ) {
      this.opening = REDUCED_MOTION ? 0 : Math.max(0, this.opening - dt * 4)
    }
    const k = Math.min(this.opening, THREE.MathUtils.smoothstep(b.left, 1.22, 2.88))
    if (!k) {
      this.opening = 0
      return normal
    }
    const [x, z] = b.spec.start
    const back = Math.max(8.16, 10.8 / c.aspect)
    g.eye.lerp(_start.set(x, s.terrain.heightAt(x, z) + 1.91, z + back), k)
    look.slerp(_ahead.setFromEuler(_e.set(-0.07, 0, 0)), k)
    return THREE.MathUtils.lerp(normal, 42, k)
  }
}
