import type { Battle, Fighter } from '../../core/battle.ts'

const ease = (x: number) => {
  const t = Math.max(0, Math.min(1, x))
  return t * t * (3 - 2 * t)
}

/** Ease a hard knock into a fall. A hop or a drop from a wall only unbalances the legs. */
export function balance(b: Battle, f: Fighter, last: number, dt: number) {
  if (f.foe!.fly) return 0
  const goal = b.on(f, 'floor') ? ease((f.until.floor - b.time) / 0.26) : f.air ? 0.38 : 0
  return last + Math.max(-dt * 6.8, Math.min(dt * (f.air ? 4.2 : 6.2), goal - last))
}

/** What the pose is worked out from. */
function now(b: Battle, f: Fighter, step: number, speed: number, release: number, drop: number) {
  const { id, wind, big } = f.foe!,
    d = f.deed,
    stun = b.on(f, 'stun'),
    fallen = (b.on(f, 'floor') || f.air) && id !== 'bat',
    go = fallen || stun ? 0 : Math.min(1, speed / 2.2),
    swing = Math.sin(step) * go,
    beat = b.time * (big ? 1.82 : 3.25) + f.id * 1.7,
    breath = Math.sin(beat) * (1 - go),
    walk = Math.cos(step) * go,
    bare = id === 'brute' && b.on(f, 'bare'),
    stone = id === 'giant' || id === 'troll',
    look = Math.sin(0.59 * beat) * (1 - go),
    lift = stone ? 0.054 : big ? 0.033 : 0.013
  return { id, wind, big, d, stun, go, swing, beat, breath, walk, bare, stone, look, lift, step, release, drop }
}
type Now = ReturnType<typeof now>
/** At rest or walking. */
function stand({ id, big, go, swing, breath, walk, bare, stone, look, lift }: Now) {
  const legL = swing * (big ? 0.49 : 0.73)
  const p = {
    lean: -0.08 - 0.13 * go,
    twist: swing * (big ? 0.13 : 0.18),
    rock: walk * (big ? 0.062 : 0.025),
    al: 0.27 - 0.58 * swing + 0.039 * breath,
    ar: 0.27 + 0.58 * swing - 0.039 * breath,
    lz: -0.13,
    rz: 0.13,
    ly: 0,
    ry: 0,
    y: (0.5 + 0.5 * breath) * lift + walk * walk * (stone ? 0.068 : id === 'runt' ? 0.099 : 0.045),
    red: 0,
    nod: 0.03 * breath,
    headYaw: look * 0.118,
    legL,
    legR: -legL,
    hindL: 0,
    hindR: 0,
    reach: 0,
    fold: 0,
    muzzle: 0,
    tail: 0,
    draw: 0,
    bare,
  }
  return p
}
type Pose = ReturnType<typeof stand>

/** How each kind carries itself, standing and walking. */
function carry(p: Pose, c: Now) {
  const { id, go, swing, breath, walk, bare, stone } = c
  if (id === 'runt') {
    p.lean -= 0.14
    p.al += 0.32
    p.ar += 0.32
    p.lz = -0.32
    p.rz = 0.32
    p.nod += 0.09 * walk
  } else if (id === 'goblin') {
    p.ar = 0.91 + 0.47 * swing
    p.rz = 0.35
    p.ry = -0.26
  } else if (id === 'brute') {
    if (!bare) {
      p.al = 0.492 + 0.049 * walk
      p.lz = -0.042
    }
    p.ar = 0.81 + 0.4 * swing
    p.ry = -0.28
    p.rz = 0.26
  } else if (id === 'archer') {
    p.al = 1.15 - 0.18 * swing
    p.lz = -0.42
    p.ly = 0.57
  } else if (id === 'shaman') {
    p.ar = 1.59 + 0.08 * swing + 0.04 * breath
    p.rz = 0.3
    p.lean = -0.057 * go
    p.twist *= 0.4
    p.y += 0.017 * (1 + breath)
  } else if (id === 'ogre') {
    p.ar = 0.54 + 0.26 * swing
    p.ry = -0.35
    p.rz = 0.34
    p.lz = -0.34
    p.lean *= 0.6
  } else if (stone) {
    p.lean *= 0.58
    p.ar = 0.15 + 0.42 * swing
    p.al = 0.15 - 0.42 * swing
    p.lz = -0.21
    p.rz = 0.21
    p.nod -= 0.047 * walk
  }
}

/** A blow: the arm goes up, comes down and recovers. */
function strike(p: Pose, c: Now) {
  const { id, wind, big, d, bare, lift } = c
  if (!d) return
  const elapsed = d.t / wind,
    up = ease(elapsed / 0.76),
    hit = ease((d.t - wind + 0.13) / 0.15),
    recover = 1 - ease((d.t - wind - 0.055) / Math.max(0.09, d.end - wind - 0.055)),
    raise = up * recover,
    fall = hit * recover
  p.red = up * (1 - hit)
  p.ar += raise * (2.76 - p.ar) - 2.39 * fall
  p.ry *= 1 - raise
  p.al += raise * 0.38
  p.twist += raise * 0.56 - 0.98 * fall
  p.lean += raise * 0.32 - 0.66 * fall
  p.nod -= raise * 0.09
  if (big) {
    p.al = p.al * (1 - raise) + p.ar * raise
    p.lz += raise * 0.34
    p.rz -= raise * 0.34
    p.twist *= 0.37
    p.y -= lift * (1.38 * raise + 1.29 * fall)
  } else if (id === 'brute' && !bare) {
    p.al -= 0.32 * raise
    p.lz -= 0.32 * raise
  } else if (id === 'runt') {
    p.y += raise * 0.211 - fall * 0.203
  } else if (id === 'shaman') {
    p.ar = 1.59 + 0.74 * raise - 1.57 * fall
  }
  p.reach = fall
}

/** Drawing a bow or a spell, and letting go of it. */
function aimed(p: Pose, c: Now) {
  const { id, wind, d, release } = c
  const k = d?.do === 'draw' ? ease(d.t / (wind * 0.79)) : ease(release)
  if (id === 'archer') {
    // Extend the bow in front, turn side-on, and draw the other hand to the cheek.
    p.draw = d?.do === 'draw' ? k : 0
    p.al += (1.669 - p.al) * k
    p.ar += (1.745 - p.ar) * k
    p.ly += (0.397 - p.ly) * k
    p.ry = 1.666 * k
    p.lz *= 1 - k
    p.rz *= 1 - k
    p.twist += (-0.71 - p.twist) * k
    p.headYaw += 0.27 * k
    p.lean *= 1 - k
    p.rock *= 1 - k
  } else if (id === 'shaman') {
    // The skull staff charges overhead, then swings down to point at its target.
    p.ar += 0.85 * k - 0.51 * (d?.do === 'draw' ? ease((d.t / wind - 0.77) / 0.23) : k)
    p.al += 1.5 * k
    p.lz -= 0.58 * k
    p.lean += 0.14 * k
    p.y += 0.074 * k
  }
  if (d?.do === 'draw') p.red = ease((d.t / wind - 0.39) / 0.61)
}

/** The bomb sits on both hands. */
function haul(p: Pose, c: Now) {
  const { wind, d, go } = c
  // Hand positions on the underside of the bomb follow the same joint as the load.
  p.al = p.ar = 3.015
  p.lz = 0.045
  p.rz = -0.045
  p.lean = -0.037 * go
  p.twist = p.rock
  p.headYaw = p.nod = 0
  if (d) {
    const k = Math.min(1, d.t / wind)
    p.red = k * (0.67 + 0.33 * Math.sin(25 * d.t))
    p.y += 0.11 * k * k
  }
}

/** A gallop: the four legs, the back and the head of the mount, and its rider on top. */
function gallop(p: Pose, c: Now) {
  const { go, beat, breath, walk, step } = c
  const run = (shift: number) => Math.sin(step + shift) * go
  // Leading paw, trailing paw, then the hind feet sweep underneath. The neck absorbs the landing.
  p.legL = 0.84 * run(0.17)
  p.legR = 0.84 * run(0.88)
  p.hindL = 0.72 * run(3.02)
  p.hindR = 0.72 * run(3.83)
  p.lean = 0.18 * run(2.02) - p.reach * 0.105
  // The feet are solid moldings. Pitch the back about their lowest pads and
  // clear the ground on the long extension between hind and fore contact.
  const floor = (a: number, z: number) =>
    0.632 * Math.cos(a) + Math.sin(a) * (a > 0 ? 0.091 : -0.15) - 0.62 + z * Math.sin(p.lean)
  const push = Math.max(floor(p.legL, -0.28), floor(p.legR, -0.28), floor(p.hindL, 0.45), floor(p.hindR, 0.45))
  const flight = Math.max(0, Math.cos(step - 1.07) - 0.53)
  p.y = Math.max(-0.053, push) + 0.44 * flight * flight * go + 0.01 * breath
  p.twist *= 0.24
  p.al = 0.96 + 0.13 * walk
  p.lz = 0.15
  p.ar = 1.08 + 0.065 * walk - 0.98 * p.reach
  p.rz = 0.21
  p.muzzle = -0.65 * p.lean + 0.072 * run(0.63) - p.reach * 0.26 + 0.041 * breath
  p.tail = 0.32 * run(-0.9) + 0.25 * Math.sin(beat * 1.7)
}

/** Beating wings, folded for a dive. */
function flap(p: Pose, c: Now, b: Battle, f: Fighter) {
  const { wind, d } = c
  const pulse = b.time * 13.3 + f.id * 2.4,
    dive = d ? ease((d.t - wind + 0.15) / 0.26) : 0
  p.al = p.ar = 0
  p.lz = (0.675 * Math.sin(pulse) - 0.04) * (1 - 0.7 * dive) + dive * 0.41
  p.rz = -p.lz
  // The membrane trails the wrist during the reversal at the top of each stroke.
  p.fold = 0.47 * Math.sin(pulse - 1.15) - 0.23 + 0.61 * dive
  p.lean = -0.68 * dive - 0.216
  p.y = -Math.sin(pulse - 0.6) * 0.072
  p.twist = 0
  p.nod = 0.2 * dive - 0.03
  p.red = d?.do === 'swing' ? ease(d.t / wind) * (1 - dive) : 0
}

/** What is done to them, over the top of what they do: climbing, stunned, hurt and falling. */
function upset(p: Pose, c: Now, b: Battle, f: Fighter) {
  const { drop, id, big, stun } = c
  if (f.climbs) {
    const rung = Math.sin(f.pos.y * 5)
    p.al = 2.5 + rung * 0.45
    p.ar = 2.5 - rung * 0.45
    p.legL = 0.5 + rung * 0.7
    p.legR = 0.5 - rung * 0.7
    p.lz = p.rz = p.twist = p.ly = p.ry = p.y = 0
    p.lean = 0.12
  }
  if (stun && id !== 'bat' && id !== 'sapper') {
    p.lean = 0.25
    p.al = p.ar = 0.8
    p.lz = -0.6
    p.rz = 0.6
    p.twist = Math.sin(b.time * 13 + f.id) * 0.2
  }
  if (b.on(f, 'hold')) p.twist += Math.sin(b.time * 17 + f.id) * 0.13
  const jolt = Math.max(0, Math.min(1, (f.until.hurt - b.time) / 0.18))
  p.lean += jolt * (big ? 0.1 : 0.42)
  if (jolt && !big && !f.climbs && id !== 'sapper' && id !== 'bat') {
    p.al += jolt * 0.5
    p.ar += jolt * 0.5
    p.lz -= jolt * 0.35
    p.rz += jolt * 0.35
  }
  if (drop) {
    // Kick out on the way down and brace one palm on the way back up.
    const brace = 4 * drop * (1 - drop)
    p.lean = p.lean * (1 - drop) - 0.24 * brace
    p.twist *= 1 - drop
    p.rock += 0.15 * brace
    p.legL += 0.61 * brace + 0.13 * drop
    p.legR += 0.36 * brace - 0.09 * drop
    if (id !== 'sapper') {
      p.al += (0.47 - p.al) * drop
      p.ar += (0.35 - p.ar) * drop
      p.lz -= 0.46 * drop
      p.rz += 0.33 * drop
    }
    p.nod -= drop * 0.17
  }
}

/** The simulation owns the wind-up and contact. Only the follow-through is decorative. */
export function motion(b: Battle, f: Fighter, step: number, speed: number, release = 0, drop = 0) {
  const c = now(b, f, step, speed, release, drop),
    p = stand(c)
  carry(p, c)
  if (c.d?.do === 'swing') strike(p, c)
  else if (c.d?.do === 'draw' || release > 0) aimed(p, c)
  if (c.id === 'sapper') haul(p, c)
  if (c.id === 'rider') gallop(p, c)
  if (c.id === 'bat') flap(p, c, b, f)
  upset(p, c, b, f)
  if (c.id !== 'sapper') {
    p.nod -= p.lean * 0.71
    p.headYaw -= p.twist * 0.72
  }
  return p
}
