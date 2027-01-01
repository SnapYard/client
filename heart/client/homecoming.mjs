import { portrait } from './yard-photo.mjs'
import { Animal } from './animal.mjs'
import { Companion } from '../sim/homeward.mjs'
export { returning } from './yard-keeper.mjs'
import { Freewheel } from './yard-wheel.mjs'
import { animate, sunlight } from './yard-show.mjs'
import { packPet } from '../sim/visitor.mjs'
let changes = 0
export class Reunion {
  constructor(g, inventory, choice) {
    const identity = inventory.who,
      design = inventory.forms[choice].design
    const p = (this.pet = new Companion(g.r, g.physics, identity, design, g.water, g.collider, g.chirp))
    // Follow the actual silhouette. A low, wide flyer can have the same
    // eye height as a compact walker. Measure its turning circle just once.
    this.needsSpace = false
    this.extent = Math.max(
      p.self.a.height * 0.63,
      ...design.cells.map(b => design.unit * (Math.hypot(b.x, b.z) + 0.5 + (b.kind === 'wing' ? b.n : 0))),
    )
    this.log = inventory.log
    this.inventory = inventory
    p.shelterPart = g.shelterPart
    p.figures = g.figures
    p.useStuds(g.studs)
    p.shore = g.shore
    const l = p.life
    l.moments.recent = inventory.recent || []
    if (this.log) {
      p.homecoming = this.log.again
      this.log.again = false
      p.onBed = spot => this.log.mark(spot)
      l.shelter.site = this.log.bed
      if (this.log.stay) l.homebody.settle(this.log.bed, (Date.now() - this.log.stay) / 1000)
      p.onLeave = () => this.log.settle(0)
    }
    this.mainland = g.mainland
    this.draw = sunlight(new Animal(g.scene, { who: identity, id: 0, design, inStep: identity.inStep }))
    this.draw.group.visible = false
    this.draw.shade.mesh.visible = false
    this.wheel = new Freewheel(g.scene)
    this.serial = ++changes
    this.posted = 0
    this.received = 0
    this.slot = p.saddle.slot()
  }
  owns(c) {
    const body = c.parent()
    return !!body && (body.handle === this.pet.self.rb.handle || body.handle === this.pet.life.fetch.body?.handle)
  }
  get reach() {
    return this.draw.group.visible ? this.draw.reach : undefined
  }
  get position() {
    return this.pet.self.rb.translation()
  }
  get door() {
    return this.pet.life.shelter.site?.door
  }
  get target() {
    const f = this.pet.life.fetch
    return !f.held && f.active && f.valid() ? f.position : undefined
  }
  get mass() {
    return this.pet.self.baseMass
  }
  get waiting() {
    return this.pet.wait
  }
  get stowed() {
    return this.pet.stowed
  }
  get flies() {
    return !!this.slot.flies
  }
  get riding() {
    return this.pet.saddle.active
  }
  /** The space this body takes up in a den: how high, and how far to either side. */
  get room() {
    const { clearance: height, radius } = this.pet.life.shelter
    return { height, radius }
  }
  /** Whether Pip lives at home, and does not come along. */
  get settled() {
    return this.pet.life.homebody.active
  }
  /** Whether there is a home to stay at. It has to be on the main island: Pip crosses no water to get there. */
  get canSettle() {
    const site = this.pet.life.shelter.site
    return !!site && !this.riding && !this.settled && this.mainland(site)
  }
  settle() {
    const l = this.pet.life,
      { site } = l.shelter
    if (!this.canSettle) return l.shelter.issue(() => null)
    // From further off there is nothing to look at yet. Pip sees on arriving.
    const near = Math.hypot(this.position.x - site.x, this.position.z - site.z) < 17 && !this.stowed
    const look = s => s.read(site)
    if (near && !look(l.shelter)) return l.shelter.issue(look)
    const why = this.log.settle(Date.now())
    if (why) return why
    l.wake()
    l.fetch.release(true)
    this.pet.wait = false
    l.homebody.settle(site)
    return ''
  }
  get home() {
    return this.pet.saddle.start
  }
  get height() {
    return this.pet.self.a.height - this.pet.self.a.stance
  }
  get status() {
    const p = this.pet,
      l = p.life
    return {
      mood: l.mood,
      age: l.age,
      message: l.message,
      activity: l.activity,
      yielding: !!p.yielding,
      route: p.route.state,
      wet: p.wet > 0,
      nap: l.napping,
      at: l.homebody.state,
      lack: l.homebody.issue,
      bed: !!l.shelter.check(this.position),
      tire: l.fetch.active,
      airborne: p.saddle.airborne,
      landing: p.saddle.landing,
      riding: this.riding,
      returns: this.log?.catches ?? l.fetch.returns,
      knowsBed: !!l.shelter.site,
      canRide: !this.slot.issue,
      flies: !!this.slot.flies,
      advice: this.slot.advice || this.slot.issue,
    }
  }
  get moments() {
    return this.pet.life.moments
  }
  get roaming() {
    return this.pet.life.roam.active
  }
  roam() {
    this.pet.life.homebody.leave()
    this.pet.life.roam.start()
  }
  putAway(away) {
    if (this.riding) return 'Hop off first.'
    const why = this.log.putAway(away)
    if (why) return why
    this.posted = 0
    if (away) this.pet.life.homebody.leave()
    if (away) this.pet.stow()
    else this.pet.ticks = 0
    return ''
  }
  teach(moment, goal) {
    const l = this.pet.life
    if (!l.moments.recent.some(o => o.site === moment?.site) || this.riding)
      return 'Try that again when we’re together.'
    const learned = this.inventory.learn(moment, goal)
    if (typeof learned !== 'string') {
      l.react('proud', '', true)
      if (l.roam.active) {
        l.roam.target = null
        l.roam.rest = 0
      }
    }
    return learned
  }
  noticeBlock(at, existing) {
    if (!this.riding && !this.stowed && !this.waiting) this.pet.life.company.seenBlock(at, existing)
  }
  watch(move, t, beat, building) {
    this.pet.life.company.see(move, t, beat, building)
  }
  stay() {
    this.pet.life.stay()
  }
  call(at, yaw) {
    const p = this.pet
    p.life.homebody.leave()
    if (p.stowed || Math.hypot(this.position.x - at.x, this.position.z - at.z) > 22) {
      p.life.fetch.release(true)
      p.appear(at, yaw)
    } else p.whistle()
  }
  pat(at) {
    if (
      Math.hypot(this.position.x - at.x, this.position.z - at.z) > 3.42 ||
      !this.pet.life.clear(this.position, { ...at, y: at.y + 0.82 })
    )
      return 'Call me closer first.'
    this.pet.life.pet()
    this.log?.add('pats')
    return ''
  }
  // Verify the actual empty space after the world has attached the
  // colliders. A large custom body keeps its previous bed if it won't fit,
  // and the answer says why.
  moveIn(at) {
    const life = this.pet.life
    const site = life.shelter.read(at)
    if (!site) return life.shelter.issue(s => s.read(at))
    this.log?.mark(site)
    life.shelter.site = site
    life.homebody.move(site)
    this.stayAshore()
    if (!this.stowed && !this.riding && !this.log?.away) life.bed(site, site.door)
    return ''
  }
  bed(at, yaw, mark) {
    const why = this.pet.life.bed(at, yaw, mark)
    this.stayAshore()
    return why
  }
  // A new home somewhere else is one to come along from.
  stayAshore() {
    const { homebody } = this.pet.life
    if (homebody.active && !this.mainland(homebody.at)) homebody.leave()
  }
  throw(at, yaw, pitch, spare) {
    const { homebody } = this.pet.life
    if (this.settled && (this.stowed || !homebody.reaches(at)))
      return this.inventory.who.name + ' is at home, too far away to play.'
    return this.pet.life.throw(at, yaw, pitch, spare)
  }
  mount(at) {
    const why = this.pet.saddle.board(at)
    if (!why) this.pet.life.homebody.leave()
    return why
  }
  leave(force) {
    return this.pet.saddle.leave(force)
  }
  post(full) {
    return packPet(this.pet, this.serial, full || this.posted++ % 60 === 0)
  }
  step(p, yaw, moving, aboard, visitors, input) {
    if (this.log?.away || (aboard && !this.riding && !this.settled)) {
      this.needsSpace = false
      return this.pet.stow()
    }
    const mounted = this.pet.step(p, yaw, moving, visitors, input)
    // Keep the Heart within reach if the current body cannot spawn here.
    // The owner may want to swap to a smaller one without leaving the room.
    this.needsSpace = this.pet.stowed && !this.settled
    const fetched = this.pet.life.fetch.returns
    if (fetched > this.received) {
      this.log?.add('catches', fetched - this.received)
      this.received = fetched
    }
    return mounted
  }
  paint(t, player, camera, watching) {
    const show = !this.pet.stowed,
      f = this.pet.life.fetch
    this.draw.group.visible = show
    if (!show) this.draw.shade.mesh.visible = false
    this.wheel.sync(!show || f.external || !f.valid() ? null : { p: f.position, q: f.body.rotation() })
    if (!show) {
      if (this.draw.love) this.draw.love.visible = false
      return
    }
    animate(this.draw, this.pet.sample(), t, player, camera, this.pet.cheer, this.riding || watching)
  }
  dispose() {
    this.inventory.recent = this.moments.recent.map(m => ({ ...m, when: -10 }))
    this.draw.dispose()
    this.wheel.dispose()
    this.pet.dispose()
  }
}

// Pocket-sized sketches of the player's own silhouettes on the travel card.
export function stamp(book, index, stage) {
  return sketch(book.forms[index].design, stage, book.who)
}
export function sketch(design, stage, who) {
  const { cells } = design
  const canvas = document.createElement('canvas')
  canvas.width = 224
  canvas.height = 146
  const g = canvas.getContext('2d')
  const colors = {
    heart: ['#ff9090', '#db3046', '#fc4e65'],
    brick: ['#fffdf4', '#88a8ac', '#dbecdf'],
    leg: ['#7bebd4', '#15495f', '#198589'],
    wing: ['#caffe9', '#176778', '#27acb8'],
    eye: ['#ffffff', '#255b72', '#45b9ce'],
    jaw: ['#ffde65', '#db6129', '#ffa325'],
    ballast: ['#64809a', '#183654', '#2c5371'],
    coil: ['#ffef89', '#c16934', '#ffb530'],
    seat: ['#a1b2cd', '#2c3b4f', '#4d5c83'],
  }
  const boxes = []
  function put(b, x = b.x, y = b.y, z = b.z, h = 1, k = b.kind) {
    boxes.push({ x, y, z, h, k, r: b.r })
  }
  for (const b of cells) {
    put(b)
    if (b.kind === 'leg') put(b, b.x, b.y - b.n * 0.5, b.z, b.n, 'leg')
    if (b.kind === 'wing') {
      const t = ((b.r || 0) * Math.PI) / 2
      for (let k = 1; k <= Math.ceil(b.n); k++)
        put(
          b,
          b.x + Math.sign(b.x || 1) * k * Math.cos(t),
          b.y + 0.23 * k,
          b.z + Math.sign(b.x || 1) * k * Math.sin(t),
          0.48,
          k === Math.ceil(b.n) ? 'coil' : 'wing',
        )
    }
  }
  boxes.sort((a, b) => b.x - a.x + (b.z - a.z) * 0.78 - (b.y - a.y) * 0.5)
  const X = (x, z) => 0.69 * x - 0.782 * z,
    Y = (x, y, z) => -0.27 * x - y - 0.24 * z
  const xs = boxes.map(b => X(b.x, b.z)),
    ys = boxes.flatMap(b => [-b.h / 2, b.h / 2].map(h => Y(b.x, b.y + h, b.z)))
  const w = Math.max(...xs) - Math.min(...xs),
    h = Math.max(...ys) - Math.min(...ys)
  const s = Math.min(202 / (w + 1.7), 111 / (h + 0.77))
  g.translate(112, 76)
  g.scale(s, s)
  g.translate(-Math.min(...xs) - w / 2, -Math.min(...ys) - h / 2)
  for (const b of boxes) {
    const r = 0.49
    const dot = (x, y, z) => [X(b.x + x, b.z + z), Y(b.x + x, b.y + y, b.z + z)]
    const a = dot(-r, b.h / 2, -r),
      c = dot(r, b.h / 2, -r),
      d = dot(-r, b.h / 2, r),
      e = dot(r, b.h / 2, r),
      f = dot(-r, -b.h / 2, -r)
    function face(color, ...points) {
      g.beginPath()
      for (const p of points) g.lineTo(...p)
      g.closePath()
      g.fillStyle = color
      g.fill()
      g.lineWidth = 0.023
      g.strokeStyle = '#1c4b6166'
      g.stroke()
    }
    const [top, left, right] = colors[b.k] || colors.brick
    face(left, a, d, dot(-r, -b.h / 2, r), f)
    face(right, a, c, dot(r, -b.h / 2, -r), f)
    face(top, a, c, e, d)
    if (b.k === 'eye') {
      for (const [q, col, dx] of [
        [0.23, '#073e54', 0],
        [0.096, '#fcffff', 0.077],
      ]) {
        g.beginPath()
        g.arc(...dot(dx, dx, -r), q, 0, 2 * Math.PI)
        g.fillStyle = col
        g.fill()
      }
    }
  }
  if (stage && who) portrait(canvas, design, stage, who)
  return canvas
}
