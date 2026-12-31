import { Vector3 } from 'three'
import type { Battle } from '../battle.ts'
import { FRESH } from '../contest.ts'
import type { Fighter } from './fighter.ts'
import { facing } from './space.ts'

const _middle = new Vector3()

/** Lines everybody up at the start. */
export function gather(b: Battle) {
  b.heroes.forEach((f, n) => {
    const home = b.phase === 'lobby' ? null : camp(b, f),
      [x, z] = b.spec.start,
      way = home ? facing(home, _middle) : 0,
      at = home ?? new Vector3(x + (1.5 - n) * 1.7, 0, z) /* seen from in front, they stand in order */
    at.y = Math.max(b.sim.terrain.heightAt(at.x, at.z), b.nav?.at(at.x, at.z) ?? -9) + 0.05
    f.coins = 120
    f.body!.teleport(at)
    f.body!.yaw = f.yaw = way
    f.pos.copy(at)
    f.prev.copy(at)
    heal(f)
    f.wait = [0, 0]
    f.recharge = 0
    f.charge = 0
    f.beaten = f.saved = f.flags = f.back = 0
  })
}

/** As good as new. */
export function heal(f: Fighter) {
  f.health = f.max
  f.guard = 100
  f.down = false
  f.help = 0
  f.deed = null
  for (const k in f.until) f.until[k as keyof Fighter['until']] = 0
}

/** Somebody who fell stands behind their own fort again, and cannot be hurt for a moment. */
export function comeBack(b: Battle, f: Fighter) {
  const at = camp(b, f)!
  heal(f)
  f.wait = [0, 0]
  f.recharge = 0
  f.body!.teleport(at)
  f.body!.yaw = f.yaw = facing(at, _middle)
  f.pos.copy(at)
  f.prev.copy(at)
  f.until.safe = b.time + FRESH
  f.target = null
  b.news.push({ type: 'back', who: f })
}

/** Where somebody begins and comes back to in a contest. */
export function camp(b: Battle, f: Fighter) {
  if (!b.contest) return null
  const [x, z] = b.contest.spec.camps[f.side]
  return new Vector3(x, Math.max(b.sim.terrain.heightAt(x, z), b.nav!.at(x, z) ?? -9) + 0.05, z)
}
