import * as T from 'three'
import { Animal } from '../client/animal.mjs'
import R from '@dimforge/rapier3d-compat'
import { Lab } from '../sim/world.mjs'
import { dt, gates } from '../sim/course.mjs'
import { flyer } from './drivers.mjs'
await R.init()
export function swept() {
  const w = new Lab(R)
  w.register(0)
  w.load('air')
  const pilot = flyer(),
    local = new T.Group(),
    model = new Animal(local, w.describe().people[0])
  const low = gates.map(() => [20, 20, 20, 0])
  const mat = new T.Matrix4()

  for (let i = 0; i < 11 / dt; i++) {
    const s = w.sample(),
      m = s.players[0]
    if (i % 4 === 0) w.input(0, pilot(m, dt * 4))
    model.sync(m.pet, s.t, 'air')
    local.updateMatrixWorld(true)
    for (const batch of model.group.children) {
      for (let n = 0; n < batch.count; n++) {
        batch.getMatrixAt(n, mat)
        mat.premultiply(batch.matrixWorld)
        const e = mat.elements,
          dx = (Math.abs(e[0]) + Math.abs(e[4]) + Math.abs(e[8])) / 2
        const dy = (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])) / 2,
          dz = (Math.abs(e[2]) + Math.abs(e[6]) + Math.abs(e[10])) / 2
        for (const [i, g] of gates.entries()) {
          if (Math.abs(e[14] - g.z) > 0.5 + dz) continue
          const r = low[i],
            x = g.width / 2 - Math.abs(e[12] - g.x) - dx,
            y = g.height / 2 - g.y + e[13] - dy,
            t = g.y + g.height / 2 - e[13] - dy
          r[0] = Math.min(r[0], x)
          r[1] = Math.min(r[1], y)
          r[2] = Math.min(r[2], t)
          if (Math.min(x, y, t) < -0.003) r[3]++
        }
      }
    }
    w.step()
  }
  w.close()
  model.dispose()
  return low
}
if (import.meta.main) console.table(swept())
