// Plain Rapier bricks, no island markers and no preset navigation data.
import { R, creature } from './builders.mjs'
import { freshPersonality } from '../sim/personality.mjs'
import { Companion } from '../sim/homeward.mjs'
import { xyz } from '../sim/parts.mjs'
import { moveBody } from '../sim/creature.mjs'

export const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export function meadow(design = creature({ legs: 4 }), net = freshPersonality(37)) {
  const world = new R.World(xyz(0, -9.81, 0))
  world.timestep = 1 / 120
  const you = xyz(0, 0.01, 0)
  const box = (x, z, w, l, h = 1.4, y = 0) =>
    world.createCollider(R.ColliderDesc.cuboid(w / 2, h / 2, l / 2).setTranslation(x, y + h / 2, z))
  box(0, 0, 70, 70, 1, -1)
  const sounds = []
  const pet = new Companion(R, world, { name: 'Pip', seed: 37, personality: net }, design, -8, undefined, (...a) =>
    sounds.push(a),
  )
  const position = () => pet.self.rb.translation()
  const start = (x = 0, z = 0, yaw = 0) => {
    world.step()
    if (pet.stowed) {
      pet.stowed = false
      pet.self.rb.setEnabled(true)
      pet.fly = false
      pet.away = 0
      pet.side = 0
      pet.whistle()
    }
    moveBody(pet.self, xyz(x, 0.018, z), yaw)
    world.step()
  }
  let tick = 0
  const run = (seconds, stop, other = []) => {
    for (let k = 0; k < seconds * 120; k++) {
      pet.step(you, 0, false, other)
      world.step()
      tick++
      const p = position()
      if (process.env.DEBUG && tick % 60 === 0)
        console.log(
          (tick / 120).toFixed(2),
          [p.x, p.y, p.z, pet.pace, pet.turn].map(n => n?.toFixed(2)).join(' '),
          pet.life?.activity,
          pet.life?.message,
          pet.route?.state,
          pet.route?.path?.length,
          pet.route?.expanded,
          pet.route?.plans,
        )
      if (stop?.(p, k / 120)) return true
    }
    return false
  }
  return { world, pet, position, sounds, run, start, box, you }
}
