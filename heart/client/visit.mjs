import * as T from 'three'
import { $, show, text } from './input.mjs'
import { dialog } from './hud.mjs'
import { forks } from './forks.mjs'
import { workbench } from './workbench.mjs'
import { icon } from './marks.mjs'
import { atlas } from './atlas.mjs'
import { kit, hasSight, gateLabel } from '../sim/trials.mjs'
import { wayHome } from './signposts.mjs'
import { returnLift } from '../sim/return-lift.mjs'
import { peer, tint } from './peers.mjs'

// The coordinates in a guest's gesture belong to the deck, even when the
// turtle is striding. Pointers are purely descriptive and never enter AI.
export function pointers(app) {
  const marks = new Map(),
    point = new T.Vector3()
  app.showPointers = s => {
    for (const [id, b] of marks)
      if (!s.visitors?.some(v => v.id === id && v.marker)) {
        b.remove()
        marks.delete(id)
      }
    for (const v of s.visitors || []) {
      if (!v.marker) continue
      const { id, marker: p } = v
      if (!marks.has(id)) {
        const b = document.createElement('div')
        b.className = 'visitorPointer'
        b.style.setProperty('--marker', tint(id))
        b.textContent = id === app.link.id ? 'You' : peer(app.link, id)
        b.setAttribute('role', 'status')
        b.append(document.createElement('i'))
        $('game').append(b)
        marks.set(id, b)
      }
      const b = marks.get(id),
        cam = app.view.camera
      point.copy(p)
      if (app.view.world.habitat) point.applyMatrix4(app.view.world.deck.matrixWorld)
      point.project(cam)
      const back = point.z > 1
      const w = innerWidth / 2,
        h = innerHeight / 2
      let x = point.x * w,
        y = -point.y * h
      if (back) {
        x = x > 0 ? -w : w
        y = 0
      }
      const clip = Math.max(1, Math.abs(x) / (w - 56), Math.abs(y) / (h - 92))
      b.classList.toggle('outside', clip > 1)
      b.style.setProperty('--dir', Math.atan2(y, x) + 'rad')
      b.style.left = w + x / clip + 'px'
      b.style.top = h + y / clip + 'px'
      b.style.opacity = String(Math.min(1, Math.max(0, (3.5 - s.t + p.at) * 3)))
    }
  }
}
export function visit(app, control) {
  const l = app.link,
    body = document.body,
    fork = forks(app)
  body.classList.add('visiting')
  $('play').setAttribute('aria-label', 'Move your builder, watch the island companion or tap to point something out.')
  for (const id of [
    'jack',
    'whistle',
    'order',
    'roam',
    'ride',
    'sendCompanion',
    'restart',
    'ping',
    'response',
    'crossing',
    'eye',
    'wide',
  ])
    show(id, false)
  $('chart').onclick = () => {
    if (!locked() && !app.preview) atlas(app, { look })
  }
  const watch = document.createElement('button')
  watch.id = 'watchBench'
  watch.hidden = true
  $('tools').prepend(watch)
  const identity = () => l.info.people.find(p => p.id === 0)
  const locked = () => l.info.fork || l.info.waking || (l.info.arrival && app.state?.t < returnLift.wide)
  function look(mode) {
    if (!app.cam) return
    const c = app.cam
    c.pilot = mode === 'watch' || mode === 'eye'
    c.eye = mode === 'eye'
    c.bySea = mode === 'water'
    c.wide = c.bySea || mode === 'wide'
    c.yaw = c.bySea ? 1.685 : c.wide ? 2.18 : 0
    c.pitch = c.bySea ? -0.136 : c.eye ? -0.08 : c.wide ? -0.288 : c.pilot ? -0.25 : -0.19
    c.zoom = c.bySea ? 1.088 : 1
    c.heading = 0
    app.input.clear()
    app.view.reset()
    app.hud = 0
    update()
  }
  workbench(app, look, () => {})
  watch.onclick = () => app.bench.open()
  $('switch').onclick = () => look(app.cam.pilot || app.cam.wide ? 'walk' : 'watch')
  $('eye').onclick = () => look(app.cam.eye ? 'watch' : 'eye')
  $('wide').onclick = () => look(app.cam.wide ? 'walk' : 'wide')
  const tap = matchMedia('(pointer:coarse)').matches
  $('help').onclick = () =>
    dialog(
      app,
      'Visiting this island',
      'The owner teaches ' + identity().who.name + ', chooses paths and saves this adventure.',
      (tap ? 'Use the stick to walk. Tap' : 'Use WASD to walk. Click') +
        ' a surface to leave a brief marker for everyone. Drag to look around.',
      'Watch follows the companion. Explore returns to your builder. While the workbench is open, you can watch the build or the owner can pass you the tools.',
      'You can open the gate map to see where you are. Only the owner can take the group to another gate.',
      'Your own adventure and saved bodies stay untouched.',
    )
  const ray = new T.Raycaster(),
    uv = new T.Vector2()
  app.pointAt = (x, y) => {
    if (!l.info || l.info.waking || app.preview || (l.info.arrival && app.state?.t < returnLift.wide)) return
    const { canvas, camera, world } = app.view
    const r = canvas.getBoundingClientRect()
    uv.set(((x - r.left) * 2) / r.width - 1, 1 - ((y - r.top) * 2) / r.height)
    ray.setFromCamera(uv, camera)
    const hit = ray.intersectObject(world.root, true).find(o => {
      for (let b = o.object; b; b = b.parent) if (!b.visible) return false
      return !o.object.material?.transparent && o.distance < (world.habitat ? 900 : 150)
    })
    if (!hit) return app.toast('Point at something inside the island.', 1200)
    const q = world.habitat ? world.deck.worldToLocal(hit.point) : hit.point
    l.act('point', { x: q.x, y: q.y, z: q.z })
  }
  let status = ''
  function update() {
    if (!l.info || !app.cam) return
    const i = l.info,
      hero = identity(),
      c = app.cam
    const muted = !!locked()
    const changed = [i.revision, i.bench?.editor, c.pilot, c.wide, c.eye, muted, l.id].join('/')
    if (changed === status) return
    status = changed
    body.classList.toggle('inEye', c.eye)
    body.classList.toggle('visitingWatch', c.pilot || c.wide || muted)
    body.dataset.camera = c.pilot ? 'pet' : c.wide ? 'wide' : 'player'
    show('watchBench', !!i.bench)
    control('watchBench', 'build', 'Watch build')
    show('switch', !muted)
    control('switch', c.pilot || c.wide ? 'walk' : 'camera', c.pilot || c.wide ? 'Explore' : 'Watch', 'X')
    show('eye', !muted && !i.echoWalk && !i.garden && hasSight(hero.design))
    control('eye', c.eye ? 'camera' : 'eye', c.eye ? 'Back' : 'Vision', 'V')
    show('wide', !muted && i.room === 'titan' && !c.wide)
    control('wide', 'map', 'Island', 'B')
    show('chart', !muted && !i.garden && !i.echoWalk)
    if (i.fork) return
    $('chart').innerHTML = icon('map') + '<span>' + gateLabel(kit(i.stage)) + ' / 4</span>'
    const scene = i.echoWalk
      ? 'Echo Walk'
      : i.garden
        ? 'Play Yard'
        : i.room === 'titan'
          ? 'The Living Island'
          : kit(i.stage).title
    text('missionTitle', scene)
    text(
      'missionGoal',
      i.bench
        ? i.bench.editor === l.id
          ? 'You’re building'
          : peer(l, i.bench.editor) + ' is building'
        : c.pilot
          ? 'Watching ' + hero.who.name + ' · ' + (tap ? 'Tap' : 'Click') + ' to point'
          : i.room === 'titan' && app.ashore
            ? wayHome(tap, true)
            : peer(l, l.id) + ' · ' + (tap ? 'Tap' : 'Click') + ' to point',
    )
  }
  return {
    info(i, change) {
      if (change) {
        if ($('modal').open && $('routeMap')) $('modal').close()
        app.input.clear()
        status = ''
      }
      body.classList.toggle('inHall', !!i.fork)
      body.classList.toggle('hush', !!i.waking || !!(i.arrival && change))
      if (i.waking || i.fork) {
        if ($('modal').open) $('modal').close()
        app.input.clear()
      }
      if (change || (app.cam.eye && !hasSight(identity().design))) look(i.room === 'titan' ? 'wide' : 'walk')
      update()
    },
    before(s) {
      body.classList.toggle('hush', !!l.info.waking || !!(l.info.arrival && s.t < returnLift.wide))
      if (locked()) app.input.clear()
    },
    hud: update,
    event() {},
    after(s) {
      fork.update(s)
    },
  }
}
