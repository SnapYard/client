import * as THREE from 'three'
import { clock, mountOf, RING, type Course, type Courses, type Score } from '../core/course.ts'
import type { Person } from '../core/character.ts'
import type { Assets } from './assets.ts'
import { plastic } from './shaders.ts'

/** How high the sign hangs above the middle of a ring, or the foot of an arch. */
const SIGN = { eagle: RING + 3, worm: 24 },
  FONT = '"Lilita One", "Barlow Semi Condensed", sans-serif'
const drawn = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
interface Shown {
  course: Course
  gates: { group: THREE.Group; meshes: THREE.Mesh[]; at: THREE.Vector3 }[]
  stand: THREE.Group
  face: THREE.MeshStandardMaterial
}

/** Draws the gates of timed runs, only as many as concern you, and the boards with the best times. */
export class CourseRenderer {
  readonly materials: THREE.Material[]
  private readonly list: Shown[]
  private readonly plain: THREE.Material
  private readonly lit: THREE.MeshPhysicalMaterial
  constructor(courses: Courses, assets: Assets, scene: THREE.Scene) {
    const make = (name: string) =>
        plastic({ name, detail: assets.plastic, bakedColor: true, roughness: 0.35, specular: 0.7 }),
      plain = (this.plain = make('gate')),
      lit = (this.lit = make('gate-next'))
    lit.emissive.set(0xffa820)
    this.materials = [plain, lit]
    const meshes = (name: string, m: THREE.Material) =>
      (assets.scenery.get(`course-${name}@0`) ?? []).map(p => {
        const o = new THREE.Mesh(p.geometry, m)
        o.castShadow = o.receiveShadow = true
        return o
      })
    this.list = courses.list.map(course => {
      const { spec } = course,
        shape = spec.ride === 'eagle' ? 'ring' : 'arch',
        last = course.gates.length - 1
      const gates = course.gates.map((g, n) => {
        const group = new THREE.Group(),
          own = meshes(n && n < last ? shape : `${shape}-check`, plain)
        group.position.copy(g.at)
        group.rotation.y = g.yaw
        group.add(...own)
        if (!n || n === last) {
          const map = drawn(1024, 240, c => {
            c.fillStyle = '#d3190f'
            c.beginPath()
            c.roundRect(4, 4, 1016, 232, 44)
            c.fill()
            c.lineWidth = 14
            c.strokeStyle = '#ffc20e'
            c.stroke()
            c.fillStyle = '#fff'
            c.font = `170px ${FONT}`
            c.textAlign = 'center'
            c.textBaseline = 'middle'
            c.fillText(n ? 'FINISH' : 'START', 512, 126)
          })
          const paint = new THREE.MeshStandardMaterial({
            name: 'gate-sign',
            map,
            emissiveMap: map,
            emissive: 0xffffff,
            emissiveIntensity: 0.08,
            roughness: 0.5,
            transparent: true,
            alphaTest: 0.5,
          })
          this.materials.push(paint)
          for (const s of [0, 1]) {
            const o = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.8), paint)
            o.position.set(0, SIGN[spec.ride], s ? 0.05 : -0.05)
            o.rotation.y = s ? 0 : Math.PI
            group.add(o)
          }
        }
        group.updateMatrixWorld(true)
        group.traverse(o => {
          o.matrixAutoUpdate = false
        })
        scene.add(group)
        return { group, meshes: own, at: g.at.clone() }
      })
      const stand = new THREE.Group(),
        face = new THREE.MeshStandardMaterial({ name: 'scoreboard', roughness: 0.55, color: 0xffffff }),
        { x, z, turn = 0 } = spec.board
      this.materials.push(face)
      const front = new THREE.Mesh(new THREE.PlaneGeometry(6.7, 4.12), face)
      front.position.set(0, 3.46, 0.125)
      front.receiveShadow = true
      stand.add(...meshes('board', plain), front)
      stand.position.set(x, courses.ground(x, z), z)
      stand.rotation.y = (turn * Math.PI) / 2
      scene.add(stand)
      return { course, gates, stand, face }
    })
  }
  /** Writes the best times on a board. `fresh` is the row to pick out, if any. */
  write(course: Course, scores: readonly Score[], fresh = -1) {
    const s = this.list.find(l => l.course === course)!
    s.face.map?.dispose()
    s.face.map = drawn(1340, 824, g => {
      g.fillStyle = '#14509f'
      g.fillRect(0, 0, 1340, 824)
      g.fillStyle = '#0e3f82'
      g.fillRect(0, 0, 1340, 142)
      g.textBaseline = 'middle'
      g.fillStyle = '#ffc20e'
      g.font = `96px ${FONT}`
      g.textAlign = 'center'
      g.fillText(course.spec.name, 670, 76)
      if (!scores.length) {
        g.fillStyle = '#fff'
        g.font = `62px ${FONT}`
        g.fillText('No times yet', 670, 400)
        g.fillStyle = '#c6dcf5'
        g.font = '600 48px "Barlow Semi Condensed", sans-serif'
        g.fillText(
          course.spec.ride === 'eagle'
            ? 'Ride the eagle through the checkered ring'
            : 'Ride a worm through the checkered arch',
          670,
          482,
        )
        return
      }
      scores.forEach((r, i) => {
        const y = 185 + i * 81
        if (i === fresh) {
          g.fillStyle = '#2468bf'
          g.beginPath()
          g.roundRect(36, y - 37, 1268, 76, 14)
          g.fill()
        }
        g.font = `56px ${FONT}`
        g.fillStyle = i < 3 ? ['#ffd23f', '#dfe6ec', '#e39a5a'][i] : '#c6dcf5'
        g.textAlign = 'center'
        g.fillText(String(i + 1), 92, y + 3)
        g.fillStyle = '#fff'
        g.textAlign = 'left'
        g.fillText(r.name, 168, y + 3, 760)
        g.textAlign = 'right'
        g.fillText(clock(r.time), 1268, y + 3)
      })
    })
    s.face.needsUpdate = true
  }
  update(time: number, who: Person, run: Courses['run']) {
    const riding = mountOf(who)
    this.lit.emissiveIntensity = 0.55 + Math.sin(time * 5) * 0.25
    for (const { course, gates } of this.list) {
      const mine = run?.course === course,
        next = mine ? run.next : riding === course.spec.ride ? 0 : -1
      gates.forEach((g, n) => {
        g.group.visible = mine ? n >= next && n < next + 3 : next === 0 && n < 3
        for (const m of g.meshes) m.material = n === next ? this.lit : this.plain
      })
    }
  }
  /** Compiles scoreboard and gate shaders during boot so driving near them never hitches. */
  warm(on: boolean) {
    for (const s of this.list) {
      s.stand.traverse(o => {
        if (o instanceof THREE.Mesh) o.frustumCulled = !on
      })
      const first = s.gates[0]
      if (!first) continue
      first.group.visible = on
      first.group.position.copy(on ? _offscreen : first.at)
      first.group.updateMatrix()
      first.group.updateMatrixWorld(true)
      first.group.traverse(o => {
        if (o instanceof THREE.Mesh) o.frustumCulled = !on
      })
      if (first.meshes[0]) first.meshes[0].material = on ? this.lit : this.plain
    }
  }
}
const _offscreen = new THREE.Vector3(0, -500, 0)
