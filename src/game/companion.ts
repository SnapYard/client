import { Quaternion, Vector3 } from 'three'
import type { Reunion, Spare, Pose } from '../../heart/facade.mjs'
import type { Game } from './game.ts'
import { ui } from './page.ts'
import { words } from '../ui/device.ts'

/** What finding a loose wheel and staying in the saddle need of the game. */
type World = Readonly<Pick<Game, 'sim'>>
/** And getting off. */
type Off = Readonly<Pick<Game, 'clock' | 'sim' | 'view'>>
/** And getting on, which needs the most. */
export type Needs = Off & Readonly<Pick<Game, 'building' | 'fly' | 'setBuilding' | 'toolbox'>> & Pick<Game, 'pitch'>

/** A loose wheel may still be the builder's property. Only fetch one when
 * the owner specifically asks. Recheck its link even after the first bite. */
export function spareWheel(g: World): Spare | undefined {
  const { build, character } = g.sim
  let nearest: Spare | undefined
  let best = 13
  for (const p of build.parts.values()) {
    const spec = p.def.wheel
    if (!spec || p.kept || p.of != null || p.mounted || p.edges.length) continue
    const link = p.links[0],
      group = link.group,
      body = group.body
    const valid = () =>
      build.parts.get(p.id) === p &&
      !p.mounted &&
      !p.edges.length &&
      link.group === group &&
      group.links.size === 1 &&
      !group.fixed &&
      body.isValid() &&
      body.isDynamic()
    if (!valid()) continue
    const d = character.pos.distanceTo(new Vector3().copy(body.worldCom()))
    if (d > best) continue
    best = d
    // Point the hub vertically in the mouth, regardless of how the loose
    // wheel was rotated on the jack. Its mesh already travels as a build.
    const axle = new Quaternion()
      .setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2)
      .multiply(link.quat.clone().invert())
    nearest = { radius: spec.radius, half: spec.width / 2, mass: body.mass(), body, valid, axle }
  }
  return nearest
}

export function mount(g: Needs, f: Reunion) {
  const c = g.sim.character
  if (c.seat || c.flying || c.swimming || c.perch || c.roost || c.gliding || g.fly)
    return 'Stand on dry land beside me.'
  const message = f.mount(c.pos)
  if (message) return message
  if (g.building) g.setBuilding(false)
  g.toolbox.putAway()
  c.saddle = { riding: true, bank: 0, nose: 0 }
  c.collider.setEnabled(false)
  c.on = null
  c.grounded = false
  g.view.looked = g.clock
  g.pitch = -0.27
  return ''
}
export function sit(g: World, pos: Pose) {
  const c = g.sim.character
  c.pos.copy(pos.p)
  c.vel.copy(pos.velocity)
  c.yaw = pos.yaw
  c.normal.copy(pos.up)
  c.saddle = { riding: true, bank: pos.bank, nose: pos.pitch }
  c.place()
}
export function dismount(g: Off, f: Reunion, force = false) {
  if (!f.riding) return
  const { at, issue } = f.leave(force)
  if (!at) {
    if (issue) ui.toast(issue)
    return
  }
  const c = g.sim.character
  c.saddle = undefined
  c.collider.setEnabled(true)
  c.teleport(new Vector3().copy(at))
  c.grounded = false
  g.view.looked = g.clock
}

const action: Record<string, string> = {
  roam: 'Exploring the island',
  look: 'Looking around',
  peek: 'Saying a quiet hello',
  dance: 'Dancing with you',
  watch: 'Watching you',
  inspect: 'Admiring your build',
  investigate: 'Checking out your build',
  follow: 'Following you',
  stay: 'Waiting here',
  fetch: 'Chasing the wheel',
  return: 'Bringing it back',
  delivered: 'Ready for another throw',
  explore: 'Having a look around',
  bed: 'Heading home',
  asleep: 'Asleep at home',
  greet: 'Meeting a friend',
  hide: 'Peeking out',
  reunion: 'I missed you!',
  cuddle: 'Enjoying a scratch',
  ride: 'Taking you for a ride',
  soar: 'Flying together',
}
const home = {
  napping: 'At home · napping',
  bed: 'At home · going in for a nap',
  yard: 'At home · out in the yard',
}
/** What is more interesting to hear of than that Pip is at home. */
const busy = ['fetch', 'return', 'delivered', 'cuddle', 'dance']
export function line(status: Reunion['status']) {
  const { at, lack, activity } = status
  if (at === 'lost') return lack
  if (at && !(busy.includes(activity) && !status.message)) return home[at]
  return status.message || action[status.activity] || 'With you'
}
export function reinsHint(status: Reunion['status']) {
  if (status.landing) return words('Landing  ·  F to hop off on dry ground', 'Landing  ·  Hop off on dry ground')
  return status.flies
    ? words('Space to rise   ·   Shift to descend   ·   F to hop off', 'Steer with the stick. Rise or descend to land.')
    : words('WASD to ride   ·   F to hop off', 'Use the stick to ride.')
}
