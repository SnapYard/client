import * as T from 'three'
import { hall } from '../sim/lock-layout.mjs'

import { orbit } from './preview.mjs'

import { cameraLimit } from '../sim/view.mjs'
import { clamp, ease, mix } from '../sim/parts.mjs'
import { help } from '../sim/friend-gate.mjs'
import { spring, angles, angMix } from '../sim/math.mjs'
import { Steady, followHeading, swing } from './steady.mjs'

const center = new T.Vector3()
/** Frame the local walker, their companion and the active obstacle. */
export class TrainerCamera {
  trainer(s, m, c, delta) {
    this.frameTrainer(s, m, c, delta)
    const steady = (this.steady ??= new Steady())
    if (c.eye) steady.clear()
    else steady.apply(this, c.pilot ? m.pet.p : m.walker.p, `${c.yaw} ${c.pitch} ${c.zoom} ${this.w} ${this.h}`, delta)
  }
  frameTrainer(s, m, c, delta) {
    if (s.locks) return this.locks(s, delta)
    this.hallShot = null
    const cam = this.camera,
      // While a small body is shown large, the view of it is from as much farther.
      { at: pt, times } = this.pedestals.seen(m),
      a = this.characters.get(m.id).a
    const close = (!s.garden && s.stage === 0 && pt.z < 5.05) || (s.stage === 4 && !s.charged && pt.z < -143)
    const vertical = cam.aspect < 0.77
    const focus = c.pilot || c.eye
    const player = m.walker.p
    const h = angles(m.pet.q).yaw
    const waking = s.waking > 0
    const carrying = s.key?.holder === m.id
    const hauling = s.stage === 1 && m.mind.mode === 'task'
    const byKey = !s.garden && s.stage === 0 ? ease(-3.3, -4.24, pt.z) : 0
    // Once the scout clears the arch, swing around gently so the player
    // sees the actual key in its jaws on the last steps home.
    const comingHome = carrying && !s.garden && s.stage === 0 ? ease(4.84, 6.35, pt.z) : 0
    const turnAside = hauling ? (carrying ? 1.06 : 0.49) : m.mind.reason ? 1.93 : byKey * 0.7 + comingHome * 1.72
    const asking = focus && !c.eye && s.stage === 0 && !s.garden && !s.echoWalk && !!(m.mind.prompt || m.mind.received)
    // As the scout turns to ask, keep the camera on this side of the wall.
    // Include the actual blue switch and the gold trail in the same shot.
    const state = (this.trained ??= {})
    const aside = asking ? (vertical ? 0.09 : 0.36) : focus ? h + (c.eye ? 0 : turnAside) : 0
    const angle = c.yaw + (c.eye ? (state.heading = aside) : followHeading(state, aside, delta))
    state.yaw ??= angle
    state.yaw = angMix(state.yaw, angle, 1 - Math.exp(-delta * (c.eye ? 11 : 5.7)))
    this.stats.cameraLimit = 1
    if (c.eye && a.eye && !waking) {
      this.projection(vertical ? 84 : 74, 0.008, 260)
      const f = this.eye.sample(m.pet, a, state.yaw, c.pitch, s.t, delta, 0.03)
      this.stats.cameraLimit = f.limit
      this.camPose = f
      cam.position.copy(f.p)
      cam.rotation.set(f.pitch, f.yaw, 0, 'YXZ')
      this.hiddenModel = this.characters.get(m.id).group
      this.hiddenModel.visible = false
      return
    }
    if (s.garden) {
      this.world.path.grid.mesh.visible = !!c.beds
      if (c.beds) {
        this.projection(42, 0.05, 199)
        center.set(0, 0, -2.84)
        orbit(cam, center, 0, -1.57075, Math.max(27.8, 34.7 / cam.aspect))
        return
      }
      const radius = Math.max(a.width, a.length)
      if (focus) {
        // Rise over a planter or a nearby builder instead of snapping
        // inside the pet. Keep the little visitor and the waving keeper
        // together in the shot as they greet each other.
        const other = this.world.path.friend
        const greet = m.mind.yard?.path === 'pal' ? ease(3.82, 1.85, Math.hypot(pt.x - other.x, pt.z - other.z)) : 0
        const approach = Math.atan2(pt.x - other.x, pt.z - other.z)
        if (greet < 0.05) state.side = null
        else if (!state.side) state.side = Math.sin(approach) < 0 ? -1 : 1
        const desired = swing(state, 'greet', state.yaw, approach + 1.02 * state.side + c.yaw, greet)
        const angle = (state.bearing = angMix(state.bearing ?? desired, desired, 1 - Math.exp(-5.2 * delta)))
        const d = clamp(2.48 + radius * 1.12 + greet * 0.38, 2.7, 12) * c.zoom * Math.max(1, 0.69 / cam.aspect)
        this.projection(vertical ? 69 : 53, 0.012, 190)
        center.set(
          mix(pt.x, other.x, greet * 0.45),
          mix(pt.y + 0.26, 0.71 + pt.y * 0.15, greet),
          mix(pt.z, other.z, greet * 0.45),
        )
        const base = clamp(0.145 - c.pitch - 0.135 * greet, 0.22, 1.41)
        const required = this.world.path.loft(center, angle, d, base, s.players)
        const before = state.lift ?? required
        state.lift = mix(before, required, 1 - Math.exp(-delta * (required > before ? 14 : 3.55)))
        orbit(cam, center, angle, -state.lift, d)
        const hit = cameraLimit('garden', this.eye.boxes, center, cam.position, s.t, 0.044)
        if (hit.k < 0.93) {
          state.lift = Math.max(state.lift, required)
          orbit(cam, center, angle, -state.lift, d)
        }
        this.stats.cameraLimit = hit.k
      } else {
        this.projection(vertical ? 66 : 53, 0.043, 190)
        const pitch = clamp(c.pitch - 0.215, -1.43, -0.085)
        const d = clamp(9.42 + radius * 0.7, 9.5, 14.7) * c.zoom * Math.max(1, 0.845 / cam.aspect)
        const toward = 0.355 * d * Math.cos(pitch)
        center.set(player.x - Math.sin(c.yaw) * toward, player.y + 0.27, player.z - Math.cos(c.yaw) * toward)
        orbit(cam, center, c.yaw, pitch, d)
      }
      return
    }
    if (m.lane) {
      // Keep both partners on screen while the owner moves ahead. The
      // launchpad stays at the top of frame until its beam retracts.
      const lane = m.lane
      const gap = Math.hypot(pt.x - player.x, pt.z - player.z)
      const lifted = lane.lit === 3 ? ease(0.35, 1.28, lane.age) : 0
      const x = focus ? pt.x : (player.x + pt.x) * 0.5
      const z = focus ? pt.z : (player.z + pt.z) * 0.5
      // When Brain opens it switches from the pair to a close view of
      // the waiting scout. Start from that subject, never the old midpoint.
      if (this.pairFrame?.focus !== focus) {
        state.yaw = angle
        this.pairFrame = {
          focus,
          x: { x, v: 0 },
          z: { x: z, v: 0 },
          span: { x: gap, v: 0 },
        }
      }
      const frame = this.pairFrame
      const span = spring(frame.span, gap, 9, delta)
      this.projection(vertical ? 65 : 53, 0.013, 220)
      const width = Math.max(0.39, cam.aspect)
      const range =
        (focus ? 1.78 : Math.max(6.12 + lifted * 1.6 + Math.max(0, span - 3.42) * 0.83, 6.84 / width, span * 1.16)) *
        c.zoom
      center.set(
        spring(frame.x, x, 13, delta),
        focus ? a.height * 0.44 : 0.73 + lifted * 1.48,
        spring(frame.z, z, 12, delta) + (focus ? 0 : -1.04 + Math.min(2.08, Math.max(0, span - 3.6) * 0.45)),
      )
      orbit(cam, center, state.yaw, clamp(c.pitch - (focus ? 0.05 : 0.394) + lifted * 0.21, -1.29, -0.1), range)
      const hit = cameraLimit('pier', this.eye.boxes, center, cam.position, s.t, 0.057)
      if (focus) cam.position.copy(hit.p)
      this.stats.cameraLimit = focus ? hit.k : 1
      return
    }
    const passage = m.mind.path || m.mind.offer
    const through =
      focus && s.stage === 4 && !s.charged && !c.eye && (passage === 'duct' || passage === 'vent') && !waking
    if (through) {
      const v = (state.channel ??= { x: pt.z < -143 ? 1 : 0, v: 0 })
      // Keep both ways in view while the gate is shut, until the friend has opened it. Then follow the scout.
      const opening =
        s.friendAsked != null ? s.t - s.friendAsked < help.open + 0.3 : passage === 'vent' && m.mind.path === 'vent'
      const u = clamp(spring(v, opening ? 0 : 1, vertical ? 3.8 : 6, delta), 0, 1)
      // The view of both ways is far off on an upright screen: come closer, behind Pip, to the friend and the gate. On a
      // wide one leave room for Pip above the buttons.
      const narrow = cam.aspect < 1
      const near = clamp(spring((state.helping ??= { x: 0, v: 0 }), opening ? 1 : 0, vertical ? 3.8 : 5, delta), 0, 1)
      // Tilt overhead while crossing the lintel, then smoothly rejoin the
      // chase camera facing the direction of travel. Keep the overhead map
      // north-up while the scout turns inside the dogleg.
      const exit = carrying ? ease(-143.56, -140.52, pt.z) : 0
      if (exit < 1) {
        state.fork = null
        const miss = !!m.mind.offer
        const cut = u * ease(-141.7, -143.4, pt.z)
        this.world.path.section(cut)
        // Pip comes back out facing the lens, half a turn from the map view.
        const front = swing(v, 'turn', c.yaw, state.yaw, exit)
        const approach = mix(c.yaw + 0.02 - (narrow ? 0.42 : 0) * near, front, u)
        const natural = Math.max(1.16, a.size * 1.82, a.height * 2.32)
        const distance = mix(
          mix(mix(6.12, narrow ? 6.4 : 6.9, near), Math.max(2.34, a.size * 2.26) + 1.7 * cut, u),
          natural,
          exit,
        )
        const lens = mix(1.4 - 0.32 * u - 0.65 * near * (1 - u), 0.78, exit)
        const height = mix(pt.y + 0.055, pt.y + Math.max(0.041, 0.16 * (a.height - a.stance)), exit)
        center.set(
          mix(-2.69 + (narrow ? 0.3 + 1.2 * near : 0), pt.x, u),
          mix(10.21 - (narrow ? 0.1 : 0.26) * near, height, u),
          mix(-142.18 + (narrow ? -0.9 : 0.62) * near, pt.z, u),
        )
        this.projection(vertical ? 65 : 56, 0.012, 260, miss && cam.aspect > 1.2 ? -0.116 : 0)
        orbit(
          cam,
          center,
          approach,
          clamp(c.pitch - 0.09 * (1 - exit) - 1.05 * cut, -1.52, -0.12),
          distance * c.zoom * Math.max(1, lens / cam.aspect),
        )
        if (exit > 0.88) cam.position.copy(cameraLimit('complex', this.eye.boxes, center, cam.position, s.t, 0.08).p)
        return
      }
    } else state.channel = state.helping = null
    // After a failed flight the animal turns back to the builder. Keep
    // the camera outside the cliff face and above the wing tips so the
    // missed landing and the other way up stay visible together.
    if (focus && m.mind.reason && !waking && (s.stage === 3 || (s.stage === 4 && s.charged))) {
      const coil = s.stage === 4
      const spread = Math.max(0, ...a.wings.map(w => (w.n + Math.abs(w.x)) * a.u))
      const range =
        Math.max(5.92, a.size * 2.07, spread * 2.92, a.height * 3.52) * c.zoom * Math.max(1, 0.96 / cam.aspect)
      const missed = (state.miss ??= { x: 0, v: 0, yaw: state.yaw })
      const v = clamp(spring(missed, 1, 5.2, delta), 0, 1)
      this.projection(vertical ? 65 : 56, 0.018, 344, cam.aspect > 1.29 ? -0.104 * v : 0)
      center.set(pt.x, pt.y + (m.mounted != null ? 0.89 : 0.33), pt.z - 0.88 * v)
      orbit(
        cam,
        center,
        swing(missed, 'turn', missed.yaw, c.yaw + (coil ? -0.57 : 0.64), v),
        clamp(c.pitch - 0.08 * v, -1.25, -0.08),
        range,
      )
      cam.position.copy(cameraLimit('complex', this.eye.boxes, center, cam.position, s.t, 0.09).p)
      return
    }
    state.miss = null
    const fork = !!m.mind.watching
    if (focus && (fork || state.fork?.x > 0.001) && !waking) {
      const times = (state.fork ??= { x: fork && m.mind.waiting ? 1 : 0, v: 0 })
      const progress = spring(times, fork ? 1 : 0, vertical ? 3.8 : 5.5, delta)
      const u = mix(0, 1, progress)
      const range = Math.max(1.16, a.size * 1.82, a.height * 2.32)
      const givingAdvice = !vertical && (m.mind.prompt || m.mind.received || m.mind.consider)
      const off = (state.atFork ??= { x: 0, v: 0 })
      const room = spring(off, givingAdvice ? 1 : 0, 8, delta)
      this.projection(vertical ? 65 : 56, 0.02, 260)
      center.set(mix(pt.x, -2.69, u), mix(pt.y + 0.09, 10.21 - 0.26 * room, u), mix(pt.z, -142.18 + 0.62 * room, u))
      orbit(
        cam,
        center,
        swing(times, 'turn', state.yaw, c.yaw + 0.02, u),
        clamp(c.pitch - 0.06 * u, -1.18, -0.1),
        mix(range, (6.12 + 0.88 * room) * Math.max(1, 1.47 / cam.aspect), u) * c.zoom,
      )
      return
    }
    const crossing = m.mind.cross
    const won = s.stage === 2 && s.cleared && s.span?.id === m.id && s.span.finished != null
    if (focus && (crossing || won) && !waking) {
      // Ease out from the airborne chase. The keeper and the brake are
      // part of the puzzle, so frame the paddock before following a turn.
      const phase = crossing?.phase
      const enter =
        phase === 'landed' && !crossing.id && s.span?.helper !== m.id ? ease(0, 1.2, s.t - crossing.since) : 1
      const racing = phase === 'run' || phase === 'fall' || won
      const helping = phase === 'seek' || phase === 'hold'
      const track = (state.cross ??= {
        drop: { x: 0, v: 0 },
        side: { x: racing ? 1 : 0, v: 0 },
        crab: { x: 0, v: 0 },
        brake: { x: 0, v: 0 },
        board: { x: 0, v: 0 },
      })
      if (phase === 'lesson') {
        track.side.x = track.side.v = track.drop.x = track.drop.v = 0
      }
      const side = spring(track.side, racing ? 1 : 0, 6, delta)
      const dive = spring(track.drop, phase === 'fall' ? 1 : 0, 9, delta)
      const crab = spring(track.crab, helping && crossing.path === 'duet' ? 1 : 0, 5.4, delta)
      const brake = spring(track.brake, helping && crossing.path === 'brake' ? 1 : 0, 5.4, delta)
      const board = spring(
        track.board,
        vertical && (m.mind.prompt || m.mind.received || m.mind.consider || phase === 'lesson') ? 1 : 0,
        9,
        delta,
      )
      const cheer = won ? ease(0, 1.78, s.t - s.span.finished) : 0
      const line = side * ease(-98, -104, pt.z)
      const descent = side * (1 - line)
      const chase = descent * (1 - dive)
      const yaw = 0.08 + side * 1.04 - 0.54 * crab + 0.51 * brake + 0.56 * line + 0.87 * cheer - 0.28 * dive
      const height = a.height * 0.3 + 0.11
      const distance = Math.max(
        9.72 + 2.43 * board - 3.26 * side - 2.02 * cheer + 1.55 * descent - 2.46 * (crab + brake),
        a.width * 2.33,
        a.height * 3.3,
      )
      const spread = Math.max(0, ...a.wings.map(b => (b.n + Math.abs(b.x)) * a.u))
      const basis = Math.max(1.16, a.size * 1.82, a.height * 2.32, spread * 2.44)
      this.projection(vertical ? 65 : 54, 0.018, 269, cam.aspect > 1.24 ? -0.117 * board : 0)
      const look = mix(
        0,
        1.98 - 2.48 * side - 2.25 * crab - 1.29 * brake + line * 0.54 - 0.97 * chase + 0.55 * dive,
        enter,
      )
      const x = pt.x * (0.88 + side * 0.12 - board * 0.64) + crab * 1.98 + board * 0.79
      const y = Math.max(pt.y, 1.24 - dive * 2.42) + height - 0.24 * enter - cheer * 0.685
      center.set(x, y, pt.z - look)
      const d = mix(basis, distance, enter) * c.zoom * Math.max(1, (0.82 + board * 0.16) / cam.aspect)
      // Slip between the piers while the deck is still high, then come
      // down to water level. Pip paddles across the frame toward us.
      const fall = phase === 'fall' ? s.t - crossing.since : 0
      const swim = ease(0.16, 1.45, fall)
      const pitch = clamp(c.pitch - enter * 0.224 + cheer * 0.24 - 0.067 * chase - 0.53 * dive, -1.21, -0.1)
      if (swim > 0) {
        center.set(mix(x, pt.x, swim), mix(y, pt.y + 0.29 * a.u, swim), mix(center.z, pt.z, swim))
      }
      const upClose =
        Math.max(a.u * 7.48, a.width * 1.32, a.length * 1.33, spread * 2.06) * Math.max(1, 1.04 / cam.aspect)
      orbit(
        cam,
        center,
        swing(
          track,
          'dive',
          swing(track, 'turn', state.yaw, c.yaw + yaw, enter),
          1.78 + 0.1 * Math.sin(c.yaw),
          ease(0.045, 0.73, fall),
        ),
        mix(pitch, -0.37, swim),
        mix(d, upClose, swim),
      )
      // The finish dais is a short distance from the gilded sun wall.
      // As the victory orbit rounds its last corner, slide across its face.
      // The banner poles stand at ±5.12 m. In portrait a longer camera
      // arm would run right through their turquoise lanterns.
      if (line > 0 && cam.position.z < -106.28 && !swim) {
        const deltaZ = -106.28 - cam.position.z
        const z = -106.28 - 0.63 * Math.tanh(deltaZ / 0.63)
        const target = Math.max(0, cam.position.distanceToSquared(center) - (z - center.z) ** 2)
        const dx = cam.position.x - center.x
        const dy = cam.position.y - center.y
        const len = Math.hypot(dx, dy)
        if (len > 0.00001) {
          const k = Math.sqrt(target) / len
          const xx = dx * k
          const capped =
            Math.abs(xx) > 3.54 ? Math.sign(xx) * (3.54 + 0.62 * Math.tanh((Math.abs(xx) - 3.54) / 0.62)) : xx
          const yy = Math.min(dy * k, 4.24 + 0.14 * (Math.abs(xx) - Math.abs(capped)))
          cam.position.set(center.x + capped, center.y + yy, z)
          cam.lookAt(center)
        }
      }
      if (fall > 0) {
        const clear = ease(0.045, 0.52, fall)
        const camera = cam.position
        // Once below the deck, stay inside its rails. Especially important
        // for a tiny slow scout falling right against the first riser.
        const above = ease(0.6, 1.12, fall) * (1 - ease(1.25, 1.73, fall))
        camera.y += 0.39 * above
        camera.x = mix(camera.x, clamp(camera.x, -2.46, 2.46), clear)
        camera.z = mix(camera.z, clamp(camera.z, pt.z - 0.74, Math.min(-90.14, pt.z + 0.39)), clear)
        cam.lookAt(center)
      }
      return
    }
    state.cross = null
    const narrow = focus && close
    this.projection(narrow ? 68 : vertical ? 66 : waking ? 60 : 56, narrow ? 0.008 : 0.025, 344)
    let pitch = c.pitch
    let range
    let y
    if (waking) {
      const settle = ease(0.1, 3.55, s.waking)
      const reply = ease(0, 1.37, s.answer)
      // Frame the approach from above the service column, then descend
      // between the pillars behind the companion as the Heart answers.
      const gather = ease(0, 2.82, s.waking)
      const arrival = ease(2.21, 3.88, s.waking) * (1 - ease(4, 5.49, s.waking))
      center.set(0, 10.65 + 2.54 * gather + 0.68 * reply - 0.32 * arrival, -161.6 - hall.extension - 2.91 * gather)
      const r = 16.42 - 5.22 * settle + 1.26 * reply + 1.34 * arrival
      this.projection(Math.max(54 + 6 * gather, (360 / Math.PI) * Math.atan(0.54 / cam.aspect)), 0.04, 245)
      cam.position.set(0, mix(14.42, 12.63, settle) + 0.44 * reply, -164.34 - hall.extension + r)
      cam.lookAt(center)
      return
    } else if (s.cleared && s.stage === 3 && m.mounted != null && !focus) {
      center.set(0, 10.9, -111.7)
      cam.position.set(-3.81, 14.9, -121.95)
      cam.lookAt(center)
      return
    } else if (focus) {
      const slope = s.stage === 1 && pt.z < -23 && pt.z > -39
      y = pt.y + Math.max(0.041, 0.16 * (a.height - a.stance)) + (m.mounted != null ? 0.87 : 0)
      const d = c.zoom * Math.max(1, 0.78 / cam.aspect)
      const spread = Math.max(0, ...a.wings.map(b => (b.n + Math.abs(b.x)) * a.u))
      const usual = Math.max(1.16, times * Math.max(a.size * 1.82, a.height * 2.32, spread * 2.44))
      const linger = s.stage === 1 && !!m.mind.reason
      const lookout = s.stage === 3 ? ease(-82, -67, pt.z) : 0
      range = (narrow ? Math.min(0.976, usual) : usual) * d * (hauling || linger ? 1.27 : 1) * (1 + 0.09 * lookout)
      pitch = clamp(c.pitch + (slope ? 0.081 : 0) + 0.069 * lookout, -1.29, -0.05)
      if (!this.camY || Math.abs(y - this.camY.x) > 1.45) this.camY = { x: y, v: 0 }
      center.set(pt.x, spring(this.camY, y, 17, delta), pt.z)
      state.ask = mix(state.ask || 0, asking ? 1 : 0, 1 - Math.exp(-delta * 7))
      if (state.ask > 0.001) {
        const u = state.ask
        center.x -= u * (vertical ? 0.66 : 0.54)
        center.y -= u * (vertical ? 0.06 : 0.04)
        center.z -= u * 0.15
        range = mix(range, Math.max(range, (vertical ? 2.42 / cam.aspect : 2.65) * c.zoom), u)
        pitch -= u * (vertical ? 0.18 : 0.04)
      }
    } else {
      range = (s.stage === 0 ? 8.02 : s.stage === 4 ? 6.68 : 6.15) * c.zoom * Math.max(1, 0.658 / cam.aspect)
      const launch = s.stage === 2 || s.stage === 3 ? ease(-65, -55.3, player.z) : 0
      const focusY =
        player.y + (s.stage === 0 ? 2.53 : s.stage === 1 ? 1.58 : 1.14 + launch * 1.06 + (s.stage === 4 ? 1.544 : 0))
      if (s.stage === 0) {
        const reveal = ease(5.4, 8.1, player.z)
        pitch += 0.272 * reveal
        this.projection(vertical ? 68 : 56 + reveal * 7, 0.02, 344)
      } else if (s.stage === 1) pitch += 0.097
      else if (s.stage === 4) {
        pitch += 0.051
        this.projection(vertical ? 69 : 61, 0.02, 244)
      } else if (launch > 0) {
        pitch -= 0.066 * launch
        this.projection(vertical ? 68 : 56 + launch * 5, 0.02, 344)
      }
      if (!this.camY || Math.abs(this.camY.x - focusY) > 2) this.camY = { x: focusY, v: 0 }
      const offset = 1.07 * Math.max(0.63, Math.min(1, cam.aspect))
      center.set(
        player.x + offset * Math.cos(c.yaw),
        spring(this.camY, focusY, 16, delta),
        player.z - offset * Math.sin(c.yaw),
      )
    }
    orbit(cam, center, state.yaw, pitch, range)
    const hit = cameraLimit('complex', this.eye.boxes, center, cam.position, s.t, narrow ? 0.032 : 0.09)
    cam.position.copy(hit.p)
    if (this.handoff) {
      const from = this.handoff
      const t = ease(0, 0.75, s.t - from.time)
      if (t === 1 || !focus || waking || s.stage !== 0) this.handoff = null
      else {
        cam.position.lerp(from.position, 1 - t)
        cam.quaternion.slerp(from.angle, 1 - t)
        this.projection(mix(from.fov, cam.fov, t), cam.near, cam.far)
      }
    }
    this.stats.cameraLimit = hit.k
    if (focus && hit.k < 0.25 && !waking) {
      this.hiddenModel = this.characters.get(m.id).group
      this.hiddenModel.visible = false
    }
  }
}
