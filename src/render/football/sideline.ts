import { Officials } from './officials.ts'
import * as T from 'three'
import type { Field } from '../../core/football/field.ts'
import type { Assets } from '../assets.ts'
import { grid } from './scale.ts'
import { canvas, letters, COLORS, badge } from './paint.ts'
import { Bench } from './bench.ts'
import { instances } from './stands.ts'

const place = (x: number, y: number, z: number, r: number) => new T.Matrix4().makeRotationY(r).setPosition(x, y, z)

function crew(a: Assets, root: T.Group) {
  const house = new T.MeshLambertMaterial({ vertexColors: true })
  for (const sign of [-1, 1]) {
    const t = sign > 0 ? 1 : 0
    const side = (sign * Math.PI) / 2
    const jersey = new T.MeshLambertMaterial({ vertexColors: true, color: COLORS[t][0] })
    const benches = [-20, 0, 20].map(z => place(sign * 29.39, 0, z, side))
    instances(a, root, 'bayBench', benches, { house, jersey })
    const staff = [-32, -14, -10.2, -1.7, 12.4, 16.3, 32].map((z, i) =>
      place(sign * (27.24 + 0.37 * Math.sin(i)), 0, z, side + Math.sin(i * 4.1) * 0.5),
    )
    instances(a, root, 'bayStaff', staff, { house, jersey })
    // The open end lines face opposite directions, each team's fans see their own tunnel.
    const gate = canvas(1024, 224)
    gate.g.fillStyle = COLORS[t][0]
    gate.g.fillRect(0, 0, 1024, 224)
    for (const x of [124, 900]) badge(gate.g, t, x, 102, 175)
    letters(gate.g, t ? 'SPARKS' : 'TIDES', 512, 126, 229, '#fff')
    const banner = new T.Mesh(new T.PlaneGeometry(11.3, 2.5), new T.MeshBasicMaterial({ map: gate.map }))
    banner.position.set(0, 4.45, -61.22 * sign)
    banner.rotation.y = sign === 1 ? 0 : Math.PI
    root.add(banner)
    const shroud = new T.Mesh(new T.BoxGeometry(12, 5.92, 1.3), new T.MeshLambertMaterial({ color: 0x0a182f }))
    shroud.position.set(0, 2.93, -62.1 * sign)
    root.add(shroud)
    const door = new T.Mesh(new T.PlaneGeometry(5.6, 2.91), new T.MeshBasicMaterial({ color: 0x020915 }))
    door.position.set(0, 1.45, -61.415 * sign)
    door.rotation.copy(banner.rotation)
    root.add(door)
  }
}

/** Track the spot of the ball with a physical down box on each sideline. */
export class Sideline {
  private readonly judges: Officials
  private readonly squads: Bench[]
  private readonly box = new T.Group()
  private readonly chains = new T.Group()
  private readonly face = canvas(128, 144)
  private value = 0
  constructor(a: Assets, root: T.Group, marks: T.Group, field: T.Group) {
    crew(a, root)
    this.judges = new Officials(a, field)
    this.squads = [0, 1].map(t => new Bench(a, root, t))
    marks.add(this.box, this.chains)
    const house = new T.MeshLambertMaterial({ vertexColors: true })
    const sign = new T.MeshBasicMaterial({ map: this.face.map })
    const target = canvas(128, 144)
    target.g.fillStyle = '#071532'
    target.g.fillRect(0, 0, 128, 144)
    target.g.lineWidth = 17
    target.g.strokeStyle = '#ffdd25'
    target.g.beginPath()
    target.g.arc(64, 72, 44, 0, 2 * Math.PI)
    target.g.stroke()
    const ring = new T.MeshBasicMaterial({ map: target.map })
    for (const [group, mat] of [
      [this.box, sign],
      [this.chains, ring],
    ] as const) {
      const markers = []
      for (const v of [-1, 1]) {
        const x = v * 25.35,
          r = -Math.PI * 0.29 * v
        markers.push(place(x, 0, 0, r))
        const face = new T.Mesh(new T.PlaneGeometry(1.08, 1.26), mat)
        face.rotation.y = r
        face.position.set(x, 3.19, 0).addScaledVector(face.getWorldDirection(new T.Vector3()), 0.142)
        group.add(face)
      }
      instances(a, group, 'bayStick', markers, { house })
    }
  }
  update(s: Field, show: boolean, c: T.Camera, time: number, dt: number, still: boolean) {
    this.judges.update(s, c, time, dt, still)
    for (const bench of this.squads) bench.update(s, c, time, dt, still)
    this.box.visible = show && !s.kick && !s.picked
    this.chains.visible = this.box.visible && s.line < 100
    this.box.position.z = grid(s.spot)
    this.chains.position.z = grid(s.line)
    if (!show || s.down === this.value) return
    this.value = s.down
    const { map, g } = this.face
    g.fillStyle = '#071532'
    g.fillRect(0, 0, 128, 144)
    letters(g, String(s.down), 64, 86, 171, '#ffeb6a')
    map.needsUpdate = true
  }
}
