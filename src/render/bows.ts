import * as THREE from 'three'
import type { Assets } from './assets.ts'
import { BODY } from './body.ts'
import { done } from './foes/copies.ts'

// Local anchors from grip(-1) and LEFT in wardrobe_held.py, relative to the wrist.
const left = new THREE.Matrix4().makeRotationZ(-BODY.splay),
  right = new THREE.Matrix4().makeRotationZ(BODY.splay),
  endA = new THREE.Vector3(-0.674, -0.03, -0.01).applyMatrix4(left),
  endB = new THREE.Vector3(0.674, -0.03, -0.01).applyMatrix4(left),
  pass = new THREE.Vector3(-0.034, -0.132, 0.008).applyMatrix4(left),
  hook = new THREE.Vector3(0, -0.12, -0.01).applyMatrix4(right)
const top = new THREE.Vector3(),
  bottom = new THREE.Vector3(),
  rest = new THREE.Vector3(),
  grip = new THREE.Vector3(),
  nock = new THREE.Vector3(),
  delta = new THREE.Vector3(),
  q = new THREE.Quaternion(),
  position = new THREE.Vector3(),
  matrix = new THREE.Matrix4(),
  scale = new THREE.Vector3(),
  up = new THREE.Vector3(0, 1, 0),
  ahead = new THREE.Vector3(0, 0, -1)

/** Two taut lengths of string per archer and one copy of the flight model until release. */
export class Bows {
  private cords: THREE.InstancedMesh
  private arrows: THREE.InstancedMesh[]
  readonly meshes: THREE.InstancedMesh[]
  private strings = 0
  private ready = 0

  constructor(assets: Assets, scene: THREE.Scene, wood: THREE.Material, capacity: number) {
    this.cords = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.005, 0.005, 1, 5),
      new THREE.MeshBasicMaterial({ color: 0xffdfac }),
      capacity * 2,
    )
    this.arrows = (assets.scenery.get('foe-arrow@0') ?? []).map(
      p => new THREE.InstancedMesh(p.geometry, wood, capacity),
    )
    this.meshes = [this.cords, ...this.arrows]
    for (const mesh of this.meshes) {
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.count = 0
      scene.add(mesh)
    }
  }

  archer(left: THREE.Matrix4, right: THREE.Matrix4, draw: number) {
    // The bow in foes_goblins.py spans the local Z axis. Pull the nock toward the
    // archer's other glove only after it crosses the body and reaches the string.
    top.set(0, -0.228, -0.622).applyMatrix4(left)
    bottom.set(0, -0.228, 0.486).applyMatrix4(left)
    rest.lerpVectors(top, bottom, 0.5)
    grip.set(0.034, -0.386, -0.109).applyMatrix4(left)
    nock.set(0, -0.391, -0.068).applyMatrix4(right)
    this.string(THREE.MathUtils.smoothstep(draw, 0.6, 1), draw > 0.58)
  }
  ranger(hand: THREE.Matrix4, fingers: THREE.Matrix4, draw: number) {
    top.copy(endA).applyMatrix4(hand)
    bottom.copy(endB).applyMatrix4(hand)
    rest.lerpVectors(top, bottom, 0.5)
    grip.copy(pass).applyMatrix4(hand)
    nock.copy(hook).applyMatrix4(fingers)
    this.string(THREE.MathUtils.smoothstep(draw, 0.055, 0.21), draw > 0.097)
  }
  private string(pull: number, arrow: boolean) {
    nock.lerpVectors(rest, nock, pull)
    for (const tip of [top, bottom]) {
      delta.subVectors(tip, nock)
      scale.set(1, delta.length(), 1)
      q.setFromUnitVectors(up, delta.normalize())
      matrix.compose(position.lerpVectors(tip, nock, 0.5), q, scale)
      this.cords.setMatrixAt(this.strings++, matrix)
    }
    if (arrow) {
      delta.subVectors(grip, nock).normalize()
      q.setFromUnitVectors(ahead, delta)
      const length = 0.84 + 0.16 * pull
      position.copy(nock).addScaledVector(delta, 0.35 * length)
      matrix.compose(position, q, scale.set(1, 1, length))
      for (const m of this.arrows) m.setMatrixAt(this.ready, matrix)
      this.ready++
    }
  }
  finish() {
    done(this.cords, this.strings)
    for (const o of this.arrows) done(o, this.ready)
    this.strings = this.ready = 0
  }
}
