import type RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { Group, Part } from '../core/build.ts'
import type { PartDef } from '../core/catalog.ts'
import { nearestAxis, Orientation } from '../core/orientation.ts'
import type { BoardSpec } from '../core/puzzles/board.ts'
import { grooved } from '../core/puzzles/groove.ts'
import type { Aim, Snap } from '../core/snap.ts'
import type { Progress } from '../core/solving.ts'
import type { Assets } from '../render/assets.ts'
import { Ghost } from '../render/parts.ts'
import { copy } from './builder/copying.ts'
import { fit, obey } from './builder/fitting.ts'
import { highlight, preview } from './builder/ghosts.ts'
import { reachAlong, sightline } from './builder/sightline.ts'
import { jack, lift, raze, remove } from './builder/taking.ts'
import { stand, straighten, tip, turn } from './builder/turning.ts'
import type { Game } from './game.ts'
import type { Modifiers } from './input.ts'
import { checkPin, lineUp, nudge } from './nudge.ts'
import { sound, ui } from './page.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'board'
    | 'building'
    | 'clock'
    | 'dressing'
    | 'driver'
    | 'eye'
    | 'figure'
    | 'fly'
    | 'input'
    | 'kits'
    | 'matching'
    | 'parts'
    | 'pitch'
    | 'playing'
    | 'rigging'
    | 'sim'
    | 'stage'
    | 'together'
    | 'toolbox'
    | 'touch'
    | 'workshop'
    | 'yaw'
  >
>

const _dir = new THREE.Vector3(),
  _from = new THREE.Vector3(),
  _turned = new THREE.Quaternion(),
  UP = new THREE.Vector3(0, 1, 0)

/** Building by hand: what the crosshair is on, where the held piece would go, and putting it there. */
export class Builder {
  readonly game: Needs
  readonly orientation = new Orientation()
  readonly ghost: Ghost
  readonly hover: Ghost
  aim: Aim | null = null
  snap: Snap | null = null
  /** The piece under the crosshair of a building that still stands whole. */
  chip: { building: number; piece: number } | null = null
  /** What the arrows are moving. It stays chosen, wherever the crosshair falls, until you look or walk away. */
  pin: {
    yaw: number
    pitch: number
    at: THREE.Vector3
    id: string
    snap: Snap | null
    part: Part | null
    /** A piece has gone where `snap` says: the ghost follows the crosshair again, and an arrow goes on from there. */
    placed?: boolean
  } | null = null
  /** While the mouse button is held: when the next piece goes down. Otherwise 0. */
  holding = 0
  /** The square of a puzzle's board that the piece in hand has been put on whole, where it covers one exactly. */
  cell: { wall: Progress; cell: number } | null = null
  /** While held over the squares of a puzzle, from one of them: the puzzle. One piece goes on each square that is crossed. */
  private sweep: string | null = null
  private laid = -1
  /** 0 flat, 1 standing on end, 2 on its long edge. */
  stance = 0
  flatHeading = 0
  /** Standing on end and on edge look the same, so there is no edge step. */
  square = false
  /** The heading you left the pieces at, while the one in hand faces the way it is most likely to go. */
  own: number | null = null
  /** The kinds of piece you have turned yourself. They stay as you turn them. */
  readonly decided = new Set<string>()
  /** What `suggest` last looked at. */
  looked = ''
  readonly ignore = (c: RAPIER.Collider) => this.game.sim.isPerson(c)

  constructor(game: Needs, assets: Assets) {
    this.game = game
    this.ghost = new Ghost(assets, game.stage.scene)
    this.hover = new Ghost(assets, game.stage.scene)
  }

  turn(s: number) {
    turn(this, s)
  }
  /** Back to how pieces come. */
  straighten() {
    straighten(this)
  }
  /** The grid directions closest to ahead and right on screen, in a build's own frame: its own, or those of a piece of it that is turned so. */
  compass(g?: Group | null, lie?: THREE.Quaternion | null) {
    const f = new THREE.Vector3(-Math.sin(this.game.yaw), 0, -Math.cos(this.game.yaw))
    if (g?.body.isValid()) {
      const r = g.body.rotation()
      f.applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w).invert()).setY(0)
    }
    if (lie) f.applyQuaternion(_turned.copy(lie).invert())
    const ahead = nearestAxis(f)
    if (lie) ahead.applyQuaternion(lie)
    return { ahead, right: ahead.clone().cross(UP) }
  }
  arrow(x: number, z: number, e?: Modifiers) {
    if (this.game.driver.machine || !this.game.building) return
    if (e?.shiftKey) tip(this, x, z)
    else if (e?.altKey) {
      if (z) nudge(this, 0, 0, -z)
    } else nudge(this, x, z)
  }
  /** Right click: the held piece goes to the center of the piece you point at, or carries its staircase on. */
  lineUp() {
    lineUp(this)
  }
  /** Steps the held piece through flat, on end and on edge. Upright, its studs face you. */
  stand() {
    stand(this)
  }
  /** Whether holding on and moving across lays one on each square: on a puzzle whose pieces have no way around to be. */
  get sweeps() {
    return !!this.cell && this.snap?.action === 'place' && !grooved(this.cell.wall.spec as BoardSpec)
  }
  /** The button goes down, or a finger has pressed and waited: a piece, and more while it is held. */
  press(wait = 0.28) {
    this.sweep = this.sweeps && this.snap!.valid ? this.cell!.wall.key : null
    this.place()
    // A click with the mouse on the move is not a sweep, so the next square waits a moment.
    this.holding = this.game.clock + (this.sweep ? Math.min(wait, 0.15) : wait)
  }
  release() {
    this.holding = 0
    this.sweep = null
  }
  /** While it is held: the next piece when it is time. In a sweep, one on each new square of that puzzle and nowhere else. */
  repeat() {
    const s = this.snap,
      { clock } = this.game
    if (!this.holding || clock <= this.holding || !s?.valid || s.action !== 'place' || this.pin?.placed) return
    if (this.sweep && (this.cell?.wall.key !== this.sweep || this.cell.cell === this.laid)) return
    this.place()
    this.holding = clock + (this.sweep ? 0 : 0.13)
  }
  /** On the board of a puzzle a piece that covers one square exactly goes on a whole square, never across two. */
  onCell(d: PartDef, snap: Snap | null) {
    this.cell = null
    const at = this.aim && this.game.sim.puzzles.cellAt(this.aim.point)
    if (!snap || !at || snap.action !== 'place' || !this.orientation.flat) return snap
    if (d.h !== 1 || d.w !== d.d || d.w !== (at.wall.spec as BoardSpec).field.cell) return snap
    this.cell = at
    const by = at.middle.clone().sub(snap.world.pos)
    if (by.lengthSq() < 1e-6) return this.sweep && !snap.valid ? null : snap
    if (snap.group) {
      const r = snap.group.body.rotation()
      by.applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w).invert())
    }
    const on = this.game.sim.snapper.shifted(d, snap, by, this.ignore)
    // In a sweep a square that is taken is passed over, and nothing is said of it.
    return this.sweep && !on.valid ? null : on
  }
  place() {
    if (this.game.toolbox.kit) {
      this.game.kits.stamp()
      return
    }
    const held = this.game.toolbox.held,
      s = this.snap
    if (!held || !s || this.game.driver.machine) return
    if (!s.valid) {
      sound.deny()
      return
    }
    if (s.action === 'lift') {
      lift(this, this.aim!.link!)
      return
    }
    const lesson = this.game.workshop?.jig
    const { pos, quat } = lesson ? s.world : s.pose
    this.game.together.do({
      ...(lesson && { benchVersion: this.game.workshop!.version }),
      do: 'place',
      def: held.id,
      color: held.color,
      pos: [pos.x, pos.y, pos.z],
      quat: [quat.x, quat.y, quat.z, quat.w],
      group: lesson ? 0 : (s.group?.id ?? 0),
      clip: s.clip === 'ground' ? 'ground' : s.clip ? [s.clip.part.id, s.clip.index] : null,
    })
    this.laid = this.cell?.cell ?? -1
    if (this.pin) this.pin.placed = true
    this.game.figure.reach()
    if (!lesson) ui.used(held.id)
  }
  remove() {
    remove(this)
  }
  /** Which of the island's buildings we point at, whole or in pieces. */
  get building() {
    return this.chip?.building ?? this.aim?.link?.part.of
  }
  /** Takes all of that building away. */
  raze() {
    raze(this)
  }
  copy() {
    copy(this)
  }
  jack() {
    jack(this)
  }
  /** Works out what the crosshair is on and where the held part would go. */
  target(dt: number) {
    const at = this.game.touch.point,
      held = this.game.toolbox.held,
      from = _from,
      dir = _dir
    sightline(this, from, dir)
    this.snap = this.chip = this.cell = null
    if (
      !this.game.playing ||
      ui.wheel.isOpen ||
      this.game.driver.machine ||
      this.game.dressing.mirror ||
      this.game.sim.battle ||
      (this.game.board.on && !at)
    ) {
      this.aim = null
      this.ghost.hide()
      this.hover.hide()
      this.game.kits.whole.hide()
      this.game.kits.spot = null
      return
    }
    const reach = reachAlong(this, from, dir),
      jig = this.game.workshop?.jig
    if (jig) from.sub(jig.origin)
    else this.game.sim.terrain.ensure(from.x + dir.x * 10, from.z + dir.z * 10, 12)
    this.aim = (jig?.snapper ?? this.game.sim.snapper).aim(from, dir, reach, jig ? undefined : this.ignore)
    checkPin(this)
    const pin = this.pin
    if (pin?.part) {
      const link = pin.part.links[0]
      this.aim = {
        point: this.game.sim.build.worldPose(link).pos,
        normal: UP.clone(),
        distance: 0,
        link,
        ground: false,
      }
    }
    if (held) {
      fit(this, held, from, dir, reach)
      obey(this, held)
      preview(this, held, dt)
    }
    if (!this.snap) this.ghost.hide()
    const kit = this.game.toolbox.kit
    if (kit) this.game.kits.targetKit(kit, from, dir, dt)
    else {
      this.game.kits.whole.hide()
      this.game.kits.spot = this.game.kits.kitPin = null
    }
    highlight(this, dt, !!held || !!kit)
  }
}
