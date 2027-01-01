import { joinHall, leaveHall, openHall } from './locks.mjs'
import { hall, forkZ, validFork } from './lock-layout.mjs'
import { where, remembered, readExamples, sceneFor, teachExample } from './examples.mjs'
import { initiative, learnedAt, learningTime, thinkingTime } from './initiative.mjs'
import { Lab, clockwork } from './world.mjs'
import { buildGrounds, islandBounds } from './grounds.mjs'
import { Sanctuary, winningForms } from './sanctuary.mjs'
import {
  doors,
  done,
  designFor,
  limits,
  startPoint,
  landmarks as L,
  unlocked,
  objective,
  leverage,
  coreSupport,
  balanceWings,
  passengerMass,
  stoneMass,
  stoneRadius,
} from './trials.mjs'
import { still, buildWalker, spawn } from './player.mjs'
import { createAnimal, moveBody } from './creature.mjs'
import { uphold } from './pedestal.mjs'
import { staticWorld } from './course.mjs'
import { copy, profile, clamp, len, xyz } from './parts.mjs'

import { Key } from './key.mjs'
import { chooseSeat, rider } from './fit.mjs'
import { Titan } from './titan.mjs'
import { readStory } from './recollection.mjs'
import { gardenHome, pots, plot } from './garden.mjs'

import { mind } from './instinct.mjs'
import { besides } from './elbow-room.mjs'
import { atLookout, returnLift } from './return-lift.mjs'
import { support } from './support.mjs'

import { readPersonality } from './personality.mjs'
import { echoPier, startLane, stations } from './pier.mjs'
import { startPair } from './echo.mjs'

/** The owner, companion, lifts, teaching and recovery on the course. */
export class ExpeditionCrew extends Lab {
  constructor(R, emit, record = {}) {
    super(R, emit, true)
    this.expedition = true
    // Rooms are told apart by their number. Whoever may have to make the world again begins higher than the last time.
    this.epoch = record.epoch ?? 0
    // Keep the same contact volumes as the study lab. Leave the rest of
    // the island's brick allowance for the pier, lookout and paddocks.
    this.budget = 1500
    this.progress = unlocked(record.progress)
    this.forms = winningForms(record.forms, this.progress)
    this.checkpoint = this.progress === 4 && record.charged === true ? validFork(record.fork) : 0
    this.begin(this.progress, this.progress === 4 && record.charged === true)
  }
  get target() {
    return this.cleared || this.pier || this.garden || this.locks || this.waking !== null
      ? null
      : objective(this.stage, this.charged)
  }
  begin(stage, charged = false, pier = null, garden = null) {
    // Only the first crossing from the chamber gets the lift. A spectator
    // joining later uses the host clock. Reopening a finished save is immediate.
    this.arrival = stage === done && this.waking != null
    this.close()
    this.pier = pier
    this.garden = garden
    this.gardenWin = this.hello = null
    this.t = 0
    this.stage = stage
    this.charged = charged
    this.span = null
    this.brake = null
    this.friendAsked = null
    this.cleared = false
    this.stress = false
    this.waking = null
    this.locks = null
    this.walkIn = false
    this.chirp = 0
    this.sanctuary = null
    this.deliveredBy = null
    this.titan = null
    this.key = null
    this.epoch++
    this.revision++
    this.room = stage === done ? 'titan' : 'complex'
    this.world = clockwork(this.R)
    this.opened = [...doors.map(d => +(stage >= d.open)), 0, 0, 0, 0, 0, 0]
    if (garden) this.course = plot(this, garden)
    else if (pier) {
      this.course = echoPier(this.R, this.world)
    } else if (stage === done) {
      this.outer = clockwork(this.R)
      this.course = staticWorld(this.R, this.world, 'titan', false, islandBounds())
      this.sanctuary = new Sanctuary(this)
      // A saved deck resumes mid-stride. Only a live call in the vault starts the ascent.
      this.titan = new Titan(this.R, this.outer, this.budget, true, this.arrival ? 0 : returnLift.wide)
      this.titan.welcome = this.arrival
      this.titan.start()
    } else {
      this.course = buildGrounds(this.R, this.world)
      this.course.sync(this.opened, true)
      this.spawnPickup()
    }
    this.members.clear()
    for (const id of this.profiles.keys()) this.make(id)
    if (stage === 4 && charged && this.checkpoint && this.members.has(0) && !garden && !pier)
      openHall(this, 0, this.checkpoint)
    this.sanctuary?.populate()
    this.world.step()
    this.outer?.step()
  }
  spawnPickup() {
    if (this.key) {
      this.key.setHolder(null)
      this.world.removeRigidBody(this.key.body)
      this.key = null
    }
    const cargo =
      this.stage === 0
        ? { origin: L.key }
        : this.stage === 1
          ? { origin: L.core, radius: stoneRadius, mass: stoneMass, load: stoneMass }
          : this.stage === 4 && !this.charged
            ? { origin: L.spark, radius: 0.096 }
            : null
    if (cargo) this.key = new Key(this.R, this.world, this, cargo)
  }
  // The same island and contact world remain underfoot if the group chooses
  // to walk through an unlocked gate. The button is a shortcut to its jack.
  crossThreshold() {
    if (!this.cleared || this.stage === 2) return
    const g = doors.findIndex(d => d.open === this.stage + 1)
    const lead = this.members.get(0)
    if (
      !lead ||
      lead.mounted != null ||
      g < 0 ||
      this.opened[g] < 1 ||
      lead.walker.body.translation().z > doors[g].z - 1.6
    )
      return
    if ([...this.members.values()].some(m => m.pet.sleep)) return
    this.cleared = false
    this.deliveredBy = null
    this.charged = false
    this.stage++
    this.spawnPickup()
    this.walkIn = true
    this.epoch++
    this.revision++
    for (const m of this.members.values()) {
      if (m.mounted !== null) this.leave(m)
      if (m.brain.mode !== 'follow') mind(m, 'stay')
    }
  }
  register(id, info = {}) {
    if (!Number.isInteger(id) || id < 0 || id > 3 || !info) return
    const who = profile(info)
    const update = {
      inStep: info.inStep === true,
      scout: designFor(info.scout, 0),
      who,
      personality: readPersonality(info.personality, who.seed),
      design: designFor(info.design, this.pier?.stage ?? this.garden?.stage ?? this.stage),
    }
    update.story = readStory(info.story, update.personality)
    update.examples = readExamples(info.examples, update.personality, who.seed)
    if (this.pier) this.takeScout(update)
    if (this.garden) update.stowed = copy(update.design)
    this.profiles.set(id, update)
    this.make(id)
    if (this.waking !== null) {
      const m = this.members.get(id)
      moveBody(m.pet, xyz((id - 1.5) * 3.1, hall.floor, forkZ(2) + 3.9))
      mind(m, 'answer')
    } else if (this.locks) joinHall(this, this.members.get(id))
    else if (id === 0 && this.stage === 4 && this.charged && this.checkpoint && !this.garden && !this.pier)
      openHall(this, 0, this.checkpoint)
    this.sanctuary?.populate()
  }
  remove(id) {
    this.profiles.delete(id)
    this.release(id)
    leaveHall(this, id)
    this.sanctuary?.populate()
  }
  release(id) {
    const m = this.members.get(id)
    if (m) {
      if (m.mounted != null) this.leave(m)
      this.disembark(id)
    }
    super.release(id)
  }
  takeScout(profile) {
    profile.stowed = profile.design
    if (limits(profile.design, 0) || profile.design.cells.length === 1) profile.design = profile.scout
  }
  // Only the Heart changes on a detour. Return to the main jack with
  // the original body, even after switching to a scout on the pier.
  playground(id, enter) {
    if (id !== 0) return 'Only the host can move the group.'
    if ([...this.members.values()].some(o => o.pet.sleep || o.mounted != null || o.brain.mode === 'task'))
      return 'Lower the jack or whistle before leaving.'
    if (enter) {
      if (this.pier || this.garden) return 'Return to the course first.'
      const stage = this.stage + Number(this.cleared)
      for (const user of this.profiles.values()) user.stowed = copy(user.design)
      this.begin(Math.min(4, this.progress), false, null, {
        stage,
        charged: this.charged,
        layout: 0,
        beds: pots[0].map(b => b.slice()),
      })
    } else {
      if (!this.garden) return 'You’re already on the main route.'
      for (const user of this.profiles.values()) {
        user.design = user.stowed
        delete user.stowed
      }
      this.begin(this.garden.stage, this.garden.charged)
    }
    return ''
  }
  detour(id, enter) {
    if (id !== 0) return 'Only the host can move the group.'
    if ([...this.members.values()].some(o => o.pet.sleep)) return 'A builder is still on the jack.'
    if (enter) {
      if (this.pier || this.progress < 1) return 'Open the Drain Gate first.'
      if ([...this.members.values()].some(o => o.brain.mode === 'task' || o.mounted != null))
        return 'Finish the attempt or whistle before leaving.'
      const stage = this.stage + Number(this.cleared)
      for (const user of this.profiles.values()) this.takeScout(user)
      this.begin(0, false, { stage, charged: this.charged })
    } else {
      if (!this.pier) return 'You’re already on the main route.'
      for (const user of this.profiles.values()) {
        user.design = user.stowed
        delete user.stowed
      }
      this.begin(this.pier.stage, this.pier.charged)
    }
    return ''
  }
  home(id) {
    if (this.garden) return gardenHome(id)
    if (this.pier) return startLane(id, this.members.get(id)?.lane?.lit)
    if (this.arrival && this.t < returnLift.clear) return atLookout(id, this.profiles.get(id).design)
    return this.titan ? spawn('titan', id) : startPoint(this.stage, id)
  }
  make(id, checkpoint = null) {
    // Keep sighting IDs unique across refits, recalls and restarts.
    const turn = this.members.get(id)?.turn ?? 0
    const lane = this.pier && (checkpoint || this.members.get(id)?.lane)
    this.release(id)
    const prof = this.profiles.get(id)
    if (!prof) return
    const lit = lane && (checkpoint || lane.lit < stations.length) ? lane.lit : 0
    const home = this.pier ? startLane(id, lit) : this.home(id)
    prof.design = designFor(prof.design, this.stage)
    const walker = buildWalker(this.R, this.world, home.player)
    walker.treads = !this.titan && !this.pier
    const pet = createAnimal(this.R, this.world, prof.design, home.body)
    const m = {
      id,
      who: prof.who,
      turn,
      personality: prof.personality,
      walker,
      pet,
      input: still(),
      center: home.body,
      pilot: false,
      bot: false,
      order: 'Wander',
      mounted: null,
      passengers: [],
      gates: 0,
    }
    if (pet.a.legs.length) pet.support = support(pet.a)
    pet.baseMass = pet.a.mass
    balanceWings(pet)
    // Pip begins at rest beside its friend, with the wings already drawn in.
    pet.fold = pet.tuck = 1
    uphold(pet, home.player.y, [walker, ...this.walkers(id)])
    // A small scout can scurry between teeth more quickly on a clear floor.
    if (pet.a.u < 0.2) pet.a.maxWalk *= 1.43
    this.members.set(id, m)
    if (this.pier) m.lane = startPair(lit)
    mind(m, this.pier ? 'pair' : 'roam')
    if (this.pier && lit === stations.length) {
      // A returning guest belongs on the last pair, with no second reward.
      m.lane.finish = m.brain.age
      m.lane.pace = checkpoint.pace
      m.brain.phase = 'In step!'
    }
    this.revision++
  }
  clearLoad(m, release = false) {
    if (this.key?.holder === m.id) {
      if (release) {
        this.key.drop(m, false)
        if (m.brain.loadMoment != null && m.pet.support?.unstable && m.pet.topple > 0.18) {
          // The spring jaw opens as the animal rolls over. Only a failed
          // grip gets this small separation impulse. The core still falls
          // and collides normally, and a loose core never scores the pad.
          const rb = m.pet.rb,
            p = rb.translation(),
            b = this.key.body.translation()
          const k = len(b.x - p.x, b.z - p.z) || 1
          const x = (b.x - p.x) / k,
            z = (b.z - p.z) / k
          const v = rb.linvel()
          this.key.body.setLinvel(xyz(x * 1.52, 0, z * 1.52), true)
          rb.setLinvel(xyz(-x * 0.42, v.y, -z * 0.42), true)
          m.pet.bite = 0.24
        }
      } else this.key.reset()
    }
    const a = m.pet
    if (m.brain.loadMoment != null) {
      a.a.dz = a.unladenDz
      a.a.maxWalk = a.unladenSpeed
      a.a.mass = a.baseMass
      m.brain.loadMoment = null
      a.support = support(a.a)
      a.topple = 0
    }
  }
  takeLoad(m) {
    const a = m.pet
    const torque = (m.brain.loadMoment = leverage(a.a))
    // Re-evaluate only on grasp and release. A cantilevered mouth can
    // lose lateral support even when the nose and tail are balanced.
    a.support = coreSupport(a.a)
    a.unladenDz = a.a.dz
    a.unladenSpeed = a.a.maxWalk
    a.a.mass = a.baseMass + stoneMass
    a.a.dz = torque
    a.a.maxWalk *= clamp(a.baseMass / (stoneMass + a.baseMass), 0.58, 0.91)
  }
  respawn(m, mode = 'wait', carryRiders = false) {
    this.clearLoad(m)
    if (
      this.key &&
      this.key.holder == null &&
      !this.key.delivered &&
      !this.cleared &&
      ![...this.members.values()].some(other => other !== m && other.brain.mode === 'task')
    )
      this.key.reset()
    if (!carryRiders) this.disembark(m.id)
    const { body: pos, player } = this.home(m.id)
    moveBody(m.pet, pos)
    uphold(m.pet, player.y, this.walkers())
    m.pet.awake = 1.45
    m.center = pos
    mind(m, mode)
  }
  /** Everybody who walks about here, but for this one. */
  walkers(but) {
    const all = [...this.members.values(), ...(this.visitors?.values() ?? [])]
    // Visitors come into a new room only after the bodies.
    return all.filter(o => o.id !== but && o.walker.world === this.world).map(o => o.walker)
  }
  recover(m) {
    const p = this.home(m.id).player
    this.world.removeRigidBody(m.walker.body)
    m.walker = buildWalker(this.R, this.world, p)
    m.walker.treads = !this.titan
    m.input = still()
    this.respawn(m)
  }
  disembark(id) {
    for (const rider of this.members.values()) if (rider.mounted === id) this.leave(rider)
  }
  leave(m) {
    const host = this.members.get(m.mounted)
    const seat = host?.passengers.find(s => s.id === m.id)
    if (!seat) return
    this.world.removeCollider(seat.collider, true)
    host.passengers = host.passengers.filter(s => s !== seat)
    const pet = host.pet
    balanceWings(
      pet,
      host.passengers.map(p => p.seat),
    )
    m.mounted = null
    m.walker.body.setEnabled(true)
    const p = pet.rb.translation()
    const safe = p.z > -66 || p.z < -109 || p.y > 8.5
    m.walker.body.setTranslation(
      safe ? xyz(clamp(p.x + besides(pet.design, 2), -15, 15), p.y + 1, p.z) : this.home(m.id).player,
      true,
    )
    m.walker.body.setLinvel(xyz(0, 0, 0), true)
  }
  mount(m, id) {
    if (this.stage !== 3) return 'Use the saddle at the canyon launch.'
    if (m.mounted !== null) {
      const mount = this.members.get(m.mounted)
      if (!mount?.pet.onFloor) return 'Wait for your companion to land.'
      this.leave(m)
      return ''
    }
    const owner = this.members.get(id)
    if (this.cleared) return 'Head through the open gate.'
    if (!owner || owner.pet.sleep || owner.brain.mode === 'task') return 'Wait for the next flight.'
    const { a, rb } = owner.pet
    const { index, issue } = chooseSeat(owner.pet.design, a.seats, owner.passengers)
    if (issue) return issue
    const s = a.seats[index]
    if (
      len(rb.translation().x - m.walker.body.translation().x, rb.translation().z - m.walker.body.translation().z) > 9.75
    )
      return 'Move closer to the saddle.'
    const collider = this.world.createCollider(
      this.R.ColliderDesc.capsule(rider.half, rider.radius)
        .setTranslation(s.x * a.u, (s.y + 0.5) * a.u + rider.height, s.z * a.u)
        .setCollisionGroups(0x00020001)
        .setMass(passengerMass),
      rb,
    )
    owner.passengers.push({ id: m.id, index, seat: s, collider })
    m.mounted = id
    m.walker.body.setEnabled(false)
    balanceWings(
      owner.pet,
      owner.passengers.map(p => p.seat),
    )
    return ''
  }
  // Ask only when the Heart has no clear plan, or when the builder
  // requests advice. Having an example is a limit, not a requirement.
  needsExample(m) {
    if (this.garden || this.cleared || this.titan || this.waking != null) return false
    return !!m.brain.revise || !remembered(this.profiles.get(m.id).examples, where(this))
  }
  offer(m, cue) {
    const b = m.brain
    if (b.received && this.t < b.received.until) return true
    if (!this.needsExample(m) || b.resolved) return false
    b.blocked = 0
    b.last = { ...m.pet.rb.translation() }
    if (b.prompt) return true
    if (b.consider) {
      if (this.t < b.consider.until) return true
      // From here on the normal controller reads the weights again. A
      // prediction never counts as a lesson or a successful attempt.
      b.resolved = b.consider
      m.tried = this.epoch
      b.consider = null
      return false
    }
    const q = {
      level: where(this),
      socket: this.charged && !this.pier,
      id: ++m.turn,
      rev: m.personality.rev,
      epoch: this.epoch,
      at: this.t,
    }
    const inference = !b.revise && initiative(m.personality, q.level, q.socket, cue)
    if (inference) {
      const source = learnedAt(this.profiles.get(m.id), q.level, q.socket, inference)
      b.consider = { ...q, ...inference, source, until: this.t + thinkingTime }
    } else {
      b.prompt = q
      this.tell('puzzled', m.id)
    }
    return true
  }
  advise(m, op) {
    const b = m.brain,
      q = b.consider
    if (
      !q ||
      this.t >= q.until ||
      m.pet.sleep ||
      !this.needsExample(m) ||
      q.epoch !== op.epoch ||
      q.epoch !== this.epoch ||
      q.id !== op.id ||
      q.rev !== op.rev ||
      q.rev !== m.personality.rev ||
      q.level !== op.level ||
      q.level !== where(this) ||
      q.socket !== (this.charged && !this.pier)
    )
      return 'That moment has passed.'
    // Pause at this exact spot. No respawn or new lesson until an
    // actual example is chosen. A late second tap cannot answer it.
    b.consider = null
    b.revise = true
    b.prompt = { level: q.level, socket: q.socket, id: ++m.turn, epoch: q.epoch, rev: q.rev, at: this.t }
    this.tell('puzzled', m.id)
    return ''
  }
  answer(m, op) {
    const b = m.brain,
      q = b.prompt,
      level = where(this)
    if (
      !q ||
      !this.needsExample(m) ||
      q.level !== level ||
      op.level !== level ||
      q.epoch !== op.epoch ||
      q.id !== op.id ||
      q.rev !== op.rev ||
      op.rev !== m.personality.rev ||
      !sceneFor(q).options.some(o => o.id === op.pick) ||
      m.pet.sleep
    )
      return 'That moment has passed.'
    const profile = this.profiles.get(m.id)
    if (remembered(profile.examples, level) !== op.pick) {
      Object.assign(profile, teachExample(profile, level, op.pick))
      m.personality = profile.personality
      this.revision++
      m.reward = this.t
      this.tell('praise', m.id)
    }
    m.tried = null
    const changed = m.personality.rev !== q.rev
    b.received = { ...q, pick: op.pick, changed, at: this.t, until: this.t + (changed ? learningTime : 0.6) }
    b.prompt = null
    b.revise = false
    b.blocked = 0
    if (b.fork) b.fork = { age: 0, flips: 0, steady: 0 }
    m.idea = null
    return ''
  }
  rethink(m, op) {
    const b = m.brain,
      level = where(this)
    if (
      op.epoch !== this.epoch ||
      op.rev !== m.personality.rev ||
      b.prompt ||
      b.consider ||
      b.received?.until > this.t ||
      (!remembered(this.profiles.get(m.id).examples, level) && m.tried !== this.epoch) ||
      this.garden ||
      this.cleared ||
      this.titan ||
      m.pet.sleep ||
      (b.mode === 'task' && !b.reason && !b.waiting && b.cross?.phase !== 'lesson') ||
      (m.mounted != null && m.mounted !== m.id)
    )
      return 'That moment has passed.'
    if (this.pier) {
      if (m.lane.lit === stations.length) return 'All three pairs are lit.'
      this.make(m.id, m.lane)
      const back = this.members.get(m.id)
      back.brain.revise = true
      back.lane.auto = true
      return ''
    }
    if (this.key && [...this.members.values()].some(o => o !== m && o.brain.mode === 'task' && o.brain.canSee))
      return 'Another companion is fetching this one.'
    if (this.span?.id === m.id) this.span = null
    // Rewind only this attempt. Refit, recall and reload preserve the old
    // example until an alternative has actually been shown at the obstacle.
    this.respawn(m, 'wait', this.stage === 3)
    if (this.stage === 0) this.brake = null
    const error = this.action(m.id, { type: 'intent', mode: 'task' })
    if (!error) m.brain.revise = true
    return error
  }
}
