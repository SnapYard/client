import type RAPIER from '@dimforge/rapier3d-compat'
import { Euler, type PerspectiveCamera, Quaternion, Vector3 } from 'three'
import type { Fighter } from '../core/battle/fighter.ts'
import { hides } from '../core/battle/space.ts'
import { BOW, type Cast, castOf } from '../core/heroes.ts'
import { AboveHud } from '../ui/above.ts'
import { device } from '../ui/device.ts'
import type { SkillTouch } from '../ui/skills.ts'
import { pose, take, type Needs as FramingNeeds } from './framing.ts'
import type { Game } from './game.ts'
import { map, ui } from './page.ts'
import { learn } from './store.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'clock'
    | 'dressing'
    | 'eye'
    | 'fighting'
    | 'figure'
    | 'input'
    | 'placing'
    | 'plan'
    | 'playing'
    | 'sim'
    | 'stage'
    | 'target'
    | 'touch'
    | 'zoom'
  >
> &
  Pick<Game, 'pitch' | 'yaw'> &
  FramingNeeds

/** How steeply it looks down: leaning forward, so that more is seen of what comes at you. Straighter where something would be in the way. */
const DOWN = -0.72,
  STEEP = -1.38
/** Meters the view is moved on ahead of the hero on a screen that is wide, and back on one that is upright, where thumbs cover the bottom. */
const ON = { wide: 1.6, upright: -2.4 }
const FOV = 46,
  HALF = Math.tan((FOV / 2) * (Math.PI / 180))
/** Meters of ground there always are from the hero to the nearest edges of the screen. */
const ROOM = 5.9
/** Pixels a finger slides before it aims, and to aim as far as it goes. */
const DEAD = 16,
  FULL = 92,
  /** With a target a thumb that rolls about on the attack is no aim yet. */
  STRAY = 46
/** How far off a shot is aimed, in meters: with no finger to say so, and at most. */
const SHOT = { plain: 13, most: 20 }
/** How near to an enemy a tap has to be, in pixels, to be meant for them. */
const TOUCH = 44
/** No skill is aimed further than you could be shown, whatever it could reach. */
const FAR = 21
const KEYS = ['KeyQ', 'KeyE', 'KeyR']

const _e = new Euler(),
  _q = new Quaternion(),
  _dir = new Vector3(),
  _at = new Vector3(),
  _v = new Vector3()

/** Fighting with fingers. The camera looks down on your hero and never turns, so one thumb walks and the other hits, aiming by sliding off its button. */
export class Above {
  readonly game: Needs
  on = false
  /** Which way is up the screen. Your fort or your castle is always at the bottom. */
  yaw = 0
  readonly hud = new AboveHud()
  private readonly pose = pose()
  private readonly focus = new Vector3()
  /** How far the view has moved over to what you aim at, across the ground and back from it. */
  private readonly lean = new Vector3()
  private out = 0
  private steep = 0
  private look = 0
  /** What a thumb is aiming: the attack, or a skill by its number. */
  private pull: { what: 'attack' | number; dx: number; dy: number; out: boolean } | null = null
  /** Where the last one was aimed. It holds until the blow has landed. */
  private sent: { yaw: number; far: number; until: number } | null = null
  /** Until when a tap goes on pressing the attack, as a bow has to be drawn. */
  private pressed = 0
  private ray: RAPIER.Ray | null = null

  constructor(game: Needs) {
    this.game = game
    ui.add(this.hud.root)
  }
  update(dt: number) {
    const { game: g } = this,
      b = g.sim.battle,
      me = g.fighting.me,
      on = device.touch && g.playing && !!b && !!me && g.fighting.on && !g.dressing.mirror && !g.plan.on
    if (on !== this.on) {
      this.on = on
      this.pull = this.sent = null
      this.pressed = 0
      document.body.classList.toggle('above', on)
      if (on) {
        const home = b.contest?.homes[me.side]
        this.yaw = home ? Math.atan2(home.x, home.z) : 0
        this.focus.copy(me.pos)
        this.steep = 0
        this.roofed = false
      }
    }
    if (!on || !b || !me) return
    g.yaw = this.yaw
    g.pitch = -0.1
    // It follows a little behind, so that a dodge reads as one.
    const at = g.figure.root.position
    if (this.focus.distanceToSquared(at) > 400) this.focus.copy(at)
    this.focus.lerp(at, 1 - Math.exp(-14 * dt))
    this.focus.y += (at.y - this.focus.y) * (1 - Math.exp(-6 * dt))
    if (this.pull && (me.down || map.isOpen)) this.pull = null
    if (me.down) this.pressed = 0
    // Aiming far off brings that into view, with you still in it.
    const p = this.pulled,
      d = p ? p.far * (this.skill ? this.reach(this.skill) : this.ranged ? SHOT.most : 0) : 0,
      k = 1 - Math.exp(-7 * dt),
      by = Math.max(0, d - 5) * 0.5
    this.out += (Math.max(0, d - 6) * 0.034 - this.out) * k
    this.lean.lerp(p ? _v.set(-Math.sin(p.yaw) * by, 0, -Math.cos(p.yaw) * by) : _v.set(0, 0, 0), k)
    this.look -= dt
    if (this.look <= 0) {
      this.look = 0.1
      this.steep = this.hidden(DOWN) ? 1 : 0
      this.roofed = !!this.steep && this.hidden(STEEP)
    }
    this.tilt += (this.steep - this.tilt) * (1 - Math.exp(-5 * dt))
  }
  private tilt = 0
  /** Under a roof there is nowhere to look in from, so what is over your head is left out. */
  private roofed = false
  /** How far off the camera is, and whether the screen is upright, as of the last picture. */
  private away = ROOM / HALF
  private upright = false
  /** Where the camera is when it looks down that steeply, and how it is turned. */
  private place(pitch: number, pos: Vector3, quat: Quaternion) {
    quat.setFromEuler(_e.set(pitch, this.yaw, 0, 'YXZ'))
    // More is worth seeing ahead of you than behind.
    pos
      .set(0, 0, this.away)
      .applyQuaternion(quat)
      .add(this.focus)
      .add(this.lean)
      .add(_v.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(this.upright ? ON.upright : ON.wide))
    pos.y += 0.9
  }
  /** Whether a wall or a roof would stand between the camera and your hero if it looked down that steeply. */
  private hidden(pitch: number) {
    const { sim } = this.game,
      { rapier, physics } = sim.build
    this.ray ??= new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 })
    const { origin: o, dir: d } = this.ray
    o.x = this.focus.x
    o.y = this.focus.y + 1.2
    o.z = this.focus.z
    // The very line the camera would look along, and not one like it: through a gateway they are not the same.
    this.place(pitch, _at, _q)
    const far = _at.sub(o as Vector3).length()
    d.x = _at.x / far
    d.y = _at.y / far
    d.z = _at.z / far
    return !!physics.castRay(
      this.ray,
      far - 1,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      c => hides(sim.battle, c) && !sim.isPerson(c),
    )
  }
  shot(c: PerspectiveCamera) {
    const { game: g } = this,
      away = (ROOM / HALF / Math.min(1, c.aspect)) * Math.max(0.75, Math.min(1.5, g.zoom)) * (1 + this.out),
      p = this.pose
    p.fov = FOV
    this.away = away
    this.upright = c.aspect < 1
    this.place(DOWN + (STEEP - DOWN) * this.tilt, p.pos, p.quat)
    if (this.roofed && this.tilt > 0.6) g.stage.cut(away - 3)
    else g.stage.cut()
    take(g, c, p)
    g.figure.root.visible = true
    this.draw(c)
  }

  /** Whether a tap is still drawing the bow, or throwing. */
  get shooting() {
    return this.on && this.game.clock < this.pressed
  }
  /** Which way the hero hits when no finger says otherwise: at the target, where they are going, or else the way they face. */
  private get ahead() {
    const { who } = this.game.target
    if (who) {
      const { pos } = this.game.fighting.me!
      return Math.atan2(pos.x - who.pos.x, pos.z - who.pos.z)
    }
    const { x, z } = this.game.sim.input
    return x || z ? Math.atan2(-x, -z) : this.game.fighting.me!.yaw
  }
  /** Where the thumb that is out points, and how far, from 0 to 1. */
  private get pulled() {
    const p = this.pull
    if (!p) return null
    const l = Math.hypot(p.dx, p.dy) / this.game.touch.pads.scale
    return l < (p.what === 'attack' && this.game.target.who ? STRAY : DEAD)
      ? null
      : { yaw: this.yaw + Math.atan2(-p.dx, -p.dy), far: Math.min(1, (l - DEAD) / (FULL - DEAD)) }
  }
  private get skill() {
    const p = this.pull,
      me = this.game.fighting.me!
    return p && p.what !== 'attack' ? castOf(me.hero!.skills[p.what as 0 | 1 | 2])! : null
  }
  private reach(cast: Cast) {
    return Math.min(cast.reach, FAR)
  }
  private get ranged() {
    const { id } = this.game.fighting.me!.hero!
    return id === 'ranger' || id === 'wizard'
  }
  /** Fills in what is being aimed at. False when it is not up to fingers. */
  aim(out: Vector3) {
    if (!this.on) return false
    const { game: g } = this,
      me = g.fighting.me!,
      p = this.pulled
    if (p) this.sent = { ...p, until: g.clock + 0.45 }
    // The thumb came back, so it goes on after the target.
    else if (g.target.who && this.pull?.what === 'attack') this.sent = null
    else if (this.sent && g.clock > this.sent.until && !(me.deed && me.deed.do !== 'dodge')) this.sent = null
    const to = this.sent ?? { yaw: this.ahead, far: -1 },
      cast = this.skill ?? this.casting,
      foe = this.sent ? null : g.target.who
    if (foe) {
      out.copy(foe.pos)
      if (!cast) {
        out.y += foe.tall * 0.55
        return true
      }
      const k = Math.min(1, this.reach(cast) / Math.max(0.01, Math.hypot(out.x - me.pos.x, out.z - me.pos.z)))
      out.x = me.pos.x + (out.x - me.pos.x) * k
      out.z = me.pos.z + (out.z - me.pos.z) * k
      if (!cast.wide) this.short(me.pos, out)
      return true
    }
    const far = cast
      ? this.reach(cast) * (to.far < 0 ? 0.5 : Math.max(0.08, to.far))
      : this.ranged
        ? to.far < 0
          ? SHOT.plain
          : 3 + (SHOT.most - 3) * to.far
        : 4
    out.set(me.pos.x - Math.sin(to.yaw) * far, me.pos.y + 1.1, me.pos.z - Math.cos(to.yaw) * far)
    if (!cast && !this.ranged) return true
    // Whatever you see at that place on the screen is what you aim at, as with a crosshair.
    if (!cast) out.y -= 1.1
    else out.y = me.pos.y
    const { eye } = g,
      who = g.fighting.along(_at, eye, _dir.copy(out).sub(eye).normalize())
    // A roof in between is no place to aim at. You go by the floor you stand on.
    if (!who && _at.y > me.pos.y + (cast && !cast.wide ? 9 : cast ? 3 : 0.6)) {
      if (!cast) out.y += 1.1
      return true
    }
    out.copy(_at)
    // Nothing goes through a wall to get there.
    if (cast && !cast.wide) this.short(me.pos, out)
    // Over open ground a shot flies level, not into the grass.
    if (!cast && !who) out.y += 1.1
    return true
  }
  /** Ends an aim at the first wall on the way. */
  private short(from: Vector3, out: Vector3) {
    const chest = _v.copy(from)
    chest.y += 1.1
    const d = chest.distanceTo(out)
    this.game.fighting.along(_at, chest, _dir.copy(out).sub(chest).normalize())
    if (chest.distanceTo(_at) < d - 0.6) out.copy(_at)
  }
  /** A skill that has just been let go is aimed as itself until it has gone off. */
  private get casting() {
    const me = this.game.fighting.me!,
      n = me.intent.skill.findIndex(s => s)
    return n < 0 ? null : castOf(me.hero!.skills[n])
  }

  /** The attack button, or the shield's: it works while held, and hits where you slide it. */
  slide(dx: number, dy: number) {
    if (this.pull && this.pull.what !== 'attack') return
    this.pull = { what: 'attack', dx, dy, out: true }
  }
  release() {
    if (this.pull?.what !== 'attack') return
    if (this.pulled) learn('aim')
    this.pull = null
  }
  /** Shows where a snare that waits for a place would go. */
  point(x: number, y: number) {
    this.game.placing.point((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2)
  }
  /** A tap on an enemy makes them the target and attacks them once. One on open ground does nothing. */
  tap(x: number, y: number) {
    const { game: g } = this,
      b = g.sim.battle!,
      me = g.fighting.me!
    if (me.down || this.pull) return
    if (g.placing.slot !== null) {
      this.point(x, y)
      g.placing.place()
      return
    }
    let best = TOUCH * g.touch.pads.scale,
      to: Fighter | null = null
    for (const f of b.against(me)) {
      if (b.on(f, 'unseen')) continue
      const s = this.onScreen(_at.set(f.pos.x, f.pos.y + 0.8, f.pos.z), g.stage.camera),
        d = Math.hypot(s.x - x, s.y - y)
      if (d < best) {
        best = d
        to = f
      }
    }
    if (!to) return
    g.target.set(to)
    this.sent = null
    learn('aim')
    g.input.click(0)
    g.input.unclick(0)
    if (this.ranged && !this.shooting) this.pressed = g.clock + (me.hero!.id === 'ranger' ? BOW.time + 0.05 : 0.1)
  }
  readonly skills: SkillTouch = {
    down: n => {
      const { game: g } = this,
        me = g.fighting.me
      if (!g.playing || !me) return
      if (n === 3) {
        g.input.click(2)
        g.input.unclick(2)
        return
      }
      const ready = n === 2 ? me.charge >= 1 : me.wait[n as 0 | 1] <= 0.35,
        skill = me.hero!.skills[n as 0 | 1 | 2],
        aims = this.on && !me.down && ready && castOf(skill) && !g.sim.battle!.contest?.bars(me, skill.id)
      if (aims) this.pull = { what: n, dx: 0, dy: 0, out: false }
      else this.press(n)
    },
    move: (n, dx, dy) => {
      const p = this.pull
      if (p?.what !== n) return
      p.dx = dx
      p.dy = dy
      p.out ||= !!this.pulled
    },
    up: (n, cut) => {
      const p = this.pull
      if (p?.what !== n) return
      const { pulled } = this
      // Slid back onto the button is a change of mind.
      if (!cut && (pulled || !p.out)) {
        this.sent = pulled ? { ...pulled, until: this.game.clock + 0.45 } : null
        // Slid to a place it goes there at once. A tap asks for the place.
        const { me } = this.game.fighting
        if (pulled && this.game.placing.asks(me!, n)) {
          this.game.placing.cancel()
          me!.intent.skill[n as 0 | 1 | 2] = true
        } else this.press(n)
      }
      this.pull = null
    },
  }
  private press(n: number) {
    this.game.input.down(KEYS[n])
    this.game.input.up(KEYS[n])
  }

  private onScreen(p: Vector3, c: PerspectiveCamera) {
    _v.copy(p).project(c)
    return { x: ((_v.x + 1) / 2) * innerWidth, y: ((1 - _v.y) / 2) * innerHeight }
  }
  /** A round, or part of one, on the ground. */
  private arc(at: Vector3, r: number, c: PerspectiveCamera, from = 0, to = Math.PI * 2) {
    const n = Math.max(8, Math.ceil(((to - from) / Math.PI) * 24))
    return Array.from({ length: n + 1 }, (_, i) => {
      const a = from + ((to - from) * i) / n
      return this.onScreen(_at.set(at.x - Math.sin(a) * r, at.y + 0.05, at.z - Math.cos(a) * r), c)
    })
  }
  private draw(c: PerspectiveCamera) {
    const { game: g } = this,
      b = g.sim.battle!,
      me = g.fighting.me!,
      { aim } = me.intent,
      at = this.focus,
      { pull, pulled } = this,
      cast = this.skill,
      feet = this.onScreen(at, c)
    let area = null,
      ring = null,
      mark = null
    const waits = g.placing.drawing(c)
    if (waits && !pulled) {
      area = waits.area
      ring = waits.ring
    } else if (pull && cast && (pulled || (!pull.out && !g.placing.asks(me, pull.what as number)))) {
      const d = Math.hypot(aim.x - at.x, aim.z - at.z),
        k = Math.min(1, this.reach(cast) / Math.max(0.01, d))
      _dir.set(at.x + (aim.x - at.x) * k, aim.y, at.z + (aim.z - at.z) * k)
      ring = this.arc(at, this.reach(cast), c)
      if (cast.wide) area = this.arc(_dir, cast.wide, c)
      mark = this.onScreen(_dir, c)
    } else if (pull?.what === 'attack' && pulled) {
      if (this.ranged) mark = this.onScreen(_dir.copy(aim), c)
      else {
        const { arc, reach } = me.hero!.blows[0]
        area = [feet, ...this.arc(at, reach, c, pulled.yaw - arc, pulled.yaw + arc)]
      }
    }
    // Which way you face, and so which way a tap hits.
    const face = pulled?.yaw ?? this.sent?.yaw ?? this.ahead,
      nose = [
        [0.24, 0.95],
        [0, 1.4],
        [-0.24, 0.95],
      ].map(([a, r]) =>
        this.onScreen(_at.set(at.x - Math.sin(face + a) * r, at.y + 0.05, at.z - Math.cos(face + a) * r), c),
      )
    this.hud.draw({
      feet,
      nose: me.down ? null : nose,
      area,
      ring,
      mark,
      cancel: !!pull && pull.what !== 'attack' && pull.out && !pulled,
      // A horde may come from behind. Other players have to be looked out for.
      foes: b.contest
        ? []
        : b.foes
            .filter(f => b.alive(f) && !b.on(f, 'unseen') && f.pos.distanceTo(me.pos) < 34)
            .map(f => this.onScreen(f.pos, c)),
    })
  }
}
