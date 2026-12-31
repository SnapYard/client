import { Vector3 } from 'three'
import type { Battle, Fighter } from './battle.ts'
import { facing } from './battle/space.ts'
import { WITS } from './contest.ts'

const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z)
/** Where a bot last got anywhere, and which way it steps aside. */
interface Plan {
  x: number
  z: number
  t: number
  aside: number
  free: number
}
const plans = new WeakMap<Fighter, Plan>(),
  _to = new Vector3()

/** Plays capture the flag for a bot, with the same wishes that a player's keys make. */
export function rival(b: Battle, f: Fighter, dt: number) {
  if ((f.mind -= dt) > 0) return
  const { slow, wits, breath } = WITS[b.level],
    c = b.contest!,
    i = f.intent,
    home = c.homes[f.side],
    mine = c.by === f,
    t = b.time
  f.mind = 0.08 + Math.random() * 0.05 + slow
  i.x = i.z = 0
  i.attack = i.alt = i.help = false
  if (b.phase !== 'play' || f.down) return
  let p = plans.get(f)
  if (!p) plans.set(f, (p = { x: f.pos.x, z: f.pos.z, t, aside: 1, free: 0 }))
  const others = [...b.against(f)].sort((x, y) => flat(x.pos, f.pos) - flat(y.pos, f.pos)),
    near = others[0] as Fighter | undefined,
    runner = c.by === f ? null : c.by
  // Where to go, and whether anybody is worth stopping for.
  let foe: Fighter | null = null
  const to = _to,
    gap = near ? flat(near.pos, f.pos) : 1e9,
    level = near ? Math.abs(near.pos.y - f.pos.y) < 1.6 : false,
    rush = c.free && flat(c.pos, f.pos) < 6
  if (mine) {
    to.copy(home)
    if (near && gap < 2.6 && level && flat(home, f.pos) > 6) foe = near
  } else if (runner) {
    foe = runner
    to.copy(runner.pos)
    // Whoever is nearer to where the runner is going waits there, instead of following.
    const goal = c.homes[runner.side]
    if (flat(f.pos, goal) < flat(runner.pos, goal) - 5 && flat(runner.pos, f.pos) > 9) to.copy(goal)
    // Somebody in the way gets a blow in passing.
    if (near && near !== runner && gap < 2.4 && level && flat(runner.pos, f.pos) > 7) foe = near
  } else {
    // For a flag that is not there yet, each picks a side of the middle and fights whoever comes.
    if (c.free) to.copy(c.pos)
    else to.set(c.middle.x + (home.x - c.middle.x) * 0.09, c.middle.y, c.middle.z + (home.z - c.middle.z) * 0.09)
    if (near && level && !rush && gap < (c.free ? 4.5 : 12)) {
      foe = near
      to.copy(near.pos)
    }
  }
  if (flat(to, f.pos) > 0.4) {
    const w = b.toward(f, to)
    if (w) {
      i.x = w[0]
      i.z = w[1]
    }
  }
  i.aim.set(to.x, to.y + 1, to.z)
  if (foe) {
    const d = flat(foe.pos, f.pos),
      reach = f.hero!.blows[0].reach + foe.radius,
      lead = f.hero!.blows[0].wind * 0.8
    i.aim.set(foe.pos.x + foe.vel.x * lead, foe.pos.y + 1, foe.pos.z + foe.vel.z * lead)
    // A breath after each run of blows, longer for the easy ones.
    i.attack =
      !(f.combo >= f.hero!.blows.length && f.since < breath) && d < reach + 0.4 && Math.abs(foe.pos.y - f.pos.y) < 1.8
    // Close in, then circle: standing still is asking for it.
    if (!mine && d < reach * 0.7 && foe !== runner) {
      i.x = (-(foe.pos.z - f.pos.z) / (d || 1)) * f.turn * 0.6
      i.z = ((foe.pos.x - f.pos.x) / (d || 1)) * f.turn * 0.6
      if (Math.random() < 0.06) f.turn = -f.turn
    }
    if (f.wait[0] <= 0 && !mine && d > 8 && d < 24 && b.sees(f, foe) && Math.random() < 0.25 + wits * 0.5)
      i.skill[0] = true
    else if (f.wait[1] <= 0 && d < 6 && Math.random() < 0.1 + wits * 0.3) {
      i.skill[1] = true
    }
  }
  // A trap where the flag will be, or for whoever is close behind.
  if (f.wait[1] <= 0 && ((!mine && !c.free && !c.by && c.next < 3 && flat(c.middle, f.pos) < 9) || (mine && gap < 7))) {
    i.skill[1] = true
    i.aim.copy(mine ? f.pos : c.middle)
  }
  if (f.charge >= 1 && others.filter(o => flat(o.pos, f.pos) < 6).length > (mine ? 0 : 1)) i.skill[2] = true
  // A blow on its way: shield, or roll out of it.
  const threat = others.find(
    o =>
      o.deed?.do === 'swing' &&
      !o.deed.struck &&
      o.deed.t > o.deed.blow!.wind * 0.45 &&
      flat(o.pos, f.pos) < o.deed.blow!.reach + 0.9 &&
      Math.abs(Math.sin((facing(o.pos, f.pos) - o.yaw) / 2)) < 0.6,
  )
  if (threat && Math.random() < wits) {
    if (f.recharge <= 0 && !mine) i.shield = true
    else if (f.dodge <= 0 && Math.random() < 0.5) i.dodge = true
  }
  // Caught on something: jump, and aside for a moment, one way and then the other.
  if (Math.hypot(i.x, i.z) < 0.4 || (foe && i.attack) || Math.hypot(p.x - f.pos.x, p.z - f.pos.z) > 0.6) {
    p.x = f.pos.x
    p.z = f.pos.z
    p.t = t
  } else if (t - p.t > 0.9) {
    p.aside = -p.aside
    p.free = t + 0.6
    p.t = t
  }
  if (t < p.free) {
    i.jump = true
    const { x, z } = i
    i.x = -z * p.aside + x * 0.3
    i.z = x * p.aside + z * 0.3
  }
  // Never into the water by themselves: the way there always goes over a bridge, and off a bank.
  // They look as far ahead as they get before they think again.
  const far = 1.5 + slow * 7,
    wet = (x: number, z: number) => [1.5, far].some(d => (b.nav!.at(f.pos.x + x * d, f.pos.z + z * d) ?? 0) < 0.35)
  if (wet(i.x, i.z)) {
    const w = b.toward(f, to)
    if (w) [i.x, i.z] = w
    else i.x = i.z = 0
    i.dodge = false
  }
}
