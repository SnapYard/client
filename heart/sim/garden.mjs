// An outdoor test of one Heart in a scene with several real temptations.
// Only the body and the winning preference pick the destination. The motor
// gets a position and the same local clearance readings as it does on a job.
import { distill, gardenChoice } from './interests.mjs'
import { clamp, len, xyz } from './parts.mjs'
import { staticWorld, dt } from './course.mjs'
import { Key } from './key.mjs'
import { jawIssue, sightIssue, sees } from './fit.mjs'
import { mind, decide, face, idle, aimMouth } from './instinct.mjs'
import { influence, stamp } from './recollection.mjs'

const distance = (p, q) => len(q.x - p.x, q.z - p.z)
export const palm = xyz(6.3, 0, -6.85)
export const pearl = xyz(-6.3, 0.123, -6.85)
export const gardenHome = id => {
  const x = [0, -4.2, 4.2, 8.4][id]
  return { body: xyz(x, 0.016, 6.92), player: xyz(x - 0.85, 0, 8.94) }
}
export function scenery() {
  const b = [{ x: 0, y: -0.35, z: 0, w: 25, h: 0.7, d: 25, type: 'meadow' }]
  for (const side of [-1, 1]) {
    b.push({ x: 12.2 * side, y: 0.66, z: 0, w: 0.64, h: 1.32, d: 25, type: 'fence' })
    b.push({ x: 0, y: 0.66, z: 12.2 * side, w: 23.8, h: 1.32, d: 0.64, type: 'fence' })
  }
  b.push({ x: palm.x, y: 0.49, z: palm.z, w: 1.36, h: 0.98, d: 1.26, type: 'friend' })
  return b
}
const rail = { center: 0, span: 4.26, rate: 0.77 }
export function rover(t) {
  const at = s => rail.center + Math.sin(s * rail.rate) * rail.span
  const x = at(t)
  return { x, y: 0.44, z: 0, w: 1.23, h: 0.88, d: 1.14, vx: at(t + 0.27) - x, vz: 0, rail }
}
// No waypoints in the garden. These are physical, editable barriers,
// represented identically in the renderer, collision world and range scans.
export const pots = [
  [
    [-2, 2],
    [2, 2],
    [0, -2],
    [-6, -4],
    [6, -4],
  ],
  [
    [-4, 4],
    [2, 4],
    [4, 4],
    [-2, 2],
    [6, 2],
    [-6, -2],
    [2, -2],
    [-4, -4],
    [4, -4],
  ],
  [
    [0, 4],
    [-4, 2],
    [4, 2],
    [-2, -2],
    [0, -2],
    [2, -2],
    [-8, -4],
    [8, -4],
  ],
  [
    [0, 2],
    [-2, 2],
    [2, 2],
    [-4, 2],
    [4, 2],
    [-6, -2],
    [6, -2],
    [0, -4],
  ],
  [],
]
const site = ([x, z]) => ({ x, y: 0.62, z, w: 1.93, h: 1.24, d: 1.93, type: 'planter' })
export const planters = map => map.map(site)
export function plot(world, info) {
  const { R } = world
  const course = staticWorld(R, world.world, 'garden', false, scenery())
  const start = rover(0)
  const engine = world.world.createRigidBody(
    R.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, start.y, start.z),
  )
  course.cart = world.world.createCollider(
    R.ColliderDesc.cuboid(start.w / 2, start.h / 2, start.d / 2).setFriction(0.12),
    engine,
  )
  const moving = { ...start }
  const obstacles = new Map()
  course.visitors = [moving]
  course.replant = () => {
    const live = new Set(info.beds.map(a => a.join('/')))
    for (const [id, collider] of obstacles)
      if (!live.has(id)) {
        world.world.removeCollider(collider, true)
        obstacles.delete(id)
      }
    for (const pt of info.beds) {
      const id = pt.join('/'),
        b = site(pt)
      if (!obstacles.has(id))
        obstacles.set(
          id,
          world.world.createCollider(
            R.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2)
              .setTranslation(b.x, b.y, b.z)
              .setFriction(0.61),
            course.base,
          ),
        )
    }
    course.boxes = [...scenery(), ...planters(info.beds)]
    world.scans = null
    for (const m of world.members.values()) if (m.brain) m.brain.nav = null
  }
  course.replant()
  course.sync = t => {
    Object.assign(moving, rover(t))
    engine.setNextKinematicTranslation(xyz(moving.x, moving.y, moving.z))
    if (world.key.delivered && t - world.gardenWin > 3.2) world.key.reset()
  }
  world.key = new Key(R, world.world, world, {
    origin: pearl,
    radius: 0.096,
    homeMark: { x: 0, z: 0, r: 1.3 },
  })
  return course
}
export function arrange(w, id, op) {
  if (id !== 0) return 'Only the host can rearrange this yard.'
  const g = w.garden
  if (!g) return 'Visit the Play Yard first.'
  if (op.type === 'shuffle') {
    g.layout = (g.layout + 1) % pots.length
    g.beds = pots[g.layout].map(p => p.slice())
    for (const m of w.members.values()) {
      w.recover(m)
      mind(m, 'roam')
    }
    w.key.reset()
  } else {
    if (![op.x, op.z].every(Number.isFinite)) return 'Point to a square on the grass.'
    const x = 2 * Math.round(op.x / 2),
      z = 2 * Math.round(op.z / 2)
    if (
      Math.abs(x) > 10 ||
      Math.abs(z) > 10 ||
      z >= 6 ||
      (z === 0 && Math.abs(x) <= 6) ||
      (Math.abs(Math.abs(x) - 6) <= 1 && Math.abs(z + 7) <= 2)
    )
      return 'Keep the homes, prizes and cart track clear.'
    const index = g.beds.findIndex(p => p[0] === x && p[1] === z)
    if (index >= 0) g.beds.splice(index, 1)
    else {
      if (g.beds.length >= 20) return 'The yard holds 20 planters. Tap one to lift it.'
      for (const m of w.members.values()) {
        for (const [p, r] of [
          [m.walker.body.translation(), 0.48],
          [m.pet.rb.translation(), Math.max(m.pet.a.width, m.pet.a.length) * 0.62],
        ]) {
          if (Math.abs(p.x - x) < 1.05 + r && Math.abs(p.z - z) < 1.05 + r) return 'That square is occupied.'
        }
      }
      if (distance(w.key.body.translation(), { x, z }) < 1.58) return 'Leave room for the ball.'
      g.beds.push([x, z])
    }
  }
  w.course.replant()
  w.revision++
  return ''
}
function talk(w, m, icon, line, tag = '', life = 2.48) {
  const yard = m.brain.yard,
    mask = yard.scene,
    profile = w.profiles.get(m.id)
  const link = influence(m.personality, profile.story, 'meadow', mask)
  m.idea = {
    at: w.t,
    until: w.t + life,
    site: 'meadow',
    mask,
    line,
    icon,
    link,
    note: tag,
    rev: m.personality.rev,
  }
}
function pause(w, m, why, icon) {
  m.brain.phase = why
  m.brain.yard.beat = 'rest'
  m.brain.yard.end = w.t + 3.8
  m.reward = w.t
  w.tell(icon === 'keeper' ? 'keeper' : 'voice', m.id)
  if (icon) talk(w, m, icon, why)
  return idle(m.pet, palm)
}
function issue(w, m, reason) {
  w.clearLoad(m)
  mind(m, 'wait')
  m.brain.reason = reason
  m.pet.awake = 1.2
  w.tell('puzzled', m.id, reason)
  return idle(m.pet, m.walker.body.translation())
}
const gearAt = (w, p) => distance(rover(w.t), p) < 2.45
function notice(w, m, p, owner) {
  const pet = m.pet
  const prize = w.key.holder === null && !w.key.delivered && sees(pet, xyz(pearl.x, 1.34, pearl.z))
  const friend = sees(pet, xyz(palm.x, 1.68, palm.z))
  const v = m.walker.body.linvel()
  return distill({
    prize,
    friend,
    gear: gearAt(w, p),
    near: distance(p, owner) < 3.12,
    moving: len(v.x, v.z) > 0.48,
    scared: m.startledUntil > w.t,
  })
}
export function gardenStep(w, m) {
  const { pet, brain: b } = m
  if (b.mode !== 'roam' || pet.sleep || pet.support?.unstable) return decide(w, m)
  const p = pet.rb.translation(),
    owner = m.walker.body.translation()
  b.age += dt
  if (!pet.a.legs.length || sightIssue(pet.a)) {
    b.phase = 'Listening'
    if (b.age > 1.5) return issue(w, m, sightIssue(pet.a) || 'A leg joint gives it a way to move.')
    return idle(pet, owner)
  }
  let yard = b.yard
  if (!yard) {
    b.phase = 'Looking around'
    const survey = idle(pet, xyz(0, 0, -6.85))
    if (b.age < 0.82) return survey
    const scene = notice(w, m, p, owner)
    const { path, mood } = gardenChoice(m.personality, scene)
    yard = b.yard = { scene, path, beat: 'seek', start: w.t, rev: m.personality.rev }
    b.approach = mood
    pet.pickHeading = null
    const greeted = w.profiles.get(m.id).story.events.includes('yardPal')
    const [icon, line] =
      path === 'pal'
        ? ['keeper', greeted ? 'Hello again!' : 'A friend! I’ll say hi.']
        : path === 'ball'
          ? ['ball', 'Can I bring that back?']
          : path === 'stay'
            ? ['home', 'I like it here with you.']
            : ['eye', 'What’s over there?']
    const link = influence(m.personality, w.profiles.get(m.id).story, 'meadow', scene)
    talk(w, m, icon, line, path === 'pal' && greeted ? 'I remember' : link?.tag)
  }
  const { path, beat } = yard
  const elapsed = w.t - yard.start
  const speed = clamp(b.approach.tempo * 0.89, 0.43, 1)
  if (beat === 'rest') {
    if (w.t > yard.end) {
      if (path === 'pal' || path === 'explore') {
        yard.beat = 'return'
        b.nav = null
      } else mind(m, 'stay')
    }
    return idle(pet, path === 'pal' ? palm : owner)
  }
  if (path === 'stay') {
    b.phase = 'Keeping you company'
    return face(pet, owner, 1.12 * b.approach.distance, speed)
  }
  const cross = b.nav?.crossing
  if (cross?.wait != null && !cross.commit) {
    yard.advancedAt = w.t
    if (!cross.noticed && w.t - cross.wait > 0.2) {
      cross.noticed = true
      talk(w, m, 'cart', 'I’ll let it pass.', 'Watching the cart', 1.52)
    }
  } else if (cross?.commit && m.idea?.icon === 'cart') {
    m.idea.until = Math.min(m.idea.until, w.t + 0.26)
  }
  if (beat !== 'rest') {
    if (!yard.check || distance(yard.check, p) > 0.24) {
      yard.check = { x: p.x, z: p.z }
      yard.advancedAt = w.t
    }
    if (w.t - yard.advancedAt > 5.6 || elapsed > 75 || b.nav?.misses > 8) {
      if (w.key.holder === m.id) w.clearLoad(m)
      mind(m, 'wait')
      m.brain.reason = 'I can’t find a clear path. Move a planter or try a narrower body.'
      return idle(pet, owner)
    }
  }
  if (beat === 'return') {
    b.phase = 'Running back'
    if (distance(p, owner) < 1.63) {
      mind(m, 'stay')
      return idle(pet, owner)
    }
    return face(pet, owner, 1.35, speed)
  }
  if (elapsed < 0.56) {
    b.phase = 'Choosing'
    return idle(pet, path === 'pal' ? palm : path === 'stay' ? owner : pearl)
  }
  if (beat === 'seek' && path === 'ball' && (w.key.holder != null || w.key.delivered)) {
    b.phase = 'Watching a friend'
    if (!yard.waitAt) {
      yard.waitAt = w.t
      talk(w, m, 'ball', 'Your turn. I can wait!')
    }
    if (w.t - yard.waitAt > 2.5) mind(m, 'stay')
    return idle(pet, w.key.body.translation())
  }
  if (beat === 'carry') {
    b.phase = 'Bringing the ball back'
    if (distance(p, owner) < 1.32 + pet.a.length * 0.39) {
      w.key.home = { x: owner.x, z: owner.z, r: 1.02 + pet.a.length * 0.48 }
      if (distance(w.key.body.translation(), owner) <= w.key.home.r) {
        const drop = w.key.body.translation()
        w.key.home = { x: drop.x, z: drop.z, r: 0.25 }
        w.key.drop(m)
        w.gardenWin = w.t
        stamp(w, m, 'yardBall')
        return pause(w, m, 'I brought it back!', 'ball')
      }
    }
    return face(pet, owner, 0.75, speed)
  }
  if (path === 'pal') {
    b.phase = 'Going to say hello'
    const reach = 1.23 + 0.39 * pet.a.length
    if (distance(p, palm) < reach + 0.36) {
      stamp(w, m, 'yardPal')
      w.hello = w.t
      return pause(w, m, 'Hi, friend!', 'keeper')
    }
    const stop = xyz(palm.x, 0, palm.z + reach)
    return face(pet, stop, 0.08, speed)
  }
  if (path === 'explore') {
    b.phase = 'Exploring'
    const target = xyz(8 * Math.sin(m.id + 1.2), 0, -3)
    if (distance(p, target) < 0.92) return pause(w, m, 'A new spot!', 'eye')
    return face(pet, target, 0.33, speed)
  }
  b.phase = 'Chasing the ball'
  const goal = w.key.body.translation()
  if (distance(p, goal) < 0.3 + pet.a.length * 0.83) {
    const issueText = jawIssue(pet.design, w.key.radius)
    if (issueText) return issue(w, m, issueText)
    yard.near ??= w.t
    if (!w.key.bite(m)) {
      yard.beat = 'carry'
      b.nav = null
      talk(w, m, 'ball', 'Got it!')
      return idle(pet, owner)
    }
    if (w.t - yard.near > 2.7) return issue(w, m, 'My jaw can’t reach that low. Put it closer to the ground.')
  }
  return aimMouth(pet, goal)
}
