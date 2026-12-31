import { stock, remaining } from '../core/engineering/delivery.ts'
import { colorIndex, PART_BY_ID, type PartDef } from '../core/catalog.ts'
import type { Kit } from '../core/kit.ts'
import { FROG } from '../core/siege.ts'
import type { Game } from './game.ts'
import { ISLAND, sound, ui, wardrobe } from './page.ts'
import { stored } from './store.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    'board' | 'building' | 'dressing' | 'driver' | 'input' | 'kits' | 'lock' | 'setBuilding' | 'sim' | 'workshop'
  >
>

export const firstSlots = (
  [
    ['brick-2x4', 'Red'],
    ['plate-2x4', 'Light Gray'],
    ['plate-4x12', 'Dark Gray'],
    ['jack', 'Yellow'],
    ['axle-sprung-steer', 'Dark Gray'],
    ['axle-sprung', 'Dark Gray'],
    ['wheel-offroad', 'Yellow'],
    ['seat', 'Black'],
    ['engine-small', 'Red'],
  ] as const
).map(([id, c]) => ({ id, color: colorIndex(c) }))
/** For matches, where only plain pieces are sold. These are not kept. */
const fortSlots = [
  ['brick-2x4', 'Red'],
  ['brick-2x2', 'Red'],
  ['brick-2x8', 'White'],
  ['brick-1x4', 'White'],
  ['plate-4x8', 'Light Gray'],
  ['plate-8x8', 'Light Gray'],
  ['slope45-2x4', 'Blue'],
  ['round-2x2', 'Yellow'],
  [FROG, 'Yellow'],
].map(([id, c]) => ({ id, color: colorIndex(c) }))
/** What is in each slot. */
export const slots = ISLAND.engineering
  ? stock.map(p => ({ id: p.id, color: colorIndex(p.paint) }))
  : ISLAND.match
    ? fortSlots
    : firstSlots.map((d, i) => {
        const s = stored.slots?.[i]
        return s && (PART_BY_ID.has(s.id) || ui.kits.some(k => k.id === s.id)) ? s : { ...d }
      })

type Slot = (typeof slots)[number]

/** Pieces of one shelf that come in the same color are of a kind: the sizes of one thing, or the body of one machine. */
const kindOf = (p: PartDef) => `${p.category}/${p.tint}`

/** The slots along the bottom, what is in hand, and the panel that finds pieces. */
export class Toolbox {
  readonly game: Needs
  /** Whether a color has been chosen by hand since the panel of pieces was opened. */
  private byHand = false
  /** The color that each kind of piece with a color of its own last came to hand in. */
  private readonly worn = new Map<string, number>()
  /** Which slot is in hand, or -1 for none. */
  slot = -1

  constructor(game: Needs) {
    this.game = game
  }

  /** The piece in hand. */
  get held() {
    return this.game.building && this.slot >= 0 && PART_BY_ID.has(slots[this.slot].id) ? slots[this.slot] : null
  }
  /** The saved build in hand. */
  get kit() {
    return !ISLAND.engineering && this.game.building && this.slot >= 0
      ? (ui.kits.find(k => k.id === slots[this.slot].id) ?? null)
      : null
  }
  choose(i: number) {
    if (this.game.driver.machine || !slots[i]) return
    if (
      ISLAND.engineering &&
      (!this.game.workshop?.jig || !remaining(this.game.sim.engineering!.at('delivery').design, i))
    )
      return
    const fresh = !this.game.building
    this.game.setBuilding(true)
    // On the board an empty hand takes pieces away, so only its own button empties it.
    this.slot = i === this.slot && !fresh && !this.game.board.on ? -1 : i
    this.game.board.show()
    if (this.kit) this.game.kits.faceAway()
    if (this.slot >= 0) ui.setColor(slots[this.slot].color)
    this.showSlots()
    sound.tick()
  }
  putAway() {
    this.slot = -1
    this.showSlots()
    sound.tick()
  }
  paint(i: number) {
    if (ISLAND.engineering) return
    this.byHand = true
    if (this.slot >= 0) slots[this.slot].color = i
    ui.setColor(i)
    this.showSlots()
  }
  showSlots() {
    ui.hotbar(slots, this.slot, this.game.workshop?.jig ? this.game.sim.engineering!.at('delivery').design : undefined)
  }
  /**
   * The color a piece comes in when it is taken from the panel. One with a color of its own comes in that, unless
   * another was chosen by hand: just now, for the last of its kind that was taken, or for one of its kind that is in hand.
   */
  comes(p: PartDef, color: number) {
    if (!p.tint || this.byHand) return color
    const held = this.held,
      like = held && PART_BY_ID.get(held.id)
    return this.worn.get(kindOf(p)) ?? (like?.tint && kindOf(like) === kindOf(p) ? held!.color : colorIndex(p.tint))
  }
  /** What is in hand now is how its kind is wanted. */
  remember() {
    const held = this.held,
      d = held && PART_BY_ID.get(held.id)
    if (d?.tint) this.worn.set(kindOf(d), held!.color)
  }
  /**
   * Puts a piece or a saved build in hand. A slot that has it already, in that color, is the one in hand from then on. If none
   * has, it goes into the first slot with nothing in it, and only when every slot is full does it take the place of what was in hand.
   */
  hold(id: string, color: number) {
    const same = (s?: Slot) => s?.id === id && (s.color === color || !PART_BY_ID.has(id))
    let to = same(slots[this.slot]) ? this.slot : slots.findIndex(same)
    if (to < 0) to = slots.findIndex(s => !PART_BY_ID.has(s.id) && !ui.kits.some(k => k.id === s.id))
    if (to < 0) to = Math.max(0, this.slot)
    this.slot = to
    slots[to] = { id, color }
  }
  pick(p: PartDef | Kit, color: number, stay: boolean) {
    if (ISLAND.engineering) return
    if ('edges' in p) {
      this.hold(p.id, color)
      this.game.kits.faceAway()
    } else {
      this.hold(p.id, this.comes(p, color))
      this.remember()
      ui.used(p.id)
      ui.setColor(slots[this.slot].color)
    }
    this.showSlots()
    sound.tick()
    if (!stay) this.togglePanel(false)
  }
  togglePanel(open = !ui.panelOpen, saved = false) {
    if (!open && wardrobe.isOpen) {
      this.game.dressing.dress(false)
      return
    }
    if (ISLAND.engineering || open === ui.panelOpen || (open && this.game.driver.machine)) return
    if (open) this.game.setBuilding(true)
    if (open) {
      this.byHand = false
      const held = this.held
      ui.openPanel(saved, this.kit ?? (held && PART_BY_ID.get(held.id)))
      this.game.input.keys.clear()
      this.game.input.releasePointer()
    } else {
      // A piece that was given another color and kept.
      if (this.byHand) this.remember()
      ui.closePanel()
      this.game.lock()
    }
  }
}
