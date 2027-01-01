// The island remembers shapes that actually opened its gates. The three
// cyan copies are island fauna, never extra player Hearts or editable slots.
// A real player always takes priority over a copy, including mid-flight joins.
import { xyz, copy, len } from './parts.mjs'
import { limits, hasSight, flight } from './trials.mjs'
import { animalSample, createAnimal, gaitStep, moveBody, socket } from './creature.mjs'
import { face, idle, flyTo, aimMouth } from './instinct.mjs'
import { Key } from './key.mjs'
import { dt } from './course.mjs'

const acts = [0, 1, 3]
export function winningForms(raw, progress) {
  const forms = {}
  for (const act of acts) {
    const d = raw?.[act]
    if (
      act < progress &&
      !limits(d, act) &&
      hasSight(d) &&
      d.cells.some(p => p.kind === 'leg') &&
      d.cells.some(p => p.kind === (act === 3 ? 'wing' : 'jaw'))
    )
      forms[act] = copy(d)
  }
  return forms
}
const nests = [xyz(-2.25, 0.04, 1.2), xyz(4, 0.04, -3.6), xyz(-12.7, 0.04, -6)]
const distance = (p, q) => len(p.x - q.x, p.z - q.z)
const center = xyz(-2.25, 0.12, 1.6)
const throwPoint = xyz(-3, 0.13, -4.3)
const rounds = [xyz(8, 0, 1), xyz(6, 0, 8), xyz(-5, 0, 8), xyz(-9, 0, -3), xyz(-3, 0, -10), xyz(8, 0, -6)]
export class Sanctuary {
  constructor(host) {
    this.host = host
    this.members = new Map()
    this.expedition = true
    this.room = 'complex'
    this.tosses = 0
  }
  tell() {}
  populate() {
    const { members, world, R, forms } = this.host
    const want = acts.filter(k => forms[k]).slice(0, Math.max(0, 4 - members.size))
    for (const [id, m] of this.members) {
      if (want.includes(m.act)) continue
      if (m.act === 0) {
        this.ball.reset()
        world.removeRigidBody(this.ball.body)
        this.ball = null
      }
      world.removeRigidBody(m.pet.rb)
      this.members.delete(id)
    }
    for (const act of want) {
      const i = acts.indexOf(act),
        id = i + 4
      if (this.members.has(id)) continue
      const d = forms[act]
      const pet = createAnimal(R, world, d, nests[i])
      pet.a.lift = flight(pet.a)
      if (!i) {
        pet.a.maxWalk *= 1.48
        this.ball = new Key(R, world, this, { origin: throwPoint, radius: 0.09 })
      }
      this.members.set(id, { id, act, pet, clock: 0, leg: 0 })
    }
  }
  fetch(m) {
    const a = m.pet,
      ball = this.ball,
      p = a.rb.translation(),
      q = ball.body.translation()
    if (ball.holder !== m.id) {
      if (this.pause > 0) {
        this.pause -= dt
        if (this.pause <= 0) {
          this.tosses++
          m.clock = 0
          ball.body.setLinvel(xyz(Math.sin(this.tosses * 2.37) * 1.69, 4.1, -5.6), true)
          a.pickHeading = null
        }
        return idle(a, center)
      }
      if (m.clock < 0.44) return idle(a, q)
      if (q.y < 0.27 && distance(socket(p, a.rb.rotation(), a.a), q) < 0.27 && !ball.bite(m)) {
        m.clock = 0
        return idle(a, center)
      }
      return aimMouth(a, q)
    }
    if (distance(p, center) < 0.49) {
      ball.drop(m, false)
      ball.body.setLinvel(xyz(0, 0, 0), true)
      m.clock = 0
      this.pause = 1.24
      return idle(a, center)
    }
    return face(a, center)
  }
  step() {
    for (const m of this.members.values()) {
      const a = m.pet,
        p = a.rb.translation()
      m.clock += dt
      let cmd
      if (m.act === 0) {
        if (m.clock > 19 || distance(p, center) > 18) {
          this.ball.reset()
          moveBody(a, nests[0])
          m.clock = 0
          this.pause = 0
          a.pickHeading = null
        }
        cmd = this.fetch(m)
      } else if (m.act === 1) {
        const next = rounds[m.leg % rounds.length]
        if (distance(p, next) < 0.64 || m.clock > 11) {
          m.leg++
          m.clock = 0
        }
        cmd = m.clock < 1.23 ? idle(a, center) : face(a, next, 0.11, 0.66)
      } else {
        const phase = m.clock * 0.256 + Math.PI
        cmd = flyTo(a, xyz(14 * Math.cos(phase), 6, 12 * Math.sin(phase)), 7.24 + Math.sin(phase * 3) * 1.45)
      }
      gaitStep(a, { ...cmd, carry: this.ball?.holder === m.id })
    }
    this.ball?.follow()
  }
  describe(info) {
    for (const { id, pet } of this.members.values())
      info.people.push({
        id,
        bot: true,
        echo: true,
        who: { seed: 6381 * id, name: 'Echo' },
        design: pet.design,
      })
  }
  sample(s) {
    for (const { id, pet } of this.members.values()) s.players.push({ id, echo: true, pet: animalSample(pet) })
    if (this.ball) s.ball = this.ball.sample()
  }
}
