import * as THREE from 'three'
import { mix, smooth } from '../../core/noise.ts'

const apex = 12.3,
  launch = 11.1,
  slow = 13.45,
  gravity = 9.81
const air = (u: number) => 8.15 - 0.5 * gravity * (u - apex) ** 2

/** Height of the shoulders relative to sea level. Match speed at liftoff
 * and on reentry, then let drag slow the dive without reversing it. */
function height(u: number) {
  if (u < 10.3) {
    const float = -0.94 + 0.19 * Math.sin(u * 1.71) - (1 - smooth(0, 3.5, u)) * 5.6
    return mix(float, -3.6, smooth(8.35, 10.3, u))
  }
  if (u < launch) {
    const f = (u - 10.3) / (launch - 10.3)
    const exitSpeed = gravity * (apex - launch)
    return mix(-3.6, air(launch), f * f * (3 - 2 * f)) + (launch - 10.3) * exitSpeed * f * f * (f - 1)
  }
  if (u < slow) return air(u)
  const t = u - slow
  return air(slow) - 2.7 * t + (gravity * (slow - apex) - 2.7) * 0.46 * Math.expm1(-t / 0.46)
}

function whalePose(u: number) {
  const drive = smooth(9.42, 10.97, u)
  const dive = smooth(10.99, 13.79, u)
  const curl = smooth(13.17, 15.04, u)
  const beat = (1 - smooth(9.1, 10.3, u)) * Math.cos(u * 1.747)
  return {
    y: height(u),
    pitch: 0.013 * Math.cos(u * 2) * (1 - drive) + drive * 0.93 - dive * 1.77 - curl * 0.14,
    roll: 0.25 * Math.sin(Math.PI * smooth(10.22, 14.02, u)) - 0.13 * curl,
    // The shoulders lead. The flukes point back while the nose goes under,
    // then turn up as the last section of the spine follows it down.
    bend:
      0.24 * (1 - drive) +
      0.113 * beat -
      0.31 * smooth(9, 10.36, u) +
      0.91 * smooth(10.5, 12.32, u) -
      1.14 * curl +
      0.2 * smooth(15.4, 17.2, u),
    tuck: smooth(12.13, 13.58, u),
    beat,
  }
}

/** Skin the whole back in one piece. The last bone carries both flukes.
 * These stations are the unscaled Z coordinates in marine_life.py. */
const spine = [0, 2, 3.9, 5.65, 7.4]
const blend = [0.97, 3.04, 4.81, 6.1, 7.0]

export function whaleRig(skin: THREE.BufferGeometry, fin: THREE.BufferGeometry, nature: THREE.Material) {
  const g = skin.clone(),
    pos = g.getAttribute('position')
  const joints = new Uint16Array(pos.count * 4),
    weights = new Float32Array(joints.length)
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i)
    let j = 0
    while (j < spine.length - 2 && z > blend[j + 1]) j++
    const w = smooth(blend[j], blend[j + 1], z)
    joints[4 * i] = j
    joints[4 * i + 1] = j + 1
    weights[4 * i] = 1 - w
    weights[4 * i + 1] = w
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4))
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4))
  const body = new THREE.SkinnedMesh(g, nature)
  const bones = spine.map(() => new THREE.Bone())
  body.add(bones[0])
  for (let i = 1; i < bones.length; i++) {
    bones[i].position.z = spine[i] - spine[i - 1]
    bones[i - 1].add(bones[i])
  }
  body.bind(new THREE.Skeleton(bones))
  const root = new THREE.Group(),
    left = new THREE.Mesh(fin, nature),
    right = new THREE.Mesh(fin, nature)
  for (const part of [body, left, right]) {
    part.layers.set(4)
    part.castShadow = part.receiveShadow = true
    root.add(part)
  }
  // A conservative bound for the full range of tail strokes.
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 1), 11)
  left.scale.x = -1
  left.position.set(-1.78, -0.45, -2.13)
  right.position.set(1.78, -0.45, -2.13)
  root.scale.setScalar(1.28)
  root.visible = false
  const [, back, stock, stem, tip] = bones
  function move(u: number, x: number, surface: number, z: number, yaw: number) {
    const p = whalePose(u)
    root.position.set(x, surface + p.y, z)
    root.rotation.set(p.pitch, yaw, p.roll, 'YXZ')
    back.rotation.x = p.bend * 0.16
    stock.rotation.x = p.bend * 0.35
    stem.rotation.x = p.bend * 0.49
    stem.rotation.z = 0.14 * Math.sin(Math.PI * smooth(13.34, 16.52, u))
    tip.rotation.x = 0.063 * p.beat - 0.13 * smooth(13.43, 15.2, u)
    const lift = 0.116 * Math.sin(1.747 * u + 0.9) * (1 - p.tuck) + 0.49 * smooth(10.28, 11.9, u) - 0.64 * p.tuck
    const fold = 0.085 * p.beat - 0.65 * p.tuck
    right.rotation.set(0.085 * p.beat, fold, lift, 'YXZ')
    left.rotation.set(0.085 * p.beat, -fold, -lift, 'YXZ')
    root.updateMatrixWorld()
  }
  return { root, tip, move }
}
