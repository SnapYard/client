import * as T from 'three'
import { scenery } from './scenery.mjs'
import { halos, motes } from './temple-air.mjs'
import { release } from './mesh.mjs'
import { cages, travel } from '../sim/transit.mjs'
import { ease } from '../sim/parts.mjs'

const goal = new T.Vector3(),
  offset = new T.Vector3()
export class Cable {
  constructor(room, stage) {
    this.room = room
    this.root = new T.Group()
    this.stage = stage
    const { floor, z } = cages[stage]
    this.root.position.set(0, floor, z)
    room.root.add(this.root)
    this.art = scenery(this.root, stage === 2 ? 'up' : 'down', set => {
      const chain = set.groups.get('chain')
      this.segments = [chain]
      for (let i = 0; i < 2; i++) {
        const mesh = chain.clone()
        set.root.add(mesh)
        this.segments.push(mesh)
      }
      const glow = stage === 2 ? 0xffbd64 : 0x2cd6ef
      halos(
        set.root,
        [
          [0, 4.5, -3.21, 3.5, glow, 0.205],
          [-7.26, 3, -2.8, 3.8, glow, 0.42],
          [7.26, 2.6, 0, 3.2, glow, 0.4],
        ],
        set.time,
      )
      motes(set.root, [0, 0.1, 0, 13, 8, 9], [], set.time)
    })
  }
  draw(s, view) {
    if (!s.passage || s.passage !== this.stage) {
      this.room.interior.visible = true
      release(this.root)
      this.room.cable = null
      return
    }
    const { t } = s,
      set = this.art.set
    const { distance, end, floor, z, open } = travel(this.stage, t)
    if (set) {
      set.time.value = t
      this.room.interior.visible = open > 0
      const seal = set.groups.get('plate')
      const turn = ease(end - 2.18, end - 1.48, t)
      seal.rotation.z = turn * Math.PI
      seal.position.y = 4.457 * (1 - Math.cos(seal.rotation.z)) + 6.19 * ease(end - 1.676, end - 0.967, t)
      seal.position.x = 4.457 * Math.sin(seal.rotation.z)
      for (const d of [-1, 1]) set.groups.get('door' + d).position.x = d * 8.16 * open
      for (const [i, g] of this.segments.entries()) {
        const gap = 14.4,
          h = -distance + i * gap
        g.position.y = h - 3 * gap * Math.floor((h + 1.5 * gap) / (3 * gap))
      }
      set.root.visible = open < 0.99
    }
    const c = view.camera,
      old = c.position.clone(),
      orientation = c.quaternion.clone()
    const pan = ease(0.39, end - 1.21, t),
      merge = ease(end - 1.37, end - 0.045, t)
    const side = this.stage === 2 ? 1 : -1
    const a = side * (0.16 + 0.884 * Math.sin(Math.PI * pan))
    const depth = c.aspect < 0.87 ? 5.53 : 4.74
    offset.set(Math.sin(a) * depth, floor + 2.15 + 0.54 * Math.sin(Math.PI * pan), z - 0.367 + Math.cos(a) * depth)
    goal.set(0, floor + 1.37 + 0.43 * Math.sin(Math.PI * pan), z - 0.568)
    c.position.copy(offset)
    c.lookAt(goal)
    c.quaternion.slerp(orientation, merge)
    c.position.lerp(old, merge)
    const fov = c.aspect < 0.87 ? 66 : 57
    view.projection(fov + (c.fov - fov) * merge, 0.022, 344)
  }
}

export function instrument(app, el) {
  const panel = el('section', 'passage')
  const route = el('div', 'liftText'),
    arrow = el('b', 'liftArrow')
  const above = el('strong', 'liftName'),
    read = el('span', 'liftDial')
  const skip = el('button', 'skipLift')
  const rail = el('div', 'liftTrack'),
    brass = el('i', 'liftTravel')
  skip.textContent = 'Skip'
  skip.onclick = () => app.link.act('skipLift')
  route.append(above, read)
  rail.append(brass)
  panel.append(arrow, route, skip, rail)
  panel.hidden = true
  document.body.append(panel)
  let active = 0
  return s => {
    const board = s.passage || 0
    if (!!active !== !!board) {
      document.body.classList.toggle('rising', !!board)
      panel.hidden = !board
      app.input.clear()
      if (board) {
        app.calls.chime('hoist')
        above.textContent = board === 2 ? 'Sky Canyon' : 'The Silent Vault'
        arrow.textContent = board === 2 ? '↑' : '↓'
        skip.hidden = app.visiting
      }
      active = board
    }
    if (!board) return
    const { distance, from, to, progress } = travel(board, s.t)
    const value = Math.round(10 * Math.abs(distance)) / 10
    const full = Math.round(10 * Math.abs(to - from)) / 10
    read.textContent = value.toFixed(1) + ' / ' + full.toFixed(1) + ' m'
    brass.style.transform = 'scaleX(' + progress + ')'
  }
}
