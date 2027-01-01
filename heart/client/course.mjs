import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { Batch, pose, round, flat } from './mesh.mjs'
import { at } from '../sim/math.mjs'
import { stoneTop } from '../sim/headland.mjs'
import { Scutes } from './scutes.mjs'
import { Guardian } from './guardian.mjs'
import { Tailwater } from './tailwater.mjs'
import { ReturnShaft, carryDeck, landing } from './ascent.mjs'
import { returnLift, glanceBack } from '../sim/return-lift.mjs'
import { Sea } from './swell.mjs'
import { edge, plastic, deckTile, alloy } from './sculpt.mjs'
import { expression } from './expression.mjs'
import { Cable } from './cable.mjs'
import { Paddocks, Habitat } from './paddocks.mjs'
import { Garden } from './garden.mjs'
import { EchoPier } from './pier.mjs'
import { TAU, rotation } from '../sim/math.mjs'
import { gear, gears, gearYaw, home, gates, mirrorZ, surfaces } from '../sim/course.mjs'
import { packTitan, titanPose } from '../sim/titan.mjs'

const tones = [
  0xc5d1cb, 0x8eafb7, 0x527886, 0x385566, 0x172e3c, 0xeda755, 0x63b9b3, 0x7dfff4, 0xfb6b57, 0x05101b, 0xffffff,
]
const colors = {
  ground: 0xc9d1d1,
  wall: 0xb3bfc2,
  rail: 0x819399,
  step: 0xb0bdc2,
  post: 0x909ea2,
  roof: 0x959fa5,
  grate: 0x677781,
  mirror: 0x626c72,
  end: 0xa6b3b9,
  gate: 0xb3bfc2,
  lintel: 0xa6b6ba,
}
export function grid(parent, width, depth, spacing, color, z = 0, thick = 0.017) {
  const marks = new Batch(parent, Math.ceil(width / spacing) + Math.ceil(depth / spacing) + 4)
  for (let i = 0; i <= width / spacing; i++) marks.add(i * spacing - width * 0.5, 0.002, z, thick, 0.002, depth, color)
  for (let i = 0; i <= depth / spacing; i++)
    marks.add(0, 0.002, z + i * spacing - depth * 0.5, width, 0.002, thick, color)
  marks.finish()
}
function mech(parent, wheels = gears) {
  const result = []
  for (const g of wheels) {
    const wheel = new T.Group()
    parent.add(wheel)
    wheel.position.set(g.x, 0.45, g.z)
    // The full rim and the fourteen teeth use the dimensions of the Rapier
    // hull. Raised rims and plates sit just inside its swept profile.
    const bars = new Batch(wheel, gear.n * 6 + 9, edge, alloy)
    const shafts = new Batch(wheel, gear.n + 16, round, alloy)
    const steel = 0x143947,
      gold = 0xffbf59,
      dark = 0x081e30,
      brass = 0xb25b28
    const diameter = gear.r * 2,
      cap = gear.h / 2
    shafts.add(0, 0, 0, diameter, gear.h - 0.064, diameter, steel)
    for (const s of [-1, 1]) {
      shafts.add(0, s * (cap - 0.049), 0, diameter + 0.012, 0.086, diameter + 0.012, brass)
      shafts.add(0, s * (cap - 0.016), 0, diameter - 0.043, 0.033, diameter - 0.043, gold)
      shafts.add(0, s * (cap - 0.112), 0, diameter + 0.014, 0.045, diameter + 0.014, 0x57b79f)
    }
    shafts.add(0, cap, 0, 1.367, 0.026, 1.367, dark)
    shafts.add(0, cap + 0.006, 0, 1.24, 0.032, 1.24, 0xc37739)
    shafts.add(0, cap + 0.011, 0, 1.177, 0.04, 1.177, steel)
    shafts.add(0, 0, 0, 0.394, 0.914, 0.394, brass)
    shafts.add(0, cap + 0.037, 0, 0.568, 0.073, 0.568, gold)
    shafts.add(0, cap + 0.063, 0, 0.36, 0.047, 0.36, dark)
    for (let j = 0; j < gear.n; j++) {
      const a = (j * TAU) / gear.n,
        s = Math.sin(a),
        c = Math.cos(a),
        q = rotation(a)
      const u = gear.arm,
        w = gear.width,
        d = gear.tooth,
        h = gear.h
      const paint = j % 7 === 0 ? 0xff9c31 : 0x216068
      bars.add(s * u, 0, c * u, w, h, d, paint, q)
      for (const dir of [-1, 1]) {
        const y = dir * (cap - 0.093)
        bars.add(s * u, y, c * u, w + 0.009, 0.09, d + 0.005, 0xd99237, q)
        bars.add(s * u, dir * (cap - 0.017), c * u, w + 0.002, 0.038, d + 0.003, gold, q)
      }
      const r = u + d / 2
      bars.add(s * r, 0, c * r, w * 0.48, 0.196, 0.018, j % 7 === 0 ? 0xfff398 : 0x62ddcf, q)
      shafts.add(s * 0.655, cap + 0.022, c * 0.655, 0.075, 0.044, 0.075, gold)
      if (j % 2 === 0) bars.add(s * 0.42, cap + 0.046, c * 0.42, 0.122, 0.061, 0.356, gold, q)
    }
    for (const batch of [bars, shafts]) {
      batch.mesh.castShadow = batch.mesh.receiveShadow = true
      batch.finish()
    }
    result.push(wheel)
  }
  return result
}
function mirror(parent, view) {
  const surface = new Reflector(new T.PlaneGeometry(2.38, 0.914), {
    textureWidth: 512,
    textureHeight: 384,
    color: 0xf3fcff,
    clipBias: 0.001,
    multisample: 0,
  })
  surface.position.set(0, 0.48, mirrorZ + 0.005)
  const callback = surface.onBeforeRender
  surface.onBeforeRender = function (...args) {
    const self = view.hiddenModel
    if (self) {
      self.visible = true
      self.updateWorldMatrix(true, true)
    }
    try {
      callback.apply(this, args)
    } finally {
      if (self) self.visible = false
    }
  }
  parent.add(surface)
  const frame = new Batch(parent, 88, edge, alloy)
  for (const s of [-1, 1]) {
    const z = mirrorZ + 0.003
    frame.add(s * 1.22, 0.48, z, 0.067, 0.986, 0.079, 0xe5a04f)
    frame.add(s * 1.185, 0.48, z + 0.042, 0.028, 0.949, 0.067, 0xffd885)
    frame.add(0, 0.48 + s * 0.46, z, 2.43, 0.05, 0.072, 0xe7973e)
    frame.add(0, 0.48 + s * 0.434, z + 0.028, 2.414, 0.024, 0.049, 0xffd485)
    for (let i = -6; i <= 6; i++) {
      frame.add(
        i * 0.177,
        0.48 + s * 0.46,
        z + 0.039,
        0.077,
        0.034,
        0.025,
        0xffe490,
        rotation(0, 0, 0.23 * Math.sign(i) * s),
      )
    }
    for (const q of [-1, 1]) {
      frame.add(s * 1.203, 0.48 + q * 0.439, z + 0.051, 0.142, 0.141, 0.037, 0xffd979, rotation(0, 0, Math.PI * 0.25))
      frame.add(s * 1.203, 0.48 + q * 0.439, z + 0.076, 0.089, 0.091, 0.027, 0x219c94, rotation(0, 0, Math.PI * 0.25))
    }
  }
  frame.finish()
  return surface
}
function markHome(parent) {
  const rings = new Batch(parent, 3, round)
  rings.add(home.x, 0.004, home.z, home.r * 2, 0.009, home.r * 2, 0x137c77)
  rings.add(home.x, 0.011, home.z, home.r * 1.78, 0.008, home.r * 1.78, 0x9ecdc1)
  rings.add(home.x, 0.018, home.z, 0.29, 0.01, 0.29, 0x137c77)
  rings.finish()
}
export function makeKey(parent) {
  const key = new T.Group()
  parent.add(key)
  // The bow is a continuous octagon. Its gold edges are tangent to the
  // circle so the hole stays readable when the key is in a small jaw.
  const shape = new Batch(key, 38, edge, plastic)
  const gold = 0xffb02c
  for (let i = 0; i < 8; i++) {
    const t = ((i + 0.5) * TAU) / 8
    const x = 0.051 * Math.sin(t),
      y = 0.051 * Math.cos(t)
    const q = rotation(0, 0, -t)
    shape.add(x, y, 0, 0.056, 0.024, 0.029, i < 4 ? 0xffca41 : gold, q)
    for (const sign of [-1, 1]) shape.add(x, y, sign * 0.014, 0.045, 0.007, 0.005, 0xffed88, q)
  }
  shape.add(0.119, 0, 0, 0.155, 0.028, 0.03, gold)
  shape.add(0.122, 0.009, 0, 0.147, 0.008, 0.032, 0xffe577)
  shape.add(0.074, 0, 0, 0.018, 0.047, 0.039, 0xffd05a)
  shape.add(0.094, 0, 0, 0.012, 0.036, 0.033, 0xcf741e)
  shape.add(0.183, -0.028, 0, 0.027, 0.052, 0.027, 0xffbc32)
  shape.add(0.143, -0.022, 0, 0.022, 0.042, 0.026, gold)
  shape.finish()
  shape.mesh.position.x = -0.056
  shape.mesh.castShadow = true
  return key
}
export class Room {
  constructor(parent, info, view) {
    this.room = info.room
    const study = info.study && info.room === 'yard'
    // A receding one-meter grid makes foot slide easy to spot without
    // putting a fence line through the eyes on low tracking shots.
    parent.fog = study ? new T.Fog(0x8ca5b5, 5, 13) : null
    parent.background.setHex(study ? 0x8ca5b5 : 0xdbe4e7)
    const root = (this.root = new T.Group())
    parent.add(root)
    this.deck = new T.Group()
    root.add(this.deck)
    if (info.room === 'complex') {
      const interior = (this.interior = new T.Group())
      root.add(interior)
      this.path = info.garden
        ? new Garden(root, parent, info.garden)
        : info.echoWalk
          ? new EchoPier(root, parent, mech)
          : new Paddocks(interior, parent, info, view, { mech, mirror, makeKey })
      if (info.passage) this.cable = new Cable(this, info.passage)
      return
    }
    if (info.room === 'titan') {
      this.makeTitan(info.budget, info.expedition)
      if (info.expedition) {
        this.upperDeck = new T.Group()
        this.deck.add(this.upperDeck)
        this.arrival = !!info.arrival
        const floor = landing(this.deck)
        this.habitat = new Habitat(this.upperDeck, floor)
        this.coast = new Tailwater(this.waterline, view)
        this.guardian = new Guardian(this.root)
        this.scutes = new Scutes(this.root, this.sea)
        if (this.arrival) this.shaft = new ReturnShaft(this.root, floor)
      }
      return
    }
    const b = surfaces(info.room, study)
    const geo = new Batch(root, b.length + 20),
      guide = new Batch(root, 20, undefined, flat)
    for (const s of b) {
      geo.add(s.x, s.y, s.z, s.w, s.h, s.d, study ? 0xa8c1cc : colors[s.type])
    }
    if (info.room === 'yard') {
      grid(root, study ? 96 : 46, study ? 106 : 58, 1, study ? 0x97b1bd : 0xb3bfc1)
      if (!study) for (let i = 0; i < 10; i++) geo.add(0, 0.005, 3 - i * 2, 0.078, 0.008, 0.7, 0xe4ebee)
      if (!study) for (const x of [-10, 0, 10]) geo.add(x, 0.008, 5, 2, 0.006, 0.07, 0x6b959d)
    }
    if (info.room === 'tunnel') {
      this.wheels = mech(root)
      this.mirror = mirror(root, view)
      this.key = makeKey(root)
      markHome(root)
      grid(root, 6, 13, 0.5, 0xafbdc1, 0, 0.008)
      for (const g of gears) {
        const x = -Math.sign(g.x) * 0.81
        for (let i = -1; i <= 1; i++) guide.add(x, 0.01, g.z + i * 0.39, 0.078, 0.008, 0.16, 0xf5f8f8)
      }
      for (const s of [-1, 1]) guide.add(s * 1.258, 0.17, 0, 0.013, 0.03, 7.4, 0xdde8ec)
    }
    if (info.room === 'air') {
      grid(root, 44, 72, 2, 0xb2bec0, -9, 0.04)
      for (const [i, g] of gates.entries()) {
        for (const s of [-1, 1]) {
          guide.add(g.x + s * g.width * 0.5, g.y, g.z - 0.01, 0.12, g.height, 1.16, 0x246971)
          guide.add(g.x, g.y + s * g.height * 0.5, g.z, g.width + 0.12, 0.12, 1.16, 0xe6ab43)
        }
        for (let j = 0; j <= i; j++)
          guide.add(g.x + (j - i * 0.5) * 0.32, g.y + g.height / 2 + 0.36, g.z + 0.52, 0.15, 0.32, 0.05, 0x45565d)
      }
    }
    geo.mesh.receiveShadow = true
    geo.finish()
    guide.finish()
  }
  makeTitan(budget, highland) {
    this.frames = []
    this.motors = []
    const palette = highland
      ? [0xead898, 0x4c8882, 0x276f6e, 0x274d5a, 0x142634, 0xf7ad32, 0x50c4a5, 0x6dfce6, 0xf75747, 0x0a2130, 0xffffff]
      : tones
    const packs = packTitan(budget),
      tint = new T.Color()
    let total = 0
    for (const g of packs) {
      const pack = new Batch(this.root, g.bricks.length, g.label === 'Deck' ? deckTile : edge, plastic)
      const moving = []
      pack.mesh.receiveShadow = g.label === 'Deck'
      pack.mesh.name = g.label
      for (const [i, b] of g.bricks.entries()) {
        tint.set(palette[b.color]).multiplyScalar(0.904 + ((i * 37) % 11) * 0.018)
        const top = g.label === 'Deck' && b.y < 0 && Math.abs(b.y + b.h * 0.5) < 1e-5
        pack.add(
          b.x,
          b.y,
          b.z,
          top ? b.w - 0.008 : b.w * 0.994,
          b.h * (g.label === 'Deck' ? 1 : 0.991),
          top ? b.d - 0.008 : b.d * 0.994,
          tint,
        )
        if (b.part) moving.push({ i, b })
      }
      pack.finish()
      if (moving.length) this.motors.push({ mesh: pack.mesh, moving })
      this.frames.push(pack.mesh)
      total += g.bricks.length
    }
    this.bricks = total
    this.hulls = packs.reduce((s, p) => s + p.hulls.length, 0)
    this.waterline = new T.Group()
    this.root.add(this.waterline)
    this.sea = new Sea(this.waterline, this.deck, this.frames)
  }
  sync(s) {
    if (this.path) return this.path.sync(s)
    if (this.frames) {
      const rig = titanPose(s.age, this.arrival, !!this.habitat)
      const riding = !!this.shaft && s.t < returnLift.arrive
      for (const [i, m] of this.frames.entries()) pose(m, rig[i].p, rig[i].q)
      const base = rig[0]
      const crest = this.habitat ? { p: at(base.p, base.q, 0, stoneTop, 0), q: base.q } : base
      pose(this.deck, crest.p, crest.q)
      if (this.shaft) {
        this.frames[0].visible = !riding
        // The garden rides the last half meter up with the platform. Kept where it ends
        // up, its lawn would lie over the platform as a dark bar until both are level.
        this.upperDeck.visible = s.t >= 4.275
        this.waterline.visible = s.t >= 3.61
        for (const mesh of this.frames.slice(1)) mesh.visible = this.waterline.visible
        if (riding) {
          carryDeck(this.deck, s.t)
          this.shaft.sync(crest, s.t)
        } else {
          this.shaft.release()
          this.shaft = null
        }
      }
      this.habitat?.sync(s)
      const greeting = this.arrival ? glanceBack(s.age) : 0
      if (this.guardian) {
        this.frames[13].visible = this.frames[14].visible = false
        this.guardian.root.visible = this.waterline.visible
        this.guardian.sync(rig[14], s.age, greeting, this.deck, rig[13], this.arrival)
      }
      for (const { mesh, moving } of this.motors) if (mesh.visible) expression(mesh, moving, s.age, greeting)
      this.scutes?.sync(rig, s.age, this.frames, this.waterline.visible)
      if (this.waterline.visible) {
        this.coast?.sync(rig[0], s.age, s.t)
        this.sea.sync(rig, s.age, s.t)
      }
    }
    if (this.key) {
      this.wheels.forEach((o, i) => {
        o.rotation.y = gearYaw(i, s.t)
      })
      this.key.position.copy(s.key.p)
      this.key.rotation.y = s.key.holder === null ? 0.14 * Math.sin(2 * s.t) : 0
    }
  }
}
