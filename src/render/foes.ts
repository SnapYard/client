import * as THREE from 'three'
import type { Battle, Fighter } from '../core/battle.ts'
import type { Assets } from './assets.ts'
import { Bodies, type Drawn } from './foes/bodies.ts'
import { BITS, Bricks } from './foes/bricks.ts'
import { many } from './foes/copies.ts'
import { balance, motion } from './foes/motion.ts'
import { RIGS, SEVERAL, type Piece, type Three } from './foes/rigs.ts'
import { Signs } from './foes/signs.ts'
import { Torches } from './foes/torches.ts'
import { Bows } from './bows.ts'
import { plastic } from './shaders.ts'

/** How many of a kind are drawn, unless it is one of those that never come in numbers. */
const MOST = 80
const _root = new THREE.Matrix4(),
  _hips = new THREE.Matrix4(),
  _wrist = new THREE.Matrix4(),
  _m = new THREE.Matrix4(),
  _p = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(1, 1, 1),
  _e = new THREE.Euler(0, 0, 0, 'YXZ'),
  _c = new THREE.Color(),
  _none = new THREE.Matrix4().makeScale(0, 0, 0),
  _projScreen = new THREE.Matrix4(),
  _frustum = new THREE.Frustum(),
  _sphere = new THREE.Sphere()
interface Gait {
  step: number
  open: number
  drop: number
  release: number
  speed: number
  yaw: number
}

/** Draws the whole horde: each foe in its pose, with its torch, its ward and its bar, and the bricks of those that fall. */
export class FoeRenderer {
  readonly materials: THREE.Material[]
  private readonly bodies: Bodies
  /** Whoever is picked, who gets a bright edge. */
  target: Fighter | null = null
  private readonly torches: Torches
  private readonly signs: Signs
  private readonly gaits = new WeakMap<Fighter, Gait>()
  readonly bows: Bows
  private readonly bricks: Bricks
  constructor(assets: Assets, scene: THREE.Scene) {
    const skin = plastic({
        name: 'foe',
        detail: assets.plastic,
        bakedColor: true,
        castFinish: true,
        roughness: 0.345,
        specular: 0.82,
      }),
      brick = plastic({ name: 'foe-bits', detail: assets.plastic, roughness: 0.35 })
    this.materials = [skin, brick]
    this.bows = new Bows(assets, scene, skin, 2 * MOST + 4)

    this.bodies = new Bodies(assets, scene, skin)
    this.signs = new Signs(scene)
    this.bricks = new Bricks(
      (assets.parts.get('brick-1x2#0@1') ?? assets.parts.get('brick-1x2#0@0') ?? []).map(p =>
        many(scene, p.geometry, brick, BITS),
      ),
    )
    this.torches = new Torches(scene, MOST)
  }
  /** Falls apart into bricks, thrown the way it was hit. */
  burst(f: Fighter) {
    this.bricks.burst(f)
  }
  update(b: Battle, alpha: number, dt: number, camera: THREE.Camera) {
    this.bodies.begin()
    this.torches.begin()
    this.signs.begin()
    camera.updateMatrixWorld()
    _projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    _frustum.setFromProjectionMatrix(_projScreen, camera.coordinateSystem, camera.reversedDepth)
    const cx = camera.position.x,
      cy = camera.position.y,
      cz = camera.position.z
    const count: Record<string, number>[] = [{}, {}]
    for (const f of b.foes) {
      const id = f.foe!.id,
        rig = RIGS[id],
        dx = f.pos.x - cx,
        dy = f.pos.y - cy,
        dz = f.pos.z - cz,
        dist = Math.sqrt(dx * dx + dy * dy + dz * dz),
        lod = dist > (f.foe!.big ? 34 : 17) ? 1 : 0,
        n = count[lod][id] ?? 0
      if (n >= (SEVERAL[id] ?? MOST)) continue
      count[lod][id] = n + 1
      _sphere.center.set(f.pos.x, f.pos.y + f.tall * 0.5, f.pos.z)
      _sphere.radius = f.tall * 1.4 + 0.6
      const inView = _frustum.intersectsSphere(_sphere)
      const shadow = this.bodies.shadowAt(dist)
      if (!inView && !shadow) continue
      let g = this.gaits.get(f)
      if (!g)
        this.gaits.set(
          f,
          (g = {
            step: f.id * 2.4,
            open: b.on(f, 'crack') ? 1 : 0,
            release: 0,
            drop: b.on(f, 'floor') ? 1 : 0,
            speed: 0,
            yaw: f.yaw,
          }),
        )
      const v = Math.hypot(f.vel.x, f.vel.z),
        damp = (k: number) => 1 - Math.exp(-k * dt)
      g.speed += (v - g.speed) * damp(10)
      g.step += g.speed * rig.stride * dt
      g.yaw += Math.atan2(Math.sin(f.yaw - g.yaw), Math.cos(f.yaw - g.yaw)) * damp(16)
      g.drop = balance(b, f, g.drop, dt)
      const pose = motion(b, f, g.step, g.speed, g.release, g.drop)
      g.release =
        f.deed?.do === 'draw' ? Math.min(1, f.deed.t / f.foe!.wind / 0.79) : Math.max(0, g.release - dt / 0.24)
      this.poseBody(b, f, g, pose, alpha, dt, { lod, seen: inView, shadow })
      this.torches.light(f, _hips, b.time, camera)
      this.signs.show(f, b.time, camera)
    }
    this.bodies.commit()
    this.bows.finish()
    this.signs.end()
    this.torches.end()
    this.bricks.update(dt)
  }
  private poseBody(
    b: Battle,
    f: Fighter,
    g: Gait,
    pose: ReturnType<typeof motion>,
    alpha: number,
    dt: number,
    how: Pick<Drawn, 'lod' | 'seen' | 'shadow'>,
  ) {
    const { id } = f.foe!,
      rig = RIGS[id],
      { lean, twist, rock, y, red } = pose,
      damp = (k: number) => 1 - Math.exp(-k * dt)
    _p.lerpVectors(f.prev, f.pos, alpha)
    _root.compose(_p, _q.setFromEuler(_e.set(g.drop * 1.51, g.yaw, 0)), _s.setScalar(rig.scale))
    _s.setScalar(1)
    if (g.drop) {
      // Keep the point of impact under the waist as the full figure tips backwards.
      const back = id === 'rider' ? 0.77 : id === 'brute' ? 0.38 : id === 'archer' ? 0.43 : 0.27
      _root.multiply(_m.makeTranslation(0, -(f.tall / rig.scale) * 0.42 * g.drop, -back * g.drop))
      _root.elements[13] = Math.max(_p.y, _root.elements[13])
    }
    _hips.copy(_root).multiply(_m.compose(_p.set(0, rig.hips + y, 0), _q.setFromEuler(_e.set(lean, twist, rock)), _s))
    const hurt = b.on(f, 'hurt'),
      weak = b.on(f, 'weak'),
      cracked = b.on(f, 'crack')
    _c.setRGB(1 + red * 0.9, 1 - red * 0.35, 1 - red * 0.45)
    if (weak) _c.setRGB(0.75, 0.6, 1.1)
    if (cracked) {
      const h = 1.42 + Math.sin(b.time * 7) * 0.15
      _c.setRGB(h, h * 0.68, h * 0.51)
    }
    const picked = f === this.target
    if (picked) _c.multiplyScalar(1.3)
    if (hurt) _c.setRGB(2.6, 2.4, 2.2)
    const drawn: Drawn = { ...how, id, picked, bare: pose.bare, color: _c }
    const put = (p: Piece, on: THREE.Matrix4, at: Three, rx: number, ry: number, rz: number) => {
      _m.compose(_p.fromArray(at), _q.setFromEuler(_e.set(rx, ry, rz)), _s).premultiply(on)
      this.bodies.put(p, _m, drawn)
    }
    put('body', _hips, [0, 0, 0], 0, 0, 0)
    put('head', _hips, rig.head, pose.nod, pose.headYaw, 0)
    put('armL', _hips, [-rig.arm[0], rig.arm[1], rig.arm[2]], pose.al, pose.ly, pose.lz)
    if (id === 'archer') _wrist.copy(_m)
    if (id === 'bat') put('tipL', _wrist.copy(_m), [-0.53, 0, 0], 0, 0, -pose.fold)
    put('armR', _hips, rig.arm, pose.ar, pose.ry, pose.rz)
    if (id === 'archer') this.bows.archer(_wrist, _m, pose.draw)
    if (id === 'bat') put('tipR', _wrist.copy(_m), [0.53, 0, 0], 0, 0, pose.fold)
    if (id === 'rider') {
      // Keep all four shoulders attached on the airborne part of the gallop.
      put('legL', _hips, [-0.15, -0.04, -0.28], pose.legL - lean, 0, 0)
      put('legR', _hips, [0.15, -0.04, -0.28], pose.legR - lean, 0, 0)
      put('hindL', _hips, [-0.15, -0.04, 0.45], pose.hindL - lean, 0, 0)
      put('hindR', _hips, [0.15, -0.04, 0.45], pose.hindR - lean, 0, 0)
    } else if (id !== 'bat') {
      const [x, h, z] = rig.leg,
        stepUp = Math.max(0, y - (id === 'runt' ? 0.078 : 0.05))
      put('legL', _root, [-x, h + stepUp, z], pose.legL, 0, 0)
      put('legR', _root, [x, h + stepUp, z], pose.legR, 0, 0)
    }
    if (id === 'giant' || id === 'troll') {
      g.open += ((cracked ? 1 : 0) - g.open) * damp(cracked ? 19 : 12)
      const shift = 0.38 * g.open,
        level = 0.8 + 0.079 * g.open
      put('plateL', _hips, [-shift, level, -0.95], 0, -0.18 * g.open, -0.33 * g.open)
      put('plateR', _hips, [shift, level, -0.95], 0, 0.18 * g.open, 0.33 * g.open)
    }
    if (id === 'rider') {
      put('muzzle', _hips, [0, 0.205, -0.571], pose.muzzle, pose.headYaw * 0.38, 0)
      put('tail', _hips, [0, 0.124, 0.593], -0.15 * pose.legL, pose.tail, 0)
    }
  }
  /** Draws one of everything out of sight, so that nothing has to be compiled mid-battle. */
  warm(on: boolean) {
    this.bodies.warm(on)
    for (const o of [...this.bricks.meshes, ...this.bows.meshes, ...this.signs.meshes, ...this.torches.meshes]) {
      o.setMatrixAt(0, _none)
      o.count = on ? 1 : 0
      o.visible = on
      o.instanceMatrix.needsUpdate = true
    }
  }
}
