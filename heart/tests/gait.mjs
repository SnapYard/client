import R from '@dimforge/rapier3d-compat'
import { preset, designs, xyz } from '../sim/parts.mjs'
import { gaitStep, createAnimal } from '../sim/creature.mjs'
import { staticWorld, G, dt } from '../sim/course.mjs'
import { angles } from '../sim/math.mjs'
await R.init()
export function trial(key, height = 0, up = false) {
  const world = new R.World(xyz(0, -G, 0))
  world.timestep = dt
  staticWorld(R, world, 'yard')
  const an = createAnimal(R, world, preset(key), xyz(0, height, 9))
  const min = [],
    max = [],
    roll = [],
    pitch = [],
    vy = []
  let contacts = 0,
    base,
    last
  const cmd = { x: 0, z: -1, yaw: 0, up }
  for (let i = 0; i < 4 / dt; i++) {
    gaitStep(an, cmd)
    world.step()
    const p = an.rb.translation(),
      a = angles(an.rb.rotation())
    if (i >= 1 / dt) {
      if (!base) base = p
      min.push(p.y)
      max.push(p.y)
      pitch.push(a.pitch)
      roll.push(a.roll)
      if (an.onFloor) contacts++
      vy.push(an.rb.linvel().y)
      last = p
    }
  }
  const avg = a => a.reduce((x, y) => x + y) / a.length
  const deg = 180 / Math.PI
  const out = {
    key,
    kg: an.rb.mass(),
    speed: (base.z - last.z) / 3,
    min: Math.min(...min),
    max: Math.max(...max),
    roll: deg * (Math.max(...roll) - Math.min(...roll)),
    pitch: deg * avg(pitch),
    contact: contacts / min.length,
    avgVy: avg(vy),
    vy: Math.max(...vy),
    x: last.x,
  }
  world.free()
  return out
}
if (import.meta.main)
  console.table(
    [...Object.keys(designs).map(k => trial(k)), trial('glider', 10, true), trial('dragon', 10, true)].map(o =>
      Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(3) : v])),
    ),
  )
