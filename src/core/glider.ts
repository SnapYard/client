import type { Character, MoveInput } from './character.ts'

/** How each glider in the wardrobe flies: meters a second forwards and down, and how fast it comes around. Models are in blender/gliders.py. */
export interface Glider {
  speed: number
  sink: number
  turn: number
}
export const GLIDERS: Record<string, Glider> = {
  delta: { speed: 8.5, sink: 0.96, turn: 1 },
  dune: { speed: 8, sink: 0.77, turn: 1.05 },
  ray: { speed: 11, sink: 1.36, turn: 0.9 },
  kite: { speed: 6.5, sink: 0.72, turn: 1.15 },
  parasol: { speed: 5, sink: 0.56, turn: 1.6 },
  leaf: { speed: 7.5, sink: 0.83, turn: 1.3 },
  'reed-canopy': { speed: 7.6, sink: 0.86, turn: 0.75 },
  flyer: { speed: 9.5, sink: 1.12, turn: 0.95 },
}
/** Lowest height above whatever is below that there is room to open one. */
export const ROOM = 2.5

/** Always moving forward: left and right bank it round, forward dives for speed, back slows it. */
export function soar(c: Character, input: MoveInput, dt: number) {
  const g = c.glider!,
    ease = (k: number) => 1 - Math.exp(-k * dt)
  c.bank += ((input.steer ?? 0) - c.bank) * ease(4)
  c.nose += ((input.pitch ?? 0) - c.nose) * ease(3)
  const by = -c.bank * g.turn * dt
  c.yaw += by
  c.turned += by
  const v = g.speed * (c.nose > 0 ? 1 + c.nose * 0.6 : 1 + c.nose * 0.4),
    down = g.sink * (c.nose > 0 ? 1 + c.nose * 2.6 : 1 + c.nose * 0.15) * (1 + Math.abs(c.bank) * 0.25)
  c.vel.x += (-Math.sin(c.yaw) * v - c.vel.x) * ease(2.6)
  c.vel.z += (-Math.cos(c.yaw) * v - c.vel.z) * ease(2.6)
  c.vel.y += (-down - c.vel.y) * ease(5)
}
