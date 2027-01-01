import { choose, express, hallFrame, inHall, openHall, syncHall } from './locks.mjs'
import { forkZ } from './lock-layout.mjs'

import { doors, done, limits, stops } from './trials.mjs'
import { still, walk } from './player.mjs'
import { behindEdge } from './grounds.mjs'
import { moveBody, gaitStep, sleep } from './creature.mjs'
import { uphold } from './pedestal.mjs'
import { dt, rotateGears } from './course.mjs'
import { copy, validName, clamp, len, xyz, ease, twist, signature } from './parts.mjs'
import { at, angles } from './math.mjs'

import { reflect, recordFinish } from './recollection.mjs'
import { gardenStep, arrange } from './garden.mjs'
import { navigate } from './steer.mjs'
import { perceive } from './habits.mjs'
import { gateDown, help } from './friend-gate.mjs'
import { lockDepth, risingAir, rings, windLine } from './paths.mjs'
import { newAttempt, returnToSpan, showSpan } from './span.mjs'
import { mind, task, decide, idle } from './instinct.mjs'
import { returnLift, boardLift } from './return-lift.mjs'

import { showEncounter } from './field-school.mjs'
import { outlook, recent } from './personality.mjs'
import { stations } from './pier.mjs'
import { echoStep, echoSample, walkTogether, startPair } from './echo.mjs'

import { ExpeditionCrew } from './expedition-crew.mjs'
export class Expedition extends ExpeditionCrew {
  action(id, op) {
    const m = this.members.get(id)
    if (!m || !op) return 'Waiting for your Heart.'
    if (this.waking !== null) return 'Listen…'
    const a = m.pet
    if (op.type === 'path') return choose(this, id, op)
    if (this.locks && !['visit', 'echo', 'yard'].includes(op.type)) return 'Choose a path for your companion.'
    if (op.type === 'advise') return this.advise(m, op)
    if (op.type === 'example') return this.answer(m, op)
    if (op.type === 'rethink') return this.rethink(m, op)
    if (op.type === 'attempt') return newAttempt(this, m, op)
    if (['teach', 'shape', 'retry', 'reconsider'].includes(op.type))
      return 'Show a personality example when your companion asks.'
    if (op.type === 'yard') return this.playground(id, true)
    if (this.garden) {
      if (op.type === 'resume') return this.playground(id, false)
      if (['echo', 'visit', 'next', 'ride', 'guide'].includes(op.type)) return 'Return to the course first.'
      if (['planter', 'shuffle'].includes(op.type)) {
        if ([...this.members.values()].some(o => o.pet.sleep)) return 'A builder is still on the jack.'
        return arrange(this, id, op)
      }
      if (op.type === 'trial' && !a.sleep) {
        this.recover(m)
        mind(m, 'roam')
        this.tell('voice', id)
        return ''
      }
    }
    if (op.type === 'echo' || op.type === 'resume') return this.detour(id, op.type === 'echo')
    if (op.type === 'visit' || op.type === 'next') {
      if (this.pier) return 'Return to the course before choosing a gate.'
      if (id !== 0) return 'Only the host can move the group.'
      const k = op.type === 'next' ? this.stage + 1 : op.stage
      if (!Number.isInteger(k) || k < 0 || k > this.progress || (op.type === 'next' && !this.cleared))
        return 'That area is still locked.'
      if ([...this.members.values()].some(o => o.pet.sleep)) return 'A builder is still on the jack.'
      if (op.hall && (k !== 4 || this.progress < done)) return 'Restore the vault first.'
      if (this.progress >= done) this.checkpoint = op.hall ? 1 : 0
      this.begin(k, k === 4 && !!this.checkpoint)
      return ''
    }
    if (op.type === 'voice') {
      this.tell('voice', id)
      return ''
    }
    if (op.type === 'jack') {
      if (a.sleep) return ''
      if (m.mounted != null) this.leave(m)
      // Only a diagnosis can come back from the bench. Discard any open
      // question, timers and held objects so a stale answer can't train Pip.
      const b = m.brain
      m.repair = {
        reason: b.reason,
        offer: b.offer,
        miss: b.cross?.phase === 'lesson' ? b.cross.miss : null,
      }
      this.respawn(m)
      sleep(a, true)
      uphold(a, this.home(id).player.y, this.walkers())
      this.tell('sleep', id)
      return ''
    }
    if (op.type === 'fit' || op.type === 'cancel') {
      if (!a.sleep) return 'Open the jack first.'
      let unchanged = true
      if (op.type === 'fit') {
        const err = limits(op.design, this.stage)
        if (err) return err
        const prof = this.profiles.get(id)
        unchanged = signature(prof.design) === signature(op.design)
        prof.design = copy(op.design)
        if (!limits(op.design, 0)) prof.scout = copy(op.design)
        prof.who.name = validName(op.name, prof.who.name)
        this.make(id)
        const fresh = this.members.get(id)
        fresh.pet.awake = 1.67
        fresh.input = m.input
      } else {
        moveBody(a, m.center)
        sleep(a, false)
        uphold(a, this.home(id).player.y, this.walkers())
        if (this.pier) this.make(id)
        else mind(m, 'roam')
      }
      if (unchanged && !this.pier && !this.garden && !this.cleared && !this.titan) {
        const back = this.members.get(id)
        back.tried = m.tried
        if (this.stage === 2 && m.landed) {
          // Inspecting, renaming or undoing edits keeps the landing. A
          // different glider must prove that it can reach this meadow.
          const miss = m.repair?.miss
          if (miss) task(this, back)
          returnToSpan(this, back, miss)
          if (!miss) {
            mind(back, 'stay')
            back.brain.phase = 'Ready by the bridge'
          }
        } else if (m.repair?.reason) {
          mind(back, 'wait')
          back.brain.reason = m.repair.reason
          back.brain.offer = m.repair.offer
        }
      }
      m.repair = null
      this.tell('woke', id)
      return ''
    }
    if (a.sleep) return 'Lower the jack to try that.'
    if (this.pier) {
      if (op.type === 'guide') {
        if (m.lane.lit === stations.length) return 'All three pairs are lit.'
        if (m.brain.reason) return m.brain.reason
        m.lane.auto = true
        return ''
      }
      if (op.type === 'restart' || op.type === 'recall') {
        if (op.type === 'restart') m.lane = startPair()
        this.make(id)
        this.tell('voice', id)
        return ''
      }
      return 'Step onto gold to show your scout the way.'
    }
    if (op.type === 'ride') return this.mount(m, op.id ?? m.id)
    if (m.mounted != null && m.mounted !== id) return 'Your friend is calling the route.'
    if (op.type === 'restart') {
      this.disembark(id)
      this.recover(m)
      return ''
    }
    if (op.type === 'intent') {
      if (!['follow', 'stay', 'roam', 'point', 'task'].includes(op.mode)) return 'Choose a direction.'
      if (op.mode === 'task') {
        if (this.garden) return 'Let your companion choose in the Play Yard.'
        if (this.cleared || this.titan) return 'That gate is already open.'
        if (m.brain.mode === 'task') return ''
        if (this.stage === 2 && m.landed) {
          task(this, m)
          returnToSpan(this, m)
          return ''
        }
        if (this.key && [...this.members.values()].some(o => o !== m && o.brain.mode === 'task' && o.brain.canSee))
          return 'Another companion is fetching this one.'
        // Recover a short landing before the next try. Never award a win
        // for walking on the meadow or approaching from the far shore.
        // A released core can hide beneath the jaw. Restore the initial
        // approach on a retry, keeping every saddle and its actual weight.
        if (
          m.brain.offer ||
          (m.brain.reason && this.key) ||
          ((this.stage === 2 || this.stage === 3 || (this.stage === 4 && this.charged)) &&
            a.rb.translation().z < stops[this.stage].z - 4.9)
        )
          this.respawn(m, 'wait', this.stage === 3)
        task(this, m)
        m.signal = this.t
        this.tell('called', id)
        return ''
      }
      let point = null
      if (op.mode === 'point') {
        const p = op.p
        if (!p || ![p.x, p.y, p.z].every(Number.isFinite)) return 'Point to the ground.'
        if (this.garden && (Math.abs(p.x) > 11.8 || Math.abs(p.z) > 11.8)) return 'Point inside the yard.'
        const here = a.rb.translation()
        if (len(p.x - here.x, p.z - here.z) > 42 || Math.abs(p.x) > 40 || Math.abs(p.z) > 176)
          return 'Point a little closer.'
        point = xyz(p.x, p.y, p.z)
      }
      this.clearLoad(m)
      if (op.mode === 'follow') {
        const pos = a.rb.translation(),
          wp = m.walker.body.translation()
        if (
          !this.garden &&
          (len(wp.x - pos.x, wp.z - pos.z) > 11 ||
            (this.stage === 0 && pos.z < 4.6) ||
            (this.stage === 2 && pos.z < -66) ||
            (this.stage === 3 && pos.z < -66 && !this.cleared))
        ) {
          this.respawn(m)
          if (this.titan || (this.walkIn && Math.abs(wp.z - this.home(m.id).player.z) > 5)) {
            const y = wp.y - 0.84
            const summon = xyz(
              clamp(wp.x + (wp.x > 0 ? -1.9 : 1.9), this.titan ? -36 : -13, this.titan ? 36 : 13),
              y,
              wp.z + 0.7,
            )
            moveBody(a, summon)
            uphold(a, wp.y - 0.87, this.walkers())
          }
        }
        this.tell('voice', id)
      }
      m.center = { ...a.rb.translation() }
      mind(m, op.mode, point)
      if (op.mode === 'follow' && m.personality) {
        m.brain.approach = outlook(m.personality, perceive(this, m).mask | (m.startledUntil > this.t ? recent : 0))
      }
      if (op.mode === 'roam') m.brain.free = true
      if (point) m.signal = this.t
      return ''
    }
    return 'Use the jack or point at a target.'
  }
  // A local receipt for the owner. Only real finishes issue one. Revisiting a
  // checkpoint or fitting another design after a win cannot recreate it.
  recordWin(m, task) {
    this.lastWin = { id: m.id, task, design: copy(m.pet.design) }
  }
  complete(m) {
    if (this.cleared || this.locks || this.waking !== null || m.brain.mode !== 'task') return
    const stage = this.stage
    recordFinish(this, m)
    this.recordWin(m, stage === 4 ? (this.charged ? 'coil' : 'spark') : stage)
    if (stage === 4 && !this.charged) {
      this.charged = true
      this.clearLoad(m)
      mind(m, 'stay')
      this.revision++
      this.tell('spark', m.id)
      return
    }
    this.deliveredBy = m.id
    if ([0, 1, 3].includes(stage)) this.forms[stage] = copy(m.pet.design)
    if (stage === 4) {
      this.checkpoint = 1
      openHall(this, m.id)
      return
    }
    this.cleared = true
    this.progress = Math.max(this.progress, stage + 1)
    this.revision++
    this.clearLoad(m)
    for (const o of this.members.values()) if (o.brain.mode === 'task') mind(o, 'stay')
    this.tell('unlock', m.id, stage)
  }
  awaken(m) {
    this.waking = this.t
    this.locks = null
    let place = 0
    for (const o of this.members.values()) {
      // The other companions gather behind the one who opened the way.
      if (o !== m) moveBody(o.pet, xyz([-6.2, 6.2, 0][place++], 9.6, forkZ(2) + 3.9))
      mind(o, 'answer')
    }
    this.revision++
  }
  step() {
    this.t += dt
    if (this.garden) this.course.sync(this.t)
    else if (this.pier) this.course.sync(this.t, this.members)
    else if (!this.titan) {
      rotateGears(this.course.spinning, this.t)
      if (this.stage === 0 && this.course.spinning.length) {
        const y = 0.45 - lockDepth(this.brake, this.t) * 1.08
        for (const rb of this.course.spinning) {
          const p = rb.translation()
          if (Math.abs(p.y - y) > 1e-6) rb.setNextKinematicTranslation(xyz(p.x, y, p.z))
        }
      }
      for (const [i, d] of doors.entries())
        if (this.cleared && d.open === this.stage + 1)
          this.opened[i] = Math.min(1, this.opened[i] + dt / (i === 2 ? 3.25 : 2.13))
      if (this.waking !== null) this.opened[3] = clamp((this.t - this.waking - 0.28) / 2.31, 0, 1)
      if (this.locks) syncHall(this)
      this.course.sync(this.opened, false, gateDown(this.friendAsked, this.t))
      if (this.friendAsked != null) {
        const age = this.t - this.friendAsked
        if (age >= help.grip && age - dt < help.grip) this.tell('bolt', 0)
      }
      if (this.stage === 2) {
        if (this.span && !this.cleared && !this.members.get(this.span.id)?.brain.cross) this.span = null
        this.course.span.sync(this.span, this.t)
      }
    }
    const aboard = this.inLift || (this.arrival && this.t < returnLift.clear)
    for (const m of this.members.values()) {
      if (aboard) {
        // Keep live foot contacts on the deck. Only the deck frame moves.
        walk(m.walker, still())
        gaitStep(m.pet, idle(m.pet, xyz(0, 6, -87)))
        m.pet.alert = ease(3.31, 4.26, this.t)
        continue
      }
      if (m.mounted == null)
        walk(
          m.walker,
          m.walker.landing
            ? boardLift(m.walker)
            : m.pet.sleep ||
                m.brain.prompt ||
                m.brain.consider ||
                m.brain.received?.until > this.t ||
                this.locks ||
                this.waking !== null
              ? still()
              : this.pier
                ? walkTogether(m)
                : behindEdge(this.opened, m.walker.body.translation(), m.input),
        )
      const cmd = this.locks
        ? inHall(this, m)
        : this.pier
          ? echoStep(this, m)
          : this.arrival && this.t < returnLift.wide
            ? idle(m.pet, xyz(0, 6, -87))
            : navigate(this, m, this.garden ? gardenStep(this, m) : decide(this, m))
      if (!this.locks) reflect(this, m)
      gaitStep(m.pet, { ...cmd, carry: this.key?.holder === m.id })
      if (
        !this.pier &&
        !this.garden &&
        (this.stage === 3 || (this.stage === 4 && this.charged)) &&
        !this.locks &&
        !this.waking
      ) {
        const { rb, a, onFloor, sleep } = m.pet
        if (!sleep && !onFloor && a.lift > 0.76) {
          const p = rb.translation()
          const wind = risingAir(this.stage === 3 ? windLine : rings, p) * ease(0.76, 1.08, a.lift)
          // One soft swell per column. Use the lift under the actual wings
          // so a pass over the top or a route along the rim stays quiet.
          if (this.stage === 3 && wind > 0.08) {
            const current = windLine.findIndex(source => Math.hypot(p.x - source.x, p.z - source.z) < 4)
            if (current !== -1 && m.brain.lastGust !== current) {
              m.brain.lastGust = current
              this.tell('updraft', m.id, current)
            }
          }
          if (wind > 0) rb.applyImpulse(xyz(0, wind * 13.4 * dt * a.mass, 0), true)
        }
      }
    }
    this.sanctuary?.step()
    this.key?.follow()
    this.world.step()
    if (this.titan) {
      if (!this.arrival || this.t > returnLift.surface) this.titan.step(dt)
      this.outer.step()
    }
    for (const m of this.members.values()) {
      const p = m.pet.rb.translation(),
        v = m.walker.body.translation()
      if (this.pier) {
        if (!Number.isFinite(p.x + p.y + p.z + v.x + v.y + v.z) || p.y < -1 || v.y < -1) this.make(m.id)
        continue
      }
      if ((p.y < -2 && m.brain.cross?.phase !== 'fall') || p.y > 43 || !Number.isFinite(p.x + p.y + p.z)) {
        const retryFlight = this.stage === 3 && m.brain.mode === 'task'
        const wind = retryFlight && m.brain.path === 'direct' && m.pet.a.lift >= 0.82
        this.respawn(m, 'wait', retryFlight)
        if (wind) m.brain.offer = 'direct'
        m.brain.reason = 'Missed the far side. Try more wing area or less weight.'
      }
      if (m.mounted == null && (v.y < -2 || v.y > 36 || !Number.isFinite(v.x))) this.recover(m)
    }
    this.crossThreshold()
    if (this.waking !== null) {
      const age = this.t - this.waking
      const here = [...this.members.values()].every(m => m.brain.hold > 0.48)
      if (!this.chirp && ((here && age > 4.15) || age > 9.6)) {
        this.chirp = this.t
        this.tell('rise', this.deliveredBy)
      }
      if (this.chirp && this.t - this.chirp > returnLift.transfer) {
        this.progress = done
        this.chirp = 0
        this.begin(done)
      }
    }
  }
  describe() {
    const info = super.describe()
    for (const person of info.people) if (this.profiles.get(person.id)?.inStep) person.inStep = true
    this.sanctuary?.describe(info)
    return {
      ...info,
      examples: Object.fromEntries([...this.profiles].map(([id, profile]) => [id, profile.examples])),
      stories: Object.fromEntries([...this.profiles].map(([id, profile]) => [id, profile.story])),
      personalities: Object.fromEntries([...this.members].map(([id, m]) => [id, m.personality])),
      echoWalk: this.pier,
      garden: this.garden ? { ...this.garden, beds: this.garden.beds.map(b => b.slice()) } : null,
      expedition: true,
      walkIn: this.walkIn,
      arrival: this.arrival,
      stage: this.stage,
      progress: this.progress,
      cleared: this.cleared,
      charged: this.charged,
      fork: this.locks ? this.locks.index + 1 : 0,
      waking: this.waking !== null,
      deliveredBy: this.deliveredBy,
    }
  }
  sample() {
    const s = super.sample()
    for (const p of s.players) {
      const m = this.members.get(p.id),
        b = m.brain
      if (m.signal != null) {
        const t = this.t - m.signal
        p.walker.signal = ease(0, 0.22, t) * (1 - ease(0.86, 1.25, t))
      }
      if (this.locks?.id === p.id) express(this.locks, p.pet, this.t)
      if (b.mode === 'task') {
        // Alert, lift the chin, answer the trainer and release into the first stride.
        p.pet.alert = ease(0.02, 0.173, b.age) * (1 - ease(0.34, 0.63, b.age))
        p.pet.jaw = Math.max(p.pet.jaw, 0.48 * ease(0.106, 0.18, b.age) * (1 - ease(0.22, 0.33, b.age)))
      }
      if (b.prompt || b.consider) {
        const t = this.t - (b.prompt || b.consider).at
        p.pet.alert = 0.26 + 0.55 * ease(0, 0.27, t) * (1 - ease(0.32, 1.16, t)) + 0.12 * Math.sin(3 * t)
        p.pet.jaw = Math.max(p.pet.jaw, 0.37 * ease(0, 0.12, t) * (1 - ease(0.185, 0.51, t)))
      }
      p.mind = {
        mode: b.mode,
        prompt: b.prompt || undefined,
        consider: b.consider || undefined,
        tried: m.tried === this.epoch || undefined,
        received: b.received?.until > this.t ? b.received : undefined,
        idea: m.idea || undefined,
        yard: b.yard ? { scene: b.yard.scene, path: b.yard.path, beat: b.yard.beat } : undefined,
        age: b.age,
        phase: b.phase,
        reason: b.reason,
        offer: b.offer,
        path: b.path,
        waiting: b.waiting,
        question: b.question,
        watching: b.fork?.side,
        watchingFor: b.fork?.age,
        landed: m.landed || undefined,
        startled: m.startledUntil > this.t || undefined,
        point: b.mode === 'point' ? b.point : null,
        hold: b.hold,
      }
      if (this.pier) p.lane = echoSample(m)
      showEncounter(b, p.pet, p.mind)
      showSpan(this, m, p.mind)
      if (b.cross?.phase === 'fall' && this.span?.id === m.id && this.span.splash) {
        const age = this.t - this.span.splash.at
        p.pet.paddling = age
        p.pet.alert = ease(0.105, 0.286, age) * (1 - ease(0.59, 1.14, age))
      }
      if (b.decision && b.age < b.nextChoice)
        p.mind.habit = {
          choice: b.decision.choice,
          mask: b.decision.mask,
          scene: b.decision.mood?.scene,
          attention: b.decision.mood?.attention,
          checking: !!b.decision.mood?.linger && b.age < b.decision.begin + b.decision.mood.linger,
        }
      if (b.spontaneous && b.age < 4.25) p.mind.habit = b.spontaneous
      if (m.reward != null && this.t - m.reward < 1.26) {
        const elapsed = this.t - m.reward
        p.pet.praise = elapsed
        p.pet.alert = Math.max(p.pet.alert || 0, Math.sin((elapsed * Math.PI) / 1.26))
      }
      p.mounted = m.mounted
      p.riders = m.passengers.map(v => v.id)
      if (m.mounted != null) {
        const host = this.members.get(m.mounted),
          rider = host.passengers.find(r => r.id === m.id)
        const { seat: v } = rider,
          u = host.pet.a.u,
          rb = host.pet.rb
        p.walker.ride = xyz(v.x * u, (v.y + 0.54) * u, v.z * u)
        p.walker.seatYaw = twist(v)
        p.walker.p = at(rb.translation(), rb.rotation(), p.walker.ride.x, p.walker.ride.y, p.walker.ride.z)
        p.walker.yaw = angles(rb.rotation()).yaw + p.walker.seatYaw
      }
    }
    this.sanctuary?.sample(s)
    return {
      ...s,
      echoWalk: !!this.pier,
      garden: this.garden ? { hello: this.hello, won: this.gardenWin } : undefined,
      opened: [...this.opened],
      locks: hallFrame(this),
      span: this.span ? { ...this.span } : undefined,
      brake: this.brake ?? undefined,
      friendAsked: this.friendAsked ?? undefined,
      stage: this.stage,
      charged: this.charged,
      cleared: this.cleared,
      waking: this.waking === null ? 0 : this.t - this.waking,
      answer: this.chirp ? Math.max(0, this.t - this.chirp - returnLift.echo) : 0,
    }
  }
}
