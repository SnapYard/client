import * as T from 'three'
import { Batch, flat, block } from './mesh.mjs'
import { edge, plastic } from './sculpt.mjs'
import { keeper } from './keeper.mjs'
import { roost, towerBell } from './sentries.mjs'
import { rotation, TAU } from '../sim/math.mjs'
import { ease, mix } from '../sim/parts.mjs'
import { hall, laneX, archZ, forkZ, slide, footprint, facing } from '../sim/lock-layout.mjs'

const F = hall.floor,
  dark = 0x0a2238,
  sea = 0x3d7786
const gold = 0xeeb24e,
  cream = 0xfff4ba,
  mint = 0x73ffd9,
  rose = 0xff6354
const rim = facing.map(v => v.rim)
const pearl = facing.map(v => v.pearl)
const signs = [-1, 1]

const roll = a => rotation(0, 0, a)
const root = parent => {
  const group = new T.Group()
  parent.add(group)
  return group
}
function orbit(n, emit) {
  for (let j = 0; j < n; j++) {
    const a = (TAU * j) / n
    emit(Math.cos(a), Math.sin(a), a, j)
  }
}
function ring(g, x, y, z, r, width, depth, color, upright = false, n = 36) {
  orbit(n, (c, s, a) => {
    const arc = ((TAU * r) / n) * 1.046
    if (upright) g.add(x + r * c, y + r * s, z, width, arc, depth, color, roll(a))
    else g.add(x + r * c, y, z + r * s, width, depth, arc, color, rotation(-a))
  })
}

// A silhouette per door. The same emblems are on the two controls.
// Each dial, halo and shutter rides the physical gate, including in a replay.
function makeArch(parent, index, side, mounts) {
  const k = 2 * index + side - 1,
    x = laneX(side),
    z = archZ(index)
  const shutter = root(parent)
  shutter.position.z = z
  const dial = root(shutter)
  mounts.set('panel' + k, shutter)
  mounts.set('memory' + k, dial)
  const sparks = new Batch(dial, 16, block, flat, true)
  return (s, q, age) => {
    const active = q?.index === index && q.side === side
    const miss = active && !!q.miss
    const attempt = active && q.phase === 'read'
    const high = s.opened[5 + k]
    shutter.position.x = x + (high ? 0 : slide(s.opened, index))
    shutter.position.y = F + 3.5 + 7.16 * high
    shutter.visible = high < 1
    dial.position.z = 0.02 + 0.053 * Math.cos(s.t * 2.65 + k) + (attempt ? 0.12 : 0)
    dial.position.x = miss && q.phase === 'recoil' ? Math.sin(age * 32) * (1 - ease(0, 0.6, age)) * 0.203 : 0
    if (k === 0) dial.rotation.z = s.t * 0.112
    else if (k === 2)
      for (const sign of signs) {
        if (miss) {
          sparks.add(sign * 0.57, 0.05, 1.367, 0.43, 0.54, 0.065, dark)
          sparks.add(sign * 0.55 - 0.075, 0.15, 1.422, 0.14, 0.17, 0.057, cream)
        } else
          for (const v of signs)
            sparks.add(sign * 0.57 + v * 0.148, -0.03, 1.367, 0.36, 0.13, 0.076, dark, roll(v * 0.28))
      }
    sparks.finish()
  }
}

function path(parent, index, side, mounts) {
  const k = 2 * index + side - 1,
    x = laneX(side),
    z = archZ(index),
    color = rim[k]
  const at = i => {
    const { x, dz } = footprint(side, i)
    return { x, z: z + dz }
  }
  const pad = z + 3.27,
    sync = makeArch(parent, index, side, mounts)
  return (s, q, age, lit) => {
    sync(s, q, age)
    const chosen = index === q?.index && q.side === side
    const failed = chosen && q.miss
    const passed = chosen && (q.phase === 'pass' || q.phase === 'home')
    const tint = failed ? rose : passed ? mint : color
    if (!q || index !== q.index || (q.side && !chosen)) return
    for (let j = 0; j < 5; j++) {
      const pos = (s.t * (chosen ? 11 : 6) + j * 4) % 20
      const point = at(failed ? 17 - pos * 0.78 : passed ? 20 + pos : pos * 0.806)
      const r = 0.115 + 0.086 * Math.sin((pos * Math.PI) / 20)
      lit.add(point.x, F + 0.108, point.z, r, 0.049, r, tint, rotation(s.t))
    }
    if (q.phase === 'ready' && !index) {
      // The bell divides the demonstration into two windows. Neither
      // preview consults the answer or changes any timed collision gate.
      const clock = age % hall.cycle
      const u = clock - (side === 1 ? 0.32 : hall.previewBell + 0.14)
      if (u > 0 && u < 2.01) {
        const t = Math.min(1, u / 0.93)
        const r = 2.64 + 0.14 * Math.sin(t * Math.PI)
        ring(lit, x, F + 3.5, z + 1.01, r, 0.15 * (1 - ease(1.68, 2.01, u)), 0.033, tint, true)
        // A pair of footprints beats out the approach to the live pad.
        for (let j = 0; j < 5; j++) {
          if (j / 5 > t || t > j / 5 + 0.58) continue
          const slot = 5 + j * 2.54
          const p = at(slot)
          const toe = rotation(-Math.sign(x) * 0.69)
          const xx = p.x + (j % 2 ? 0.22 : -0.22)
          lit.add(xx, F + 0.144, p.z, 0.345, 0.067, 0.535, pearl[k], toe)
          lit.add(xx - Math.sign(x) * 0.214, F + 0.149, p.z + 0.29, 0.289, 0.065, 0.14, color, toe)
        }
        ring(lit, x, F + 0.098, pad, 0.2 + t * 1.18, 0.116, 0.034, pearl[k])
      }
    }
    if (chosen && q.phase !== 'out') {
      const fill = q.phase !== 'read' ? 1 : ease(0, index ? 1.64 : hall.strike, age)
      const r = 1.42
      orbit(36, (u, v, a, j) => {
        if (j / 36 < fill) lit.add(x + u * r, F + 0.091, pad + v * r, 0.123, 0.036, 0.216, tint, rotation(-a))
      })
    }
  }
}

// Move the stonework and the Rapier arches from the same opening fraction.
// Keep the extra dimensions out of the approach lanes until a lock accepts Pip.
function frame(group, index, mounts) {
  const frames = [-1, 0, 1].map(sign => {
    const joint = root(group)
    mounts.set('frame' + index + ':' + sign, joint)
    return { sign, joint }
  })
  return opened => {
    for (const { sign, joint } of frames)
      joint.position.set(sign * 13.05 + slide(opened, index, sign), 17.1, archZ(index))
  }
}

export class LockRoom {
  mount(set) {
    for (const [name, joint] of this.mounts) {
      joint.add(set.groups.get(name))
    }
  }
  constructor(parent) {
    const group = (this.group = root(parent))
    const moving = (this.moving = new Batch(group, 500, block, flat, true))
    const brasswork = new Batch(group, 196, edge, plastic, true)
    const mounts = (this.mounts = new Map())
    this.lanes = []
    this.frames = [frame(group, 0, mounts), frame(group, 1, mounts)]
    const f = forkZ(0)
    for (const i of [0, 1]) for (const s of [1, 2]) this.lanes.push(path(group, i, s, mounts))
    // A bell hangs between the clock faces, then a familiar Keeper
    // waits at the second junction. The voice is always accessible in text.
    const z = archZ(0)
    const swing = towerBell(group)
    const owl = roost(group)
    const stone = x => ({ x, y: F + 0.84, z: archZ(1) + 2.37 })
    const perch = stone(7.95),
      branch = stone(-7.95)
    const friend = keeper(group, false, perch)
    const seal = root(group)
    mounts.set('irises', seal)
    this.animate = (s, q, age) => {
      seal.position.set(0, F + 7.5 + 15 * ease(0, 1, s.opened[3]), -159.15 - hall.extension)
      const demo = q?.phase === 'ready'
      const clock = age % hall.cycle
      const sinceBell = demo ? clock - hall.previewBell : age - hall.strike
      const ringNow = q?.index === 0 && (q?.phase === 'read' || demo)
      const dx = slide(s.opened, 0)
      swing(dx, ringNow ? sinceBell : -1, s.t)
      if (ringNow)
        for (const growth of [0, 0.18]) {
          const u = sinceBell - growth
          if (u <= 0 || u > 0.58) continue
          ring(moving, dx, F + 4.13, z + 3.09, 0.51 + u * 3.76, 0.1 * (1 - u / 0.58), 0.04, cream, true, 28)
        }
      const reply = q?.phase === 'read' && q.index && q.calls
      const invited = demo && q.index && clock >= hall.previewCall
      const hello = invited
        ? s.t - (clock - hall.previewCall)
        : reply && age >= hall.hear
          ? q.at + hall.hear
          : q?.phase === 'pass' && q?.index && q.calls
            ? q.at - 0.77
            : null
      for (const [side, seat] of [
        [-1, branch],
        [1, perch],
      ]) {
        seat.x = side * 7.95 + 1.5 * slide(s.opened, 1, side)
        brasswork.add(seat.x, F + 0.38, seat.z, 2.46, 0.85, 2.06, sea)
        brasswork.add(seat.x, F + 0.77, seat.z, 2.65, 0.19, 2.21, gold)
        brasswork.add(seat.x, F + 0.42, seat.z + 1.04, 2.24, 0.36, 0.06, dark)
        for (const k of [-1, 0, 1])
          moving.add(seat.x + k * 0.44, F + 0.42, seat.z + 1.09, 0.17, 0.17, 0.06, rim[side < 0 ? 2 : 3], roll(0.785))
      }
      const disturb = q?.index && q?.side === 1
      // The owl wakes as Pip answers beside it, before the lock turns red.
      const shock = !disturb
        ? -1
        : reply
          ? age - hall.hear - 0.09
          : q.miss === 1 && q.phase === 'recoil'
            ? age + 0.68
            : -1
      owl(branch, s.t, demo && q.index ? clock - hall.previewOwl : -1, shock)
      friend(brasswork, moving, { t: s.t, players: s.players, locks: q, garden: { hello } })
      if (demo && q.index === 1) {
        // The owl sleeps. The lantern and its keeper exchange visible calls,
        // with no dependence on sound, hearing or reading the button labels.
        for (let j = 0; j < 3; j++) {
          const u = (age * 0.4 + j / 3) % 1
          const x = branch.x + 0.41 + 0.92 * u,
            y = F + 2.83 + 1.57 * u
          const a = branch.z + 0.86,
            w = 0.46 * Math.sin(u * Math.PI)
          for (const sign of signs) moving.add(x, y + sign * w * 0.44, a, w, w * 0.22, 0.07, pearl[2])
          moving.add(x, y, a, w * 0.215, w * 1.21, 0.07, pearl[2], roll(-0.66))
        }
        for (const back of [false, true]) {
          const a = clock - hall.previewCall - (back ? 1.17 : 0)
          if (a < 0 || a > 1.14) continue
          const t = a / 1.14,
            u = back ? t : 1 - t
          for (const r of [0.36, 0.68])
            ring(
              moving,
              laneX(2) + 2.57 * u,
              F + mix(3.5, 2.4, u) + Math.sin(t * Math.PI) * 1.28,
              archZ(1) + 2.78,
              r * Math.sin(t * Math.PI),
              0.068,
              0.042,
              back ? mint : cream,
              true,
              24,
            )
        }
      }
      if (q?.phase === 'read' && q.index) {
        for (const back of [false, true]) {
          const elapsed = age - (back ? hall.hear : 0.1)
          if (elapsed < 0 || elapsed > 0.69 || (back && !reply)) continue
          const p = s.players.find(o => o.id === q.id)?.pet.p
          if (!p) continue
          const t = elapsed / 0.69,
            u = back ? t : 1 - t
          ring(
            moving,
            mix(p.x, laneX(2) + 2.6, u),
            mix(p.y + 0.42, F + 2.41, u) + Math.sin(t * Math.PI) * 1.53,
            mix(p.z, archZ(1) + 2.6, u),
            0.15 + t * 0.54,
            0.042,
            0.032,
            back ? mint : cream,
            true,
            24,
          )
        }
      }
      for (let j = 0; j < 78; j++) {
        const a = j * 2.4 + 0.2 * Math.sin(s.t * 0.74 + j)
        const h = (j * 0.671 + s.t * 0.37) % 5
        const size = 0.052 * Math.sin(h * 0.627)
        moving.add(
          10.1 * Math.sin(a),
          F + h,
          f - ((j * 17.64) % 40),
          size,
          size,
          size,
          j % 3 ? gold : mint,
          rotation(a),
        )
      }
      brasswork.finish()
      moving.finish()
    }
  }
  sync(s) {
    this.group.visible = !!s.locks || !!s.waking
    if (!this.group.visible) return
    const q = s.locks,
      age = q ? s.t - q.at : 0
    for (const sync of this.frames) sync(s.opened)
    for (const lane of this.lanes) lane(s, q, age, this.moving)
    this.animate(s, q, age)
  }
}
