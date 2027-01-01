import * as THREE from 'three'
import type { Sound } from '../audio.ts'
import { shoreFade } from '../core/terrain/shore.ts'
import { COLORS } from '../core/catalog.ts'
import { bushId } from '../core/terrain/bushes.ts'
import { channelOf, pushOf, type Machine } from '../core/vehicle.ts'
import { waterHeight } from '../core/water.ts'
import { words } from '../ui/device.ts'
import { TINT } from '../ui/together.ts'
import { keptAt } from './before.ts'
import { heard, nearness } from './earshot.ts'
import type { Game } from './game.ts'
import { Knocks } from './knocks.ts'
import { ISLAND, keysWindow, map, sound, tags, ui, visit, wardrobe } from './page.ts'
import { realms } from './realm.ts'
import { playYard } from './realm.ts'
import { notSaved, openHere, overtaken } from './store.ts'
import { ahead } from '../render/ahead.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'board'
    | 'clock'
    | 'dressing'
    | 'drawn'
    | 'driver'
    | 'dust'
    | 'effects'
    | 'emotes'
    | 'eye'
    | 'fighting'
    | 'figure'
    | 'hints'
    | 'homeward'
    | 'kits'
    | 'news'
    | 'parts'
    | 'people'
    | 'pitch'
    | 'playing'
    | 'pointOut'
    | 'save'
    | 'sight'
    | 'sanctuary'
    | 'sim'
    | 'sling'
    | 'stage'
    | 'together'
    | 'toolbox'
    | 'touch'
    | 'view'
    | 'voyage'
    | 'war'
    | 'works'
    | 'workshop'
    | 'world'
    | 'yaw'
  >
> &
  Pick<Game, 'saveIn'>

const _leaves = new THREE.Color(0x66a534),
  _v1 = new THREE.Vector3(),
  _v2 = new THREE.Vector3(),
  _poseTmp = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() },
  _smoke = new THREE.Color(0xd8d8d8),
  _puffGray = new THREE.Color(0xe9e4d6)
/** For what is too far off to hear. */
const quiet: Pick<Sound, 'snap' | 'pull' | 'hum' | 'pop' | 'crack' | 'impact' | 'hiss'> = {
  snap() {},
  pull() {},
  hum() {},
  pop() {},
  crack() {},
  impact() {},
  hiss() {},
}

/** Everything seen and heard in a frame, once the world has moved. */
export class Show {
  readonly game: Needs
  private warned = false
  /** How many saves have failed, one after another. */
  private unsaved = 0
  /** Whether we have said that another tab has a newer island. */
  private behind = false
  /** Whether we have pointed out the eagle, or they have found it. */
  private spotted = false
  /** Seconds that the browser has kept the picture from us. */
  private dark = 0
  private readonly knocks = new Knocks()

  constructor(game: Needs) {
    this.game = game
  }

  listen() {
    const loud = sound
    this.game.sim.berths.arrived = ship => this.game.parts.raise(ship, this.game.clock)
    this.game.sim.build.listeners.push(e => {
      // What others do far away is seen, not heard, and so is all their building in a match: see `heard`.
      const mine = (e.by ?? 0) === this.game.together.myId,
        match = !!this.game.sim.match,
        sound = heard(e, this.game.together.myId, this.game.eye, match) ? loud : quiet
      if (e.type === 'stamp') {
        sound.snap(24, 1, 'stamp')
        const still = this.game.sim.berths.handedOver(e.parts)
        for (const p of e.parts) {
          if (!still) this.game.parts.pop(p, this.game.clock)
          if (mine && this.game.kits.stamped) this.game.kits.source.set(p.id, this.game.kits.stamped)
        }
      } else if (e.type === 'place') {
        sound.snap(e.part.def.w * e.part.def.d)
        if (this.game.clock) this.game.parts.pop(e.part, this.game.clock)
      } else if (e.type === 'remove') sound.pull()
      else if (e.type === 'raze') {
        sound.pull()
        if (this.game.sim.terrain.bushes.has(bushId(e.pos.x, e.pos.z))) {
          this.game.effects.puff(e.pos.clone().setY(e.pos.y + 0.3), 12, 1.3, _leaves, 0.45, 0.6)
          if (mine) ui.toast(words('Bush removed. Press Z to put it back', 'Bush removed. Undo puts it back'))
        } else {
          this.game.effects.puff(e.pos.clone().setY(e.pos.y + 0.4), 60, 7, _puffGray, 0.8, 3)
          if (mine) ui.toast(words('Building removed. Press Z to put it back', 'Building removed. Undo puts it back'))
        }
      } else if (e.type === 'pop') {
        if (e.part.def.gravity) {
          sound.hum(false)
          this.game.effects.sparks(e.pos, 9)
          return
        }
        const up = e.part.def.p!
        sound.pop()
        this.game.effects.puff(
          e.pos.clone().setY(e.pos.y + up.rope + up.center),
          26,
          up.radius,
          new THREE.Color(COLORS[e.part.color].hex),
          0.5,
          0.2,
        )
      } else if (e.type === 'break') {
        sound.crack()
        this.game.effects.sparks(e.pos, 7)
      } else if (e.type === 'impact') {
        const loud = this.knocks.heard(this.game.sim, e.pos, e.impulse)
        if (loud) sound.impact(loud * nearness(e, this.game.eye, match))
        if (e.impulse > 1500) this.game.effects.sparks(e.pos, 4)
      } else if (e.type === 'lift') {
        this.game.parts.glide(e.from, this.game.clock)
        sound.hiss()
      } else if (e.type === 'move') {
        this.game.parts.glide(e.from, this.game.clock, 0.09)
        sound.snap(4, 0.55, 'move')
      } else if (e.type === 'release') {
        sound.hiss()
        for (const j of e.jacks)
          this.game.effects.puff(_v1.copy(j.pos).setY(j.pos.y + 0.4), 26, 2.6, _puffGray, 0.5, 1.6)
        if (mine)
          ui.toast(
            e.free
              ? e.parts.some(p => p.def.marine)
                ? 'Boat launched'
                : 'It’s off the jack'
              : 'The jack is gone, but this is still attached to the ground',
          )
      }
    })
  }
  frame(dt: number, m: Machine | null) {
    const { sim } = this.game,
      c = sim.character
    this.game.figure.update(
      c,
      sim,
      dt,
      this.game.dressing.mirror ? 0 : this.game.pitch,
      !!(this.game.toolbox.held || this.game.toolbox.kit) && !this.game.dressing.mirror,
      m?.steer ?? 0,
      this.game.dressing.mirror ? 'wardrobe' : this.game.playing ? 'play' : 'paused',
      this.game.emotes.active ? this.game.together.myId : null,
    )
    this.game.sight.draw()
    const { figure, effects } = this.game
    if (this.game.playing) figure.swim.splash(figure.bone, figure.root, effects, sim.time)
    if (!c.swimming) this.steps(m)
    const { slip, firing, jet } = this.trails(m)
    this.cushions()
    const going = this.game.playing || this.game.together.shared
    this.game.parts.update(this.game.clock, this.game.eye)
    this.game.people.update(going ? dt : 0, this.game.effects)
    this.names()
    this.game.world.update(sim.time, dt, this.game.stage.camera)
    this.game.works?.update(this.game.clock, dt, this.game.eye, effects, this.game.world.groundsVisible)
    for (const d of this.game.drawn) d.update(going ? dt : 0)
    this.notice(m)
    this.game.news.update(dt)
    this.game.effects.update(dt, this.game.stage.renderer.domElement.height, this.game.stage.camera.fov, sim.time)
    this.noise(m, slip, jet)
    this.windows(dt, m, firing)
    if (!m && this.game.figure.jets.length && !c.grounded && !c.swimming && (c.flying || c.vel.y > 1))
      for (const j of this.game.figure.jets)
        this.game.effects.flame(_v2.copy(j).applyMatrix4(this.game.figure.bone.torso.matrixWorld), _v1.set(0, -1, 0))
    // The opening screen is opaque. Keep networked worlds running without redrawing behind it.
    if (!ui.showingBuilds && !ui.menuOpen && !(this.game.playing && sim.match?.phase === 'lobby')) this.picture(dt)
    if ((this.game.saveIn -= dt) < 0) {
      this.game.saveIn = 12
      if (this.game.playing) this.saved(this.game.save())
    }
  }
  /** Most losses of the picture are brief. One that lasts is spoken of until it ends, since the world goes on unseen. */
  private picture(dt: number) {
    const { stage } = this.game,
      told = this.dark > 3
    // One that stays away is drawn on another surface meanwhile.
    if (stage.interrupted) stage.recover()
    if (!stage.interrupted && this.game.sanctuary?.traveler.drawBench()) return
    stage.render(dt)
    this.dark = stage.interrupted ? this.dark + dt : 0
    if (this.dark > 3 && !ui.toasting) ui.toast('The picture has stopped. Reload the game to bring it back', 6)
    else if (told && !this.dark) ui.hush()
  }
  /** Says that nothing is being kept, again about every two minutes, and once that another tab has the newer island. */
  private saved(ok: boolean) {
    const own = !visit && !ISLAND.match && !ISLAND.battle
    this.unsaved = ok ? 0 : this.unsaved + 1
    if (own && this.unsaved % 10 === 1)
      ui.toast(
        `This browser has no room to save your island. Delete a saved build${realms().length > 1 ? ' or another world,' : ''}${keptAt(openHere()) !== null ? ' or the copy from before a visit,' : ''} or start an island over`,
        8,
      )
    else if (own && overtaken && !this.behind) {
      this.behind = true
      ui.toast(notSaved(), 12)
    }
  }
  /** Footsteps, and a thump for a hard landing. */
  private steps(m: Machine | null) {
    const c = this.game.sim.character
    if (c.landed > 3) sound.impact(c.landed * 90)
    else if (!m && this.game.figure.gait.plant) sound.step()
  }
  /** Dust and smoke from the wheels, and flames from the boosters. The instruments and sound follow the same thrusters. */
  private trails(m: Machine | null) {
    const { sim } = this.game
    let slip = 0,
      firing = 0,
      jet = false
    for (const v of sim.vehicles.machines) {
      for (const w of v.wheels)
        if (w.contact) {
          slip = Math.max(slip, v === m ? w.slip : w.slip * 0.4)
          const soft =
            Math.abs(w.point.y - sim.terrain.heightAt(w.point.x, w.point.z)) < 0.3 &&
            sim.terrain.roadHeight(w.point.x, w.point.z) === null
          if (Math.random() < Math.min(0.5, (w.slip - 1.2) * 0.09 + (soft ? Math.abs(v.speed) * 0.008 : 0)))
            this.game.effects.puff(w.point, 1, 0.8, soft ? this.game.dust : _smoke, soft ? 0.35 : 0.5, 1.1)
        }
      for (const t of v.thrusters) {
        if (!sim.vehicles.firing(v, t)) continue
        if (v === m) {
          firing |= 1 << channelOf(t)!
          if (!t.def.prop) jet = true
        }
        if (t.def.prop) continue
        const w = sim.build.worldPose(t.links[0], _poseTmp),
          back = pushOf(t.def, _v1).normalize().negate().applyQuaternion(w.quat),
          k = t.def.p?.scale ?? 1
        this.game.effects.flame(
          _v2
            .set(0, 0.33 * k, 0.72 * k)
            .applyQuaternion(w.quat)
            .add(w.pos),
          back,
          k,
          t.links[0].group.body.velocityAtPoint(_v2),
        )
      }
    }
    return { slip, firing, jet }
  }
  /** What hover pads stir up: a breath of dust from loose ground, and rings on water. */
  private cushions() {
    const { sim, effects, dust } = this.game
    for (const m of sim.vehicles.machines) {
      if (!m.hovering) continue
      const often = Math.min(0.2, 0.012 + Math.abs(m.speed) * 0.007) * Math.min(1, 4 / m.pads.length)
      for (const p of m.pads) {
        const s = sim.vehicles.pads.get(p.id)
        if (!s?.fill || s.gap > p.def.hover!.ride * 2 || Math.random() > often) continue
        const { pos } = sim.build.worldPose(p.links[0], _poseTmp),
          land = sim.terrain.heightAt(pos.x, pos.z),
          wide = p.def.w * 0.16
        pos.y -= s.gap
        if (land < 0 && pos.y < 0.7) effects.splash(pos, sim.time, 'ripple')
        else if (Math.abs(pos.y - land) < 0.3 && sim.terrain.roadHeight(pos.x, pos.z) === null) {
          const a = Math.random() * 6.283
          pos.x += Math.cos(a) * wide
          pos.z += Math.sin(a) * wide
          effects.puff(pos, 1, 1.1, dust, 0.3, 0.35)
        }
      }
    }
  }
  /** Puts everybody's name over their head, or over their fort. */
  private names() {
    const { sim } = this.game
    tags.update(this.game.stage.camera, (id, out) => {
      const p = sim.match?.of(id)
      if (id >= 200 && sim.battle) {
        const f = sim.battle.heroes[id - 200]
        return f &&
          this.game.playing &&
          this.game.fighting.on &&
          !(f.down && f.help) /* the timer says who */ &&
          (!sim.battle.contest ||
            (!f.down && (sim.battle.contest.by === f || sim.battle.sees(this.game.fighting.me!, f))))
          ? out.copy(this.game.war!.figureOf(f).root.position).setY(f.pos.y + (f.down ? 0.9 : 2.05))
          : null
      }
      return p
        ? p.out === null
          ? (this.game.sling.over(p) ?? out.copy(p.at).setY(p.at.y + 4.2))
          : null
        : this.game.homeward.hidden(id)
          ? null
          : this.game.people.top(id, out)
    })
  }
  /** Points out the worms and the eagles, once each. */
  private notice(m: Machine | null) {
    const { sim } = this.game,
      c = sim.character
    if (sim.homeward.here && this.game.playing) sound.prepareHomeward()
    const { away, up } = ISLAND.worms ? sim.worms.nearest(this.game.eye) : { away: Infinity, up: false },
      close = this.game.playing ? Math.max(0, 1 - away / 150) : 0
    if (c.perch) this.warned = true
    if (close > 0.45 && !up && !this.warned && !sim.worms.lookout?.called && !this.game.voyage.atLookout)
      this.warned = this.game.pointOut('Something huge is moving under the sand')
    if (!playYard && !this.spotted && this.game.playing && !m && !this.game.view.pet.on && !c.saddle) {
      const { away, eagle } = sim.eagles.nearest(this.game.eye)
      if (c.roost) this.spotted = true
      else if (eagle && away < 110) {
        const v = _v1.copy(eagle.pos).project(this.game.stage.camera)
        if (ahead(v) && Math.abs(v.x) < 0.85 && Math.abs(v.y) < 0.92)
          this.spotted = this.game.pointOut('A giant eagle! Get above it and land on its back to ride it')
      }
    }
  }
  /** Tells the engine, the wind and the water how loud to be. */
  private noise(m: Machine | null, slip: number, jet: boolean) {
    const { sim } = this.game,
      c = sim.character
    const watched = this.game.playing ? this.game.workshop?.hearing : undefined
    const run = watched?.run?.done ? null : watched?.run
    // A jumping car can leave the ground even without any lift cores.
    const recorded = sound.tides?.frame(
      this.game.playing && !sound.muted ? sim : null,
      m,
      this.game.figure.swim,
      this.game.yaw,
      watched,
    )
    const onWater =
      !recorded && !!(this.game.playing && m?.marine.some(p => p.def.marine === 'motor') && c.pos.y <= 1.84)
    const boat = watched?.job === 'rescue' && !recorded && !!run
    const onWheels = this.game.playing && m !== null && m.wheels.some(w => w.contact)
    const pool = ISLAND.sound.water
    const breeze = c.gliding ? c.vel.length() : c.roost ? c.roost.eagle.speed * 0.75 : c.perch?.riding ? 13 : 0
    const speed = run ? Math.abs(run.speed) : m ? Math.abs(m.speed) : breeze
    sound.frame({
      rpm: boat ? 1030 + speed * 235 : (run?.rpm ?? m?.rpm ?? 0),
      load: run?.load ?? m?.load ?? 0,
      running: boat || !!run?.contact || onWater || (onWheels && !!m.power),
      slip: m && !onWheels ? 0 : slip,
      road: onWheels || run?.contact ? speed : 0,
      air: sim.engineering ? speed * 0.36 : speed,
      jet: onWheels && jet,
      sea:
        sim.engineering || recorded || !ISLAND.heights.coast
          ? 0
          : Math.max(0, 1 - this.game.eye.y / 30) * shoreFade(sim.terrain.offshoreAt(this.game.eye.x, this.game.eye.z)),
      oasis: pool
        ? Math.max(0, Math.min(1, 1.5 - Math.hypot(this.game.eye.x - pool.x, this.game.eye.z - pool.z) / 28))
        : 0,
      shelter: sound.tides?.shelter,
    })
  }
  private instruments(m: Machine) {
    if ((m.balloons.length || m.pads.length) && (m.aloft || m.thrusters.length)) {
      const sim = this.game.sim,
        { x, y, z } = sim.character.pos,
        v = m.frameLink.group.body.linvel(),
        surface = Math.max(sim.terrain.heightAt(x, z), waterHeight(x, z, sim.time, sim.terrain.roofs))
      return { speed: Math.hypot(v.x, v.z), height: Math.max(0, Math.round(y - surface)), climb: v.y }
    }
    if (m.marine.some(p => p.def.marine === 'motor'))
      return {
        speed: m.speed,
        rpm: Math.min(1, Math.abs(m.speed) / 24 + 0.13),
        gear: m.speed < -0.6 ? 'Reverse' : m.marine.some(p => p.def.marine === 'hull') ? 'Steam' : 'Outboard',
      }
    return {
      speed: m.speed,
      rpm: m.power ? m.rpm / m.redline : 0,
      gear: m.power ? (m.speed < -0.5 ? 'R' : `gear ${m.gear + 1}`) : 'no engine',
    }
  }
  /** The map, the flying keys, the hints and dials, and whichever panel is open. */
  private windows(dt: number, m: Machine | null, firing: number) {
    const { sim } = this.game,
      c = sim.character
    if (map.isOpen) {
      const f = m ? _v1.set(0, 0, -1).applyQuaternion(sim.build.worldPose(m.frameLink, _poseTmp).quat) : null
      map.draw(
        sim,
        c.pos,
        f ? Math.atan2(-f.x, -f.z) : c.yaw,
        this.game.clock,
        [...sim.others.values()].map(o => ({
          x: o.pos.x,
          z: o.pos.z,
          yaw: o.yaw,
          name: this.game.together.nameOf(o.id),
          tint: TINT[o.id % TINT.length],
        })),
      )
    }
    const flight = m && this.game.hints.flying(m) ? sim.vehicles.flyKeys(m) : null
    if (keysWindow.isOpen && m) {
      keysWindow.show(flight ?? sim.vehicles.flyKeys(m), m.seat?.keys ?? {}, list => this.game.hints.does(m, list))
    }
    const entrance = this.game.driver.walkIn()
    const garage = m ? sim.garage.visit(m) : entrance ? { raised: false, color: null } : null
    const prompts = entrance
      ? this.game.hints.atGarage(entrance.seat, entrance.clear)
      : this.game.hints.prompts(m, garage)
    this.game.touch.frame(prompts, m)
    ui.frame({
      // On a phone's workbench it stands where the hints do.
      why: this.game.board.on ? '' : this.game.hints.refusal(),
      prompts,
      flight,
      firing,
      garage,
      cross:
        !m &&
        !this.game.view.lookout.watching &&
        (!sim.battle || this.game.fighting.on) &&
        (!c.swimming || !!(sim.battle || sim.match || this.game.toolbox.held || this.game.toolbox.kit)),
      drive: m ? this.instruments(m) : null,
    })
    if (ui.finding || ui.saving) {
      ui.work(performance.now() + 5)
      ui.turn(dt)
    } else if (wardrobe.isOpen) wardrobe.work(performance.now() + 7)
  }
}
