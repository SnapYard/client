import * as T from 'three'
import { hangGardens } from './summit.mjs'
import { spill, standards } from './spill.mjs'
import { horizon } from './headland.mjs'
import { beams, candles, motes } from './temple-air.mjs'
import { fixtures } from '../sim/transit.mjs'
import { deepWater } from './deep.mjs'
import { scenery } from './scenery.mjs'
import { engineRoom } from './echo-heart.mjs'
import { LockRoom } from './lock-room.mjs'
import { dust } from './ascent.mjs'
import { brakePad, lockDepth, rings, windLine } from '../sim/paths.mjs'
import { FriendGate } from './friend-gate.mjs'
import { gateDown } from '../sim/friend-gate.mjs'
import { Causeway, vaultGuide } from './causeway.mjs'
import { thermalRibbons } from './thermals.mjs'
import { Batch, flat, round, block } from './mesh.mjs'
import { edge, plastic, alloy } from './sculpt.mjs'
import { rotation, TAU } from '../sim/math.mjs'
import { ease } from '../sim/parts.mjs'
import { gears, gearYaw } from '../sim/course.mjs'
import { bridgePitch, masonry, shutters, offsetFor, slideFor, islandBounds } from '../sim/grounds.mjs'
import { landmarks as L, doors, objective } from '../sim/trials.mjs'
const gold = 0xffb245,
  brass = 0xb77537,
  light = 0xffe8a7,
  mint = 0x62ffdf,
  deep = 0x192d3c,
  slate = 0x395166

const sides = [-1, 1]
const zAxis = rotation(0, Math.PI * 0.5)
function ring(b, x, y, z, r, depth, width, c, axis = 0, n = 36, arc = 1) {
  for (let j = 0; j < n * arc; j++) {
    const a = ((j + 0.5) * TAU) / n,
      dx = Math.cos(a) * r,
      dy = Math.sin(a) * r
    if (axis === 0) b.add(x + dx, y + dy, z, width, ((TAU * r) / n) * 1.018, depth, c, rotation(0, 0, a))
    else b.add(x + dx, y, z + dy, width, depth, ((TAU * r) / n) * 1.018, c, rotation(-a))
  }
}
export class Paddocks {
  constructor(parent, scene, info, view, { mech, mirror, makeKey }) {
    this.root = parent
    this.view = view
    this.stage = info.stage
    const cave = info.stage === 4
    scene.background.setHex(cave ? 0x334358 : 0xc9eaf2)
    scene.fog = new T.Fog(cave ? 0x385368 : 0xc0dfe3, cave ? 12 : 26, cave ? 53 : 131)
    this.blocks = masonry()
    this.doors = shutters()
    this.boxes = [...this.blocks, ...this.doors.map(b => ({ ...b }))]
    this.boxes.push(...fixtures(info.stage))
    if (cave) {
      this.guide = vaultGuide(parent)
      this.friendGate = new FriendGate(parent)
      this.lockRoom = new LockRoom(parent)
      this.dust = dust(parent)
    }
    if (this.stage === 2 || this.stage === 3) this.causeway = new Causeway(parent, this.boxes)
    this.section = () => {}
    this.portal = doors.map(() => new T.Group())
    this.gears = this.stage < 2 ? mech(parent) : []
    this.mirror = this.stage === 0 ? mirror(parent, view) : null
    this.key = makeKey(parent)
    this.key.scale.setScalar(1.35)
    this.spark = new T.Group()
    parent.add(this.spark)
    const spark = new Batch(this.spark, 10, edge, flat)
    spark.add(0, 0, 0, 0.143, 0.143, 0.143, 0xffde6e, rotation(0, 0.78, 0.68))
    for (const s of sides) {
      spark.add(s * 0.117, 0, 0, 0.029, 0.085, 0.085, light)
      spark.add(0, s * 0.117, 0, 0.085, 0.029, 0.085, light)
      spark.add(0, 0, s * 0.117, 0.085, 0.085, 0.029, light)
    }
    spark.finish()
    this.core = new T.Group()
    parent.add(this.core)
    const rock = new Batch(this.core, 24, edge, plastic)
    rock.add(0, 0, 0, 0.557, 0.557, 0.557, slate)
    for (const s of sides) {
      rock.add(s * 0.282, 0, 0, 0.064, 0.567, 0.52, gold)
      rock.add(0, s * 0.291, 0, 0.524, 0.072, 0.59, brass)
      rock.add(0, 0, s * 0.292, 0.553, 0.524, 0.068, 0x789091)
      rock.add(0, 0, s * 0.328, 0.242, 0.242, 0.043, light, rotation(0, 0, 0.785))
    }
    rock.mesh.castShadow = true
    rock.finish()
    this.column = new T.Group()
    if (cave) {
      parent.add(this.column)
      this.seal = new T.Group()
      parent.add(this.seal)
      this.seals = new Batch(this.seal, 28, round, alloy, true)
      this.art = scenery(parent, 'vault', set => {
        this.seal.add(set.groups.get('manta door'))
        this.column.add(set.groups.get('coil lift'))
        const roof = set.groups.get('sluice covers'),
          walls = set.groups.get('sluice walls')
        this.section = f => {
          roof.visible = f < 0.13
          walls.scale.y = 1 - 0.93 * f
          walls.position.y = 9.6 * 0.93 * f
        }
        scene.background.setHex(0x091c35)
        scene.fog = new T.FogExp2(0x092242, 0.0236)
        this.friendGate.mount(set)
        this.lockRoom.mount(set)
        this.engine = engineRoom(set, view.reduced)
        deepWater(set)
        const sparks = candles(set.root, set.marks, set.time)
        beams(set.root, set.marks, set.time)
        motes(set.root, [0, 9.64, -172.5, 24, 9.26, 84.24], sparks, set.time)
      })
    } else {
      const canyon = info.stage >= 2
      this.art = scenery(parent, canyon ? 'canyon' : 'portico', set => {
        this.portal.forEach((group, i) => {
          const next = set.groups.get('gate' + i)
          if (next) {
            next.position.copy(group.position)
            this.portal[i] = next
          }
        })
        if (canyon) {
          this.causeway?.rig(set)
          const span = set.groups.get('viaduct')
          span.visible = false
          this.viaduct = Array.from({ length: 24 }, () => {
            const section = span.clone()
            section.rotation.x = bridgePitch
            section.scale.z = 1 / Math.cos(bridgePitch)
            set.root.add(section)
            return section
          })
        }
        scene.fog = new T.FogExp2(canyon ? 0xcceee6 : 0xffeacc, canyon ? 0.0105 : 0.012)
        horizon(set.root, set.time, canyon ? -2.466 : -7)
        spill(set.root, set.marks, set.time)
        standards(set.root, set.marks, set.time)
        const embers = candles(set.root, set.marks, set.time)
        beams(set.root, set.marks, set.time)
        motes(set.root, canyon ? [0, 1, -88, 26, 17, 60] : [0, 0.24, -12, 22, 8, 51], embers, set.time)
      })
    }
    if (this.stage === 3 || this.stage === 4) {
      const wind = new Batch(parent, 384, block, flat, true)
      const inVault = this.stage === 4
      const ribbons = inVault ? null : thermalRibbons(parent)
      this.currents = s => {
        const sources = inVault ? rings : windLine
        wind.mesh.visible = !s.waking && !s.locks && !s.cleared && (!inVault || s.charged)
        ribbons?.(s, wind.mesh.visible)
        if (!wind.mesh.visible) return
        const local = !inVault && s.players.find(m => m.id === 0)
        const flyer = local && (s.players.find(m => m.id === local.mounted) || local).pet.p
        const eye = this.view.camera.position
        for (const [idx, p] of sources.entries()) {
          // Keep the path open down the middle. The vault keeps its
          // mint tracer. The warm air at the gorge has a golden rim.
          const radius = inVault ? 1.4 : 2.23
          const time = s.t + idx * 0.633
          // Open the near rim around the rider. Use the actual view direction
          // so the glider stays clear even when the player orbits the camera.
          const inside = flyer ? 1 - ease(1.72, 3.72, Math.hypot(flyer.x - p.x, flyer.z - p.z)) : 0
          const dx = eye.x - p.x,
            dz = eye.z - p.z
          const length = radius * Math.max(0.07, Math.hypot(dx, dz))
          for (const sign of sides) {
            for (let j = 0; j < 17; j++) {
              const theta = sign * (0.48 + j * 0.13) + time * 0.25
              const x = p.x + Math.sin(theta) * radius
              const z = p.z + Math.cos(theta) * radius
              const show = 1 - inside * ease(-0.04, 0.57, ((x - p.x) * dx + (z - p.z) * dz) / length)
              if (show < 0.038) continue
              wind.add(
                x,
                p.y,
                z,
                0.145 * radius * show,
                inVault ? 0.069 : 0.09 * show,
                0.075 * show,
                j < 4 ? light : inVault ? mint : gold,
                rotation(theta),
              )
            }
          }
          for (let j = 0; j < 15; j++) {
            const f = (j * 0.378 + time * (0.37 + 0.049 * (j % 5))) % 1
            const r = radius * (0.54 + (j % 4) * 0.196) * (1.2 - 0.45 * f)
            const theta = j * 5.66 + time * 0.46 + f * 1.77
            const h = f * (inVault ? 3.84 : 9.58)
            const rad = 0.074 * Math.sin(Math.PI * f)
            const x = p.x + Math.sin(theta) * r,
              z = p.z + Math.cos(theta) * r
            wind.add(
              x,
              p.y + h - (inVault ? 2.5 : 5.85),
              z,
              rad,
              rad * (inVault ? 2.34 : 1.28),
              rad,
              inVault ? (j % 3 ? 0xb4f8ed : mint) : j % 3 ? 0xffdf7b : 0xfffdc1,
              rotation(theta, 0, inVault ? -0.28 : 0.785),
            )
          }
        }
        wind.finish()
      }
    }
    this.live = new Batch(parent, 480, undefined, flat, true)
  }
  sync(s) {
    if (this.art?.set) {
      const set = this.art.set
      set.time.value = s.t
      const eye = this.view.camera.position
      if (this.mirror) this.mirror.visible = eye.z < 5.8 && eye.z > -6.04 && Math.abs(eye.x) < 6
      if (this.stage < 2) set.groups.get('hoist').visible = eye.z < 3.2
    }
    this.dust?.(s)
    this.lockRoom?.sync(s, this.view.camera)
    this.causeway?.sync(s)
    this.currents?.(s)
    this.guide?.(s)
    this.friendGate?.sync(s)
    const { live } = this
    this.boxes.axisHeight = 0.45 - lockDepth(s.brake, s.t) * 1.08
    this.gears.forEach((v, i) => {
      v.position.y = this.boxes.axisHeight
      v.rotation.y = gearYaw(i, s.t)
    })
    if (s.brake != null && this.stage === 0) {
      const fraction = lockDepth(s.brake, s.t)
      ring(live, brakePad.x, 0.051, brakePad.z, 0.4, 0.019, 0.026, mint, 1, 24, fraction)
      for (const [index, g] of gears.entries()) {
        const completion = Math.min(1, Math.max(0, (s.t - s.brake - 0.21 * index) * 1.8)) * fraction
        if (completion > 0) ring(live, g.x, 0.033, g.z, 0.969, 0.008, 0.034, mint, 1, 40, completion)
      }
    }
    const down = gateDown(s.friendAsked, s.t)
    for (const [i, b] of this.doors.entries()) {
      const lift = offsetFor(b, s.opened, down),
        y = b.y + lift
      const box = this.boxes[this.blocks.length + i]
      box.y = y
      box.x = b.x + slideFor(b, s.opened)
      if (b.gate === 5) {
        this.column.position.y = lift
        this.column.visible = lift > -6.95
      } else if (b.gate >= 6) {
        // The two interior forks and the keeper's gate are drawn by their own parts of the room.
        continue
      } else if (b.gate === 4) {
        if (this.seal) {
          this.seal.position.set(0, y, b.z)
          for (const k of [0, 1]) {
            const x = 4.56 * (k ? 1 : -1),
              lit = k ? s.opened[4] > 0 || !!s.locks : s.charged
            this.seals.add(x, -1, 0.889, 2.042, 0.24, 2.042, deep, zAxis)
            this.seals.add(x, -1, 1.07, 1.68, 0.22, 1.68, brass, zAxis)
            this.seals.add(x, -1, 1.232, 1.3, 0.21, 1.3, lit ? mint : gold, zAxis)
          }
          this.seals.finish()
        }
      } else if (b.gate === 3) {
        if (s.opened[2] === 0) continue
        if (this.viaduct) {
          const span = this.viaduct[b.i]
          span.visible = y > -2.61
          span.position.set(0, y, b.z)
        }
      } else {
        const frame = this.portal[b.gate],
          d = doors[b.gate]
        frame.position.set(0, d.y + lift, d.z)
      }
    }
    for (const [i, d] of doors.entries()) {
      if (this.stage >= 4 || this.stage < 2 !== i < 2) continue
      const warm = s.opened[i]
      for (const sign of sides)
        for (let j = 0; j < 6; j++) {
          live.add(
            (d.w * 0.5 + 0.38) * sign,
            d.y + (j * d.h) / 6 + 0.89,
            d.z + 1.875,
            0.224,
            0.79,
            0.083,
            warm > j / 6 ? mint : gold,
          )
        }
    }
    const item = s.key
    // These segments follow continuous time in contact, including when a
    // friend's companion is the one holding the core. A slip drains the ring.
    if (item && (this.stage === 1 || this.stage === 4)) {
      const press = this.stage === 1
      const pad = press ? L.press : L.cradle
      const fill =
        item.delivered || s.charged || s.cleared ? 1 : s.players.find(p => p.id === item.holder)?.mind?.settle || 0
      if (fill > 0) {
        const radius = press ? 2.07 : 1.46
        const y = press ? 4.8 : 9.6
        ring(live, pad.x, y + 0.076, pad.z, radius * 0.78, 0.058, radius * 0.096, mint, 1, 36, fill)
        for (const side of sides)
          live.add(pad.x + side * radius * 0.87, y + 0.11, pad.z, 0.19 * radius, 0.046, 0.28 * radius, mint)
      }
    }
    this.key.visible = !!item && this.stage === 0
    this.spark.visible = !!item && this.stage === 4
    this.core.visible = !!item && this.stage === 1
    if (item) {
      const prop = this.stage === 1 ? this.core : this.stage === 4 ? this.spark : this.key
      prop.position.copy(item.p)
      prop.rotation.y = item.holder == null ? s.t * 1.39 : 0
      if (item.holder == null && !item.delivered) {
        const r = this.stage === 1 ? 0.62 : 0.229
        ring(
          live,
          item.p.x,
          item.p.y - (this.stage === 1 ? 0.277 : 0.05),
          item.p.z,
          r + 0.02 * Math.sin(s.t * 3),
          0.019,
          0.028,
          gold,
          1,
          24,
        )
        prop.position.y += 0.045 + 0.04 * Math.sin(s.t * 3.25)
      }
    }
    this.engine?.(s, live)
    for (const p of s.players)
      if (p.mind?.point) {
        const v = p.mind.point
        ring(live, v.x, v.y + 0.045, v.z, 0.54 + 0.07 * Math.sin(s.t * 4), 0.043, 0.058, mint, 1, 18)
      }
    const aim = s.cleared || s.waking || s.locks ? null : objective(s.stage, s.charged),
      spot = L[aim]
    if (spot && (s.stage === 2 || s.stage === 3 || aim === 'socket')) {
      const y = spot.y + (aim === 'socket' ? 0 : 1.36) + 0.17 * Math.sin(s.t * 3)
      for (const sign of sides)
        live.add(spot.x + 0.239 * sign, y, spot.z, 0.644, 0.19, 0.17, light, rotation(0, 0, 0.63 * sign))
    }
    this.live.finish()
  }
}

// Open gates share the same construction as the training course. All their
// play-space bounds live in deck coordinates along with the players and pets.
export class Habitat {
  constructor(parent, floor) {
    this.boxes = islandBounds()
    this.art = scenery(parent, 'crown', set => {
      floor.add(set.groups.get('Lookout'))
      hangGardens(set)
    })
    this.ball = new T.Group()
    parent.add(this.ball)
    const toy = new Batch(this.ball, 4, round, flat)
    toy.add(0, 0, 0, 0.16, 0.15, 0.16, 0xff9718)
    toy.add(0, 0, 0, 0.178, 0.062, 0.178, 0xffec81)
    toy.add(0, 0, 0, 0.156, 0.17, 0.156, 0xffcc49, zAxis)
    toy.finish()
  }
  sync(s) {
    if (this.art?.set) this.art.set.time.value = s.t
    this.ball.visible = !!s.ball
    if (s.ball) {
      this.ball.position.copy(s.ball.p)
      this.ball.rotation.set(s.t * 2.74, s.t * 1.75, 0)
    }
  }
}
