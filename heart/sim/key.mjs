import { biteReach, jawIssue, keyRadius } from './fit.mjs'
import { xyz, len, gripOffset } from './parts.mjs'
import { socket } from './creature.mjs'
import { home, keyOrigin } from './course.mjs'

export class Key {
  constructor(
    R,
    world,
    scene,
    { origin = keyOrigin, radius = keyRadius, mass = 0.21, load = 0.06, homeMark = home } = {},
  ) {
    this.R = R
    this.world = world
    this.scene = scene
    this.holder = null
    this.delivered = false
    this.grip = null
    this.origin = origin
    this.radius = radius
    this.load = load
    this.home = homeMark
    this.body = world.createRigidBody(
      R.RigidBodyDesc.dynamic().setTranslation(origin.x, origin.y, origin.z).setCcdEnabled(true).lockRotations(),
    )
    // Only the floor and scenery push the loose key. It cannot be kicked away by
    // another player. The host alone grants the single jaw constraint.
    world.createCollider(
      R.ColliderDesc.ball(radius).setFriction(0.85).setMass(mass).setCollisionGroups(0x00040001),
      this.body,
    )
  }
  setHolder(id) {
    if (this.grip) {
      this.world.removeCollider(this.grip, true)
      this.grip = null
    }
    this.holder = id
    const { body, R } = this
    body.setBodyType(id === null ? R.RigidBodyType.Dynamic : R.RigidBodyType.KinematicPositionBased, true)
    body.setLinvel(xyz(0, 0, 0), true)
  }
  reset() {
    this.setHolder(null)
    this.delivered = false
    this.body.setTranslation(this.origin, true)
  }
  drop(m, allowScore = true) {
    const home = this.home
    if (this.holder !== m.id) return false
    const p = this.body.translation()
    this.setHolder(null)
    if (allowScore && len(p.x - home.x, p.z - home.z) < home.r) {
      this.delivered = true
      this.body.setTranslation(xyz(home.x, (home.y || 0) + this.radius + 0.008, home.z), true)
      this.scene.tell('delivered', m.id)
    }
    return true
  }
  bite(m) {
    const { rb, a } = m.pet
    if (!a.jaw) return 'Add a Jaw on the jack first.'
    m.pet.bite = 0.245
    if (this.drop(m)) return ''
    if (this.delivered) return 'Key returned. Reset to try again.'
    if (this.holder !== null) return 'Another companion is carrying the key.'
    const b = this.body.translation(),
      q = rb.rotation(),
      p = rb.translation()
    const tip = socket(p, q, a)
    const jam = jawIssue(m.pet.design, this.radius)
    if (jam) return jam
    if (
      this.scene.room === 'complex'
        ? Math.hypot(tip.x - b.x, tip.y - b.y, tip.z - b.z) > biteReach(a, this.radius)
        : len(tip.x - b.x, tip.z - b.z) > this.radius + 0.269 || Math.abs(tip.y - b.y) > 0.29
    )
      return 'Move your mouth closer to the key.'
    if (this.blocked(p, b) || this.blocked(tip, b)) return 'Something is between you and the key.'
    this.setHolder(m.id)
    // While gripped, the key is one extra solid collider on the welded animal.
    // A tooth can push its carrier aside, never steal the key through a wall.
    const { jaw, u } = a
    const grip = gripOffset(jaw, this.radius / u)
    this.grip = this.world.createCollider(
      this.R.ColliderDesc.ball(this.radius)
        .setTranslation(grip.x * u, grip.y * u, grip.z * u)
        .setMass(this.load)
        .setCollisionGroups(0x00020001)
        .setFriction(0.09),
      rb,
    )
    this.body.setTranslation(this.link(m), true)
    this.scene.tell('grab', m.id)
    return ''
  }
  blocked(a, b) {
    const d = xyz(b.x - a.x, b.y - a.y, b.z - a.z),
      dist = Math.hypot(d.x, d.y, d.z)
    if (dist < 0.001) return false
    const ray = new this.R.Ray(a, xyz(d.x / dist, d.y / dist, d.z / dist))
    return !!this.world.castRay(
      ray,
      dist,
      true,
      this.R.QueryFilterFlags.EXCLUDE_DYNAMIC,
      undefined,
      undefined,
      this.body,
    )
  }
  link(m) {
    const { rb, a } = m.pet,
      p = socket(rb.translation(), rb.rotation(), a, true, this.radius)
    p.y = Math.max(this.radius + 0.012, p.y)
    return p
  }
  follow() {
    if (this.holder === null) {
      const p = this.body.translation()
      if (p.y < this.origin.y - 1 || (!this.scene.expedition && (Math.abs(p.x) > 2.34 || Math.abs(p.z) > 6.25)))
        this.reset()
      return
    }
    const m = this.scene.members.get(this.holder)
    if (!m) {
      this.reset()
      return
    }
    const p = this.link(m)
    this.body.setNextKinematicTranslation(p)
  }
  sample() {
    return { p: { ...this.body.translation() }, holder: this.holder, delivered: this.delivered }
  }
}
