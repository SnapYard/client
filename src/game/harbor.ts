import { Vector3 } from 'three'
import { Calling } from '../audio/voices.ts'
import type { PersonFile, PersonSpec } from '../core/destination.ts'
import { lookOf, type Look } from '../core/look.ts'
import { Resident, type Quest, type QuestState } from '../core/people.ts'
import { prizes } from '../core/prizes.ts'
import { slip, type Offshore } from '../core/terrain/offshore.ts'
import { seesInto } from '../core/terrain/rooms.ts'
import type { Machine } from '../core/vehicle.ts'
import type { Assets } from '../render/assets.ts'
import { Islander } from '../render/keeper.ts'
import { ringsLeft, Talk } from '../ui/harbor.ts'
import { device, words } from '../ui/device.ts'
import type { Sailing } from '../ui/sailing.ts'
import type { Game } from './game.ts'
import type { Havens } from './havens.ts'
import { BROKEN, hoistSteps, howBriefly, howTo, justBroken } from './howto.ts'
import { map, page, sound, ui, wardrobe } from './page.ts'
import { discover, found } from './store.ts'
import { ahead } from '../render/ahead.ts'

/** What this needs of the game. */
export type Needs = Readonly<
  Pick<
    Game,
    | 'building'
    | 'dressing'
    | 'driver'
    | 'effects'
    | 'fly'
    | 'input'
    | 'lock'
    | 'playing'
    | 'sim'
    | 'stage'
    | 'toolbox'
    | 'touch'
    | 'yaw'
  >
>

const projected = new Vector3(),
  /** How near the wall, in meters, everybody is told that its puzzle is solved. */
  EARSHOT = 60,
  /** How near somebody has to be, in meters, for whoever lives here to be dressed ahead of the others: well before they are seen. */
  NEAR = 200

/** Somebody who lives on a destination, and the one thing they ask of each visitor. Taking the quest,
 * each ring and collecting the reward persist immediately, even when visiting a friend. A puzzle belongs to the
 * world instead: it is solved for everybody who is there. */
export class Errand {
  private readonly g: Needs
  private readonly land: Offshore
  private readonly talk: Talk
  readonly who: Resident
  /** Nobody stands there until their clothes are here, and the outfit that they give. */
  private figure?: Islander
  private readonly looks: Look[]
  private readonly assets: Assets
  /** Their clothes have been asked for ahead of the others, which are all on their way in turn. */
  private asked = false
  private dressing = false
  private later = false
  private readonly calling = new Calling()
  /** The pairs of its wall whose groove is known to be broken. */
  private readonly snagged = new Set<number>()
  /** What they say, with how much is left filled in. */
  private readonly words: PersonSpec
  /** What the window showed when it was opened. */
  private shown: QuestState = 'offer'

  constructor(game: Needs, land: Offshore, spec: PersonFile, assets: Assets) {
    this.g = game
    this.land = land
    this.who = new Resident(land, spec, found, key => game.sim.puzzles.of(key))
    this.assets = assets
    this.looks = [spec.look, ...(spec.quest ? [spec.quest.reward.look] : [])].map(lookOf)
    if (assets.clothes.has(...this.looks)) this.dress()
    this.words = structuredClone(this.who.spec)
    this.talk = new Talk(this.words, yes => this.answer(yes))
    ui.add(this.talk.root)
    ui.add(this.talk.marker)
  }
  private dress() {
    this.figure = new Islander(this.assets, this.g.stage, this.who)
  }
  /** Has them stand there once they can be dressed. That takes a moment, so it waits until somebody comes near or the game rests. */
  private come() {
    const { clothes } = this.assets,
      near = this.g.sim.character.pos.distanceTo(this.who.body.pos) < NEAR
    if (this.dressing || (this.g.playing && !near)) return
    if (clothes.has(...this.looks)) {
      this.dressing = true
      void clothes.fit(this.looks[0]).then(() => this.dress())
    } else if (!this.asked && near) {
      this.asked = true
      void clothes.ready(this.looks)
    }
  }
  get quest() {
    return this.who.quest
  }
  /** With nothing to ask, they have only a greeting. */
  get state(): QuestState {
    return this.quest?.state ?? 'done'
  }
  get talking() {
    return this.talk.root.open
  }
  get guiding() {
    return !this.talk.marker.hidden || this.state === 'helping' || this.state === 'ready'
  }
  /** Whether full hands keep them out of the way. Not while their thanks wait: a builder comes from a puzzle with a piece still in hand. */
  private get busy() {
    const g = this.g
    return !!(g.toolbox.held || g.toolbox.kit) && this.quest?.says !== 'ready'
  }
  get close() {
    return !!this.figure && !this.g.driver.machine && !this.busy && this.who.close(this.g.sim.character)
  }

  /** Whether they still wait for the puzzle beside them, which somebody here with full hands is busy with. */
  busying(p: { x: number; z: number }) {
    const { pos } = this.who.body
    return !!this.quest?.solves && this.state !== 'done' && Math.hypot(p.x - pos.x, p.z - pos.z) < EARSHOT
  }

  meet() {
    const g = this.g,
      { spec } = this.who
    if (!page.photos || !this.close || this.talking || !g.playing || ui.panelOpen || map.isOpen || g.fly) return false
    g.input.keys.clear()
    g.touch.drop()
    g.input.releasePointer()
    const reward = spec.quest && page.photos.outfit(lookOf(spec.quest.reward.look))
    const { quest } = this
    if (quest) this.words.quest!.helping = quest.helping
    const kind = quest?.puzzle?.spec.kind
    const todo = quest?.solves
      ? kind === 'molds'
        ? 'Pour every mold on the floor'
        : kind === 'pairs'
          ? 'Connect every pair on the wall'
          : kind === 'hoist'
            ? 'Raise it with its lever'
            : 'Finish the picture on the wall'
      : ringsLeft(quest?.rings.length ?? 0, quest?.count)
    // A hoist is done with its lever, and has steps of its own.
    const rigged = quest?.puzzle?.rig ? hoistSteps(device.touch, g.building) : null
    this.shown = quest?.says ?? this.state
    this.talk.show(
      this.shown,
      todo,
      page.photos.emote(lookOf(spec.look), 'wave'),
      reward,
      quest?.puzzle && !rigged
        ? howTo(
            quest.puzzle.spec,
            device.touch,
            quest.puzzle.pairs.some(p => p.snag !== undefined),
            g.building,
          )
        : (rigged ?? []),
    )
    sound.tides?.say(spec.voice, this.shown === 'helping' && quest?.stuck ? 'stuck' : this.shown)
    return true
  }

  private answer(yes: boolean) {
    if (!this.talking) return
    this.talk.root.close()
    const g = this.g,
      state = this.state,
      quest = this.quest
    if (!yes || !this.close) {
      if (state === 'offer') this.later = true
      sound.tides?.hush()
    } else if (quest && this.shown !== 'ready' && quest.accept()) {
      const saved = discover(quest.keys.taken)
      sound.tides?.say(this.who.spec.voice, 'taken')
      ui.toast(
        (!quest.solves
          ? 'Swim or sail through the gold rings'
          : quest.state === 'ready'
            ? quest.cheer
            : // The rules have just been said. This is how it is done.
              (quest.puzzle && howBriefly(quest.puzzle.spec, device.touch, g.building)) || quest.helping) +
          (saved ? '' : ' · This session only'),
        quest.puzzle ? 6 : 3.4,
      )
    } else if (quest && this.thanked(quest)) {
      const saved = discover(quest.keys.reward)
      wardrobe.earned = prizes().filter(p => p.key === quest.keys.reward || wardrobe.earned.some(e => e.key === p.key))
      wardrobe.showOutfits()
      // What the puzzle was done with has done its work.
      if (quest.solves) g.toolbox.putAway()
      if (!sound.tides?.effect('medal', 0.81)) sound.chord(true)
      const p = g.sim.character.pos
      g.effects.sparks(new Vector3(p.x, p.y + 1.76, p.z), 36)
      ui.toast(`${this.who.spec.quest!.reward.name} unlocked · Wardrobe` + (saved ? '' : ' · This session only'), 4)
    } else if (state === 'done' && quest) {
      wardrobe.showOutfits()
      g.dressing.dress(true)
      return
    } else sound.tides?.hush()
    if (g.playing) g.lock()
  }

  /** Takes the reward. If the puzzle was whole before they asked, that is all there is to do. */
  private thanked(quest: Quest) {
    if (this.shown === 'ready' && quest.says === 'ready' && quest.accept()) discover(quest.keys.taken)
    return quest.collect()
  }

  update(dt: number, visible: boolean) {
    const g = this.g,
      c = g.sim.character,
      tag = this.talk.marker
    if (!this.figure) this.come()
    this.figure?.update(g.sim, g.playing ? dt : 0, this.talking, !!sound.tides?.speaking)
    tag.hidden = true
    // The map can stay open as you sail. Passing a ring still counts.
    if (g.playing && !g.fly && !this.talking && this.state === 'helping') this.ring(g.driver.machine)
    if (this.quest?.solves) this.watch()
    if (this.talking) {
      if (!visible || !this.close) this.answer(false)
      return
    }
    const p = this.who.body.pos,
      distance = c.pos.distanceTo(p)
    if (!this.figure || !visible || distance > 32 || c.pos.y > Math.max(10, p.y + 4) || this.busy) return
    if (distance > 10 && this.state === 'done') return
    // Nobody is pointed out through a wall.
    const { rooms, doors } = g.sim.terrain
    if (!seesInto(rooms, c.pos, p, key => (doors.find(d => d.key === key)?.open ?? 1) < 0.5)) return
    projected.copy(this.figure.pin).project(g.stage.camera)
    if (!ahead(projected) || Math.abs(projected.x) > 0.89 || projected.y > 0.79 || projected.y < -0.86) return
    this.talk.point(this.state, (1 + projected.x) * 50, (1 - projected.y) * 50, distance)
  }

  /** Says when the puzzle has just been solved, by anybody: to all who are near, and to whoever was asked to. */
  private watch() {
    const g = this.g,
      quest = this.quest!,
      wall = quest.puzzle,
      { voice } = this.who.spec,
      { pos } = this.who.body,
      hears = quest.state === 'ready' && !this.talking && g.sim.character.pos.distanceTo(pos) < EARSHOT
    if (this.calling.now(g.sim.time, hears, !!sound.tides?.listening)) sound.tides?.say(voice, 'call', pos)
    // Tiles of a color that reach across, with a groove that does not: nothing lights, and this is why.
    if (wall && g.building && justBroken(wall, g.sim.character.pos, this.snagged)) ui.toast(BROKEN, 5)
    if (!wall || !g.sim.terrain.fresh.delete(wall.key)) return
    const { x, y, z } = wall.at
    if (g.sim.character.pos.distanceTo(wall.at) > EARSHOT && quest.state !== 'ready') return
    if (!sound.tides?.whole(g.sim, { x, y: y + 2, z })) sound.chord(true)
    // A wall of pairs has a light of its own for this, and what a hoist raises is seen to rise.
    if (!wall.pairs.length && !wall.rig) g.effects.sparks(new Vector3(x, y + 2, z), 36)
    ui.toast(quest.cheer, 4)
    if (quest.state === 'ready') this.calling.solved(wall, g.sim.terrain.doors.find(d => d.opens === wall.key)?.seconds)
  }

  private ring(m: Machine | null) {
    const g = this.g,
      c = g.sim.character,
      quest = this.quest!
    const boat = !!(m?.marine.length && m.seat && !m.aloft && !m.frameLink.group.fixed)
    const ring = quest.pass(c, boat)
    if (!ring) return
    const saved = discover(quest.keys.ring(ring.n)),
      all = quest.rings.length
    if (!sound.tides?.effect('beacon', 1.12, 0.94 + 0.062 * quest.count)) sound.bell(quest.count)
    g.effects.sparks(new Vector3(c.pos.x, c.pos.y + (boat ? 1.84 : 2), c.pos.z), 22)
    const label =
      quest.state === 'ready'
        ? `${all}/${all} rings · Return to ${this.who.spec.name}`
        : `${quest.count} of ${all} rings`
    ui.toast(label + (saved ? '' : ' · This session only'), 2.25)
  }

  /** Show just the nearest ring not yet passed. On the way back, aim for open water
   * alongside the pier, not for somebody on the other side of the beach. */
  guide(compass: Sailing, m: Machine | null, havens: Havens) {
    const g = this.g,
      c = g.sim.character,
      p = c.pos,
      quest = this.quest,
      who = this.who.body.pos,
      // Rings are out at sea, and a skipper comes back by the pier. A puzzle is where its keeper stands.
      dock = quest?.solves ? undefined : this.land.pier
    if (!quest || c.roost || c.flying || c.gliding || this.busy) return false
    if (m && (quest.solves || !m.marine.length || m.aloft)) return false
    const base = dock ?? who,
      away = Math.hypot(p.x - base.x, p.z - base.z)
    if (away > 148) return false
    const state = quest.state
    if (state === 'done') return false
    const point = (label: string, a: { x: number; z: number }) => {
      compass.set(label, Math.hypot(a.x - p.x, a.z - p.z), Math.atan2(a.x - p.x, p.z - a.z) + g.yaw)
      return true
    }
    // Somebody indoors is reached by the door, and not through the rock.
    const door = quest.solves && !m ? havens.onFoot(this.land, p, who) : null
    if (door) {
      if (state === 'offer' && (this.later || away > 33)) return false
      compass.set(door.name, door.meters, Math.atan2(door.x - p.x, p.z - door.z) + g.yaw)
      return true
    }
    if (state === 'offer') {
      // Not for somebody who has walked on past them, inland.
      const past = dock ? (p.x - who.x) * -dock.out > 5 : false
      if (m || c.swimming || this.later || away > 33 || past) return false
      if (this.close) return true
      return point(this.who.spec.name, who)
    }
    if (state === 'helping') {
      const next = quest.nearest(p)
      if (next) return point(`Gold rings ${quest.count}/${quest.rings.length}`, next)
      const wall = quest.puzzle?.at
      // In front of it there is nothing to point out.
      if (wall) return Math.hypot(wall.x - p.x, wall.z - p.z) < 8 || point(this.who.spec.quest!.title, wall)
    }
    if ((m || c.swimming) && dock) {
      const goal = slip(dock, (p.z - dock.z) * -dock.out > 0)
      const speed = Math.abs(m?.speed ?? 0)
      if (m && speed >= 4 && Math.hypot(p.x - goal.x, p.z - goal.z) < (speed * speed) / 17 + 9)
        return point(words('Space to brake', 'Brake now'), goal)
      return point(dock.name, goal)
    }
    if (this.close) return true
    return point(`Return to ${this.who.spec.short ?? this.who.spec.name}`, who)
  }
}
