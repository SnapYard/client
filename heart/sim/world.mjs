import { orders, xyz, profile, preset, layoutError, copy, validName, len } from './parts.mjs'
import { createAnimal, sleep, moveBody, animalSample } from './creature.mjs'
import { G, dt, staticWorld, rotateGears, rooms, gates } from './course.mjs'
import { Titan, counts } from './titan.mjs'
import { still, controls, buildWalker, walkerSample, spawn, stepMember } from './player.mjs'
import { Key } from './key.mjs'

// Keep scoring separate from aiming. Crossing with the Eye is not enough
// when a wing or the back of the body can still be caught in the opening.
export function tailCleared(rb, boundary) {
  for (let i = 0; i < rb.numColliders(); i++) {
    const c = rb.collider(i),
      q = c.rotation(),
      h = c.halfExtents()
    const dz =
      Math.abs(2 * (q.x * q.z - q.w * q.y)) * h.x +
      Math.abs(2 * (q.y * q.z + q.w * q.x)) * h.y +
      Math.abs(1 - 2 * (q.x * q.x + q.y * q.y)) * h.z
    if (c.translation().z + dz > boundary) return false
  }
  return true
}
export const clockwork = R => {
  const w = new R.World(xyz(0, -G, 0))
  w.timestep = dt
  return w
}
export class Lab {
  constructor(R, emit = () => {}, empty = false) {
    this.R = R
    this.emit = emit
    this.members = new Map()
    this.profiles = new Map()
    this.revision = 0
    this.epoch = 0
    this.budget = 2000
    if (!empty) this.load('yard')
  }
  tell(type, id, detail = '') {
    this.emit({ type, id, detail, epoch: this.epoch })
  }
  load(room, budget = this.budget, study = false) {
    if (!rooms.includes(room)) return 'Choose a lab.'
    if (!counts.includes(budget)) return 'Choose a supported count.'
    this.budget = budget
    this.close()
    this.epoch++
    this.revision++
    this.room = room
    this.t = 0
    this.stress = false
    this.world = clockwork(this.R)
    this.study = room === 'yard' && study === true
    this.course = staticWorld(this.R, this.world, room, this.study)
    this.key = room === 'tunnel' ? new Key(this.R, this.world, this) : null
    this.outer = room === 'titan' ? clockwork(this.R) : null
    this.titan = this.outer ? new Titan(this.R, this.outer, budget) : null
    this.members.clear()
    for (const id of this.profiles.keys()) this.make(id)
    if (this.titan) for (let i = 0; i < 4; i++) if (!this.profiles.has(i)) this.make(i)
    this.world.step()
    this.outer?.step()
    return ''
  }
  close() {
    this.world?.free()
    this.outer?.free()
    this.world = null
    this.outer = null
  }
  register(id, info = {}) {
    if (!Number.isInteger(id) || id < 0 || id > 3 || !info) return
    this.profiles.set(id, {
      who: profile(info),
      design: layoutError(info.design) ? preset('tripod') : copy(info.design),
      order: orders.includes(info.order) ? info.order : 'Follow',
    })
    this.make(id)
  }
  release(id) {
    const m = this.members.get(id)
    if (!m) return
    if (this.key?.holder === id) this.key.reset()
    this.world.removeRigidBody(m.pet.rb)
    this.world.removeRigidBody(m.walker.body)
    this.members.delete(id)
    this.revision++
  }
  remove(id) {
    this.profiles.delete(id)
    this.release(id)
    if (this.titan) this.make(id)
  }
  make(id) {
    this.release(id)
    const profile = this.profiles.get(id),
      bot = !profile
    const who = profile?.who || { name: ['Pip', 'Kit', 'Moss', 'Dot'][id], seed: 2012 + id, lastSeenAt: 0 }
    const home = spawn(this.room, id)
    const d =
      this.room === 'yard'
        ? profile?.design || preset('tripod')
        : preset(
            this.room === 'tunnel'
              ? 'mouse'
              : this.room === 'air'
                ? 'dragon'
                : ['dino', 'tripod', 'mouse', 'glider'][id],
          )
    const walker = buildWalker(this.R, this.world, home.player)
    const pet = createAnimal(this.R, this.world, d, home.body)
    this.members.set(id, {
      id,
      who,
      bot,
      walker,
      pet,
      order: profile?.order || 'Follow',
      input: still(),
      pilot: this.room !== 'titan',
      center: home.body,
      recall: 0,
      gates: 0,
      hits: 0,
      lastZ: home.body.z,
    })
    this.revision++
  }
  input(id, value) {
    const m = this.members.get(id)
    if (m && !m.bot) m.input = controls(value)
  }
  respawn(m) {
    if (this.key?.holder === m.id) this.key.reset()
    const origin = spawn(this.room, m.id)
    moveBody(m.pet, origin.body)
    m.center = origin.body
    m.input = still()
    m.pet.awake = 1.5
    m.gates = 0
    m.crossing = false
    m.lastZ = origin.body.z
    m.recall = 0
  }
  whistle(m) {
    const p = m.walker.body.translation(),
      b = m.pet.rb.translation()
    if (this.room === 'tunnel' || this.room === 'air') {
      if (this.key?.holder === m.id) return 'Drop the key before recalling.'
      this.respawn(m)
    } else {
      if (len(p.x - b.x, p.z - b.z) > 9 || b.y < 0 || !m.pet.a.legs.length) {
        const spot = xyz(p.x + (p.x > 0 ? -2 : 2), Math.max(0, p.y - 0.6), p.z)
        moveBody(m.pet, spot)
        m.center = spot
      }
      m.pilot = false
      m.order = 'Follow'
      m.recall = 3.5
    }
    this.tell('voice', m.id)
    return ''
  }
  action(id, a) {
    if (!a || typeof a.type !== 'string') return 'Unknown request.'
    const m = this.members.get(id)
    if (!m || m.bot) return 'Waiting for your Heart.'
    const { pet } = m
    switch (a.type) {
      case 'room':
        return id === 0 ? this.load(a.room, a.budget ?? this.budget) : 'Only the host can switch labs.'
      case 'reset':
        return id === 0 ? this.load(this.room) : 'Only the host can reset the room.'
      case 'wake':
        if (id !== 0 || !this.titan) return 'Ask the host to start the walk.'
        if (!this.titan.moving) {
          this.titan.start()
          this.tell('rise', id)
        }
        break
      case 'stress':
        if (id !== 0 || !this.titan) return 'Only the host can start the deck run.'
        this.stress = !!a.active
        if (this.stress) {
          this.titan.start()
          this.tell('measure', id)
        }
        break
      case 'jack': {
        if (this.room !== 'yard') return 'Go to the yard to fit a body.'
        if (pet.sleep) break
        const home = spawn(this.room, id).body
        m.input = still()
        m.recall = 0
        sleep(pet, true)
        moveBody(pet, xyz(home.x, 0.42, home.z))
        this.tell('sleep', id)
        break
      }
      case 'cancel':
      case 'fit': {
        if (!pet.sleep || this.room !== 'yard') return 'Raise the jack before fitting a body.'
        const design = a.type === 'fit' ? a.design : pet.design
        const err = layoutError(design)
        if (err) return err
        const prof = this.profiles.get(id)
        prof.design = copy(design)
        if (a.type === 'fit') m.who.name = validName(a.name, m.who.name)
        const home = spawn(this.room, id).body
        this.world.removeRigidBody(pet.rb)
        m.pet = createAnimal(this.R, this.world, prof.design, xyz(home.x, 0.08, home.z))
        m.pet.awake = 1.65
        m.input = still()
        m.pilot = true
        m.center = home
        this.revision++
        this.tell('woke', id)
        break
      }
      case 'order':
        if (pet.sleep || !orders.includes(a.value)) return 'Choose Follow, Stay or Wander.'
        m.order = a.value
        m.pilot = false
        m.recall = 0
        m.center = { ...pet.rb.translation() }
        this.profiles.get(id).order = a.value
        break
      case 'pilot':
        if (pet.sleep) return 'Lower the jack first.'
        m.pilot = !!a.value
        m.recall = 0
        m.input = still()
        break
      case 'recall':
        if (!pet.sleep) return this.whistle(m)
        break
      case 'voice':
        if (!pet.sleep) this.tell('voice', id)
        break
      case 'jaw':
        if (pet.sleep || !pet.a.jaw) return 'This body needs a Jaw.'
        if (this.key) return this.key.bite(m)
        pet.bite = 0.34
        break
      case 'restart':
        if (!pet.sleep) {
          this.respawn(m)
          this.tell('restart', id)
        }
        break
      case 'drop':
        if (pet.sleep || !pet.a.wings.length || this.room !== 'yard') return 'Fit a pair of wings in the yard first.'
        this.respawn(m)
        moveBody(pet, xyz(spawn('yard', id).body.x, 8, 16))
        m.pilot = true
        break
      default:
        return 'Unknown request.'
    }
    return ''
  }

  step() {
    this.t += dt
    rotateGears(this.course.spinning, this.t)
    for (const m of this.members.values()) stepMember(m, this.t, this.stress, this.key?.holder === m.id)
    this.key?.follow()
    this.world.step()
    if (this.titan?.moving) {
      this.titan.step(dt)
      this.outer.step()
    }
    for (const m of this.members.values()) {
      const p = m.pet.rb.translation()
      if (p.y < -2 || p.y > 48 || !Number.isFinite(p.x)) this.respawn(m)
      const player = m.walker.body.translation()
      if (player.y < -3 || !Number.isFinite(player.x)) {
        const start = spawn(this.room, m.id).player
        m.walker.body.setTranslation(xyz(start.x, start.y + 0.87, start.z), true)
        m.walker.body.setLinvel(xyz(0, 0, 0), true)
      }
      if (this.room === 'air') {
        const g = gates[m.gates]
        if (g && m.lastZ >= g.z && p.z < g.z) {
          m.crossing = Math.abs(p.x - g.x) < g.width / 2 && Math.abs(p.y - g.y) < g.height / 2
        }
        if (g && p.z > g.z) m.crossing = false
        if (g && m.crossing && p.z < g.z - 0.5 && tailCleared(m.pet.rb, g.z - 0.5)) {
          m.crossing = false
          m.gates++
          this.tell('gate', m.id, m.gates)
        }
        m.lastZ = p.z
      }
    }
  }
  describe() {
    const people = [...this.members.values()].map(m => ({
      id: m.id,
      bot: m.bot,
      who: { ...m.who },
      design: m.pet.design,
    }))
    return {
      room: this.room,
      epoch: this.epoch,
      budget: this.budget,
      revision: this.revision,
      people,
      ...(this.study ? { study: true } : {}),
    }
  }
  sample() {
    const players = [...this.members.values()].map(m => ({
      id: m.id,
      walker: walkerSample(m.walker),
      pet: animalSample(m.pet),
      order: m.order,
      pilot: m.pilot,
      gates: m.gates,
      crossing: !!m.crossing,
    }))
    return {
      t: this.t,
      epoch: this.epoch,
      revision: this.revision,
      players,
      stress: this.stress,
      age: this.titan?.time || 0,
      moving: this.titan?.moving || false,
      key: this.key?.sample() || null,
    }
  }
}
