import * as T from 'three'
import { $ } from './input.mjs'

import { icon } from './marks.mjs'
import { bridgeTop } from '../sim/grounds.mjs'

function control(id, pic, caption, hotkey = '', title = caption) {
  const b = $(id)
  b.innerHTML =
    icon(pic) + (caption ? '<span>' + caption + '</span>' : '') + (hotkey ? '<kbd>' + hotkey + '</kbd>' : '')
  b.title = title + (hotkey ? ' (' + hotkey + ')' : '')
  b.setAttribute('aria-label', title)
}
const rollout = ['Key returned', 'Core delivered', 'Crossing complete', 'Bridge open', 'Vault restored']
const brief = [
  'Build a scout. Send it to fetch the key.',
  'Balance the core and carry it up the steps.',
  'Glide to the meadow. Cross the falling bridge.',
  'Lift the latch across the gorge.',
  'Find the spark and bring it to the cradle.',
]
const iconFor = ['key', 'build', 'flight', 'flight', 'heart']
const label = ['key', 'core', 'landing', 'latch', 'spark']
const pointNames = ['Find key', 'Haul core', 'Glide', 'Fly across', 'Fetch spark']
const own = app => app.link.info.people.find(o => o.id === app.link.id)
const html = s => {
  const el = document.createElement('div')
  el.innerHTML = s
  return el.firstChild
}
const worldPos = new T.Vector3()
const bound = new T.Box3(),
  contact = new T.Vector3()
// The decorated rooms share solid surfaces with the simulation. Pick the
// nearest face, including raised doors, individual treads and moving planks.
// A wall in front of a floor blocks the ray instead of sending Pip through it.
function pointSurface(ray, boxes) {
  let distance = Infinity,
    floor = null
  for (const { x, y, z, w, h, d, pitch } of boxes) {
    bound.min.set(x - w / 2, y - h / 2, z - d / 2)
    bound.max.set(x + w / 2, y + h / 2, z + d / 2)
    if (bound.containsPoint(ray.origin) || !ray.intersectBox(bound, contact)) continue
    const range = ray.origin.distanceTo(contact)
    if (range >= distance) continue
    distance = range
    floor = ray.direction.y < 0 && Math.abs(contact.y - bound.max.y) < 1e-5 ? contact.clone() : null
    if (floor && pitch) floor.y += bridgeTop(floor.z) - bridgeTop(z)
  }
  return { distance, floor }
}

export { control, rollout, brief, iconFor, label, pointNames, own, html, worldPos, pointSurface }
