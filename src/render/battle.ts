import * as THREE from 'three'
import type { Battle, Fighter, Zone } from '../core/battle.ts'
import type { Assets } from './assets.ts'
import { some, type Effects } from './effects.ts'
import { Figure } from './figure.ts'
import { ContestRenderer } from './contest.ts'
import { CastleRenderer } from './castle.ts'
import { EntranceRenderer } from './entrances.ts'
import { FoeRenderer } from './foes.ts'
import { Missiles } from './battle/missiles.ts'
import { FIRE, GOLD, GREEN, ICE, RED, TEAM } from './battle/colors.ts'
import { Meteor } from './battle/meteor.ts'
import { Rings } from './battle/rings.ts'
import { Shields } from './battle/shields.ts'
import { Snares } from './battle/snares.ts'
import { Streaks } from './battle/streaks.ts'
import { plastic } from './shaders.ts'
import { pull, Stance } from './stance.ts'
import { edge } from './outline.ts'
import { VolleyRenderer } from './volley.ts'
import type { Stage } from './stage.ts'

const _none = new THREE.Matrix4().makeScale(0, 0, 0),
  _p = new THREE.Vector3(),
  _s = new THREE.Vector3(1, 1, 1),
  _v = new THREE.Vector3()
const SMOKE = new THREE.Color(0x4b4560)
/** The color of the ring around what lies on the ground. */
const TINTS: Record<Zone['kind'], THREE.Color> = {
  smoke: new THREE.Color(0x9a83e0),
  snare: GOLD,
  dome: ICE,
  volley: GREEN,
  meteor: FIRE,
  fire: FIRE,
  wave: ICE,
  slam: new THREE.Color(0xffe0a8),
}

/** Draws everything about a battle except your own figure's walk: friends, foes, arrows, spells and blows. */
export class BattleRenderer {
  readonly materials: THREE.Material[]
  readonly foes: FoeRenderer
  readonly castle: CastleRenderer | null
  private readonly entrances: EntranceRenderer | null
  private readonly figures = new Map<Fighter, Figure>()
  private readonly contest: ContestRenderer | null
  private readonly volleys: VolleyRenderer
  /** Whoever you have picked, who gets a bright edge. */
  target: Fighter | null = null
  private readonly missiles: Missiles
  private readonly meteor: Meteor
  private readonly snares: Snares
  private readonly rings: Rings
  private readonly shields: Shields
  private readonly streaks: Streaks
  private readonly battle: Battle
  private readonly own: Figure
  constructor(battle: Battle, own: Figure, assets: Assets, stage: Stage) {
    const { scene } = stage
    this.battle = battle
    this.own = own
    this.foes = new FoeRenderer(assets, scene)
    const wood = plastic({ name: 'arrow', detail: assets.plastic, bakedColor: true, roughness: 0.45 })
    this.materials = [...this.foes.materials, wood]
    for (const f of battle.heroes) {
      const g = new Figure(assets, scene)
      g.wear(f.hero!.look)
      const { pose, lent } = new Stance(f, battle)
      g.over = pose
      g.lent = lent
      this.figures.set(f, g)
      this.materials.push(...g.materials)
    }
    this.entrances = battle.entrances ? new EntranceRenderer(battle.entrances, scene) : null
    if (this.entrances) this.materials.push(...this.entrances.materials)
    this.castle = battle.beacon ? new CastleRenderer(battle, assets, scene, wood) : null
    this.volleys = new VolleyRenderer(battle, assets, scene, wood)
    this.missiles = new Missiles(battle, assets, scene, wood)
    this.meteor = new Meteor(battle, assets, scene, wood)
    this.snares = new Snares(battle, assets, scene, wood)
    this.materials.push(...this.snares.dyed)
    this.rings = new Rings(battle.contest ? 24 : 12, scene)
    this.shields = new Shields(battle, scene)
    this.contest = battle.contest ? new ContestRenderer(battle, assets, scene, wood) : null
    if (this.contest) this.materials.push(...this.contest.materials)
    this.streaks = new Streaks(battle, scene)
  }
  /** Whoever this is, as drawn. */
  figureOf(f: Fighter) {
    return f.player === this.battle.me ? this.own : this.figures.get(f)!
  }
  /** The streak of a blow that has just begun. */
  slash(f: Fighter) {
    this.streaks.slash(f)
  }
  /** A ring on the ground. */
  private ring(at: THREE.Vector3, r: number, c: THREE.Color, a: number, fill: number, width = 0.1) {
    this.rings.ring(at, r, c, a, fill, width)
  }
  private hero(f: Fighter, dt: number, effects: Effects) {
    const { battle: b } = this,
      { sim } = b,
      t = b.time
    const g = this.figureOf(f),
      spare = this.figures.get(f)!
    if (g !== spare) {
      spare.root.visible = false
      spare.rest_()
    }
    g.sword = f.deed?.do === 'swing'
    if (g === spare) {
      g.root.visible = true
      g.update(f.body!, sim, dt, f.deed?.do === 'draw' ? 0.1 : 0, false, 0, 'play', f.player)
    }
    if (g.liveBow && g.root.visible)
      this.foes.bows.ranger(g.bone.handL.matrixWorld, g.bone.handR.matrixWorld, pull(f, b))
    g.fade(b.on(f, 'unseen') ? (g === this.own ? 0.42 : 0.22) : 1)
    g.flash(b.on(f, 'hurt') && !b.on(f, 'shield') ? (f.until.hurt - t) / 0.18 : 0)
    const at = g.root.position
    if (!dt) return
    if (b.on(f, 'rage') && some(0.6, dt))
      effects.mote(
        _p.set(at.x + (Math.random() - 0.5) * 0.7, at.y + Math.random() * 1.6, at.z + (Math.random() - 0.5) * 0.7),
        _v.set(0, 1.6, 0),
        RED,
        0.3,
        0.45,
      )
    if (b.on(f, 'hawk') && some(0.4, dt))
      effects.mote(
        _p.set(at.x + (Math.random() - 0.5) * 0.6, at.y + 0.6 + Math.random(), at.z + (Math.random() - 0.5) * 0.6),
        _v.set(0, 0.8, 0),
        GREEN,
        0.16,
        0.5,
      )
    if (b.on(f, 'cry')) this.ring(at, 1.1 + Math.sin(t * 6) * 0.08, RED, 0.6, 0.15)
    if (b.contest) {
      if (!f.down) this.ring(at, 0.72, TEAM[f.side], b.on(f, 'safe') ? 0.5 + Math.sin(t * 16) * 0.3 : 0.8, 0.1, 0.16)
    } else if (f.down) this.ring(at, 1.2, f.help ? GREEN : RED, 0.55 + Math.sin(t * 5) * 0.25, f.help * 0.7, 0.12)
    if (f.deed?.do === 'draw' && f.deed.t > 0.85 && some(0.3, dt))
      effects.mote(_p.set(0, -0.62, 0).applyMatrix4(g.bone.handL.matrixWorld), _v.set(0, 0.2, 0), GOLD, 0.12, 0.25)
    if (f.deed?.do === 'grapple') {
      _p.set(0, -0.5, 0).applyMatrix4(g.bone.handR.matrixWorld)
      for (let i = 0; i < 9; i++)
        effects.mote(_v.lerpVectors(_p, f.deed.to!, i / 9).clone(), _s.set(0, 0, 0), GOLD, 0.09, 0.06)
      _s.setScalar(1)
    }
  }
  private zone(z: Zone, dt: number, effects: Effects) {
    const t = this.battle.time
    const age = t - z.born,
      left = z.until - t,
      c = TINTS[z.kind],
      fade = Math.min(1, left * 2)
    if (z.kind === 'dome') {
      this.shields.cover(z, fade)
      this.ring(z.at, z.r, c, 0.5 * fade, 0.05, 0.05)
    }
    if (z.kind === 'smoke' || z.kind === 'fire') this.cloud(z, 0.5 * fade, left, dt, effects)
    if (z.kind === 'volley') this.ring(z.at, z.r, c, 0.5 * fade, 0.14, 0.05)
    if (z.kind === 'snare') this.snares.lay(z, fade, this.rings)
    if (z.kind === 'meteor' && !z.used) this.meteor.fall(z, Math.min(1, age / 1.25), dt, effects, this.rings)
    if (z.kind === 'wave' || z.kind === 'slam') {
      const p = Math.min(1, age / (z.until - z.born))
      this.ring(z.at, z.r * (0.25 + 0.8 * Math.sqrt(p)), c, (1 - p) * 0.95, (1 - p) * 0.25, 0.22)
    }
  }
  /** Smoke or fire over the ground it covers. */
  private cloud(z: Zone, a: number, left: number, dt: number, effects: Effects) {
    const c = TINTS[z.kind]
    if (z.kind === 'smoke') {
      this.ring(z.at, z.r, c, a, 0.22)
      if (dt && left > 0.7)
        for (let i = some(2, dt); i > 0; i--) {
          const a = Math.random() * 6.283,
            r = Math.sqrt(Math.random()) * z.r * 0.9
          effects.puff(
            _p.set(z.at.x + Math.cos(a) * r, z.at.y + 0.2, z.at.z + Math.sin(a) * r),
            1,
            0.5,
            SMOKE,
            2.1,
            1.3,
          )
        }
    } else {
      this.ring(z.at, z.r, c, a, 0.5, 0.3)
      if (dt)
        for (let i = some(2, dt); i > 0; i--) {
          const a = Math.random() * 6.283,
            r = Math.sqrt(Math.random()) * z.r
          effects.mote(
            _p.set(z.at.x + Math.cos(a) * r, z.at.y + 0.3, z.at.z + Math.sin(a) * r),
            _v.set(0, 3, 0),
            FIRE,
            0.4,
            0.7,
          )
        }
    }
  }
  /** `dt` is 0 while the world stands still. */
  update(dt: number, effects: Effects, camera: THREE.Camera) {
    const { battle: b } = this,
      t = b.time
    this.rings.begin()
    this.snares.begin()
    edge(this.target, dt)
    this.foes.target = this.target
    for (const f of b.heroes) {
      this.hero(f, dt, effects)
      if (b.contest) this.figureOf(f).edged(f === this.target)
    }
    this.volleys.update(dt, effects)
    if (b.contest)
      b.contest.homes.forEach((h, n) =>
        this.ring(h, 1.75, TEAM[n], b.contest!.by?.side === n ? 0.75 + Math.sin(t * 7) * 0.25 : 0.55, 0.16, 0.09),
      )
    this.missiles.update(dt, effects)
    this.meteor.rock.visible = false
    this.shields.update(f => this.figureOf(f))
    for (const z of b.zones) this.zone(z, dt, effects)
    this.rings.end()
    this.snares.end()
    this.streaks.update(f => this.figureOf(f))
    this.castle?.update(dt, effects)
    this.entrances?.update(b.time, dt)
    this.contest?.update(dt, effects, f => this.figureOf(f).root)
    this.foes.update(b, b.sim.alpha, dt, camera)
  }
  /** Has everything drawn once while loading. */
  warm(on: boolean) {
    this.foes.warm(on)
    this.volleys.warm(on)
    this.contest?.warm(on)
    this.castle?.warm(on)
    for (const o of this.missiles.meshes) {
      o.setMatrixAt(0, _none)
      o.count = on ? 1 : 0
      o.visible = on
      o.instanceMatrix.needsUpdate = true
    }
    for (const o of [...this.shields.meshes, ...this.rings.meshes, this.meteor.rock, this.snares.first]) {
      o.visible = on
      if (on) o.position.set(0, -500, 0)
      o.traverse(c => {
        if (c instanceof THREE.Mesh) c.frustumCulled = !on
      })
    }
    this.streaks.warm(on)
  }
  /** Switches hero materials to transparent during boot so vanishing mid-battle compiles nothing. */
  warmFade(on: boolean) {
    this.own.fade(on ? 0.5 : 1)
    for (const g of this.figures.values()) g.fade(on ? 0.5 : 1)
  }
}
