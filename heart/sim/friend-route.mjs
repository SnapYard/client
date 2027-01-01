// What Pip does at the keeper's gate in the vault: ask a friend to open it, or see that it is shut and take the other way.
import { dt } from './course.mjs'
import { xyz } from './parts.mjs'
import { clearance } from './steer.mjs'
import { dist, face, idle, think, stopped } from './intentions.mjs'
import { friendGate as gate, hasFriend, help, helperPose } from './friend-gate.mjs'

/** Seconds that Pip looks at the shut gate. */
const look = 2.3

/** What to do before the taller way, or nothing once it is open. `fork` is where Pip looked at both ways. */
export function atGate(w, m, fork) {
  const { pet: a, brain: b } = m,
    friend = hasFriend(w, m)
  if (w.friendAsked == null) {
    if (!friend) return turnBack(w, m, fork)
    w.friendAsked = w.t
    w.tell('keeper', m.id)
  }
  const age = w.t - w.friendAsked
  if (age >= help.aside) return null
  think(m, !friend ? 'The gate is opening!' : age < help.leave ? 'Asking my friend' : 'My friend is opening the gate!')
  b.asked = friend
  b.blocked = 0
  return idle(a, helperPose(w.friendAsked, w.t))
}

/** Nobody fails at a shut gate: Pip goes up to it, looks at it, and takes the spark's way in the same attempt. */
function turnBack(w, m, fork) {
  const { pet: a, brain: b } = m,
    p = a.rb.translation()
  const front = xyz(gate.x, fork.y, Math.min(-141.3, gate.z + gate.d / 2 + 0.3 + clearance(a)))
  b.shut ??= { looked: -1 }
  if (b.shut.looked < 0) {
    think(m, 'A gate!')
    if (dist(p, front) > 0.2 && !stopped(m, p)) return face(a, front)
    b.shut.looked = 0
    w.tell('puzzled', m.id)
  }
  if (b.shut.looked < look) {
    think(m, 'The keeper’s gate is shut')
    b.shut.looked += dt
    b.blocked = 0
    return idle(a, gate)
  }
  think(m, 'Back to the spark’s way')
  if (dist(p, fork) > 0.35 && !stopped(m, p)) return face(a, fork)
  b.path = 'duct'
  b.blocked = 0
  b.around = null
  return null
}
