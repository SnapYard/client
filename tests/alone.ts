import { Vector3 } from 'three'
import type { Battle, Fighter } from '../src/core/battle.ts'
import type { HeroId } from '../src/core/heroes.ts'
import type { FoeId } from '../src/core/horde.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import RAPIER from './physics.ts'

/** The arena with the player as this hero and everybody else out of it. */
export function alone(id: HeroId) {
  const sim = new Sim(RAPIER, new Terrain('training-ground')),
    b = sim.battle!
  b.choose(id)
  b.start()
  const me = b.of(0)!
  for (const h of b.heroes)
    if (h !== me) {
      h.down = true
      h.health = 0
      h.body!.teleport(new Vector3(60, 5, h.id * 3))
    }
  b.phase = 'wave'
  b.round = 1
  b.coming = ['goblin']
  ;(b as unknown as { spawnIn: number }).spawnIn = 1e9
  for (let i = 0; i < 30; i++) sim.step()
  return { sim, b, me, ...tools(sim, b, me) }
}
function tools(sim: Sim, b: Battle, me: Fighter) {
  const run = (s: number, each?: () => void) => {
    for (let i = 0; i < s * 120; i++) {
      each?.()
      sim.step()
    }
  }
  /** A foe that stands still, this far in front, looking at us or away. */
  const dummy = (id: FoeId, ahead: number, away = false, aside = 0) => {
    const f = b.spawn(
      id,
      new Vector3(me.pos.x - Math.sin(me.yaw) * ahead + aside, me.pos.y, me.pos.z - Math.cos(me.yaw) * ahead),
    )
    f.yaw = away ? me.yaw : me.yaw + Math.PI
    f.until.hold = 1e9
    f.since = -1e9
    f.mind = 1e9
    return f
  }
  const at = (f: Fighter) => me.intent.aim.set(f.pos.x, f.pos.y + f.tall * 0.55, f.pos.z)
  const tap = (n: 0 | 1 | 2) => {
    me.intent.skill[n] = true
    run(0.05)
  }
  return { run, dummy, at, tap }
}
