import { Vector3 } from 'three'
import type { Battle } from '../battle.ts'
import { Nav } from '../nav.ts'
import type { Fighter, Site } from './fighter.ts'
import { heal } from './lineup.ts'

/** What has to be held, if this battle has any: the beacon, the gate before it, the ladders, and the places for defenses. */
export function holding(b: Battle, beacon: [x: number, z: number]) {
  const { sim, spec } = b
  const things: Fighter[] = [],
    ladders: Battle['ladders'] = [],
    sites: Site[] = []
  const nav = new Nav(sim.terrain, spec.field!),
    on = (x: number, z: number) => new Vector3(x, nav.at(x, z) ?? sim.terrain.heightAt(x, z), z)
  const home = nav.field(...beacon)
  const thing = (
    kind: 'gate' | 'beacon',
    [x, z]: [number, number],
    health: number,
    radius: number,
    tall: number,
    wide: number,
  ) => {
    const f = b.fighter(0, on(x, z))
    f.thing = kind
    f.max = f.health = health
    f.radius = radius
    f.tall = tall
    f.wide = wide
    things.push(f)
    return f
  }
  const light = thing('beacon', beacon, 1500, 1.7, 3.6, 0)
  sim.terrain.solid.add(
    sim.physics.createCollider(
      sim.build.rapier.ColliderDesc.cylinder(1.8, 1.6).setTranslation(light.pos.x, light.pos.y + 1.8, light.pos.z),
    ).handle,
  )
  const gate = spec.gate ? thing('gate', spec.gate, 1500, 0.3, 8.4, 3.85) : null
  for (const [x, z, tx, tz] of spec.ladders ?? []) ladders.push({ foot: on(x, z), top: on(tx, tz), up: 0, on: false })
  for (const { kind, x, z } of spec.sites ?? []) {
    const pos = on(x, z)
    if (kind === 'cauldron' && gate) pos.y = gate.pos.y + 9.3
    sites.push({ kind, pos, level: 0, wait: 0, yaw: 0, used: -9 })
  }
  return { nav, home, beacon: light, gate, things, ladders, sites }
}

/** Everything as good as new, and nothing bought. */
export function mend(b: Battle) {
  for (const t of b.things) heal(t)
  for (const s of b.sites) {
    s.level = 0
    s.wait = 0
    s.yaw = 0
    s.used = -9
  }
  for (const l of b.ladders) {
    l.up = 0
    l.on = false
  }
  shut(b)
}
/** Makes the way through solid while the gate stands. To the figures it is a sensor, so that heroes slip between the bars. */
export function shut(b: Battle) {
  const { gate, sim } = b
  if (!gate) return
  const { physics, rapier } = sim.build
  if (!gate.down && !b.door) {
    b.door = physics.createCollider(
      rapier.ColliderDesc.cuboid(gate.wide, gate.tall / 2, 0.3)
        .setTranslation(gate.pos.x, gate.pos.y + gate.tall / 2, gate.pos.z)
        .setSensor(true),
    )
    sim.terrain.solid.add(b.door.handle)
  }
  if (gate.down && b.door) {
    sim.terrain.solid.delete(b.door.handle)
    physics.removeCollider(b.door, false)
    b.door = null
  }
}
