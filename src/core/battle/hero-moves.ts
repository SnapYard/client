import { Vector3 } from 'three'
import type { Battle } from '../battle.ts'
import { LADEN } from '../contest.ts'
import { BOLT, BOW, CASTS, castOf, PLUNGE, STAB } from '../heroes.ts'
import { hurt, sweep, blast, addZone, shoot } from './blows.ts'
import { HELP, type Intent, type Deed, type Fighter } from './fighter.ts'
import { facing, flat, groundAt } from './space.ts'

// One hero's step: what they do with what is wanted of them, whether that comes from the keys or from a bot.

const _hand = new Vector3()

/** Wounds that close by themselves, and deep water. */
function recover(b: Battle, f: Fighter, dt: number) {
  const t = b.time
  if (b.contest) {
    // Nobody waits for a wave to end here, so wounds close by themselves once you are left alone.
    if (b.phase === 'play' && !f.down && t - f.until.hurt > 6) f.health = Math.min(f.max, f.health + f.max * 0.08 * dt)
    if (b.phase === 'play' && b.alive(f) && f.pos.y < 0.2) {
      f.health = 0
      f.down = true
      f.help = 0
      f.deed = null
      f.blocking = false
      b.news.push({ type: 'fall', who: f })
      b.contest.fell(f, true)
    }
  }
  if (b.phase === 'rest') f.health = Math.min(f.max, f.health + f.max * 0.11 * dt)
  f.charge = Math.min(1, f.charge + dt * 0.006)
}

export function moveHero(b: Battle, f: Fighter, dt: number) {
  const { intent: i, body } = f,
    h = f.hero!,
    c = body!,
    t = b.time
  f.prev.copy(c.prev)
  f.pos.copy(c.pos)
  f.vel.copy(c.vel)
  f.yaw = c.yaw
  f.wait[0] = Math.max(0, f.wait[0] - dt)
  f.wait[1] = Math.max(0, f.wait[1] - dt)
  f.dodge = Math.max(0, f.dodge - dt)
  f.recharge = Math.max(0, f.recharge - dt)
  f.since += dt
  f.raised = f.blocking || b.on(f, 'shield') ? f.raised : t
  if (!f.blocking && f.since > 0.6) f.guard = Math.min(100, f.guard + 24 * dt)
  if (!b.copied) recover(b, f, dt)
  i.tap = Math.max(0, i.tap - dt)
  c.face = null
  if (b.contest?.bars(f, 'shield')) {
    i.shield = false
    f.until.shield = 0
  }
  // Nor does anybody who takes the flag in passing fly on with it.
  if (f.deed?.do === 'grapple' && b.contest?.bars(f, 'grapple')) {
    f.deed = null
    c.launch(0, 0, 0, 0.05)
  }
  const idle =
    f.down ||
    b.on(f, 'stun') ||
    b.phase === 'lobby' ||
    b.phase === 'won' ||
    b.phase === 'lost' ||
    b.phase === 'drawn' ||
    (!!b.contest && b.phase === 'rest')
  if (idle) {
    c.pace = b.phase === 'lobby' || (!!b.contest && b.phase === 'rest') || f.down || b.on(f, 'stun') ? 0 : h.pace
    f.blocking = false
    f.deed = null
    // What a player presses while staggered happens the moment that passes. Bots think again.
    if (f.down || f.player === null || !b.on(f, 'stun')) clearPresses(i)
    if (f.down && !b.copied) helpUp(b, f, dt)
    return
  }
  c.pace = h.pace * (b.on(f, 'hold') ? 0 : 1) * (b.contest?.by === f ? LADEN : 1)
  const aimed = facing(f.pos, i.aim),
    quick = b.on(f, 'rage') ? 1.6 : 1,
    d = f.deed
  f.blocking = i.alt && (h.id === 'rogue' || h.id === 'berserker') && (!d || d.do === 'cast') && f.guard > 0
  if (i.shield && h.shield && f.recharge <= 0) {
    i.shield = false
    f.recharge = h.shield.wait
    f.until.shield = t + h.shield.time
    f.raised = t
    b.news.push({ type: 'skill', who: f, skill: 'shield', at: f.pos.clone() })
  }
  if (f.blocking) {
    c.pace *= 0.5
    c.face = aimed
  }
  if (i.dodge && f.dodge <= 0 && (!d || (d.do !== 'leap' && d.do !== 'grapple')) && c.grounded) {
    const l = Math.hypot(i.x, i.z),
      x = l ? i.x / l : Math.sin(f.yaw),
      z = l ? i.z / l : Math.cos(f.yaw)
    f.deed = { do: 'dodge', t: 0, end: 0.34, dx: x, dz: z }
    f.dodge = 0.95
    i.dodge = false
    f.until.safe = Math.max(f.until.safe, t + 0.32) // whoever has just come back may be safe for longer
    c.launch(x * 12.5 * h.pace, 1.2, z * 12.5 * h.pace, 0.24)
    b.news.push({ type: 'dodge', who: f })
  }
  for (const n of [0, 1, 2] as const)
    if (i.skill[n] && (n === 2 ? f.charge >= 1 : f.wait[n] <= 0) && yields(f.deed)) useSkill(b, f, n, aimed)
  // A press a moment too early still counts, and one during a skill waits for the end of it.
  const busy = f.deed?.do === 'skill' || f.deed?.do === 'leap' || f.deed?.do === 'grapple'
  f.press = i.dodge || i.shield || i.skill.some(s => s) ? f.press + (busy ? 0 : dt) : 0
  if (f.press > 0.35) clearPresses(i)
  if (f.deed) carryOn(b, f, f.deed, dt * (f.deed.do === 'swing' ? quick : 1), aimed)
  if (!f.deed && !f.blocking) {
    if (h.id === 'ranger' && i.attack) {
      f.deed = { do: 'draw', t: 0, end: 1e9 }
      b.news.push({ type: 'draw', who: f })
    } else if (h.id === 'wizard' && i.attack) f.deed = { do: 'cast', t: 0, end: BOLT.every }
    else if (h.blows.length && (h.id === 'ranger' ? i.alt : i.attack || i.tap > 0)) startSwing(b, f, aimed)
  }
  c.pace *=
    f.deed?.do === 'swing'
      ? (f.deed.blow?.pace ?? 0.55)
      : f.deed?.do === 'draw'
        ? 0.6
        : f.deed?.do === 'cast'
          ? 0.72
          : 1
  if (f.deed || i.attack || i.alt) f.mind = Math.max(f.mind, f.player === null ? f.mind : 0)
  if (f.deed && f.deed.do !== 'dodge') c.face = f.deed.to ? facing(f.pos, f.deed.to) : aimed
  // With somebody picked out their eyes stay on them, going toward them or running away. A roll goes where it goes.
  else if (i.watch && !f.deed) c.face = aimed
}

/** Whether a skill may cut this short, as a dodge does. Swings follow each other without a gap, so waiting for one would take for ever. */
function yields(d: Deed | null) {
  return !d || d.do === 'draw' || d.do === 'cast' || (d.do === 'swing' && (d.n !== PLUNGE || !!d.struck))
}

function clearPresses(i: Intent) {
  i.dodge = i.shield = false
  i.skill = [false, false, false]
}

/** Whether a blow begun now would come down from the air. */
export function leaping(b: Battle, f: Fighter) {
  const c = f.body!
  if (!f.hero!.plunge || f.player === null) return false
  if (c.lead) return c.lead.leaping
  // In the air by a jump, not by a step down.
  if (c.grounded || c.swimming || c.flying) return false
  if (c.vel.y > 3) return true
  const y = groundAt(b, c.pos)
  return y !== null && c.pos.y - y > 0.35
}

function startSwing(b: Battle, f: Fighter, yaw: number) {
  if (leaping(b, f)) {
    const blow = f.hero!.plunge!
    f.deed = { do: 'swing', t: 0, end: blow.end, blow, n: PLUNGE }
    f.combo = 0
    f.intent.tap = 0
    return
  }
  const { blows } = f.hero!,
    last = blows[f.combo - 1],
    n = f.since < Math.max(0.55, last ? last.end - last.wind + 0.3 : 0) && f.combo < blows.length ? f.combo : 0,
    blow = blows[n]
  f.deed = { do: 'swing', t: 0, end: blow.end, blow, n }
  f.combo = n + 1
  f.intent.tap = 0
  // A step into it, if there is somebody just out of reach.
  if (f.body!.grounded && sweep(b, f, blow.reach + 1.7, 0.7, yaw).length && !sweep(b, f, 1.3, 0.7, yaw).length)
    f.body!.launch(-Math.sin(yaw) * 6.5, 0, -Math.cos(yaw) * 6.5, 0.12)
}

/** The next moment of whatever a hero is doing. */
function carryOn(b: Battle, f: Fighter, d: Deed, dt: number, aimed: number) {
  const i = f.intent,
    c = f.body!,
    hand = _hand.set(
      f.pos.x - Math.sin(aimed) * 0.5 + Math.cos(aimed) * 0.2,
      f.pos.y + 1.15,
      f.pos.z - Math.cos(aimed) * 0.5 - Math.sin(aimed) * 0.2,
    )
  if (d.caught && (d.caught -= dt) > 0) return
  d.t += dt
  if (d.do === 'swing' && !d.loud && d.t >= d.blow!.wind - 0.16) {
    d.loud = true
    b.news.push({ type: 'swing', who: f })
  }
  if (d.do === 'swing' && !d.struck && d.t >= d.blow!.wind) {
    d.struck = true
    f.since = 0
    if (d.n === PLUNGE && !c.grounded) c.launch(c.vel.x, -10, c.vel.z, 0.1) // down with the blade
    if (f.until.unseen > b.time && f.hero!.id !== 'rogue') f.until.unseen = 0
    for (const o of sweep(b, f, d.blow!.reach, d.blow!.arc, aimed))
      if (hurt(b, o, f, d.blow!.damage, { shove: d.blow!.shove, heavy: d.blow!.heavy })) d.caught = d.blow!.bite
  } else if (d.do === 'draw') {
    const hawk = b.on(f, 'hawk'),
      k = Math.min(1, (d.t / BOW.time) * (hawk ? 2.4 : 1))
    if (!i.attack) {
      f.deed = null
      if (k > 0.12) {
        shoot(
          b,
          f,
          'arrow',
          hand,
          i.aim,
          BOW.slow + (BOW.fast - BOW.slow) * k,
          BOW.least + (BOW.most - BOW.least) * k * k * (hawk ? 1.3 : 1),
          7,
          hawk,
        )
        b.news.push({ type: 'shoot', who: f })
        f.since = 0
      }
    }
    return
  } else if (d.do === 'cast' && !d.struck && d.t > 0.1) {
    d.struck = true
    shoot(b, f, 'bolt', hand, i.aim, BOLT.speed, BOLT.damage, 0)
    b.news.push({ type: 'shoot', who: f })
    f.since = 0
  } else if (d.do === 'leap') {
    if ((d.t > 0.25 && c.grounded) || d.t > 2) {
      f.deed = null
      addZone(b, 'slam', f, f.pos, CASTS.leap!.wide, 0.7)
      blast(b, f, f.pos, CASTS.leap!.wide, 48, 9, 6)
      if (!b.copied) b.news.push({ type: 'boom', at: f.pos.clone(), r: CASTS.leap!.wide })
    }
    return
  } else if (d.do === 'grapple') {
    const to = d.to!,
      x = to.x - c.pos.x,
      y = to.y + 0.4 - c.pos.y,
      z = to.z - c.pos.z,
      l = Math.hypot(x, y, z)
    if (l < 1.3 || d.t > 1.7 || (d.t > 0.3 && c.vel.length() < 3)) {
      f.deed = null
      if (stab(b, f)) c.launch(0, 2.5, 0, 0.1)
      else c.launch((x / (l || 1)) * 4, 5.5, (z / (l || 1)) * 4, 0.2)
    } else c.launch((x / l) * 23, (y / l) * 23, (z / l) * 23, 0.05)
    return
  }
  if (d.t >= d.end) f.deed = null
}

/** A rogue arrives knife first. */
function stab(b: Battle, f: Fighter) {
  if (f.hero!.id !== 'rogue') return false
  const o = [...b.against(f)]
    .filter(o => !o.thing && flat(o.pos, f.pos) - o.radius < STAB.reach && Math.abs(o.pos.y - f.pos.y) < o.tall + 1)
    .sort((p, q) => flat(p.pos, f.pos) - flat(q.pos, f.pos))[0]
  return !!o && hurt(b, o, f, STAB.damage, { shove: 2 }) > 0
}

/** Uses a skill, if it can be used here. */
function useSkill(b: Battle, f: Fighter, n: 0 | 1 | 2, yaw: number) {
  f.intent.skill[n] = false
  if (b.contest?.bars(f, f.hero!.skills[n].id)) return
  const skill = f.hero!.skills[n],
    t = b.time,
    aim = f.intent.aim,
    { reach: most, wide } = castOf(skill) ?? { reach: 0, wide: 0 },
    spot = () => {
      const p = aim.clone(),
        d = flat(p, f.pos)
      if (d > most) p.lerpVectors(f.pos, aim, most / d)
      p.y = Math.min(p.y, f.pos.y + 6)
      const y = groundAt(b, p)
      if (y !== null && p.y - y < 3) p.y = y
      return p
    }
  let at = f.pos.clone()
  f.deed = { do: 'skill', t: 0, end: skill.id === 'volley' ? 0.6 : 0.4, n }
  if (skill.id === 'vanish') {
    f.until.unseen = t + 6
    // Whatever was already on its way down misses.
    f.until.safe = Math.max(f.until.safe, t + 0.5)
    f.deed = null
    for (const o of b.foes) if (o.target === f) o.mind = 0
  }
  if (skill.id === 'grapple') {
    at = aim.clone()
    const d = aim.distanceTo(f.pos)
    if (d > most) {
      if (f.hero!.id !== 'rogue') {
        f.deed = null
        return
      }
      // As far that way as the rope goes, and down to the ground there.
      at.lerpVectors(f.pos, aim, (most * 0.95) / d)
      at.y = groundAt(b, at) ?? at.y
    }
    if (f.hero!.id === 'rogue') f.until.safe = Math.max(f.until.safe, t + Math.min(1.5, d / 23 + 0.35))
    f.deed = { do: 'grapple', t: 0, end: 2, to: at }
  }
  if (skill.id === 'smoke') {
    at = spot()
    addZone(b, 'smoke', f, at, wide, 8)
  }
  if (skill.id === 'taunt') {
    f.until.cry = t + 6
    for (const o of b.against(f))
      if (o.foe && flat(o.pos, f.pos) < 15) {
        o.target = f
        o.mind = 6
      }
  }
  if (skill.id === 'leap') {
    at = spot()
    const d = flat(at, f.pos),
      v = d / 0.92
    f.deed = { do: 'leap', t: 0, end: 3, to: at }
    f.until.safe = Math.max(f.until.safe, t + 0.35)
    f.body!.launch(-Math.sin(yaw) * v, 8 + Math.max(0, at.y - f.pos.y) * 1.6, -Math.cos(yaw) * v, 1.1)
  }
  if (skill.id === 'rage') f.until.rage = t + 10
  if (skill.id === 'volley') {
    at = spot()
    addZone(b, 'volley', f, at, wide, 2.2).next = t + 0.45
  }
  if (skill.id === 'snare') {
    at = spot()
    addZone(b, 'snare', f, at, wide, 30)
  }
  if (skill.id === 'hawkeye') f.until.hawk = t + 9
  if (skill.id === 'wave') {
    addZone(b, 'wave', f, at, 7.5, 0.6)
    blast(b, f, at, 7.5, 24, 15, 5)
  }
  if (skill.id === 'dome') addZone(b, 'dome', f, at, 5.4, 8)
  if (skill.id === 'meteor') {
    at = spot()
    addZone(b, 'meteor', f, at, wide, 1.25)
  }
  if (n === 2) f.charge = 0
  else f.wait[n] = skill.wait
  b.news.push({ type: 'skill', who: f, skill: skill.id, at })
}

/** Whoever is down close enough for this hero to help, the furthest along first. */
export function nearestFallen(b: Battle, f: Fighter): Fighter | null {
  return (
    b.heroes
      .filter(o => o !== f && o.side === f.side && o.down && o.pos.distanceTo(f.pos) < HELP.reach)
      .sort((p, q) => q.help - p.help || p.pos.distanceTo(f.pos) - q.pos.distanceTo(f.pos))[0] ?? null
  )
}

/** Somebody down is helped up by a friend who stays beside them. */
function helpUp(b: Battle, f: Fighter, dt: number) {
  const friend = b.heroes.find(
    o => o !== f && o.side === f.side && b.alive(o) && o.intent.help && o.pos.distanceTo(f.pos) < HELP.reach,
  )
  f.help = Math.max(0, f.help + (friend ? dt / HELP.time : -dt * 0.5))
  if (f.help < 1) return
  f.down = false
  f.help = 0
  f.health = f.max * 0.45
  f.back = 0
  f.until.safe = b.time + 1.5
  friend!.saved++
  b.news.push({ type: 'rise', who: f })
}
