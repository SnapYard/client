import * as THREE from 'three'
import type { Fighter } from '../../core/battle.ts'
import { done, many } from './copies.ts'

const _m = new THREE.Matrix4(),
  _p = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(1, 1, 1),
  _e = new THREE.Euler(0, 0, 0, 'YXZ')

/** Torches on the backs of some of the small ones, so that a horde far down the valley is a river of lights. */
export class Torches {
  private readonly poles: THREE.InstancedMesh
  private readonly flames: THREE.InstancedMesh
  private readonly halos: THREE.InstancedMesh
  private readonly most: number
  /** How many are lit this frame. */
  private lit = 0

  constructor(scene: THREE.Scene, most: number) {
    this.most = most
    this.poles = many(
      scene,
      new THREE.CylinderGeometry(0.028, 0.034, 1.25, 6).translate(0, 0.62, 0),
      new THREE.MeshStandardMaterial({ name: 'torch', color: 0x4a2c18, roughness: 0.8 }),
      most,
    )
    this.poles.castShadow = false
    this.flames = many(
      scene,
      new THREE.ConeGeometry(0.11, 0.36, 7).translate(0, 0.13, 0),
      new THREE.MeshBasicMaterial({ name: 'torch-flame', color: new THREE.Color(4.2, 1.7, 0.4), fog: false }),
      most,
    )
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const x = c.getContext('2d')!,
      r = x.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, 'rgba(255,170,70,.8)')
    r.addColorStop(0.3, 'rgba(255,120,30,.25)')
    r.addColorStop(1, 'rgba(255,90,10,0)')
    x.fillStyle = r
    x.fillRect(0, 0, 64, 64)
    this.halos = many(
      scene,
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        name: 'torch-halo',
        map: new THREE.CanvasTexture(c),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
      most,
    )
    this.halos.renderOrder = 5
    for (const o of [this.flames, this.halos]) o.castShadow = o.receiveShadow = false
  }
  begin() {
    this.lit = 0
  }
  /** Whether this one carries a torch. */
  private carries(f: Fighter) {
    const { id } = f.foe!
    return (id === 'goblin' && f.id % 2) || (id === 'runt' && f.id % 4 === 0) || (id === 'rider' && f.id % 2)
  }
  /** Lights the one on a foe's back, if it has one. `hips` is where its hips are. */
  light(f: Fighter, hips: THREE.Matrix4, time: number, camera: THREE.Camera) {
    if (!this.carries(f) || this.lit >= this.most || f.climbs) return
    this.poles.setMatrixAt(
      this.lit,
      _m.compose(_p.set(-0.2, 0.12, 0.24), _q.setFromEuler(_e.set(0.14, 0, 0.16)), _s).premultiply(hips),
    )
    _p.set(0, 1.25, 0).applyMatrix4(_m)
    // Bigger from afar, or the lights would be lost.
    const far = camera.position.distanceTo(_p),
      beat = 1 + Math.sin(time * 13 + f.id * 2.4) * 0.14
    this.flames.setMatrixAt(this.lit, _m.compose(_p, _q.identity(), _s.set(1, beat * 1.1, 1)))
    this.halos.setMatrixAt(
      this.lit++,
      _m.compose(_p, camera.quaternion, _s.setScalar((0.9 + Math.min(1.5, far * 0.022)) * beat)),
    )
    _s.setScalar(1)
  }
  end() {
    for (const o of this.meshes) done(o, this.lit)
  }
  get meshes() {
    return [this.poles, this.flames, this.halos]
  }
}
