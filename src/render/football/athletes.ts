import { diving, Grip, liveReach, meets, opening, type Reach } from './reception.ts'
import { Handoff } from './handoff.ts'
import { Spike } from './celebrate.ts'
import * as T from 'three'
import { lookOf, type Look } from '../../core/look.ts'
import type { Sim } from '../../core/sim.ts'
import {
  ball,
  clamp,
  winner,
  team,
  assigned,
  COUNT,
  qb,
  LIMIT,
  type Field,
  type Point,
  type Fumble,
} from '../../core/football/field.ts'
import type { Assets } from '../assets.ts'
import { Prints, type Worn } from '../dress.ts'
import { jersey as jerseyIndex, numberFor } from '../../core/football/stats.ts'
import { separate } from '../../core/football/builds.ts'
import type { Shot } from './replay.ts'
import { rest } from '../../core/football/moments.ts'
import { drawKick } from './kick.ts'
import { drawPunt } from './punt.ts'
import { coast } from './coast.ts'
import { drop, trace } from './flight.ts'
import { land } from './landing.ts'
import { isKick } from '../../core/football/match.ts'
import { Motion, TAKE } from './motion.ts'
import { Flow } from './flow.ts'
import { Figure } from '../figure.ts'
import { BALL, THICK } from './hands.ts'
import { BADGE, NUMBER, onPads, onShell } from './kit.ts'
import { badge, canvas, COLORS, letters } from './paint.ts'

import { YARD, HEIGHT, grid } from './scale.ts'

/** A helmet and pads attach to the same bones as the player's wardrobe. Face choices survive the change of kit. */
export function equipment(a: Assets, t: number) {
  const shirts: Record<string, string> = {
    shell: 'head',
    pads: 'torso',
    sleeveL: 'armL',
    sleeveR: 'armR',
    stripeL: 'legL',
    stripeR: 'legR',
  }
  const colors: Record<string, string> = {
    main: COLORS[t][0],
    trim: COLORS[t][1],
    white: '#f3faff',
    dark: '#0e1a30',
    steel: '#d9e5fd',
  }
  const parts: Worn[] = []
  for (const [name, bone] of Object.entries(shirts)) {
    for (const { geometry, material } of a.scenery.get(name)!)
      parts.push({
        slot: 'body',
        bone,
        geometry,
        finish: material === 'steel' ? 'metal' : 'plastic',
        color: new T.Color(colors[material]),
        stow: false,
      })
  }
  return parts
}

const TAG_W = 256,
  TAG_H = 232,
  ATLAS_COLS = 6,
  ATLAS_ROWS = 4
const _printMat = new T.Matrix4()
const JERSEY_OFF = [-1, 1].map(onPads)
const LOGO_OFF = [-1, 1].map(onShell)

/** Draws all 44 front/back jersey numbers from one atlas BatchedMesh and all 44 helmet logos from two team InstancedMeshes. */
class TeamPrints {
  private readonly atlas = canvas(TAG_W * ATLAS_COLS, TAG_H * ATLAS_ROWS)
  private readonly jerseys: T.BatchedMesh
  private readonly logos: T.InstancedMesh[]
  private readonly last = new Int16Array(COUNT).fill(-1)
  constructor(scene: T.Scene) {
    const mat = new T.MeshBasicMaterial({ map: this.atlas.map, transparent: true, depthWrite: false })
    this.jerseys = new T.BatchedMesh(COUNT * 2, COUNT * 4, COUNT * 6, mat)
    this.jerseys.frustumCulled = this.jerseys.perObjectFrustumCulled = this.jerseys.sortObjects = false
    for (let i = 0; i < COUNT; i++) {
      const col = i % ATLAS_COLS,
        row = Math.floor(i / ATLAS_COLS)
      const g = new T.PlaneGeometry(NUMBER.w, NUMBER.h),
        uv = g.attributes.uv as T.BufferAttribute
      const u0 = col / ATLAS_COLS,
        u1 = (col + 1) / ATLAS_COLS,
        v1 = 1 - row / ATLAS_ROWS,
        v0 = 1 - (row + 1) / ATLAS_ROWS
      for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * (u1 - u0), v0 + uv.getY(k) * (v1 - v0))
      const geoId = this.jerseys.addGeometry(g)
      this.jerseys.addInstance(geoId)
      this.jerseys.addInstance(geoId)
      g.dispose()
    }
    scene.add(this.jerseys)
    const logoGeo = new T.PlaneGeometry(BADGE.w, BADGE.h)
    this.logos = [0, 1].map(t => {
      const mark = canvas(128, 128)
      badge(mark.g, t, 64, 64, 112)
      const mesh = new T.InstancedMesh(
        logoGeo,
        new T.MeshBasicMaterial({ map: mark.map, transparent: true, depthWrite: false }),
        22,
      )
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      scene.add(mesh)
      return mesh
    })
  }
  sync(s: Field, players: Athlete[]) {
    let dirty = false
    const teamIdx = [0, 0]
    for (let i = 0; i < players.length; i++) {
      const t = team(i),
        id = numberFor(t, jerseyIndex(s, i))
      if (id !== this.last[i]) {
        this.last[i] = id
        const col = i % ATLAS_COLS,
          row = Math.floor(i / ATLAS_COLS),
          g = this.atlas.g
        g.save()
        g.clearRect(col * TAG_W, row * TAG_H, TAG_W, TAG_H)
        g.translate(col * TAG_W, row * TAG_H)
        letters(g, String(id).padStart(2, '0'), 128, 133, 229, '#ffffff', COLORS[t][2], 18)
        g.restore()
        dirty = true
      }
      const { torso, head } = players[i].fig.bone
      this.jerseys.setMatrixAt(i * 2, _printMat.multiplyMatrices(torso.matrixWorld, JERSEY_OFF[0]))
      this.jerseys.setMatrixAt(i * 2 + 1, _printMat.multiplyMatrices(torso.matrixWorld, JERSEY_OFF[1]))
      const slot = teamIdx[t]
      teamIdx[t] += 2
      this.logos[t].setMatrixAt(slot, _printMat.multiplyMatrices(head.matrixWorld, LOGO_OFF[0]))
      this.logos[t].setMatrixAt(slot + 1, _printMat.multiplyMatrices(head.matrixWorld, LOGO_OFF[1]))
    }
    if (dirty) this.atlas.map.needsUpdate = true
    this.logos[0].instanceMatrix.needsUpdate = this.logos[1].instanceMatrix.needsUpdate = true
  }
}
export function shirt(i: number, look?: Look) {
  const tint = team(i) ? 'red' : 'blue',
    t = team(i) ? 'yellow' : 'sky'
  const out = lookOf({
    skin:
      'plain ' +
      ['honey', 'chestnut', 'peach', 'umber', 'chestnut', 'honey', 'umber', 'peach', 'honey', 'umber', 'chestnut'][
        i % 11
      ],
    gaze: i % 2 ? 'iris' : 'bright',
    brows: i % 2 ? 'soft' : 'fierce',
    mouth: 'smile',
    shirt: 'plain ' + tint + ' ' + t,
    trousers: 'plain white ' + tint,
    boots: 'plain ' + tint,
    gloves: 'gloves white',
  })
  if (look) for (const key of ['skin', 'gaze', 'brows', 'mouth', 'marks'] as const) out[key] = look[key]
  return out
}
function smoothContact(c: Reach) {
  const seconds = c.age < 0 ? 0.156 : 0.114
  return T.MathUtils.smoothstep(1 - Math.abs(c.age) / seconds, 0, 1)
}
/** How long the ball takes from one side to the other. */
const ACROSS = 0.14
/** How long a pass takes into the hands if it has to go around the helmet. */
const AROUND_HEAD = 0.1
type Formation = { x: number; z: number; yaw: number }
class Athlete {
  readonly fig: Figure
  readonly kit: Worn[]
  private last = ''
  private readonly i: number

  readonly motion: Motion
  readonly grip = new Grip()
  private readonly flow = new Flow()
  private snap = -1
  constructor(a: Assets, scene: T.Scene, i: number, sheets: Prints) {
    this.i = i
    this.kit = equipment(a, team(i))
    this.fig = new Figure(a, scene, sheets)
    this.fig.root.scale.setScalar(HEIGHT)
    this.motion = new Motion(i)
  }
  dress(l?: Look) {
    const key = l ? JSON.stringify(l) : 'bot'
    if (this.last === key) return
    this.last = key
    this.fig.wear(shirt(this.i, l), this.kit)
  }
  update(
    sim: Sim,
    s: Field,
    dt: number,
    h: number,
    pose: Formation | null,
    x: number,
    y: number,
    held: boolean,
    cut: boolean,
    passAcross: number,
    reach: Reach | undefined,
    handoff: Handoff,
    centers: Point[],
    /** Whether the ball was in the air a moment ago. */
    thrown: boolean,
  ) {
    const root = this.fig.root
    const fresh = cut || this.snap !== s.snap
    this.motion.update(s, pose?.yaw, dt, fresh, reach, thrown && held)
    this.snap = s.snap
    this.fig.over = (bones, body) => {
      root.position.set(pose?.x ?? x * YARD, h, pose?.z ?? grid(y))
      root.rotation.y = this.motion.yaw
      this.motion.pose(s, bones, body, !!pose, held, passAcross, root)
      if (pose) return
      const ball = held ? this.motion.tuck : undefined
      handoff.fit(s, this.i, centers, h, root, bones, body, ball)
      if (reach) this.grip.fit(reach, bones, body, s.tuck, ball)
      const { tucked } = this.motion.tuck
      if (ball) land(bones, body, ball, s.tuck, tucked)
      const [open, closes] = [reach ? opening(reach) : 0, (reach?.landed ?? 0) < 0]
      this.flow.fit(bones, body, dt, fresh, thrown, open, s.tuck, ball, closes)
      // On the way from one hold to another they do not go through the turf either.
      if (ball) land(bones, body, ball, s.tuck, tucked, false)
    }
    this.fig.update(sim.character, sim, dt, 0, false, 0)
  }
}

export class TeamFigures {
  private readonly spike = new Spike()
  private readonly handoff = new Handoff()
  readonly players: Athlete[]
  private readonly prints: TeamPrints
  readonly ball = new T.Group()
  private lastSnap = -1
  private readonly centers = Array.from({ length: COUNT }, () => ({ x: 0, y: 0 }))
  private readonly goals = Array.from({ length: COUNT }, () => ({ x: 0, y: 0 }))
  private readonly passOrigin = new T.Vector3()
  private release = -1
  private hand = -1
  private readonly handPoint = new T.Vector3()
  private readonly lastBall = new T.Vector3()
  private readonly gap = new T.Vector3()
  private transfer = 0
  /** Whether a pass was in the air in the last frame, how fast it went and how the ball was turned. */
  private thrown = false
  private speed = 0
  private meets = 0
  private big = BALL
  private flies = false
  private arcs = false
  private readonly way = new T.Vector3()
  private readonly spun = new T.Quaternion()
  private span = 0
  private tuck = 1
  private cross = 0
  /** How long ago the catch was, for as long as the play is live. */
  private caught = 0
  private readonly turn = new T.Quaternion()
  private readonly streak = trace()
  private readonly rim = new T.Group()
  private readonly leather = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.61 })
  private readonly shade = new T.Mesh(
    new T.CircleGeometry(0.31, 24).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x091f24, transparent: true, opacity: 0.58, depthWrite: false }),
  )
  constructor(a: Assets, scene: T.Scene) {
    const sheets = new Prints()
    this.players = Array.from({ length: COUNT }, (_, i) => new Athlete(a, scene, i, sheets))
    this.prints = new TeamPrints(scene)
    const border = new T.MeshBasicMaterial({ color: 0xfff2bd, side: T.BackSide })
    for (const p of a.scenery.get('pigskin')!) {
      this.ball.add(new T.Mesh(p.geometry, this.leather))
      this.rim.add(new T.Mesh(p.geometry, border))
    }
    this.rim.scale.setScalar(1.116)
    this.ball.add(this.rim)
    scene.add(this.ball, this.shade, this.streak.wake)
  }
  get materials() {
    return [this.leather, ...this.players.flatMap(p => p.fig.materials)]
  }
  private position(s: Field, dt: number, replay: boolean, snap: boolean, poses: Formation[] | null) {
    const smooth = !replay && !snap && !poses && (s.phase === 'live' || s.phase === 'dead') ? 1 - Math.exp(-dt * 35) : 1
    for (const [i, p] of this.goals.entries()) Object.assign(p, { x: s.players[i].x, y: s.players[i].y })
    coast(s, this.goals)
    for (let i = 0; i < COUNT; i++) {
      const target = this.goals[i],
        prev = this.centers[i]
      prev.x += (target.x - prev.x) * smooth
      prev.y += (target.y - prev.y) * smooth
    }
    if (!poses && s.phase === 'live') separate(s, this.centers)
  }
  update(sim: Sim, s: Field, dt: number, h: number, poses: Formation[] | null, shot: Shot | null = null) {
    const replay = !!shot,
      cut = shot?.start ?? false
    const snap = cut || this.lastSnap !== s.snap
    const kicking = !poses && isKick(s.unit) && s.kick?.stage !== 'return'
    const holder = poses ? assigned(s, s.phase === 'over' ? winner(s) * 2 : 0) : s.carrier
    const side = poses ? 1 : s.tuck
    if (this.hand !== holder || snap || poses) this.cross = 0
    else if (side !== this.tuck) this.cross = ACROSS
    this.tuck = side
    const passAcross = clamp(1 - this.cross / ACROSS, 0, 1)
    this.cross = Math.max(0, this.cross - dt)
    this.position(s, dt, replay, snap, poses)
    const free = !poses && s.fumble && s.fumble.won < 0 ? s.fumble : null
    if (s.phase === 'live' || snap) this.caught = s.phase === 'live' && s.catch ? LIMIT - s.left - s.catch.time : 0
    const reaching = poses || s.fumble ? undefined : shot ? shot.reach : liveReach(s, this.caught)
    // The hands stay as high as the ball comes, which the catch itself does not tell.
    if (snap) this.meets = 0
    else if (s.flight && !shot) this.meets = meets(s.flight)
    else if (reaching && !shot && !s.kick && this.meets) reaching.height = this.meets
    this.handoff.update(s, dt, snap || !!poses)
    for (const [i, athlete] of this.players.entries()) {
      const p = this.centers[i]
      athlete.update(
        sim,
        s,
        dt,
        h,
        poses?.[i] ?? null,
        p.x,
        p.y,
        holder === i && !s.flight && !kicking && !free,
        cut,
        passAcross,
        reaching?.player === i ? reaching : shot || poses ? undefined : diving(s, i),
        this.handoff,
        this.centers,
        this.thrown,
      )
    }
    this.prints.sync(s, this.players)
    this.lastSnap = s.snap
    if (cut) {
      this.release = s.snap
      this.hand = holder
      this.transfer = 0
    }
    const mesh = this.ball,
      f = s.flight
    const landed = this.thrown && !f
    this.thrown = !!f && !poses
    this.shade.visible = !!f && !poses
    this.rim.visible = this.streak.wake.visible = !!f && s.phase === 'live' && !replay
    if (free) return this.tumble(s, free, h, replay, snap)
    if (kicking) return this.kicked(s, h, replay, reaching)
    if (f && !poses && s.phase === 'dead') {
      const time = Math.max(0, rest(s) - s.left),
        b = drop(f, time)
      mesh.position.set(b.x * YARD, h + b.h, grid(b.y))
      mesh.rotation.set(
        0.48 * Math.sin(time * 15) * Math.exp(-3 * time),
        Math.atan2(f.from.x - f.to.x, f.to.y - f.from.y) + time * 0.64,
        4.6 * (1 - Math.exp(-3.5 * time)),
      )
      mesh.scale.setScalar(BALL)
      this.shade.position.set(mesh.position.x, h + 0.045, mesh.position.z)
    } else if (f && !poses) {
      this.air(s, h, shot)
    } else {
      const { root } = this.players[holder].fig,
        { tuck } = this.players[holder].motion
      this.lastBall.copy(mesh.position)
      if (landed) this.spun.copy(mesh.quaternion)
      mesh.position.copy(tuck.center).applyMatrix4(root.matrixWorld)
      root.getWorldQuaternion(mesh.quaternion).multiply(tuck.turn)
      if ((this.hand !== holder || landed) && !snap && !poses && !shot) {
        this.start(s, landed, reaching)
      }
      this.hand = holder
      const b = s.fumble,
        gathers = !poses && b?.won === holder && s.players[holder].move === 'reach'
      if (snap || poses || gathers) this.transfer = 0
      let size = BALL
      if (this.transfer > 0) {
        this.transfer -= dt
        // Hands that are on the ball already have it at once.
        const loose = !this.flies && reaching?.player === holder ? 1 - this.players[holder].grip.weight : 1
        const rest = Math.max(0, this.transfer / this.span)
        mesh.position.addScaledVector(this.gap, loose * rest)
        if (this.flies) {
          mesh.quaternion.slerp(this.spun, rest)
          size += (this.big - BALL) * rest
          if (reaching?.player === holder) this.clear(holder, size, this.arcs ? rest : 0)
        }
      }
      // Show the actual snap from under the center to the QB.
      if (
        !s.kick &&
        !poses &&
        (s.phase === 'set' || s.phase === 'huddle' || (s.phase === 'live' && LIMIT - s.left < 0.163))
      ) {
        const t = s.phase === 'live' ? clamp((LIMIT - s.left) / 0.163, 0, 1) : 0
        const c = s.players[qb(s) + 8]
        const at = this.handPoint.set(c.x * YARD, h + 0.186, grid(c.y) - 0.29)
        mesh.position.lerp(at, 1 - t)
        mesh.position.y += 0.147 * Math.sin(Math.PI * t)
      }
      mesh.position.y = Math.max(h + 0.16, mesh.position.y)
      // Lift the pickup from the actual bounce point into the recovering glove.
      if (gathers) {
        const after = s.phase === 'dead' ? Math.max(0, rest(s) - s.left) : 0
        const t = clamp((s.players[holder].action - after - 0.1) / 0.09, 0, 1)
        mesh.position.lerp(this.handPoint.set(b.x * YARD, h + b.h, grid(b.y)), t * t)
      }
      mesh.scale.setScalar(size)
      if (!poses) this.spike.update(s, h, mesh, this.shade, this.players[holder].motion.yaw)
    }
    if (reaching) {
      const p = this.players[reaching.player],
        c = p.grip
      // In live play even a close pass can still be broken up. Never
      // draw it into a receiver's hands before the host awards the catch.
      const k = !f || !shot ? 0 : s.phase === 'dead' ? c.weight : smoothContact(reaching)
      mesh.position.lerp(this.handPoint.copy(c.center).applyMatrix4(p.fig.root.matrixWorld), k)
      if (k && reaching.kind === 'dive') this.clear(reaching.player, mesh.scale.x)
      if (this.shade.visible) this.shade.position.set(mesh.position.x, h + 0.045, mesh.position.z)
    }
  }
  /** Whatever is left of the way to the new hand when it changes, which is next to nothing at a handoff. */
  private start(s: Field, landed: boolean, reaching: Reach | undefined) {
    const mesh = this.ball
    this.gap.copy(this.lastBall).sub(mesh.position)
    const far = this.gap.length()
    // A pass is caught before it is seen to get there, and flies the rest of the way.
    this.flies = landed && far >= 0.3
    this.big = mesh.scale.x
    this.arcs = this.flies && this.blocked(s.carrier)
    let time = s.passed && s.carrier !== qb(s) ? 0.061 : 0.137
    if (landed) time = this.arcs ? AROUND_HEAD : clamp(far / this.speed, reaching?.kind === 'dive' ? TAKE : 0.033, TAKE)
    this.transfer = this.span = far < 0.3 ? 0 : time
  }
  /** Whether the straight way into the hands goes through the helmet. */
  private blocked(i: number) {
    const { fig, grip } = this.players[i],
      from = fig.root.worldToLocal(this.handPoint.copy(this.lastBall))
    return grip.weight > 0 && grip.blocks(from, fig.root.worldToLocal(this.way.copy(this.ball.position)))
  }
  /** A ball on its way into the hands goes around the helmet. `left` is how much of the way is left if it cannot go straight. */
  private clear(i: number, size: number, left = 0) {
    const { fig, grip } = this.players[i],
      { position } = this.ball,
      at = fig.root.worldToLocal(this.handPoint.copy(position))
    if (left) {
      const to = fig.root.worldToLocal(position.addScaledVector(this.gap, -left))
      fig.root.worldToLocal(this.way.copy(fig.root.localToWorld(this.way.copy(to))).add(this.gap))
      grip.around(this.way, to, 1 - left, at)
    }
    grip.clear(at, ((size - BALL) * THICK) / BALL)
    position.copy(fig.root.localToWorld(at))
  }
  private kicked(s: Field, h: number, replay: boolean, reaching: Reach | undefined) {
    const mesh = this.ball
    drawKick(s, mesh, this.shade, this.rim, h)
    drawPunt(s, mesh, this.shade, this.players[qb(s)].fig.root, h)
    if (reaching && (s.unit === 'punt' || s.unit === 'kickoff')) {
      const p = this.players[reaching.player]
      const gathering = !replay && s.kick?.stage === 'air'
      // Only bring a fieldable kick into the gloves in its last few frames.
      const weight = gathering ? T.MathUtils.smoothstep(reaching.age, -0.048, 0) : smoothContact(reaching)
      if (weight > 0) {
        mesh.position.lerp(this.handPoint.copy(p.grip.center).applyMatrix4(p.fig.root.matrixWorld), weight)
        this.shade.position.set(mesh.position.x, h + 0.045, mesh.position.z)
      }
      mesh.scale.lerp(this.handPoint.setScalar(BALL), weight)
      if (weight > 0.7) this.rim.visible = false
    }
  }
  private tumble(s: Field, free: Fumble, h: number, replay: boolean, cut: boolean) {
    const mesh = this.ball
    // Release from the actual glove even on a slow-motion strip sack.
    if (this.hand >= 0 || cut) {
      this.lastBall.set(free.x * YARD, h + free.h, grid(free.y))
      if (!cut && this.hand === free.by) this.lastBall.copy(mesh.position)
      this.turn.copy(mesh.quaternion)
    }
    this.hand = -1
    this.transfer = 0
    const after = s.phase === 'dead' ? Math.max(0, rest(s) - s.left) : 0
    mesh.position.set(free.x * YARD, h + Math.max(0.21, free.h + after * (free.vz - 10 * after)), grid(free.y))
    // End-over-end, losing spin on the grass. Film plays the same tumble.
    const spin = 12 * (1 - Math.exp(-(free.age + after) * 1.42))
    mesh.rotation.set(spin, free.vx * 0.13 + spin * 0.85, spin * 0.53)
    const release = clamp((free.age + after) / 0.205, 0, 1)
    mesh.position.lerp(this.lastBall, (1 - release) ** 2)
    mesh.quaternion.slerp(this.turn, Math.max(0, 1 - 3 * release))
    mesh.scale.setScalar(replay ? 1.41 : 1.79)
    this.shade.visible = true
    this.shade.position.set(mesh.position.x, h + 0.045, mesh.position.z)
    this.rim.visible = !replay && s.phase === 'live'
  }
  private air(s: Field, h: number, shot: Shot | null) {
    const mesh = this.ball,
      f = s.flight!,
      replay = !!shot
    if (this.release !== s.snap) {
      this.release = s.snap
      this.passOrigin.copy(mesh.position)
    }
    this.speed = (Math.hypot(f.to.x - f.from.x, f.to.y - f.from.y) * YARD) / f.duration
    const b = ball(f)
    this.streak.follow(f, h)
    mesh.position.set(b.x * YARD, h + b.h, grid(b.y))
    const dy = 4 * f.loft * (1 - 2 * clamp(f.age / f.duration, 0, 1))
    mesh.lookAt(f.to.x * YARD, h + b.h + dy * (1 - Math.min(1, f.age / f.duration)), grid(f.to.y))
    mesh.rotateZ(f.age * 22)
    if (f.tip) mesh.rotateX(f.age * 11.2)
    const release = replay || f.tip ? 1 : clamp(f.age / 0.115, 0, 1)
    mesh.position.lerp(this.passOrigin, 1 - release)
    mesh.scale.setScalar(replay ? 1.39 : 1.46 + 0.71 * release)
    this.shade.position.set(mesh.position.x, h + 0.045, mesh.position.z)
  }
}
