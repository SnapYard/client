import * as THREE from 'three'
import { NO_BUILDING } from '../core/build/grid.ts'
import { onPuzzle } from '../core/build/jacks.ts'
import { wild } from '../core/build/stamps.ts'
import { PART_BY_ID } from '../core/catalog.ts'
import { freeBerth, marineKit, mooring, restAt } from '../core/boatyard.ts'
import { liftSpot } from '../core/showroom.ts'
import { type Kit, type KitBuild, Plan } from '../core/kit.ts'
import { STUD } from '../core/units.ts'
import type { Assets } from '../render/assets.ts'
import { KitGhost } from '../render/parts.ts'
import { device, words } from '../ui/device.ts'
import type { Game } from './game.ts'
import { sound, ui } from './page.ts'
import { readKits, writeKits } from './store.ts'
import { firstSlots, slots } from './toolbox.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'board'
    | 'builder'
    | 'clock'
    | 'driver'
    | 'figure'
    | 'fly'
    | 'input'
    | 'pitch'
    | 'save'
    | 'showroom'
    | 'sim'
    | 'stage'
    | 'together'
    | 'toolbox'
    | 'voyage'
    | 'yaw'
  >
>

const newId = () => `kit-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`

/** Saved builds: packing one up, keeping it, and putting one down. */
export class Kits {
  readonly game: Needs
  readonly whole: KitGhost
  /** Quarter turns of the saved build in hand. */
  kitTurns = 0
  private plan: Plan | null = null
  /** Where the saved build in hand would go. */
  spot: { x: number; z: number; turns: number; at: THREE.Vector3; why: string; checked: number } | null = null
  /** Where the arrows have put it, until you look or walk away. */
  kitPin: { x: number; z: number; yaw: number; pitch: number; at: THREE.Vector3; id: string } | null = null
  /** Which saved build pieces came from, so that saving again offers the same name. */
  readonly source = new Map<number, string>()
  private packed: number[] = []
  /** The saved build we have just asked to have put down. */
  stamped = ''

  constructor(game: Needs, assets: Assets) {
    this.game = game
    this.whole = new KitGhost(assets, game.stage.scene)
  }

  /** Changes the saved builds, starting from what is stored in case another tab has added some. False if the browser has no room. */
  private change(to: (now: Kit[]) => Kit[]) {
    const next = to(readKits())
    if (!writeKits(next)) return false
    ui.kits = next
    // Here or in another tab, one may have gone that was in a slot.
    slots.forEach((s, i) => {
      if (PART_BY_ID.has(s.id) || next.some(k => k.id === s.id)) return
      slots[i] = { ...firstSlots[i] }
      if (i === this.game.toolbox.slot) this.game.toolbox.slot = -1
    })
    return true
  }
  /** Turns it so that its front points away from you. */
  faceAway() {
    this.kitTurns = Math.round(this.game.yaw / (Math.PI / 2)) & 3
    this.kitPin = this.spot = null
    const kit = this.game.toolbox.kit
    if (!kit || this.game.fly) return
    const pier = this.game.voyage.pier()
    if (pier && marineKit(kit)) {
      const { plan, base } = mooring(pier, kit, freeBerth(this.game.sim, pier), this.game.sim.terrain)
      this.kitTurns = plan.turns
      this.pin(kit, { x: base.x, z: base.z, turns: plan.turns })
      return
    }
    const bay = liftSpot(this.game.sim, kit)
    if (bay) this.pin(kit, bay)
  }

  pin(kit: Kit, spot: { x: number; z: number; turns: number }) {
    const { yaw, pitch, sim } = this.game
    this.kitTurns = spot.turns
    if (device.touch) {
      this.plan = new Plan(kit, spot.turns)
      this.game.board.previewBuild(this.plan, spot.x, spot.z)
    }
    this.kitPin = { x: spot.x, z: spot.z, yaw, pitch, at: sim.character.pos.clone(), id: kit.id }
    this.spot = null
  }
  /** Opens the window that saves the build you point at. */
  pack() {
    const pier = this.game.voyage.pier()
    const afloat = pier && this.game.voyage.berthed(pier)?.seat?.links[0]
    if (pier && (!afloat || !this.game.sim.build.jacksOf(afloat).length)) {
      this.game.showroom.open()
      return
    }
    const visit = this.game.driver.walkIn()
    if (visit?.clear && !visit.seat) {
      this.game.showroom.open()
      return
    }
    const l = afloat ?? visit?.seat?.links[0] ?? this.game.builder.aim?.link,
      build = l && this.game.sim.build.pack(l)
    if (!build) {
      ui.toast(
        !l
          ? 'Point at a build on a jack to save it'
          : onPuzzle(l)
            ? 'Take it off the puzzle to save it'
            : this.game.sim.build.jacksOf(l).length
              ? 'Build something on the jack first'
              : l.group.fixed
                ? 'Only a build on a jack can be saved'
                : words('Press G to put it on a jack, then save it', 'Put it on a jack, then save it'),
      )
      sound.deny()
      return
    }
    let was: Kit | null = null
    for (const m of this.game.sim.build.mechanism(l)) {
      const id = this.source.get(m.part.id)
      if (id && (was = ui.kits.find(k => k.id === id) ?? null)) break
    }
    this.packed = [...this.game.sim.build.mechanism(l)].map(m => m.part.id)
    this.game.input.keys.clear()
    ui.save(build, was)
    sound.tick()
    this.game.input.releasePointer()
  }
  keep(name: string, over: Kit | null) {
    const build = ui.saving
    if (!build) return
    const kit: Kit = {
      id: over?.id ?? newId(),
      name,
      at: Date.now(),
      parts: build.parts,
      edges: build.edges,
    }
    if (!this.change(now => [kit, ...now.filter(k => k.id !== kit.id)])) {
      ui.toast('This browser has no room left. Delete a saved build first')
      sound.deny()
      return
    }
    for (const id of this.packed) this.source.set(id, kit.id)
    this.game.toolbox.togglePanel(false)
    this.game.toolbox.showSlots()
    sound.snap(8)
    ui.toast(over ? `Replaced ${name}` : `Saved ${name}. Find it under My builds`)
  }
  /** Adds a build that was found out at sea, once. Whether it is among the saved builds now. */
  gain(id: string, name: string, build: KitBuild) {
    const kit = { id, name, at: Date.now(), ...build }
    return this.change(now => (now.some(k => k.id === id) ? now : [kit, ...now]))
  }
  duplicate(kit: Kit, name: string) {
    const copy = { ...kit, name, id: newId(), at: Date.now() }
    if (!this.change(now => [copy, ...now])) return null
    this.game.toolbox.showSlots()
    sound.snap(8)
    return copy
  }
  rename(kit: Kit, name: string) {
    const ok = this.change(l => l.map(k => (k.id === kit.id ? { ...k, name } : k)))
    if (ok) sound.tick()
    else ui.toast('This browser has no room to save that')
    this.game.toolbox.showSlots()
    return ok
  }
  forget(kit: Kit) {
    if (!this.change(l => l.filter(k => k.id !== kit.id))) {
      ui.toast('This browser is blocking saves')
      return false
    }
    this.game.toolbox.showSlots()
    sound.pull()
    this.game.save()
    if (!ui.showingBuilds) ui.toast(`Deleted ${kit.name}`)
    return true
  }
  stamp() {
    const s = this.spot,
      kit = this.game.toolbox.kit,
      plan = this.plan
    if (!s || !kit || !plan || this.game.driver.machine) return
    if (s.why) {
      sound.deny()
      return
    }
    this.stamped = kit.id
    this.game.together.do(
      { do: 'stamp', kit: { parts: kit.parts, edges: kit.edges }, turns: plan.turns, at: [s.at.x, s.at.y, s.at.z] },
      why => {
        if (!why) {
          ui.toast(`${kit.name} is on its jack`)
          this.game.save()
        }
      },
    )
    this.game.figure.reach()
    this.spot = this.kitPin = null
    this.game.builder.holding = 0
    this.game.toolbox.slot = -1
    this.game.toolbox.showSlots()
  }
  nudgeKit(x: number, z: number, y: number) {
    const s = this.spot
    if (!s || y) {
      if (y) ui.toast('It stands on the ground, as low as it can')
      sound.deny()
      return
    }
    const { ahead, right } = this.game.builder.compass(),
      by = z ? ahead.multiplyScalar(-z * STUD) : right.multiplyScalar(x * STUD)
    this.kitPin = {
      x: s.x + by.x,
      z: s.z + by.z,
      yaw: this.game.yaw,
      pitch: this.game.pitch,
      at: this.game.sim.character.pos.clone(),
      id: this.game.toolbox.kit!.id,
    }
    sound.tick()
  }
  /** Finds the ground for the saved build in hand and shows it there. */
  targetKit(kit: Kit, from: THREE.Vector3, dir: THREE.Vector3, dt: number) {
    if (this.plan?.kit !== kit || this.plan.turns !== this.kitTurns) this.plan = new Plan(kit, this.kitTurns)
    const plan = this.plan,
      { sim } = this.game,
      me = sim.character.pos,
      pin = this.kitPin
    let x: number, z: number
    if (
      pin &&
      (pin.id !== kit.id ||
        pin.at.distanceToSquared(me) > 0.5 ||
        (!this.game.board.on &&
          Math.hypot(Math.sin(this.game.yaw - pin.yaw) * Math.cos(this.game.pitch), this.game.pitch - pin.pitch) > 0.1))
    )
      this.kitPin = null
    if (this.kitPin) {
      x = this.kitPin.x
      z = this.kitPin.z
    } else {
      const hit = sim.snapper.aim(from, dir, 24, this.game.builder.ignore),
        p = hit?.point ?? new THREE.Vector3().copy(from).addScaledVector(dir, 14)
      x = Math.round(p.x / STUD) * STUD
      z = Math.round(p.z / STUD) * STUD
      // Big builds keep out of your way: push it off until you are standing clear of it.
      const fx = -Math.sin(this.game.yaw),
        fz = -Math.cos(this.game.yaw),
        low = sim.terrain.heightAt(x, z)
      if (me.y < low + plan.max.y + 0.2)
        for (
          let i = 1, x0 = x, z0 = z;
          i < 80 &&
          me.x > x + plan.min.x - 0.7 &&
          me.x < x + plan.max.x + 0.7 &&
          me.z > z + plan.min.z - 0.7 &&
          me.z < z + plan.max.z + 0.7;
          i++
        ) {
          x = Math.round((x0 + fx * i * STUD) / STUD) * STUD
          z = Math.round((z0 + fz * i * STUD) / STUD) * STUD
        }
    }
    let s = this.spot
    if (!s || s.x !== x || s.z !== z || s.turns !== this.kitTurns || this.game.clock - s.checked > 0.2) {
      const { y, gap } = restAt(sim, plan, x, z),
        at = new THREE.Vector3(x, y, z)
      sim.terrain.ensure(x, z, Math.max(plan.max.x - plan.min.x, plan.max.z - plan.min.z) / 2 + 2)
      s = this.spot = {
        x,
        z,
        turns: this.kitTurns,
        at,
        checked: this.game.clock,
        why: wild(sim.build, plan, at)
          ? NO_BUILDING
          : gap > 2.5
            ? 'The ground is too steep here'
            : sim.build.blocked(plan, at, this.game.builder.ignore)
              ? 'Something is in the way'
              : sim.build.blocked(plan, at)
                ? this.game.together.shared
                  ? 'Somebody is standing in the way'
                  : 'You are standing in the way'
                : '',
      }
    }
    this.whole.set(kit)
    this.whole.show(s.at, s.turns, dt, !s.why, this.game.clock)
  }
}
