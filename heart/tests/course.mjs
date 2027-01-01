import R from '@dimforge/rapier3d-compat'
import { Lab } from '../sim/world.mjs'
import { dt } from '../sim/course.mjs'
import { pathDriver, flyer } from './drivers.mjs'
import { Eye } from '../sim/view.mjs'
import { angles } from '../sim/math.mjs'
await R.init()
export function driveLab(room, debug = false) {
  const w = new Lab(R)
  w.register(0)
  w.load(room)
  const tunnel = room === 'tunnel',
    f = tunnel ? pathDriver() : flyer()
  const a = w.members.get(0).pet.a,
    eye = new Eye(room)
  let minC = 1,
    maxP = 0,
    maxY = 0,
    last = null,
    key,
    players,
    n = 0
  for (let i = 0; i < (tunnel ? 52 : 12) / dt; i++) {
    if (i % 4 === 0) {
      const s = w.sample()
      key = s.key
      players = s.players
      const m = players[0]
      if (key?.delivered || m.gates === 3) break
      const input = tunnel ? f(m, key, type => w.action(0, { type })) : f(m, dt * 4)
      w.input(0, input)
      if (debug && i % 120 === 0)
        console.log(i / 120, ...Object.values(m.pet.p).map(x => x.toFixed(2)), m.gates, key?.holder)
    }
    if (i % 2 === 0) {
      const pet = w.sample().players[0].pet
      const view = eye.sample(pet, a, angles(pet.q).yaw, 0, i * dt, dt * 2)
      minC = Math.min(view.limit, minC)
      if (last) {
        maxP = Math.max(maxP, Math.abs(view.raw.y - last.raw.y))
        maxY = Math.max(maxY, Math.abs(view.p.y - last.p.y))
      }
      last = view
    }
    w.step()
    n++
  }
  const result = { t: n * dt, pass: key?.delivered || players[0].gates === 3, minC, maxP, maxY }
  w.close()
  return result
}
if (import.meta.main) for (const room of ['tunnel', 'air']) console.log(room, driveLab(room, true))
