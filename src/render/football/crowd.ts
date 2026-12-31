import * as T from 'three'
import type { Assets } from '../assets.ts'
import { badge, canvas, COLORS } from './paint.ts'
import { place, sectors } from './stands.ts'
import { Grandstand, Section, generator } from '../supporters/stand.ts'
import { team, touchdown, type Field, type Finish } from '../../core/football/field.ts'
import { scoring } from '../../core/football/stats.ts'
import { YARD, grid } from './scale.ts'

function terraces() {
  const random = generator(4417),
    rows: Section[] = []
  for (const b of sectors) {
    const home = b.x + b.z * 0.5 > 0 ? 1 : 0
    for (let level = 0; level < 2; level++) {
      for (const side of [-1, 1]) {
        let section = new Section()
        rows.push(section)
        // Leave the last two treads clear under the ribbons, even when fans stand and raise signs.
        for (let r = 0; r < 9; r++) {
          if (r > 0 && r % 3 === 0) {
            section = new Section()
            rows.push(section)
          }
          const z = (level ? 13.05 : 0.32) + r * 1.08 + 0.237,
            y = (level ? 14.15 : 1.85) + r * (level ? 0.89 : 0.71) + 0.177
          const scale = b.bend ? ((14 + z) * Math.sin(Math.PI / 20)) / 6 : 1
          const per = Math.max(2, Math.round(6.27 * scale)),
            pitch = (5.16 * scale) / per
          const neighbors = random() < 0.067 ? 1 - home : home
          for (let j = 0; j < per; j++) {
            if (random() < (level ? 0.084 : 0.039)) continue
            const p = place(b, side * (0.674 + (5.16 * (j + 0.5)) / per), y, z + random() * 0.047)
            const size = Math.min(pitch / 0.801, r === 8 ? 0.78 : 0.804 + random() * 0.169)
            section.add(p, b.angle + Math.PI, size, random() < 0.055 ? 1 - neighbors : neighbors, random)
          }
        }
      }
    }
  }
  return rows
}
const defense = new Set<Finish>([
  'Sack',
  'Interception',
  'Turnover on downs',
  'Try failed',
  'Kick secured',
  'Blocked kick',
  'Short',
  'Off the post',
  'Wide left',
  'Wide right',
])

/** Everyone follows the ball. The two ends react differently to a turnover. */
export class Crowd {
  private readonly fans: Grandstand
  private readonly silk: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] = []
  private readonly confetti: T.InstancedMesh
  private readonly pieces: { x: number; z: number; vx: number; vz: number; h: number }[] = []
  private readonly m = new T.Object3D()
  constructor(a: Assets, root: T.Group) {
    const random = generator(8860)
    this.fans = new Grandstand(a, root, 'bay', terraces())
    this.flags(root)
    this.confetti = new T.InstancedMesh(
      new T.PlaneGeometry(0.13, 0.29),
      new T.MeshBasicMaterial({ side: T.DoubleSide }),
      540,
    )
    this.confetti.frustumCulled = false
    this.confetti.visible = false
    for (let k = 0; k < 540; k++) {
      this.pieces.push({
        x: (random() - 0.5) * 53,
        z: (random() - 0.5) * 20,
        vx: (random() - 0.5) * 6,
        vz: random() * 3,
        h: random() * 9 + 4,
      })
      this.confetti.setColorAt(k, new T.Color([0xffd52c, 0xffffff, 0xff4523, 0x23c8fc][k % 4]))
    }
    root.add(this.confetti)
  }
  private flags(root: T.Object3D) {
    const pole = new T.CylinderGeometry(0.082, 0.112, 5.6, 6)
    const chrome = new T.MeshLambertMaterial({ color: 0xb6ccef })
    const designs = COLORS.map(([color], i) => {
      const { g, map } = canvas(256, 160)
      g.fillStyle = color
      g.fillRect(0, 0, 256, 160)
      badge(g, i, 134, 75, 149)
      return new T.MeshBasicMaterial({ map, side: T.DoubleSide })
    })
    for (const b of sectors) {
      if (Math.abs(b.z) === 62 || b.bend) continue
      const post = new T.Mesh(pole, chrome)
      post.position.copy(place(b, 0, 32.46, 10))
      root.add(post)
      const flag = new T.Mesh(new T.PlaneGeometry(4, 2.5, 10).translate(2, 0, 0), designs[+(b.x > 0)])
      flag.position.copy(place(b, 0, 33.91, 10))
      flag.rotation.y = b.angle - 0.19
      this.silk.push(flag)
      root.add(flag)
    }
  }
  cull(camera: T.PerspectiveCamera, height: number) {
    return this.fans.view(camera, height)
  }
  update(dt: number, s: Field, reduced: boolean) {
    const reaction = this.fans.reaction
    reaction.reduced.value = reduced
    reaction.clock.value += reduced ? 0 : dt
    const time = reaction.clock.value,
      play = reaction.play.value
    // One wave around the bowl between plays, with a break before the next one.
    const phase = time % 26
    const angle = phase * 0.49
    const envelope = reduced ? 0 : Math.max(0, Math.min(1, phase, 14 - phase)) * (1 - Math.min(1, play.w * 1.5))
    reaction.wave.value.set(Math.cos(angle), Math.sin(angle)).multiplyScalar(envelope)
    const direction = 1 - 2 * s.offense
    const player = s.players[s.carrier]
    const end = grid(player.y) * direction,
      across = player.x * YARD * direction
    const burst = s.phase === 'dead' && touchdown(s) ? s.left : 0
    let side = team(s.carrier),
      energy = 0
    let x = across,
      z = end
    if (s.phase === 'live') {
      const air = s.flight
      if (air) {
        const k = Math.min(1, air.age / Math.max(0.001, air.duration))
        x = YARD * (air.from.x + k * (air.to.x - air.from.x)) * direction
        z = grid(air.from.y + k * (air.to.y - air.from.y)) * direction
      }
      energy = s.down >= 3 ? 0.35 : 0.14
      if (s.moment) {
        side = team(s.moment.star)
        energy = 0.78
      } else if (s.picked || player.y - s.spot >= 14) energy = 0.69
    } else if (s.phase === 'dead') {
      // A missed kick can still have the kicker as carrier. Cheer the side that won the play.
      const score = scoring(s)
      const recovered = s.result === 'Onside recovered'
      if (score) side = score.side
      else if (recovered) side = s.offense
      else if (s.result && defense.has(s.result)) side = 1 - s.offense
      if (burst || recovered || score?.points === 2) energy = 1
      else if (score || s.result === 'First down' || side !== s.offense) energy = 0.8
      else energy = 0.21
      energy *= Math.min(1, s.left * 1.77)
    }
    const blend = 1 - Math.exp(-dt * 5.2)
    play.x += (x - play.x) * blend
    play.y += (z - play.y) * blend
    play.z = side
    play.w += (energy - play.w) * blend
    for (const [k, f] of this.silk.entries()) {
      const v = f.geometry.getAttribute('position')
      for (let i = 0; i < v.count; i++) {
        const x = v.getX(i)
        v.setZ(i, 0.11 * x * Math.sin(x * 1.8 - time * 4 + k + v.getY(i) * 0.45))
      }
      v.needsUpdate = true
    }
    this.confetti.visible = burst > 0 && !reduced
    if (!this.confetti.visible) return
    const t = 3.9 - burst
    for (const [i, p] of this.pieces.entries()) {
      // Small confetti in two arcs around the runner, then the wider shower across the end zone.
      const close = i % 2 === 0
      if (close) {
        const side = i % 4 === 0 ? 1 : -1
        this.m.position.set(
          across + side * (4 - 1.43 * t) + p.x * 0.078 + p.vx * t * 0.3,
          0.13 + p.h * t * 0.99 - 4.91 * t * t,
          end + p.z * 0.35 + Math.sign(end) * p.vz * 0.34,
        )
      } else this.m.position.set(p.x + t * p.vx, p.h + 3 * t - t * t * 2.15, end + p.z + p.vz * t)
      this.m.scale.setScalar(close ? 0.47 : 1)
      this.m.rotation.set(i + t * 5, t * 2.7 + i * 8, t * 3.1)
      this.m.updateMatrix()
      this.confetti.setMatrixAt(i, this.m.matrix)
    }
    this.confetti.instanceMatrix.needsUpdate = true
  }
}
