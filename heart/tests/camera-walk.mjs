// Plays one task and lets the real camera follow it at 60 pictures a second, without drawing anything.
import * as T from 'three'
import { R } from './builders.mjs'
import { Island } from '../sim/island.mjs'
import { dt } from '../sim/course.mjs'
import { Eye } from '../sim/view.mjs'
import { anatomy } from '../sim/parts.mjs'
import { masonry, shutters, offsetFor, slideFor } from '../sim/grounds.mjs'
import { gateDown } from '../sim/friend-gate.mjs'
import { lockDepth } from '../sim/paths.mjs'
import { fixtures } from '../sim/transit.mjs'
import { slabPose, span } from '../sim/span.mjs'
globalThis.matchMedia ??= () => ({ matches: false })
const { View } = await import('../client/view.mjs')
const { Pedestals } = await import('../client/pedestals.mjs')

function lens(aspect) {
  const view = Object.create(View.prototype)
  view.camera = new T.PerspectiveCamera(55, aspect, 0.01, 1500)
  view.camera.rotation.order = 'YXZ'
  return Object.assign(view, {
    w: 1600,
    h: 1600 / aspect,
    reduced: { matches: false },
    stats: {},
    characters: new Map(),
    pedestals: new Pedestals(),
  })
}
function load(view, info) {
  if (view.info?.epoch !== info.epoch) {
    view.eye = new Eye(info.room)
    view.doors = shutters()
    view.blocks = masonry()
    view.tiles =
      info.stage === 2 || info.stage === 3
        ? Array.from({ length: span.tiles }, () => ({ x: 0, y: -10, z: 0, w: span.width, h: 0.4, d: 1 }))
        : []
    view.eye.boxes = [...view.blocks, ...view.doors.map(b => ({ ...b })), ...fixtures(info.stage), ...view.tiles]
    view.world = { path: { section() {}, grid: { mesh: {} }, boxes: view.eye.boxes } }
    view.characters.clear()
    view.reset()
  }
  view.info = info
  for (const p of info.people) view.characters.set(p.id, { a: anatomy(p.design), group: { visible: true } })
}
function shut(view, s) {
  view.eye.boxes.axisHeight = 0.45 - lockDepth(s.brake, s.t) * 1.08
  for (const [i, b] of view.doors.entries())
    Object.assign(view.eye.boxes[view.blocks.length + i], {
      x: b.x + slideFor(b, s.opened),
      y: b.y + offsetFor(b, s.opened, gateDown(s.friendAsked, s.t)),
    })
  view.tiles.forEach((b, i) => {
    if (s.span?.begin == null) b.y = -10
    else Object.assign(b, slabPose(s.span, s.t, i))
  })
}
/** `pick` is the lesson to give at each level. `frame` is told where the camera is, and how many real cuts there were. */
export function walk({ stage, charged = false, design, pick, aspect = 16 / 9, seconds = 90, story, frame }) {
  const w = new Island(R, () => {}, { progress: stage, charged })
  w.register(0, { name: 'Pip', seed: 2742, design, story })
  for (let i = 0; i < 120; i++) w.step()
  const c = { pilot: true, eye: false, wide: false, yaw: 0, pitch: -0.326, zoom: 1 }
  const view = lens(aspect)
  load(view, w.describe())
  const error = w.action(0, { type: 'intent', mode: 'task' })
  if (error) throw Error(error)
  let cuts = 0,
    revision = w.revision
  const look = pet => {
    c.pilot = pet
    c.pitch = pet ? -0.326 : -0.17
    view.reset()
    cuts++
  }
  const over = () => w.cleared || w.locks || w.waking !== null || w.charged !== charged
  for (let t = 0; t < seconds && !over(); t += 2 * dt) {
    w.step()
    w.step()
    if (w.revision !== revision) {
      revision = w.revision
      load(view, w.describe())
    }
    const s = w.sample()
    shut(view, s)
    view.follow(s, s.players[0], c, 2 * dt)
    const m = w.members.get(0)
    frame({ s, me: s.players[0], m, cam: view.camera, cuts, look })
    const q = m.brain.prompt
    if (q && w.t - q.at > 1.2)
      w.action(0, {
        type: 'example',
        level: q.level,
        pick: pick[q.level] ?? pick[0],
        epoch: q.epoch,
        id: q.id,
        rev: q.rev,
      })
    if (m.brain.reason || m.brain.cross?.phase === 'lesson') break
  }
  const done = over(),
    why = w.members.get(0).brain.reason
  w.close()
  return { done, why }
}
