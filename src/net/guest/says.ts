import { sameInts } from '../checked.ts'
import type { Guest } from '../guest.ts'
import { packStance, RATE } from '../messages.ts'

/** Seconds after which a driver says again what their hands do: the host lets go of the controls of one it hears nothing from. */
const HELD = 0.5

/** Says where we stand and what our hands do, no oftener than needed. */
export class Saying {
  private readonly guest: Guest
  private wait = 0
  private hands = ''
  private last: number[] | null = null
  private saidAt = 0
  private moved = false
  constructor(guest: Guest) {
    this.guest = guest
  }
  /** The last of what we said may be lost, so all of it is said again. */
  again() {
    this.last = null
    this.hands = ''
  }
  /** Call every frame. Hands on the controls are reported at once. */
  tick(dt: number) {
    const { guest } = this
    this.wait -= dt
    if (guest.battle) {
      if (this.wait > 0) return
      this.wait = Math.max(0, this.wait + 1 / RATE)
      const v = guest.battle.hands(guest.age)
      if (v) guest.say({ k: 'hands', v }, true)
      return
    }
    const { stance } = guest.side.me(),
      hands = stance.controls ? JSON.stringify(stance.controls) : `${stance.seat}`,
      urgent = hands !== this.hands
    if (this.wait > 0 && !urgent) return
    this.wait = Math.max(0, this.wait + 1 / RATE)
    this.hands = hands
    const packed = packStance(stance, true),
      changed = !sameInts(packed, this.last),
      held = !!stance.controls && guest.age - this.saidAt > HELD
    if (urgent || changed) {
      this.stand(packed, !urgent && !!this.last)
      this.last = packed
      this.moved = !urgent
    } else if (this.moved || held) {
      // Just stopped moving: send final resting stance reliably.
      this.stand(packed, false)
      this.moved = false
    }
  }
  private stand(packed: number[], drop: boolean) {
    this.saidAt = this.guest.age
    this.guest.say([Math.round(this.guest.age * 1e4), ...packed], drop)
  }
}
