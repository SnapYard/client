import * as T from 'three'
import { forkZ, archZ } from '../sim/lock-layout.mjs'
import { arriveCamera } from './ascent.mjs'
import { returnLift } from '../sim/return-lift.mjs'
import { light, orbit } from './preview.mjs'
export { Preview } from './preview.mjs'
import { Animal } from './animal.mjs'
import { Builders } from './builder.mjs'
import { Pedestals } from './pedestals.mjs'
import { release } from './mesh.mjs'
import { Room } from './course.mjs'
import { Eye, cameraLimit } from '../sim/view.mjs'
import { clamp, ease, mix } from '../sim/parts.mjs'
import { spring, angles, angMix } from '../sim/math.mjs'

const center = new T.Vector3(),
  offset = new T.Vector3()
import { waterCamera } from './mooring.mjs'
import { TrainerCamera } from './trainer-camera.mjs'
export class View extends TrainerCamera {
  constructor(canvas) {
    super()
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)')
    this.canvas = canvas
    const r = (this.renderer = new T.WebGLRenderer({
      canvas,
      powerPreference: 'high-performance',
      antialias: true,
      alpha: false,
    }))
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5))
    r.info.autoReset = false
    this.scene = new T.Scene()
    this.sun = light(this.scene)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    Object.assign(this.sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.25, far: 44 })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.sun.shadow.bias = -0.00018
    this.sun.shadow.normalBias = 0.006
    this.sun.shadow.radius = 1.42
    this.sun.shadow.intensity = 0.8
    r.shadowMap.enabled = true
    r.shadowMap.type = T.PCFShadowMap
    this.camera = new T.PerspectiveCamera(55, 1, 0.01, 1500)
    this.camera.rotation.order = 'YXZ'
    this.characters = new Map()
    this.stats = { calls: 0, triangles: 0, cameraLimit: 1 }
    this.resize()
    // setSize clears the drawing buffer. A resize observer fires between
    // rendering and paint, so defer that clear until we can redraw as well.
    new ResizeObserver(() => {
      this.needsSize = true
      this.redraw = true
    }).observe(canvas)
  }
  resize() {
    this.needsSize = false
    const width = Math.max(1, this.canvas.clientWidth)
    const height = Math.max(1, this.canvas.clientHeight)
    if (this.w === width && this.h === height) return
    this.w = width
    this.h = height
    this.camera.aspect = this.w / this.h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(this.w, this.h, false)
    this.redraw = true
  }
  load(info, id) {
    const change = info.epoch !== this.info?.epoch
    this.info = info
    this.id = id
    if (!change && info.garden) this.world.path.layout(info.garden.beds)
    if (change) {
      if (this.world) {
        this.avatars.dispose()
        release(this.world.root)
      }
      this.world = new Room(this.scene, info, this)
      this.avatars = new Builders(this.world.deck, this.outfit)
      this.characters.clear()
      this.pedestals = new Pedestals()
      this.eye = new Eye(info.echoWalk ? 'pier' : info.room)
      if (info.garden) this.eye.room = 'garden'
      if (this.world.path) this.eye.boxes = this.world.path.boxes
      if (this.world.habitat) this.eye.boxes = this.world.habitat.boxes
      this.trained = null
      this.pairFrame = null
      this.camY = null
      this.camPose = null
      this.steady?.clear()
    }
    for (const [i, an] of this.characters) {
      const p = info.people.find(o => o.id === i)
      if (!p || JSON.stringify(p) !== JSON.stringify(an.info)) {
        an.dispose()
        this.characters.delete(i)
      }
    }
    for (const p of info.people)
      if (!this.characters.has(p.id)) this.characters.set(p.id, new Animal(this.world.deck, p))
    this.pedestals.keep(info.people)
  }
  projection(fov, near, far, shift = 0) {
    const c = this.camera
    if (c.fov === fov && c.near === near && c.far === far && this.shift === shift) return
    Object.assign(c, { fov, near, far })
    if (shift) c.setViewOffset(this.w, this.h, this.w * shift, 0, this.w, this.h)
    else c.clearViewOffset()
    this.shift = shift
    c.updateProjectionMatrix()
  }
  reset() {
    this.eye.ready = false
    this.camY = null
    this.camPose = null
    this.trained = null
    this.handoff = null
    this.pairFrame = null
    this.steady?.clear()
  }
  locks(s, delta) {
    const q = s.locks,
      cam = this.camera
    const lead = s.players.find(p => p.id === q.id) || s.players[0]
    const p = lead.pet.p
    const z = forkZ(q.index),
      age = s.t - q.at
    const small = ease(1.18, 0.49, cam.aspect)
    const active = q.phase !== 'ready' && q.phase !== 'arrive'
    const zoom = !active
      ? 0
      : q.phase === 'out'
        ? ease(0, 1.35, age)
        : q.phase === 'back'
          ? ease(0, 5.2, z - p.z)
          : q.phase === 'home'
            ? ease(0, 5.2, p.z - z + 20)
            : 1
    const state = (this.hallShot ??= { x: p.x, y: p.y, z: p.z, zoom: 0, t: s.t })
    const follow = 1 - Math.exp(-Math.max(s.t - state.t, delta, 0.001) * 7.5)
    state.t = s.t
    for (const key of ['x', 'y', 'z']) state[key] = mix(state[key], p[key], follow)
    state.zoom = mix(state.zoom, zoom, follow)
    const close = state.zoom
    const left = q.side === 1 ? -1 : 1
    const pan = q.side ? left * close : 0
    const entering = q.phase === 'arrive' ? 1 - ease(0.3, 2.61, s.t - q.since) : 0
    const here = state.z
    // Keep the lens inside the present bay, even on a tall screen. Backing
    // through the last bell tower would hide Pip behind the previous gate.
    const base = mix(8.49 - 1.31 * small, 6.78 - 0.28 * small, close)
    const need = mix(0.649, 0.539, close)
    const fov = Math.max(
      57 - close + 8 * ease(560, 310, this.h) * (1 - close),
      (360 / Math.PI) * Math.atan(need / cam.aspect),
    )
    // Track through the opening before swinging back to the center line.
    // The first arch has a 2.8 m deep lintel immediately behind the midpoint.
    const through = q.phase === 'home' ? ease(0, 1.95, 2.35 + here + base - archZ(q.index)) : 0
    const lateral = mix(state.x * 0.94 - pan * 1.74, left * 4.32, 0.72 * through)
    this.projection(fov, 2.8, 245)
    cam.position.set(lateral, 14.38 + 1.54 * small - 0.62 * close + 4.73 * entering, here + base)
    center.set(
      state.x * 0.98 + pan * 0.3,
      10.57 + 0.487 * (1 - close) * (1 - small) + 0.98 * close + 3.55 * entering,
      here - mix(5.6, 2.72, close),
    )
    cam.lookAt(center)
  }
  follow(s, m, c, delta) {
    const cam = this.camera,
      room = this.info.room,
      deck = this.world.deck
    this.hiddenModel = null
    this.stats.cameraLimit = 1
    if (room === 'complex') {
      const subject = m.mounted != null ? s.players.find(p => p.id === m.mounted) || m : m
      return this.trainer(s, subject, c, delta)
    }
    if (this.info.arrival && c.wide && s.t < returnLift.wide) return arriveCamera(this, s, m, c, this.reduced.matches)
    if (c.wide && c.bySea && room === 'titan') return waterCamera(this, c, s.t)
    if (c.wide && room === 'titan') {
      this.projection(46, 0.22, 2100)
      center.copy(deck.position)
      center.y = this.info.expedition ? center.y * 0.61 + 1.96 : center.y * 0.45 - 1
      center.z -= 6
      const d = (this.info.expedition ? 257 : 237) * Math.max(1, 1.205 / cam.aspect) * c.zoom
      orbit(cam, center, c.yaw, clamp(c.pitch, -1.3, -0.075), d)
      return
    }
    const animal = this.characters.get(m.id)
    const a = animal.a
    const subject = c.pilot ? m.pet : m.walker
    let lookYaw = c.yaw
    if (this.info.expedition && c.pilot) {
      const angle = angles(m.pet.q).yaw + c.yaw
      const state = (this.trained ??= { yaw: angle })
      lookYaw = state.yaw = angMix(state.yaw, angle, 1 - Math.exp(-delta * (c.eye ? 11 : 6)))
    }
    if (c.eye && a.eye && c.pilot) {
      const near = 0.009,
        fov = cam.aspect < 0.8 ? 84 : 72
      this.projection(fov, near, room === 'titan' ? 470 : 135)
      const radius = near * Math.sqrt(1 + Math.tan((fov * Math.PI) / 360) ** 2 * (1 + cam.aspect ** 2)) + 0.009
      const h = this.eye.sample(m.pet, a, lookYaw, c.pitch, s.t, delta, radius)
      cam.position.copy(h.p)
      cam.rotation.set(h.pitch, h.yaw, 0, 'YXZ')
      this.stats.cameraLimit = h.limit
      this.camPose = h
      this.hiddenModel = animal.group
      this.hiddenModel.visible = false
    } else {
      this.projection(room === 'tunnel' ? 64 : 55, room === 'tunnel' ? 0.008 : 0.026, room === 'titan' ? 950 : 181)
      const v = subject.p
      const y = c.pilot ? v.y + Math.max(0, (a.height - a.stance) * 0.16) : v.y + 1.11
      if (!this.camY || Math.abs(y - this.camY.x) > 1.35) this.camY = { x: y, v: 0 }
      const height = spring(this.camY, y, room === 'air' ? 19 : 16, delta)
      center.set(v.x, height, v.z)
      let range = c.pilot
        ? Math.max(1, a.size * 1.82, a.height * 2.4, ...a.wings.map(b => (b.n + Math.abs(b.x)) * a.u * 2.18))
        : 4.45
      if (c.pilot && room === 'tunnel') range = 0.89
      if (room === 'titan') range *= 1.52
      orbit(
        cam,
        center,
        lookYaw,
        clamp(c.pitch, -1.37, room === 'tunnel' ? -0.076 : 0.1),
        range * c.zoom * Math.max(1, 0.85 / cam.aspect),
      )
      const k = cameraLimit(room, this.eye.boxes, center, cam.position, s.t, room === 'tunnel' ? 0.043 : 0.12)
      cam.position.copy(k.p)
      if (k.k < 0.23 && c.pilot) {
        this.hiddenModel = animal.group
        this.hiddenModel.visible = false
      }
    }
    if (room === 'titan') {
      // Pose and camera both move from one interpolated deck frame to world space.
      cam.position.applyQuaternion(deck.quaternion).add(deck.position)
      if (!c.eye) {
        // Preserve the subject at the same screen location without
        // carrying the roll of a 100 m deck into the horizon.
        center.applyQuaternion(deck.quaternion).add(deck.position)
        cam.lookAt(center)
      }
    }
  }
  draw(s, c, delta) {
    if (this.needsSize) this.resize()
    this.redraw = false
    const w = this.world
    w.path?.section?.(0)
    w.sync(s)
    for (const m of s.players) {
      const a = this.characters.get(m.id)
      a.group.visible = true
      // Even a Heart without legs goes through the last gates by itself.
      const walks = s.locks?.id === m.id || !!s.waking
      a.sync(m.pet, s.t, this.info.room, m.walker?.p)
      this.pedestals.place(w.deck, a, m.pet, walks, delta)
    }
    this.pedestals.sync(s.t)
    const viewingWide = c.wide && !(this.info.arrival && s.t < returnLift.clear + 0.48)
    if (!c.inspect || !c.pilot || w.room === 'titan') this.avatars.sync(s, this.info.room, viewingWide)
    const visitor = s.visitors?.find(v => v.id === this.id)
    const lead = s.players.find(p => p.id === (visitor ? 0 : this.id))
    if (!lead) return
    // All eyes follow the owner's Pip. Explore moves the camera to the
    // visitor's own walking rig, without cloning the animal or its brain.
    const free = visitor && !c.pilot && !c.wide && !s.locks && !s.waking
    const me = free ? { ...lead, walker: visitor.walker, mounted: null, lane: null } : lead
    if (c.inspect) c.inspect(this, s, me, delta)
    else this.follow(s, me, c, delta)
    if (w.cable) w.cable.draw(s, this)
    if (s.garden) w.path?.cutaway?.(this.camera, c.beds)
    const r = this.renderer
    const sun = this.sun
    const detailed = !(viewingWide && this.info.room === 'titan')
    this.avatars.detail(this.camera, w.deck, !detailed)
    for (const a of this.characters.values()) {
      const range = offset
        .copy(a.group.position)
        .applyQuaternion(w.deck.quaternion)
        .add(w.deck.position)
        .distanceTo(this.camera.position)
      a.detailLevel(range, !detailed)
      if (a.love?.visible) {
        a.love.visible = a.group.visible && detailed
        a.love.quaternion.copy(w.deck.quaternion).invert().multiply(this.camera.quaternion)
      }
      if (c.inspect && !c.pilot && w.room === 'yard') {
        a.group.visible = false
        a.shade.mesh.visible = false
      }
    }
    sun.shadow.autoUpdate = detailed
    sun.shadow.intensity = detailed ? 0.84 : 0
    const target = sun.target.position
    const leader = s.locks && s.players.find(p => p.id === s.locks.id)
    target.copy(leader?.pet.p || (c.pilot || s.waking ? me.pet.p : me.walker.p))
    target.applyQuaternion(w.deck.quaternion).add(w.deck.position)
    const indoors = this.info.room === 'complex'
    sun.position.copy(target).add(indoors ? offset.set(-9.5, 16, 6.2) : offset.set(8, 16, -7))
    if (indoors) {
      const extent = c.pilot && this.characters.get(me.id).a.u < 0.2 ? 2.8 : 10.8
      if (sun.shadow.camera.top !== extent) {
        Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent })
        sun.shadow.camera.updateProjectionMatrix()
      }
    }
    r.info.reset()
    r.render(this.scene, this.camera)
    this.stats.calls = r.info.render.calls
    this.stats.triangles = r.info.render.triangles
  }
}
