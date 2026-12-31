import * as THREE from 'three'
import type { Fighter } from '../../core/battle.ts'
import { done, many } from './copies.ts'

const MOST = 96,
  _m = new THREE.Matrix4(),
  _p = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(1, 1, 1)

/** What shows how a foe is doing: the glow of a ward around it, and a bar over its head once it has been hurt. */
export class Signs {
  private readonly wards: THREE.InstancedMesh
  private readonly bars: THREE.InstancedMesh
  private readonly fills: THREE.InstancedMesh
  /** How many of each there are this frame. */
  private warded = 0
  private hurt = 0

  constructor(scene: THREE.Scene) {
    this.wards = many(
      scene,
      new THREE.IcosahedronGeometry(1, 2),
      new THREE.MeshBasicMaterial({
        name: 'ward',
        color: 0x74ff4a,
        transparent: true,
        opacity: 0.13,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
      MOST,
    )
    this.wards.castShadow = this.wards.receiveShadow = false
    this.wards.renderOrder = 6
    const flat = (color: number) => {
      const o = many(
        scene,
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ name: 'foe-bar', color, fog: false, depthTest: true }),
        MOST,
      )
      o.castShadow = o.receiveShadow = false
      return o
    }
    this.bars = flat(0x10131a)
    this.fills = flat(0xff5a36)
  }
  begin() {
    this.warded = this.hurt = 0
  }
  show(f: Fighter, time: number, camera: THREE.Camera) {
    if (f.ward && this.warded < MOST)
      this.wards.setMatrixAt(
        this.warded++,
        _m.compose(
          _p.set(f.pos.x, f.pos.y + f.tall * 0.5, f.pos.z),
          _q.identity(),
          _s.set(f.radius * 1.5 + 0.2, f.tall * 0.62 + Math.sin(time * 3 + f.id) * 0.03, f.radius * 1.5 + 0.2),
        ),
      )
    _s.setScalar(1)
    if (f.health < f.max && this.hurt < MOST) {
      const { id } = f.foe!,
        close = Math.min(1, camera.position.distanceTo(f.pos) / 9),
        w = close * (id === 'giant' ? 4.2 : f.foe!.big ? 2.2 : id === 'brute' ? 1.15 : id === 'runt' ? 0.5 : 0.8),
        h = close * (id === 'giant' ? 0.28 : f.foe!.big ? 0.16 : 0.09),
        k = Math.max(0.02, f.health / f.max)
      _p.set(f.pos.x, f.pos.y + f.tall + 0.35, f.pos.z)
      this.bars.setMatrixAt(this.hurt, _m.compose(_p, camera.quaternion, _s.set(w + 0.06, h + 0.06, 1)))
      _m.compose(_p, camera.quaternion, _s.set(w * k, h, 1))
      _p.set(-(w - w * k) / 2, 0, 0.012).applyQuaternion(camera.quaternion)
      _m.elements[12] += _p.x
      _m.elements[13] += _p.y
      _m.elements[14] += _p.z
      this.fills.setMatrixAt(this.hurt++, _m)
      _s.setScalar(1)
    }
  }
  end() {
    done(this.wards, this.warded)
    done(this.bars, this.hurt)
    done(this.fills, this.hurt)
  }
  get meshes() {
    return [this.wards, this.bars, this.fills]
  }
}
