import * as THREE from 'three'
import { bottomOfGrille, CLEARANCE, type Entrances, type Gatehouse } from '../core/battle/entrances.ts'
import { Brickwork, BrickworkKit } from './brickwork.ts'
import { fireGlow, flames } from './castle.ts'
import { gateSet, HOUSES } from './entrances/masonry.ts'

const gold = 0xffba1c,
  iron = 0x233048,
  bronze = 0x9b572a

/** The poles and fittings are fixed. Only the flag moves, tethered the full length of its hoist. */
function silk(cloth: number) {
  const g = new THREE.PlaneGeometry(1, 1, 16, 3)
  const uv = g.getAttribute('uv'),
    p = g.getAttribute('position')
  const m = new THREE.MeshStandardMaterial({ color: cloth, side: THREE.DoubleSide, roughness: 0.56 })
  const wave = (time: number) => {
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i),
        a = u * 7.7 + v * 0.38 - time * 2.66
      p.setXYZ(
        i,
        0.1 + u * 2.78,
        -0.05 - v * 1.37 * (1 - Math.max(0, u - 0.64) * 1.36) + Math.sin(a) * u * 0.18,
        0.33 * u * Math.cos(a),
      )
    }
    p.needsUpdate = true
    g.computeVertexNormals()
  }
  wave(0)
  return { g, m, wave }
}

function grille(root: THREE.Group, kit: BrickworkKit) {
  const bars = new THREE.Group(),
    foot = new THREE.Group(),
    b = new Brickwork()
  for (let j = -5; j <= 5; j++) {
    b.box(iron, j * 0.926, 0.5, 0, 0.291, 1, 0.32)
    b.box(0x40556b, j * 0.926 - 0.065, 0.5, 0.159, 0.068, 1, 0.043)
  }
  for (let j = 1; j <= 4; j++) {
    b.box(iron, 0, j * 0.2, 0.065, 10.45, 0.052, 0.329)
    for (let k = -5; k <= 5; k++) b.round(0xd39a48, k * 0.926, j * 0.2, 0.26, 0.093, 0.092, 'z')
  }
  b.build(bars, true, kit)
  b.box(bronze, 0, 0.73, 0.124, 10.46, 0.331, 0.38)
  for (let j = -5; j <= 5; j++) {
    b.box(iron, j * 0.926, 0.486, 0, 0.308, 0.74, 0.32)
    b.box(iron, j * 0.926, 0.286, 0, 0.404, 0.404, 0.31, Math.PI / 4)
    b.round(gold, j * 0.926, 0.73, 0.34, 0.122, 0.08, 'z')
  }
  b.build(foot, true, kit)
  root.add(bars, foot)
  return (g: Gatehouse) => {
    const bottom = bottomOfGrille(g.open)
    foot.position.y = bottom
    bars.position.y = bottom + 0.52
    bars.scale.y = Math.max(0.03, CLEARANCE - bottom - 0.51)
    bars.visible = bars.scale.y > 0.05
  }
}

function towerFlags(root: THREE.Group, b: Brickwork, cloth: number) {
  const flag = silk(cloth)
  function post(x: number, y: number, h: number, k: number) {
    b.round(iron, x, y + h / 2, 0, 0.084 * k, h)
    for (const u of [0.18, 0.48, h - 0.22]) b.round(gold, x, y + u, 0, 0.122 * k, 0.17)
    b.round(gold, x, y + h + 0.036, 0, 0.156 * k, 0.322 * k)
    const m = new THREE.Mesh(flag.g, flag.m)
    m.scale.setScalar(k)
    m.position.set(x, y + h - 0.18, 0)
    m.receiveShadow = true
    root.add(m)
  }
  for (const s of [-1, 1]) {
    post(s * 8.05 - 0.46, 12.34, 5.69, 1.68)
    post(s * 23.1, 6.44, 3.89, 1.06)
  }
  return flag.wave
}

function crestRing(parent: THREE.Group, b: Entrances, kit: BrickworkKit) {
  const root = new THREE.Group()
  root.position.copy(b.center).y += 0.079
  const set = new Brickwork(),
    { cloth, trim } = HOUSES[0]
  for (const [radius, width, color] of [
    [6.34, 0.24, iron],
    [6.1, 0.18, gold],
    [5.92, 0.63, cloth],
    [5.29, 0.18, 0xfff6de],
    [5.11, 0.13, trim],
  ]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - width, radius, 96).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color, roughness: 0.46 }),
    )
    ring.receiveShadow = true
    root.add(ring)
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    set.box(gold, 5.602 * Math.sin(a), 0.011, 5.602 * Math.cos(a), 0.367, 0.019, 0.367, 0, a + Math.PI / 4)
  }
  for (const side of [-1, 1]) {
    for (const [r, d, c] of [
      [16.75, 0.68, iron],
      [16.32, 0.18, gold],
      [15.8, 0.86, cloth],
      [15.25, 0.24, 0xfff9db],
    ]) {
      set.box(c, 0, -0.009, side * r, 34.16, 0.035, d)
      set.box(c, side * r, -0.009, 0, d, 0.035, 30.24)
    }
    for (let j = -5; j <= 5; j++) set.box(gold, 2.8 * j, 0.018, 15.79 * side, 0.51, 0.015, 0.51, 0, Math.PI / 4)
  }
  set.build(root, false, kit)
  parent.add(root)
}

/** Four houses, each with a badge, moving flags and its own opening. No point lights added per torch. */
export class EntranceRenderer {
  readonly materials: THREE.Material[]
  private readonly tick: ((time: number, dt: number) => void)[] = []
  constructor(doors: Entrances, scene: THREE.Scene) {
    const whole = new THREE.Group(),
      kit = new BrickworkKit(),
      sheet = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0),
      glow = fireGlow()
    scene.add(whole)
    crestRing(whole, doors, kit)
    doors.gates.forEach((g, i) => {
      const root = new THREE.Group(),
        b = new Brickwork(),
        id = i % HOUSES.length
      root.position.copy(g.position)
      root.rotation.y = g.angle
      whole.add(root)
      gateSet(b, id, g)
      const shut = grille(root, kit),
        wind = towerFlags(root, b, HOUSES[id].cloth)
      b.build(root, true, kit)
      const torches = new THREE.Group()
      root.add(torches)
      const fires = g.props
        .filter(p => p.kind === 'torch')
        .map(p => {
          const f = new THREE.Mesh(sheet, flames()),
            shine = new THREE.Sprite(glow)
          const k = p.z < 5 ? 1.64 : 1
          f.position.set(p.x, p.y + 1.73 * k, p.z)
          f.renderOrder = 5
          shine.position.copy(f.position).y += 1.11 * k
          torches.add(f, shine)
          return { f, shine, k }
        })
      let bright = 0
      this.tick.push((time, dt) => {
        wind(time + i * 1.6)
        shut(g)
        bright = THREE.MathUtils.clamp(bright + (g.lit ? dt * 5 : -dt * 2.2), 0, 1)
        torches.visible = bright > 0
        if (!bright) return
        for (const [j, { f, shine, k }] of fires.entries()) {
          const t = time + j * 1.29
          f.material.uniforms.uT.value = t
          f.material.uniforms.uA.value = bright
          f.scale.set(2.09 * k, 3.38 * k * bright * (1 + 0.074 * Math.sin(t * 10)), 1)
          shine.scale.setScalar((5.72 + 0.34 * Math.cos(t * 17)) * k * bright)
        }
      })
    })
    const set = new Set<THREE.Material>()
    whole.traverse(m => {
      if (m instanceof THREE.Mesh && m.material instanceof THREE.MeshStandardMaterial) set.add(m.material)
    })
    this.materials = [...set]
  }
  update(time: number, dt: number) {
    for (const animate of this.tick) animate(time, dt)
  }
}
