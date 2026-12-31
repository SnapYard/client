import * as T from 'three'
import type { Assets } from '../assets.ts'
import { canvas, COLORS, letters, badge, crest } from './paint.ts'

export interface Sector {
  x: number
  z: number
  angle: number
  bend: boolean
}

const half = Math.PI / 20
/** The short and long stands are joined by five radial sections at each corner. */
function bowl() {
  const out: Sector[] = []
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) out.push({ x: s * 32, z: i * 12 - 42, angle: (s * Math.PI) / 2, bend: false })
    for (const corner of [-1, 1]) {
      for (let j = 0; j < 5; j++) {
        const angle = s * (Math.PI / 2 + corner * (2 * j + 1) * half)
        out.push({ x: s * 18 + 14 * Math.sin(angle), z: -corner * 48 + 14 * Math.cos(angle), angle, bend: true })
      }
    }
    for (let j = 0; j < 3; j++) out.push({ x: j * 12 - 12, z: s * 62, angle: s < 0 ? Math.PI : 0, bend: false })
  }
  return out
}
const tmp = new T.Object3D()
export const sectors = bowl()
export function place(b: Sector, x: number, y: number, z: number) {
  const r = 14 + z
  if (b.bend) {
    x *= (r * Math.sin(half)) / 6
    z = r * Math.cos(half) - 14
  }
  const co = Math.cos(b.angle),
    si = Math.sin(b.angle)
  return new T.Vector3(b.x + co * x + si * z, y, b.z + co * z - si * x)
}
export function set(b: Sector, z = 0) {
  const p = place(b, 0, 0, z)
  tmp.position.copy(p)
  tmp.rotation.set(0, b.angle, 0)
  tmp.scale.setScalar(1)
  tmp.updateMatrix()
  return tmp.matrix.clone()
}
export function instances(
  a: Assets,
  root: T.Object3D,
  key: string,
  locations: T.Matrix4[],
  mats: Record<string, T.Material>,
) {
  return a.scenery.get(key)!.map(p => {
    const m = new T.InstancedMesh(p.geometry, mats[p.material], locations.length)
    for (const [i, tr] of locations.entries()) m.setMatrixAt(i, tr)
    m.computeBoundingSphere()
    root.add(m)
    return m
  })
}

// One draw per material, even when only a few sections are in view.
// Test each section once, then pack the visible transforms into the front of every layer.
function bank(a: Assets, root: T.Object3D, key: string, parts: T.Matrix4[], mats: Record<string, T.Material>) {
  const meshes = instances(a, root, key, parts, mats)
  const box = new T.Box3()
  for (const m of meshes) {
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
    box.union(m.geometry.boundingBox!)
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    m.frustumCulled = false
  }
  const boxes = parts.map(tr => box.clone().applyMatrix4(tr))
  const rows = parts.slice()
  return (f: T.Frustum) => {
    let count = 0,
      changed = false
    for (const [i, b] of boxes.entries()) {
      if (!f.intersectsBox(b)) continue
      if (rows[count] !== parts[i]) {
        rows[count] = parts[i]
        for (const m of meshes) m.setMatrixAt(count, parts[i])
        changed = true
      }
      count++
    }
    for (const m of meshes) {
      m.count = count
      m.visible = count > 0
      if (changed) m.instanceMatrix.needsUpdate = true
    }
  }
}

function ribbonDesign(team = -1) {
  const { map, g } = canvas(2048, 112)
  for (let i = 0; i < 2; i++) {
    const x = i * 1024,
      t = team >= 0 ? team : i
    g.fillStyle = COLORS[t][0]
    g.fillRect(x, 0, 1024, 112)
    for (const v of [-1, 1]) {
      const a = x + 512 + v * 440
      badge(g, t, a, 56, 96)
      for (let k = 0; k < 4; k++) {
        const u = x + 512 + v * (251 + k * 36)
        g.beginPath()
        g.moveTo(u, 10)
        g.lineTo(u + v * 35, 56)
        g.lineTo(u, 102)
        g.lineTo(u + v * 21, 102)
        g.lineTo(u + v * 56, 56)
        g.lineTo(u + v * 21, 10)
        g.closePath()
        g.fillStyle = k % 2 ? '#fffeef' : COLORS[t][1]
        g.fill()
      }
    }
    const cheer = team >= 0 && i === 1
    letters(g, cheer ? 'TOUCHDOWN' : t ? 'GO SPARKS' : 'GO TIDES', x + 512, 65, cheer ? 83 : 96, '#fff')
  }
  map.wrapS = T.RepeatWrapping
  return map
}
function ribbons(root: T.Object3D) {
  const maps = [ribbonDesign(), ribbonDesign(0), ribbonDesign(1)]
  const xyz: number[] = [],
    uv: number[] = [],
    faces: number[] = []
  const around = [...sectors].sort((a, b) => Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z))
  for (const [n, b] of around.entries()) {
    for (const [z, h, y] of [
      [-0.062, 1.18, 0.88],
      [11.3, 1.34, 10.23],
      [23.97, 1.47, 23.83],
    ]) {
      const first = xyz.length / 3
      for (const [x, s] of [
        [6, 0],
        [-6, 1],
      ])
        for (const [v, m] of [
          [y - h / 2, 0],
          [y + h / 2, 1],
        ]) {
          xyz.push(...place(b, x, v, z).toArray())
          uv.push((s + (n % 2)) * 0.5, m)
        }
      faces.push(first, first + 2, first + 1, first + 2, first + 3, first + 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(faces)
  const material = new T.MeshBasicMaterial({ map: maps[0], color: new T.Color(1.42, 1.54, 1.9) })
  root.add(new T.Mesh(geo, material))
  return (time: number, team: number) => {
    material.map = maps[team + 1]
    material.map.offset.x = time * (team >= 0 ? 0.14 : 0.022)
  }
}

/** The outside of the stadium only draws during the flyover. */
function concourse(a: Assets, root: T.Object3D, mats: Record<string, T.Material>) {
  const outside = new T.Group()
  root.add(outside)
  for (const side of [-1, 1]) {
    const team = side === 1 ? 1 : 0
    const lane = new T.MeshBasicMaterial({
      vertexColors: true,
      color: new T.Color(COLORS[team][0]).multiplyScalar(1.65),
    })
    const end = team ? new T.Matrix4().makeRotationY(Math.PI) : new T.Matrix4()
    instances(a, root, 'bayArch', [end], { ...mats, lane })
    instances(a, outside, 'bayEntry', [end], { ...mats, lane })
    const ticket = canvas(1152, 316),
      tk = ticket.g
    tk.fillStyle = '#041b33'
    tk.fillRect(0, 0, 1152, 316)
    for (const x of [111, 1041]) badge(tk, team, x, 141, 179)
    letters(tk, team ? 'SPARKS' : 'TIDES', 576, 119, 221, '#fff')
    letters(tk, team ? 'SOUTH GATE' : 'NORTH GATE', 576, 256, 81, COLORS[team][1])
    const sign = new T.Mesh(new T.PlaneGeometry(19.04, 5.42), new T.MeshBasicMaterial({ map: ticket.map }))
    sign.position.set(0, 12.39, team ? -93.18 : 93.18)
    sign.rotation.y = team ? Math.PI : 0
    outside.add(sign)
    const seats = sectors.filter(b => (b.x || b.z) * side > 0)
    for (const bend of [false, true]) {
      const all = seats.filter(b => b.bend === bend)
      instances(
        a,
        outside,
        bend ? 'hallBend' : 'hallBay',
        all.map(b => set(b)),
        { ...mats, lane },
      )
    }
    const colors = canvas(320, 984)
    const cp = colors.g
    cp.fillStyle = COLORS[team][0]
    cp.fillRect(0, 0, 320, 984)
    cp.fillStyle = COLORS[team][2]
    for (const y of [0, 48, 883, 932]) cp.fillRect(0, y, 320, 31)
    badge(cp, team, 160, 359, 296)
    for (let n = 0; n < 3; n++) {
      cp.fillStyle = n === 2 ? 'white' : COLORS[team][1]
      cp.beginPath()
      for (const [x, y] of [
        [12, 0],
        [160, 62],
        [308, 0],
        [308, 39],
        [160, 101],
        [12, 39],
      ])
        cp.lineTo(x, 558 + n * 84 + y)
      cp.fill()
    }
    const pennants = new T.InstancedMesh(
      new T.PlaneGeometry(4.18, 12.89),
      new T.MeshBasicMaterial({ map: colors.map }),
      seats.length,
    )
    seats.forEach((b, j) =>
      pennants.setMatrixAt(j, new T.Matrix4().makeRotationY(b.angle).setPosition(place(b, 0, 12.4, 27.11))),
    )
    outside.add(pennants)
    const trees = seats.filter(b => Math.abs(b.z) !== 62 && Math.abs(b.z) < 58)
    instances(
      a,
      outside,
      'bayGrove',
      trees.map(b => set(b, 41)),
      mats,
    )
    const face = canvas(1024, 832)
    face.g.fillStyle = '#081c39'
    face.g.fillRect(0, 0, 1024, 832)
    face.g.fillStyle = COLORS[team][0]
    for (let i = 0; i < 8; i++) face.g.fillRect(0, i * 117, 1024, 74)
    crest(face.g, 512, 421, 960)
    const back = new T.Mesh(new T.PlaneGeometry(16, 13.4), new T.MeshBasicMaterial({ map: face.map }))
    back.position.set(0, 28.6, (team ? -1 : 1) * 93.63)
    back.rotation.y = team ? Math.PI : 0
    outside.add(back)
    const flags = canvas(512, 1600)
    flags.g.fillStyle = COLORS[team][0]
    flags.g.fillRect(0, 0, 512, 1600)
    for (const y of [0, 44, 1536, 1580]) {
      flags.g.fillStyle = COLORS[team][1]
      flags.g.fillRect(0, y, 512, 20)
    }
    badge(flags.g, team, 256, 356, 466)
    letters(flags.g, team ? '21' : '07', 256, 796, 373, '#fff')
    letters(flags.g, team ? '12' : '84', 256, 1279, 373, '#fff')
    const wings = [-13.58, 13.58].map(x =>
      new T.Matrix4().makeRotationY(team ? Math.PI : 0).setPosition(x, 18.4, (team ? -1 : 1) * 93.06),
    )
    const faces = new T.InstancedMesh(new T.PlaneGeometry(4.56, 15.21), new T.MeshBasicMaterial({ map: flags.map }), 2)
    wings.forEach((m, j) => faces.setMatrixAt(j, m))
    outside.add(faces)
  }
  return outside
}

export function stands(a: Assets, root: T.Object3D) {
  const banks: ((f: T.Frustum) => void)[] = []
  const house = new T.MeshLambertMaterial({ vertexColors: true, color: 0xced9ef })
  const mats = {
    house,
    bulbs: new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(6, 6, 7.6) }),
    stripe: new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(0.53, 1.45, 3.9) }),
  }
  for (const bend of [false, true]) {
    const ends = sectors.filter(b => b.bend === bend)
    const name = bend ? 'Bend' : 'Bay'
    banks.push(
      bank(
        a,
        root,
        'stand' + name,
        ends.map(b => set(b)),
        mats,
      ),
    )
    banks.push(
      bank(
        a,
        root,
        'roof' + name,
        ends.filter(b => Math.abs(b.z) !== 62).map(b => set(b)),
        mats,
      ),
    )
  }
  const boards = sectors.filter(b => b.x === 0)
  banks.push(
    bank(
      a,
      root,
      'bayScreen',
      boards.map(b => set(b, 22)),
      mats,
    ),
  )
  const towers = sectors.filter(b =>
    b.bend
      ? Math.abs(Math.abs(Math.sin(b.angle)) - Math.SQRT1_2) < 0.01
      : Math.abs(b.x) === 32 && [30, -30].includes(b.z),
  )
  banks.push(
    bank(
      a,
      root,
      'bayMast',
      towers.map(b => set(b, 18)),
      mats,
    ),
  )
  const ribbon = ribbons(root)
  const exterior = concourse(a, root, mats)
  const title = canvas(1024, 210)
  title.g.fillStyle = '#031a34'
  title.g.fillRect(0, 0, 1024, 210)
  letters(title.g, 'BLITZ  BAY', 512, 127, 213, '#ffdd48')
  const big = canvas(1280, 560)
  for (const b of boards) {
    for (const [w, h, y, z, map] of [
      [32, 14, 29, 21.08, big.map],
      [19, 3.76, 38.84, 21.31, title.map],
    ] as const) {
      const tv = new T.Mesh(
        new T.PlaneGeometry(w, h),
        new T.MeshBasicMaterial({ map, color: new T.Color(1.37, 1.4, 1.49) }),
      )
      tv.position.copy(place(b, 0, y, z))
      tv.rotation.y = b.angle + Math.PI
      root.add(tv)
    }
  }

  // Small halos retain the lit silhouette on low quality, where the post bloom is off.
  const halo = canvas(128, 128),
    gradient = halo.g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [x, c] of [
    [0, '#d8f3ffcc'],
    [0.25, '#bce9ff62'],
    [0.5, '#83bbff28'],
    [1, '#5088f000'],
  ] as const)
    gradient.addColorStop(x, c)
  halo.g.fillStyle = gradient
  halo.g.fillRect(0, 0, 128, 128)
  const material = new T.SpriteMaterial({
    map: halo.map,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    opacity: 0.78,
  })
  for (const b of towers) {
    const glow = new T.Sprite(material)
    glow.position.copy(place(b, 0, 39, 15.3))
    glow.scale.set(32, 24, 1)
    root.add(glow)
  }
  return {
    big,
    ribbon,
    exterior,
    cull(f: T.Frustum) {
      for (const test of banks) test(f)
    },
  }
}
